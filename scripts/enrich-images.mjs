// Finds, downloads, and self-hosts an image for every catalog item that lacks one.
//
// Usage:
//   node scripts/enrich-images.mjs sodas national-parks   # just these catalogs
//   node scripts/enrich-images.mjs --all                  # every catalog
//   add --rematch to ignore cached matches and search again
//
// SOURCE. Wikipedia's lead image for the item's article, which is always a
// freely licensed file (the API never returns fair-use images). That covers
// people, places, food, sports, brands and most apps. For apps, brands and
// restaurant chains the official logo from Wikidata is used when there is one. It returns nothing for
// copyrighted subjects such as film posters, album covers, comic characters and
// game box art; those need a licensed source (TMDB etc.) and are left as they are.
//
// MATCHING. First an exact title lookup for the whole catalog in one request.
// A hit counts only if it is not a disambiguation page, has an image, and its
// short description fits the catalog's subcategory (so "Heat" in heist movies
// does not take the physics article). Otherwise a search on the name plus a
// subcategory hint, preferring results whose title matches the name. Only
// confident matches are applied; the rest are listed in scripts/image-report.md
// for review.
//
// OVERRIDES. scripts/image-overrides.json, keyed by "catalogId:itemId":
//   { "page": "Heat (1995 film)" }  use this Wikipedia article's image
//   { "file": "Some_photo.jpg" }    use this Commons file directly
//   "skip"                          never give this item an image
// An override always wins and is always applied.
//
// OUTPUT. public/img/c/<catalogId>/<itemId>.webp at 480x600, plus
// <itemId>-wide.webp at 1200x675 for full-width surfaces. Photos are cropped
// to 4:5 around the most interesting region (sharp's attention strategy);
// logos and icons are fitted inside the frame on a dark ground so they are
// never cut. The catalog item gets imageUrl (a path relative to the site
// root), imageCredit, and imageSource (the file's Commons page). Items that
// already carry an https imageUrl are left alone.
//
// Wikipedia rate limits anonymous scripts hard, so requests are paced and a
// 429 waits out its Retry-After. Matches and credits are cached in
// scripts/.image-cache/ so reruns only touch what changed.

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()
const CAT_DIR = path.join(ROOT, 'src', 'catalogs')
const OUT_DIR = path.join(ROOT, 'public', 'img', 'c')
const CACHE_DIR = path.join(ROOT, 'scripts', '.image-cache')
const CACHE_FILE = path.join(CACHE_DIR, 'matches.json')
const OVERRIDES_FILE = path.join(ROOT, 'scripts', 'image-overrides.json')
const REPORT_FILE = path.join(ROOT, 'scripts', 'image-report.md')
const UA = { 'User-Agent': 'r8ted-catalog-images/0.2 (personal project; node fetch)' }
const W = 480
const H = 600
// The wide variant (same name with -wide) feeds full-width surfaces: the list
// header, home hero, and domain/subcategory tiles. entryHeroImage picks it.
const WW = 1200
const WH = 675
const ORIG_DIR = path.join(CACHE_DIR, 'originals')

