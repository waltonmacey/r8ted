// Wikipedia / Wikidata / Wikimedia Commons lookups shared by
// scripts/enrich-images.mjs (batch) and scripts/curate-plugin.mjs (the local
// curation studio).
//
// Only freely licensed files are ever offered: the pageimages API never
// returns fair-use files, and every other path here keeps only files hosted on
// Commons (imagerepository "shared"), which accepts free licenses only.
//
// Wikipedia rate limits anonymous scripts hard, so every request is paced and
// a 429 waits out its Retry-After.

const UA = { 'User-Agent': 'r8ted-catalog-images/0.3 (personal project; node fetch)' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const norm = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

// One request at a time across the whole process, at least GAP ms apart.
const GAP = 1300
let chain = Promise.resolve()
let last = 0
function paced(fn) {
  const run = chain.then(async () => {
    const wait = last + GAP - Date.now()
    if (wait > 0) await sleep(wait)
    try {
      return await fn()
    } finally {
      last = Date.now()
    }
  })
  chain = run.catch(() => {})
  return run
}

async function getJson(host, params) {
  const u = new URL(`https://${host}/w/api.php`)
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) u.searchParams.set(k, v)
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = await paced(() => fetch(u, { headers: UA }))
    if (r.status === 429) {
      const wait = Number(r.headers.get('retry-after') || 15)
      process.stdout.write(` (rate limited, waiting ${wait}s)`)
      await sleep(wait * 1000 + 500)
      continue
    }
    if (!r.ok) throw new Error(`${host} ${r.status}`)
    return r.json()
  }
  throw new Error(`${host} kept rate limiting`)
}

const wp = (params) => getJson('en.wikipedia.org', params)
const commons = (params) => getJson('commons.wikimedia.org', params)
const wikidata = (params) => getJson('www.wikidata.org', params)

// ---- subcategory hints ----

// Per subcategory: a word added to searches, and the pattern an article's
// short description has to fit before an automatic match is trusted.
export const HINTS = {
  movies: ['film', /film|movie/],
  'tv-anime': ['television series', /series|sitcom|anime|television|show|manga|miniseries/],
  'books-comics': ['novel', /novel|book|series|comic|manga/],
  characters: ['character', /character|superhero|fictional|villain|protagonist|mascot|anime|manga/],
  'music-audio': ['musician', /album|band|rapper|singer|musician|group|podcast|song|duo|artist|record|hip hop|rock/],
  'gaming-nostalgia': ['video game', /game|console|toy|handheld|arcade|nintendo|sega|sony/],
  'internet-apps': ['app', /app|service|platform|website|software|company|meme|channel|network|search engine|social|youtuber|youtube|online|internet|messaging/],
  'hobbies-activities': ['game', /game|sport|activity|board|card|pastime|recreation|hiking|fishing|climbing|camping|cycling|skiing|swimming|running|surfing/],
  'food-drink': ['food', /dish|food|drink|soda|soft drink|candy|confection|beverage|pizza|cuisine|bread|breakfast|chocolate|brand|cereal|pastry|cola|snack|egg|pancake|sandwich|bar|gum|beer/],
  restaurants: ['restaurant', /restaurant|chain|company|steakhouse|barbecue|fast food|pizzeria|diner|eatery/],
  'athletes-legends': ['player', /player|boxer|coach|quarterback|athlete|basketball|football|baseball|running back|sports|manager/],
  'teams-dynasties': ['team', /team|season|club|dynasty|franchise/],
  'cities-travel': ['city', /city|town|country|neighborhood|neighbourhood|capital|state|municipality|community|district|metropolis|area|county/],
  'outdoors-parks': ['park', /park|beach|trail|canyon|mountain|national|lake|falls|waterfall|wonder|island|reef|river|cave|volcano|forest|range|coast|desert|glacier|aurora|geyser/],
  'gear-tech': ['brand', /phone|smartphone|car|automobile|vehicle|console|headphones|tool|appliance|brand|company|model|handheld|knife|pan|cookware|manufacturer|device|computer|tablet/],
  'style-brands': ['brand', /brand|company|shoe|sneaker|clothing|fashion|watch|eyewear|sunglasses|retailer|apparel|footwear|label|manufacturer|designer|luxury/],
}

// For apps, brands and restaurant chains the lead image is often an office
// building or a screenshot, so the official logo is preferred.
export const LOGO_FIRST = new Set(['internet-apps', 'style-brands', 'restaurants'])

export function hintsFor(catalog) {
  const sub = catalog.subcategories?.[0]
  const [hint, expect] = HINTS[sub] || ['', /./]
  return { hint, expect, logoFirst: LOGO_FIRST.has(sub) }
}

// ---- articles ----

const PAGE_PROPS = {
  prop: 'pageimages|description|pageprops',
  ppprop: 'disambiguation|wikibase_item',
  piprop: 'thumbnail|name',
  pithumbsize: '400',
  redirects: '1',
}

const isArticle = (p) => p && !p.missing && p.pageprops?.disambiguation === undefined

