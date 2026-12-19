// Self-hosts every catalog image that still loads from another site (December
// 2026): a remote image can vanish or change, and only self-hosted ones get the
// card and wide crops. Each gets a credit, as the validator requires.
//
// TMDB posters are fetched at full size from image.tmdb.org, and their credit
// and page come from a TMDB search when one matches the same poster (needs
// TMDB_TOKEN or TMDB_KEY in .env.local). Other sites are credited by name.
//
// Usage: node scripts/self-host-remote.mjs [catalogId ...]

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { applyImage, catalogIds, readCatalog, writeCatalog, ROOT } from './lib/images.mjs'
import { tmdbSearch } from './lib/sources.mjs'

function readEnv() {
  const env = {}
  const file = path.join(ROOT, '.env.local')
  if (!fs.existsSync(file)) return env
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

const SITES = {
  'static0.colliderimages.com': 'Collider',
  'assets-prd.ignimgs.com': 'IGN',
  'assets1.ignimgs.com': 'IGN',
  'm.media-amazon.com': 'Amazon',
  'covers.openlibrary.org': 'Open Library',
  'i5.walmartimages.com': 'Walmart',
  'tse3.mm.bing.net': 'Bing image search',
}

const env = readEnv()
const only = process.argv.slice(2)
const report = []
let done = 0

for (const catId of only.length ? only : catalogIds()) {
  const cat = readCatalog(catId)
  let changed = false
  for (const item of cat.items) {
    const url = item.imageUrl || ''
    if (!/^https?:\/\//.test(url)) continue
    const host = new URL(url).host
    let file = url
    let info = null
    if (host === 'media.themoviedb.org' || host === 'image.tmdb.org') {
      const posterPath = url.slice(url.lastIndexOf('/'))
      file = `https://image.tmdb.org/t/p/original${posterPath}`
      if (item.imageCredit) info = { credit: item.imageCredit, source: item.imageSource || 'https://www.themoviedb.org' }
      else {
        const year = item.meta?.year ? ` ${item.meta.year}` : ''
        const hits = await tmdbSearch(`${item.name}${year}`, env).catch(() => [])
        const same = hits.find((h) => h.file.endsWith(posterPath))
        const poster = same || hits.find((h) => h.from.startsWith('poster'))
        info = same
          ? { credit: same.credit, source: same.source }
          : { credit: `${item.name} poster / via TMDB`, source: poster?.source || 'https://www.themoviedb.org' }
      }
    } else {
      info = { credit: `${item.name} / via ${SITES[host] || host}`, source: url }
    }
    try {
      await applyImage(catId, item, file, info)
      const out = path.join(ROOT, 'public', item.imageUrl)
      const orig = await sharp(path.join(ROOT, 'scripts', '.image-cache', 'originals', catId, fs.readdirSync(path.join(ROOT, 'scripts', '.image-cache', 'originals', catId)).find((f) => f.startsWith(`${item.id}--`)))).metadata()
      const small = orig.width < 480 || orig.height < 600
      report.push(`${catId} / ${item.name}: ${orig.width}x${orig.height}${small ? ' (smaller than the 480x600 card: upscaled, replace later)' : ''}${SITES[host] === 'Bing image search' ? ' (search thumbnail: replace later)' : ''}`)
      if (!fs.existsSync(out)) throw new Error('output missing')
      done++
      changed = true
    } catch (err) {
      report.push(`${catId} / ${item.name}: FAILED (${err.message}), left as is`)
    }
  }
  if (changed) writeCatalog(cat)
}

console.log(report.join('\n'))
console.log(`\n${done} image(s) self-hosted`)