// Per subcategory: a word added to searches, and the pattern a page's short
// description has to fit before it is trusted.
const HINTS = {
  movies: ['film', /film|movie/],
  'tv-anime': ['television series', /series|sitcom|anime|television|show|manga|miniseries/],
  'books-comics': ['novel', /novel|book|series|comic|manga/],
  characters: ['character', /character|superhero|fictional|villain|protagonist|mascot|anime|manga/],
  'music-audio': ['musician', /album|band|rapper|singer|musician|group|podcast|song|duo|artist|record|hip hop|rock/],
  'gaming-nostalgia': ['video game', /game|console|toy|handheld|arcade|nintendo|sega|sony/],
  'internet-apps': ['app', /app|service|platform|website|software|company|meme|channel|network|search engine|social|youtuber|youtube|online|internet|messaging/],
  'hobbies-activities': ['game', /game|sport|activity|board|card|pastime|recreation|hiking|fishing|climbing|camping|cycling|skiing|swimming|running|surfing/],
  'food-drink': ['food', /dish|food|drink|soda|soft drink|candy|confection|beverage|pizza|cuisine|bread|breakfast|chocolate|brand|cereal|pastry|cola|snack|egg|pancake|sandwich|bar|gum/],
  restaurants: ['restaurant', /restaurant|chain|company|steakhouse|barbecue|fast food|pizzeria|diner|eatery/],
  'athletes-legends': ['player', /player|boxer|coach|quarterback|athlete|basketball|football|baseball|running back|sports|manager/],
  'teams-dynasties': ['team', /team|season|club|dynasty|franchise/],
  'cities-travel': ['city', /city|town|country|neighborhood|neighbourhood|capital|state|municipality|community|district|metropolis|area|county/],
  'outdoors-parks': ['park', /park|beach|trail|canyon|mountain|national|lake|falls|waterfall|wonder|island|reef|river|cave|volcano|forest|range|coast|desert|glacier|aurora|geyser/],
  'gear-tech': ['brand', /phone|smartphone|car|automobile|vehicle|console|headphones|tool|appliance|brand|company|model|handheld|knife|pan|cookware|manufacturer|device|computer|tablet/],
  'style-brands': ['brand', /brand|company|shoe|sneaker|clothing|fashion|watch|eyewear|sunglasses|retailer|apparel|footwear|label|manufacturer|designer|luxury/],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const norm = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

// ---- Wikipedia API with pacing ----

async function api(params) {
  const u = new URL('https://en.wikipedia.org/w/api.php')
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) u.searchParams.set(k, v)
  for (let attempt = 0; attempt < 8; attempt++) {
    await sleep(1300)
    const r = await fetch(u, { headers: UA })
    if (r.status === 429) {
      const wait = Number(r.headers.get('retry-after') || 15)
      process.stdout.write(` (rate limited, waiting ${wait}s)`)
      await sleep(wait * 1000 + 500)
      continue
    }
    if (!r.ok) throw new Error(`Wikipedia API ${r.status}`)
    return r.json()
  }
  throw new Error('Wikipedia API kept rate limiting')
}

const PAGE_PROPS = {
  prop: 'pageimages|description|pageprops',
  ppprop: 'disambiguation|wikibase_item',
  piprop: 'thumbnail|name',
  pithumbsize: '800',
  redirects: '1',
}

function titleScore(title, name) {
  const t = norm(title.replace(/\s*\(.*\)$/, ''))
  const n = norm(name.replace(/\s*\(.*\)$/, ''))
  if (t === n) return 3
  if (t.startsWith(n) || n.startsWith(t)) return 2
  if (t.includes(n) || n.includes(t)) return 1
  return 0
}

// For apps, brands and restaurant chains the lead image is often an office
// building or a screenshot, so the official logo (Wikidata property P154) is
// preferred, and an article with no free lead image still qualifies if it
// turns out to have a logo.
const LOGO_FIRST = new Set(['internet-apps', 'style-brands', 'restaurants'])

const isArticle = (p) => p && !p.missing && p.pageprops?.disambiguation === undefined
const usable = (p, logoFirst = false) =>
  isArticle(p) && ((p.thumbnail && p.pageimage) || (logoFirst && p.pageprops?.wikibase_item))

function describe(p) {
  return {
    page: p.title,
    file: p.pageimage || null,
    qid: p.pageprops?.wikibase_item || null,
    desc: p.description || '',
  }
}

// Wikidata ids -> logo file name, for those that have one.
async function logosFor(qids) {
  const out = new Map()
  for (let i = 0; i < qids.length; i += 45) {
    const u = new URL('https://www.wikidata.org/w/api.php')
    const params = { action: 'wbgetentities', format: 'json', ids: qids.slice(i, i + 45).join('|'), props: 'claims' }
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
    let j
    for (let attempt = 0; attempt < 8; attempt++) {
      await sleep(1300)
      const r = await fetch(u, { headers: UA })
      if (r.status === 429) {
        await sleep(Number(r.headers.get('retry-after') || 15) * 1000 + 500)
        continue
      }
      j = await r.json()
      break
    }
    for (const [qid, ent] of Object.entries(j?.entities || {})) {
      const claim = (ent.claims?.P154 || []).find((c) => c.rank === 'preferred') || ent.claims?.P154?.[0]
      const file = claim?.mainsnak?.datavalue?.value
      if (file) out.set(qid, file.replace(/ /g, '_'))
    }
  }
  return out
}

