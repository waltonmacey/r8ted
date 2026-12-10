// Turns a chosen Commons file into the two self-hosted images an item uses, and
// writes the result onto the catalog item. Shared by the batch script and the
// curation studio.
//
// Output: public/img/c/<catalogId>/<itemId>.webp (480x600 card) and
// <itemId>-wide.webp (1200x675, for full-width surfaces). Photos are cropped
// around the most interesting region (sharp's attention strategy); logos and
// icons are fitted whole on a plain ground, light or dark by contrast.
// Downloads are kept in scripts/.image-cache/originals (gitignored) so sizes
// can change later without fetching again.

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { download, fileCandidates, renditionUrl } from './wiki.mjs'

export const ROOT = process.cwd()
export const CAT_DIR = path.join(ROOT, 'src', 'catalogs')
const ORIG_DIR = path.join(ROOT, 'scripts', '.image-cache', 'originals')
const W = 480
const H = 600
const WW = 1200
const WH = 675

export const isLogo = (file) => /\.svg$/i.test(file) || /logo|wordmark|icon|emblem|symbol|badge|flag_of/i.test(file)

async function logoOnGround(buf, width, height) {
  const inner = await sharp(buf, { density: 300 })
    .resize(Math.round(width * 0.8), Math.round(height * 0.8), { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer()
  // A mostly dark logo (Uber, Kith) disappears on the dark ground, so it gets
  // a light one. Brightness is averaged over the visible pixels only.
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

export const relPath = (catId, itemId) => `img/c/${catId}/${itemId}.webp`
const wideOf = (p) => p.replace(/\.webp$/, '-wide.webp')

async function writeImage(buf, file, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const logo = isLogo(file)
  const card = logo ? await logoOnGround(buf, W, H) : sharp(buf).resize(W, H, { fit: 'cover', position: sharp.strategy.attention })
  await card.webp({ quality: 78 }).toFile(dest)
  const wide = logo ? await logoOnGround(buf, WW, WH) : sharp(buf).resize(WW, WH, { fit: 'cover', position: sharp.strategy.attention })
  await wide.webp({ quality: 64 }).toFile(wideOf(dest))
}

async function original(catId, itemId, file) {
  const cached = path.join(ORIG_DIR, catId, `${itemId}--${file.replace(/[^A-Za-z0-9._-]/g, '_')}`)
  if (fs.existsSync(cached)) return fs.readFileSync(cached)
  const buf = await download(await renditionUrl(file))
  fs.mkdirSync(path.dirname(cached), { recursive: true })
  fs.writeFileSync(cached, buf)
  return buf
}

// Make `file` the item's primary image. Skips the download and resize when
// the item already shows this file and both outputs exist. `info` (credit and
// source) is looked up when not supplied. Mutates and returns the item.
export async function applyImage(catId, item, file, info = null) {
  const rel = relPath(catId, item.id)
  const dest = path.join(ROOT, 'public', rel)
  const current = item.imageFile === file && item.imageUrl === rel && fs.existsSync(dest) && fs.existsSync(wideOf(dest))
  if (!current) await writeImage(await original(catId, item.id, file), file, dest)
  if (!info || !info.credit) info = (await fileCandidates([file])).get(file)
  if (!info) throw new Error(`no file info for ${file}`)
  item.imageFile = file
  item.imageUrl = rel
  item.imageCredit = info.credit
  item.imageSource = info.source
  delete item.noImage
  return item
}

// Remove the item's self-hosted image (files and fields). External https
// images are not touched unless `force`.
export function clearImage(catId, item, { force = false } = {}) {
  const url = item.imageUrl || ''
  if (url.startsWith('img/') || force) {
    const dest = path.join(ROOT, 'public', relPath(catId, item.id))
    for (const p of [dest, wideOf(dest)]) if (fs.existsSync(p)) fs.rmSync(p)
    item.imageUrl = ''
  }
  delete item.imageFile
  delete item.imageCredit
  delete item.imageSource
  return item
}

// ---- catalog files ----

// Field order for written catalogs, so diffs stay readable.
const ITEM_ORDER = ['id', 'name', 'wiki', 'search', 'imageFile', 'noImage', 'imageUrl', 'imageCredit', 'imageSource', 'meta']

export function readCatalog(catId) {
  return JSON.parse(fs.readFileSync(path.join(CAT_DIR, `${catId}.json`), 'utf8'))
}

export function writeCatalog(cat) {
  const items = cat.items.map((it) => {
    const out = {}
    for (const k of ITEM_ORDER) if (it[k] !== undefined && it[k] !== null && it[k] !== '' ) out[k] = it[k]
    for (const k of Object.keys(it)) if (!(k in out) && !ITEM_ORDER.includes(k)) out[k] = it[k]
    // imageUrl is always present (the validator requires the field), even empty.
    if (!('imageUrl' in out)) out.imageUrl = ''
    return out
  })
  // Catalog keys in a fixed order too, items last.
  const { id, name, subcategories, grade, items: _old, ...rest } = cat
  const out = { id, name, subcategories, ...(grade ? { grade } : {}), ...rest, items }
  fs.writeFileSync(path.join(CAT_DIR, `${cat.id}.json`), JSON.stringify(out, null, 2) + '\n')
}

export function catalogIds() {
  return fs
    .readdirSync(CAT_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort()
}