function article(p) {
  return {
    title: p.title,
    desc: p.description || '',
    qid: p.pageprops?.wikibase_item || null,
    lead: p.pageimage ? p.pageimage.replace(/ /g, '_') : null,
    thumb: p.thumbnail?.source || null,
  }
}

export function titleScore(title, name) {
  const t = norm(title.replace(/\s*\(.*\)$/, ''))
  const n = norm(name.replace(/\s*\(.*\)$/, ''))
  if (t === n) return 3
  if (t.startsWith(n) || n.startsWith(t)) return 2
  if (t.includes(n) || n.includes(t)) return 1
  return 0
}

// Exact title lookup for many titles at once, following redirects.
// Returns title -> article (or null when missing or a disambiguation page).
export async function lookupArticles(titles) {
  const out = new Map()
  for (let i = 0; i < titles.length; i += 40) {
    const chunk = titles.slice(i, i + 40)
    const j = await wp({ action: 'query', titles: chunk.join('|'), ...PAGE_PROPS })
    const hop = new Map()
    for (const k of ['normalized', 'redirects']) for (const r of j.query?.[k] || []) hop.set(r.from, r.to)
    const pages = new Map((j.query?.pages || []).map((p) => [p.title, p]))
    for (const t0 of chunk) {
      let t = t0
      for (let guard = 0; hop.has(t) && guard < 5; guard++) t = hop.get(t)
      const p = pages.get(t)
      out.set(t0, isArticle(p) ? article(p) : null)
    }
  }
  return out
}

// Articles matching a free-text phrase, best first.
export async function searchArticles(phrase, limit = 8) {
  const j = await wp({ action: 'query', generator: 'search', gsrsearch: phrase, gsrlimit: String(limit), ...PAGE_PROPS })
  return (j.query?.pages || [])
    .filter(isArticle)
    .sort((a, b) => a.index - b.index)
    .map(article)
}

// Wikidata ids -> { image, logo, ... } file names, where present.
const WD_PROPS = { P18: 'image', P154: 'logo', P2716: 'collage', P41: 'flag' }
export async function wikidataFiles(qids) {
  const out = new Map()
  for (let i = 0; i < qids.length; i += 45) {
    const j = await wikidata({ action: 'wbgetentities', ids: qids.slice(i, i + 45).join('|'), props: 'claims' })
    for (const [qid, ent] of Object.entries(j?.entities || {})) {
      const files = {}
      for (const [prop, label] of Object.entries(WD_PROPS)) {
        const claims = ent.claims?.[prop] || []
        const claim = claims.find((c) => c.rank === 'preferred') || claims[0]
        const v = claim?.mainsnak?.datavalue?.value
        if (typeof v === 'string') files[label] = v.replace(/ /g, '_')
      }
      out.set(qid, files)
    }
  }
  return out
}

// ---- automatic matching (batch script) ----

// Best guess for every item in a catalog: { [itemId]: { status, wiki, file, desc } }
// where status is 'high' (trusted), 'low' (a guess to review) or 'none'.
// Items that already carry `wiki` resolve to that article; items carrying
// `search` use their phrase instead of the name plus hint.
export async function matchCatalog(cat, { onProgress = () => {} } = {}) {
  const { hint, expect, logoFirst } = hintsFor(cat)
  const usable = (a) => a && (a.lead || (logoFirst && a.qid))
  const pinned = cat.items.filter((i) => i.wiki).map((i) => i.wiki)
  const direct = await lookupArticles([...new Set([...cat.items.filter((i) => !i.wiki && !i.search).map((i) => i.name), ...pinned])])
  const results = {}
  for (const item of cat.items) {
    if (item.wiki) {
      const a = direct.get(item.wiki)
      results[item.id] = usable(a) ? { status: 'high', ...pick(a) } : { status: 'none', note: `article "${item.wiki}" has no free image` }
      continue
    }
    const a = item.search ? null : direct.get(item.name)
    if (usable(a) && expect.test(a.desc)) {
      results[item.id] = { status: 'high', ...pick(a) }
      continue
    }
    onProgress()
    const found = (await searchArticles(item.search || `${item.name} ${hint}`.trim(), 6)).filter(usable)
    const ranked = found
      .map((x, index) => ({ x, index, s: titleScore(x.title, item.name), fits: expect.test(x.desc) }))
      .sort((p, q) => q.s + (q.fits ? 1 : 0) - (p.s + (p.fits ? 1 : 0)) || p.index - q.index)
    const best = ranked[0]
    if (!best) {
      results[item.id] = { status: 'none' }
      continue
    }
    // An exact title from a hinted search, or anything found by the item's own
    // search phrase, is trusted; the rest is a guess for review.
    const confident = (best.s >= 2 && best.fits) || best.s === 3 || (item.search && best.index === 0)
    results[item.id] = { status: confident ? 'high' : 'low', ...pick(best.x) }
  }
  if (logoFirst) {
    const qids = [...new Set(Object.values(results).map((r) => r.qid).filter(Boolean))]
    const wd = await wikidataFiles(qids)
    for (const r of Object.values(results)) {
      const logo = r.qid && wd.get(r.qid)?.logo
      if (logo) r.file = logo
      else if (!r.file && r.status !== 'none') {
        r.status = 'none'
        r.note = 'article has neither a free image nor a logo'
      }
    }
  }
  return results
}