// Exact title lookup for many names at once. Returns name -> page.
async function lookupTitles(names) {
  const out = new Map()
  for (let i = 0; i < names.length; i += 40) {
    const chunk = names.slice(i, i + 40)
    const j = await api({ action: 'query', titles: chunk.join('|'), ...PAGE_PROPS })
    const hop = new Map()
    for (const k of ['normalized', 'redirects']) for (const r of j.query?.[k] || []) hop.set(r.from, r.to)
    const pages = new Map((j.query?.pages || []).map((p) => [p.title, p]))
    for (const n of chunk) {
      let t = n
      for (let guard = 0; hop.has(t) && guard < 5; guard++) t = hop.get(t)
      out.set(n, pages.get(t) || null)
    }
  }
  return out
}

async function searchBest(name, hint, expect, logoFirst) {
  const j = await api({ action: 'query', generator: 'search', gsrsearch: `${name} ${hint}`.trim(), gsrlimit: '6', ...PAGE_PROPS })
  const pages = (j.query?.pages || []).filter((p) => usable(p, logoFirst)).sort((a, b) => a.index - b.index)
  const ranked = pages
    .map((p) => ({ p, s: titleScore(p.title, name), fits: expect.test(p.description || '') }))
    .sort((a, b) => b.s + (b.fits ? 1 : 0) - (a.s + (a.fits ? 1 : 0)) || a.p.index - b.p.index)
  const best = ranked[0]
  if (!best) return { status: 'none' }
  // An exact title match from a search that already carried the subcategory
  // hint is trusted even when the description is worded unexpectedly.
  const confident = (best.s >= 2 && best.fits) || best.s === 3
  return { status: confident ? 'high' : 'low', ...describe(best.p) }
}

async function matchCatalog(cat) {
  const sub = cat.subcategories[0]
  const [hint, expect] = HINTS[sub] || ['', /./]
  const logoFirst = LOGO_FIRST.has(sub)
  const direct = await lookupTitles(cat.items.map((i) => i.name))
  const results = {}
  for (const item of cat.items) {
    const p = direct.get(item.name)
    if (usable(p, logoFirst) && expect.test(p.description || '')) {
      results[item.id] = { status: 'high', via: 'title', ...describe(p) }
      continue
    }
    process.stdout.write('.')
    results[item.id] = { via: 'search', ...(await searchBest(item.name, hint, expect, logoFirst)) }
  }
  if (logoFirst) {
    const qids = [...new Set(Object.values(results).map((r) => r.qid).filter(Boolean))]
    const logos = await logosFor(qids)
    for (const r of Object.values(results)) {
      const logo = r.qid && logos.get(r.qid)
      if (logo) {
        r.file = logo
        r.via += '+logo'
      } else if (!r.file && r.status !== 'none') {
        r.status = 'none'
        r.note = 'article has neither a free image nor a logo'
      }
    }
  }
  return results
}

// ---- overrides ----

async function resolveOverride(ov) {
  if (ov === 'skip') return { status: 'skip' }
  if (ov.page) {
    const m = await lookupTitles([ov.page])
    const p = m.get(ov.page)
    if (!usable(p)) return { status: 'none', note: `override page "${ov.page}" has no free lead image` }
    return { status: 'override', ...describe(p) }
  }
  if (ov.file) return { status: 'override', page: null, file: ov.file.replace(/^File:/, '').replace(/ /g, '_'), desc: '' }
  return { status: 'none', note: 'unrecognised override' }
}

// ---- credits and download ----

