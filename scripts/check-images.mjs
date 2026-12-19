// Image health check (December 2026). Looks at every catalog item's picture
// and writes public/image-report.json, which the admin images page
// (#/admin/images) reads to show what needs attention. It only reports: it
// never changes a catalog and never stops a ship (ship.sh ignores its exit).
//
// Problems found, per item:
//   missing   no picture at all
//   external  loads from another site (node scripts/self-host-remote.mjs fixes it)
//   broken    points at a self-hosted file that isn't there
//   small     the original is well under the 480x600 card (stretched more than 25%)
//   duplicate looks the same as another item's picture in the same catalog
//   dark / bright   much darker or brighter than a typical picture (logos,
//             which sit on a plain ground on purpose, are skipped)
// Size needs the original in scripts/.image-cache/originals; without
// it that check is skipped for that item.
//
// Usage: node scripts/check-images.mjs

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { catalogIds, isLogo, readCatalog, ROOT } from './lib/images.mjs'

const ORIG_DIR = path.join(ROOT, 'scripts', '.image-cache', 'originals')
const OUT = path.join(ROOT, 'public', 'image-report.json')

const originalPath = (catId, itemId, file) => path.join(ORIG_DIR, catId, `${itemId}--${file.replace(/[^A-Za-z0-9._-]/g, '_')}`)

// 64-bit difference hash of the card, for spotting the same picture twice.
async function dhash(file) {
  const px = await sharp(file).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer()
  let bits = ''
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0'
  return bits
}
const distance = (a, b) => [...a].filter((c, i) => c !== b[i]).length

// Mean colour of the card, [r, g, b] 0 to 255.
async function meanColor(file) {
  const { channels } = await sharp(file).stats()
  return channels.slice(0, 3).map((c) => c.mean)
}
const brightnessOf = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
// Same shape is not enough (the Italian and Peruvian flags match in grey):
// the colours must match too.
const sameColor = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) < 18

// Runs fn over items, a few at a time.
async function pool(items, n, fn) {
  let next = 0
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) await fn(items[next++])
  }))
}

const report = { generatedAt: new Date().toISOString(), items: {} }
const counts = {}
const flag = (catId, itemId, problem, detail) => {
  const key = `${catId}:${itemId}`
  ;(report.items[key] ||= []).push(detail ? { problem, detail } : { problem })
  counts[problem] = (counts[problem] || 0) + 1
}

for (const catId of catalogIds()) {
  const cat = readCatalog(catId)
  const checks = []
  for (const item of cat.items) {
    const url = item.imageUrl || ''
    if (!url) {
      if (!item.noImage) flag(catId, item.id, 'missing')
      continue
    }
    if (!url.startsWith('img/')) {
      flag(catId, item.id, 'external', new URL(url).host)
      continue
    }
    const card = path.join(ROOT, 'public', url)
    if (!fs.existsSync(card)) {
      flag(catId, item.id, 'broken')
      continue
    }
    checks.push({ item, card })
  }
  const hashes = new Map()
  await pool(checks, 8, async ({ item, card }) => {
    try {
      const color = await meanColor(card)
      hashes.set(item.id, { h: await dhash(card), color })
      const logo = item.imageFile ? isLogo(item.imageFile) || /-logo\./.test(item.imageFile) : false
      if (!logo) {
        const lum = brightnessOf(color)
        if (lum < 35) flag(catId, item.id, 'dark', Math.round(lum))
        else if (lum > 200) flag(catId, item.id, 'bright', Math.round(lum))
      }
      const orig = item.imageFile && originalPath(catId, item.id, item.imageFile)
      if (orig && fs.existsSync(orig)) {
        const meta = await sharp(orig).metadata()
        const stretch = Math.max(480 / meta.width, 600 / meta.height)
        if (stretch > 1.25) flag(catId, item.id, 'small', `${meta.width}x${meta.height}`)
      }
    } catch (err) {
      flag(catId, item.id, 'broken', err.message)
    }
  })
  // Same picture twice in one catalog, in catalog order so the second is flagged.
  const seen = []
  for (const { item } of checks) {
    const mine = hashes.get(item.id)
    if (!mine) continue
    const twin = seen.find((o) => distance(o.h, mine.h) <= 4 && sameColor(o.color, mine.color))
    if (twin) flag(catId, item.id, 'duplicate', twin.name)
    seen.push({ ...mine, name: item.name })
  }
}

fs.writeFileSync(OUT, JSON.stringify(report) + '\n')
const total = Object.keys(report.items).length
console.log(`Image check: ${total} item(s) need attention`, counts)

// A letterbox ("bars") check was tried in December 2026 and dropped: posters
// with dark skies and products on plain grounds looked the same to it.