function pick(a) {
  return { wiki: a.title, file: a.lead, qid: a.qid, desc: a.desc }
}

// ---- candidates (curation studio) ----

// Free files used in an article, plus its Wikidata image and logo, each with
// a 320px thumbnail and credit. Lead image first, then Wikidata, then the rest.
export async function articleCandidates(title, max = 12) {
  const a = (await lookupArticles([title])).get(title)
  if (!a) return { article: null, candidates: [] }
  const wd = a.qid ? (await wikidataFiles([a.qid])).get(a.qid) || {} : {}
  const j = await wp({
    action: 'query',
    generator: 'images',
    titles: a.title,
    gimlimit: '50',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size',
    iiurlwidth: '320',
  })
  const inArticle = (j.query?.pages || [])
    .filter((p) => p.imagerepository === 'shared' && p.imageinfo?.[0])
    .filter((p) => !/\.svg$/i.test(p.title) || /logo|wordmark|emblem|flag/i.test(p.title))
    .filter((p) => !/(commons-logo|wiki|wiktionary|wikiquote|wikisource|question_book|ambox|edit-clear|padlock|symbol_|crystal_clear|nuvola|portal|red_pog|blue_pog|loudspeaker|disambig|increase|decrease|steady)/i.test(p.title))
    .filter((p) => (p.imageinfo[0].width || 999) >= 200)
  const byFile = new Map(inArticle.map((p) => [p.title.replace(/^File:/, '').replace(/ /g, '_'), toCandidate(p, 'article')]))

  const order = []
  const add = (file, from) => {
    if (file && !order.some((o) => o.file === file)) order.push({ file, from })
  }
  add(a.lead, 'lead image')
  add(wd.logo, 'logo')
  add(wd.image, 'wikidata image')
  add(wd.flag, 'flag')
  add(wd.collage, 'collage')
  for (const f of byFile.keys()) add(f, 'in article')

  // Files not used in the article body (Wikidata picks often are not) need
  // their own info lookup.
  const missing = order.filter((o) => !byFile.has(o.file)).map((o) => o.file)
  if (missing.length) for (const [f, c] of await fileCandidates(missing)) byFile.set(f, c)

  const candidates = order
    .filter((o) => byFile.has(o.file))
    .slice(0, max)
    .map((o) => ({ ...byFile.get(o.file), from: o.from }))
  return { article: a, candidates }
}

// Free files on Commons matching a phrase.
export async function commonsSearch(phrase, limit = 12) {
  const j = await commons({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${phrase} filetype:bitmap|drawing`,
    gsrlimit: String(limit),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size',
    iiurlwidth: '320',
  })
  return (j.query?.pages || [])
    .filter((p) => p.imageinfo?.[0])
    .sort((a, b) => a.index - b.index)
    .map((p) => toCandidate(p, 'commons search'))
}

// File names -> candidate objects (thumb, credit, source, full-size url).
export async function fileCandidates(files) {
  const out = new Map()
  for (let i = 0; i < files.length; i += 40) {
    const chunk = files.slice(i, i + 40)
    const j = await wp({
      action: 'query',
      titles: chunk.map((f) => `File:${f}`).join('|'),
      prop: 'imageinfo',
      iiprop: 'url|extmetadata|size',
      iiurlwidth: '320',
    })
    const back = new Map((j.query?.normalized || []).map((r) => [r.to, r.from]))
    for (const p of j.query?.pages || []) {
      if (!p.imageinfo?.[0]) continue
      const original = (back.get(p.title) || p.title).replace(/^File:/, '').replace(/ /g, '_')
      out.set(original, toCandidate(p, ''))
    }
  }
  return out
}

const stripHtml = (s) => (s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

function toCandidate(p, from) {
  const ii = p.imageinfo[0]
  const md = ii.extmetadata || {}
  const artist = stripHtml(md.Artist?.value) || 'Unknown author'
  const license = stripHtml(md.LicenseShortName?.value) || 'see source'
  return {
    file: p.title.replace(/^File:/, '').replace(/ /g, '_'),
    thumb: ii.thumburl || ii.url,
    url: ii.url,
    credit: `${artist.slice(0, 120)} / ${license} / via Wikimedia Commons`,
    source: ii.descriptionurl,
    from,
  }
}

// Full-size-ish rendition (800px wide) of a file, for downloading.
export async function renditionUrl(file) {
  const j = await wp({ action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '800' })
  const ii = j.query?.pages?.[0]?.imageinfo?.[0]
  if (!ii) throw new Error(`no such file: ${file}`)
  return ii.thumburl || ii.url
}

export async function download(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(300)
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