const stripHtml = (s) => (s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

// File name -> { url (800px rendition), credit, source }.
async function fileInfo(files) {
  const out = new Map()
  for (let i = 0; i < files.length; i += 40) {
    const chunk = files.slice(i, i + 40)
    const j = await api({
      action: 'query',
      titles: chunk.map((f) => `File:${f}`).join('|'),
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '800',
    })
    const hop = new Map((j.query?.normalized || []).map((r) => [r.to, r.from]))
    for (const p of j.query?.pages || []) {
      const ii = p.imageinfo?.[0]
      if (!ii) continue
      const md = ii.extmetadata || {}
      const artist = stripHtml(md.Artist?.value) || 'Unknown author'
      const license = stripHtml(md.LicenseShortName?.value) || 'see source'
      const original = (hop.get(p.title) || p.title).replace(/^File:/, '')
      out.set(original.replace(/ /g, '_'), {
        url: ii.thumburl || ii.url,
        credit: `${artist.slice(0, 120)} / ${license} / via Wikimedia Commons`,
        source: ii.descriptionurl,
      })
    }
  }
  return out
}

const isLogo = (file) => /\.svg$/i.test(file) || /logo|wordmark|icon|emblem|symbol|badge/i.test(file)

async function download(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(400)
    const r = await fetch(url, { headers: UA })
    if (r.status === 429) {
      await sleep(Number(r.headers.get('retry-after') || 10) * 1000 + 500)
      continue
    }
    if (!r.ok) throw new Error(`download ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  }
  throw new Error('download kept rate limiting')
}

async function logoOnGround(buf, width, height) {
  // Fit inside 80% of the frame; a logo cropped is a logo ruined.
  const inner = await sharp(buf, { density: 300 })
    .resize(Math.round(width * 0.8), Math.round(height * 0.8), { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer()
  // A mostly dark logo (Uber, Kith) disappears on the dark ground, so it
  // gets a light one. Brightness is averaged over the visible pixels only.
  const { data, info } = await sharp(inner).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  let lum = 0
  let weight = 0
  for (let i = 0; i < data.length; i += info.channels) {
    const a = data[i + 3] / 255
    lum += a * (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])
    weight += a
  }
  const dark = weight > 0 && lum / weight < 90
  return sharp({ create: { width, height, channels: 4, background: dark ? '#ecebe7' : '#1c1c1e' } }).composite([
    { input: inner, gravity: 'center' },
  ])
}

const wideOf = (dest) => dest.replace(/\.webp$/, '-wide.webp')

// Writes the 4:5 card image and the 16:9 wide image. Photos are cropped around
// the most interesting region (sharp's attention strategy); logos are fitted
// on a plain ground.
async function writeImage(buf, file, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const logo = isLogo(file)
  const card = logo ? await logoOnGround(buf, W, H) : sharp(buf).resize(W, H, { fit: 'cover', position: sharp.strategy.attention })
  await card.webp({ quality: 78 }).toFile(dest)
  const wide = logo
    ? await logoOnGround(buf, WW, WH)
    : sharp(buf).resize(WW, WH, { fit: 'cover', position: sharp.strategy.attention })
  await wide.webp({ quality: 64 }).toFile(wideOf(dest))
}

// Original downloads are kept (gitignored) so the output sizes can change
// later without fetching everything again.
async function original(catId, itemId, file, url) {
  const cached = path.join(ORIG_DIR, catId, `${itemId}--${file.replace(/[^A-Za-z0-9._-]/g, '_')}`)
  if (fs.existsSync(cached)) return fs.readFileSync(cached)
  const buf = await download(url)
  fs.mkdirSync(path.dirname(cached), { recursive: true })
  fs.writeFileSync(cached, buf)
  return buf
}

// ---- main ----

const args = process.argv.slice(2)
const rematch = args.includes('--rematch')
const allFiles = fs.readdirSync(CAT_DIR).filter((f) => f.endsWith('.json')).sort()
const wanted = args.includes('--all') ? allFiles.map((f) => f.replace(/\.json$/, '')) : args.filter((a) => !a.startsWith('--'))
if (wanted.length === 0) {
  console.log('Usage: node scripts/enrich-images.mjs <catalogId...> | --all  [--rematch]')
  process.exit(1)
}

fs.mkdirSync(CACHE_DIR, { recursive: true })
const cache = readJson(CACHE_FILE, {})
const overrides = readJson(OVERRIDES_FILE, {})
const saveCache = () => fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 1))

const report = []
let applied = 0
let reviewed = 0

for (const catId of wanted) {
  const file = path.join(CAT_DIR, `${catId}.json`)
  if (!fs.existsSync(file)) {
    console.log(`skip ${catId}: no such catalog`)
    continue
  }
  const cat = readJson(file)
  const todo = cat.items.filter((i) => !/^https:\/\//.test(i.imageUrl || ''))
  if (todo.length === 0) {
    console.log(`${catId}: every item already has an external image`)
    continue
  }
  process.stdout.write(`${catId}: matching`)

  if (rematch || !cache[catId]) {
    cache[catId] = await matchCatalog(cat)
    saveCache()
  }
  const matches = { ...cache[catId] }
  for (const item of todo) {
    const ov = overrides[`${catId}:${item.id}`]
    if (ov !== undefined) matches[item.id] = await resolveOverride(ov)
  }

  const chosen = todo.filter((i) => ['high', 'override'].includes(matches[i.id]?.status))
  const files = [...new Set(chosen.map((i) => matches[i.id].file))]
  process.stdout.write(`, credits`)
  const info = await fileInfo(files)

  process.stdout.write(`, images`)
  for (const item of todo) {
    const m = matches[item.id] || { status: 'none' }
    const rel = `img/c/${catId}/${item.id}.webp`
    const dest = path.join(ROOT, 'public', rel)
    if (m.status === 'skip') {
      if (item.imageUrl?.startsWith('img/')) item.imageUrl = ''
      delete item.imageCredit
      delete item.imageSource
      continue
    }
    if (!['high', 'override'].includes(m.status)) {
      reviewed++
      report.push({ catId, item, m })
      continue
    }
    const fi = info.get(m.file)
    if (!fi) {
      reviewed++
      report.push({ catId, item, m: { ...m, status: 'none', note: `no file info for ${m.file}` } })
      continue
    }
    const stamp = `${m.file}`
    const prev = cache[`${catId}:${item.id}:written`]
    if (!fs.existsSync(dest) || !fs.existsSync(wideOf(dest)) || prev !== stamp) {
      try {
        await writeImage(await original(catId, item.id, m.file, fi.url), m.file, dest)
        cache[`${catId}:${item.id}:written`] = stamp
        process.stdout.write('+')
      } catch (e) {
        reviewed++
        report.push({ catId, item, m: { ...m, status: 'none', note: e.message } })
        continue
      }
    }
    item.imageUrl = rel
    item.imageCredit = fi.credit
    item.imageSource = fi.source
    applied++
  }
  saveCache()
  fs.writeFileSync(file, JSON.stringify(cat, null, 2) + '\n')
  console.log(' done')
}

// Review list: everything not applied, with the best guess and the override
// line to paste if the guess is right.
const lines = [
  '# Catalog images needing review',
  '',
  'Generated by `node scripts/enrich-images.mjs`. Items below did not get an image automatically.',
  'To accept a guess or choose another article, add a line to `scripts/image-overrides.json`',
  '(`{ "page": "Article title" }`, `{ "file": "Commons_file.jpg" }`, or `"skip"`) and rerun.',
  '',
]
let lastCat = null
for (const { catId, item, m } of report) {
  if (catId !== lastCat) lines.push('', `## ${catId}`, '')
  lastCat = catId
  const guess = m.page ? `guess: [${m.page}](https://en.wikipedia.org/wiki/${encodeURIComponent(m.page.replace(/ /g, '_'))}) (${m.desc || 'no description'})` : 'no free image found'
  lines.push(`- **${item.name}** \`${catId}:${item.id}\`: ${m.status === 'low' ? 'low confidence, ' : ''}${guess}${m.note ? ` (${m.note})` : ''}`)
}
fs.writeFileSync(REPORT_FILE, lines.join('\n') + '\n')
console.log(`\n${applied} item(s) have a self-hosted image, ${reviewed} need review (see scripts/image-report.md)`)
