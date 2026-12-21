// Turns a chosen Commons file into the two self-hosted images an item uses, and
// writes the result onto the catalog item. Shared by the batch script and the
// curation studio.
//
// Output: public/img/c/<catalogId>/<itemId>.webp (480x600 card) and
// <itemId>-wide.webp (1200x675, for full-width surfaces). Photos are cropped
// around the most interesting region (sharp's attention strategy); logos and
// icons are fitted whole on a plain ground, light or dark by contrast.
// The attention crop likes jerseys and ties more than faces, so an item can
// carry `wideFocus`, the height (0 top, 1 bottom) its wide crop centers on.
// After changing one, run: node scripts/recrop-wide.mjs <catalogId>
// Downloads are kept in scripts/.image-cache/originals (gitignored) so sizes
// can change later without fetching again.

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import crypto from 'node:crypto'
import { download, fileCandidates, renditionUrl, renditionFromThumb } from './wiki.mjs'

export const ROOT = process.cwd()
export const CAT_DIR = path.join(ROOT, 'src', 'catalogs')
const ORIG_DIR = path.join(ROOT, 'scripts', '.image-cache', 'originals')
const W = 480
const H = 600
const WW = 1200
const WH = 675

// Logos, badges and cutouts (transparent PNGs of a player) are fitted whole
// on a plain ground rather than cropped.
export const isLogo = (file) => /\.svg$/i.test(file) || /logo|wordmark|icon|emblem|symbol|badge|flag_of|cutout|\/render\//i.test(file)

// `ground`, a hex color such as a team's, replaces the automatic dark or
// light ground and leaves a little more room around the logo.
async function logoOnGround(buf, width, height, ground) {
  const scale = ground ? 0.72 : 0.8
  const inner = await sharp(buf, { density: 300 })
    .resize(Math.round(width * scale), Math.round(height * scale), { fit: 'inside', withoutEnlargement: false })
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
  return sharp({ create: { width, height, channels: 4, background: ground || (dark ? '#ecebe7' : '#1c1c1e') } }).composite([
    { input: inner, gravity: 'center' },
  ])
}

export const relPath = (catId, itemId) => `img/c/${catId}/${itemId}.webp`
const wideOf = (p) => p.replace(/\.webp$/, '-wide.webp')

async function cropWide(buf, focus) {
  if (typeof focus !== 'number') return sharp(buf).resize(WW, WH, { fit: 'cover', position: sharp.strategy.attention })
  const { data, info } = await sharp(buf).rotate().toBuffer({ resolveWithObject: true })
  const height = Math.round((info.width * WH) / WW)
  // Already wider than 16:9: the crop is sideways, so height has no say.
  if (height >= info.height) return sharp(data).resize(WW, WH, { fit: 'cover', position: sharp.strategy.attention })
  const top = Math.round(Math.min(info.height - height, Math.max(0, focus * info.height - height / 2)))
  return sharp(data).extract({ left: 0, top, width: info.width, height }).resize(WW, WH)
}

async function writeImage(buf, file, dest, logo = isLogo(file), ground) {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const card = logo ? await logoOnGround(buf, W, H, ground) : sharp(buf).resize(W, H, { fit: 'cover', position: sharp.strategy.attention })
  await card.webp({ quality: 78 }).toFile(dest)
  const wide = logo ? await logoOnGround(buf, WW, WH, ground) : sharp(buf).resize(WW, WH, { fit: 'cover', position: sharp.strategy.attention })
  await wide.webp({ quality: 64 }).toFile(wideOf(dest))
}

// Redo only the wide crop of an item, from its original.
export async function recropWide(catId, item) {
  const buf = await original(catId, item.id, item.imageFile)
  await (await cropWide(buf, item.wideFocus)).webp({ quality: 64 }).toFile(wideOf(path.join(ROOT, 'public', relPath(catId, item.id))))
}

const originalPath = (catId, itemId, file) => path.join(ORIG_DIR, catId, `${itemId}--${file.replace(/[^A-Za-z0-9._-]/g, '_')}`)

// `thumb`, the candidate's 320px thumbnail URL, lets the 800px rendition be
// fetched without first asking the API for its URL.
async function original(catId, itemId, file, thumb) {
  const cached = originalPath(catId, itemId, file)
  if (fs.existsSync(cached)) return fs.readFileSync(cached)
  if (file.startsWith('own:')) throw new Error(`the original of ${file} is no longer cached; paste the image again`)
  let buf = null
  // Other sources (TMDB, TheSportsDB, Cover Art Archive) record the image's
  // full URL as the file.
  if (/^https:\/\//.test(file)) buf = await download(file)
  const derived = renditionFromThumb(thumb)
  if (!buf && derived) buf = await download(derived).catch(() => null)
  if (!buf) buf = await download(await renditionUrl(file))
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
  if (!current) {
    await writeImage(await original(catId, item.id, file, info?.thumb), file, dest, isLogo(file), item.imageGround)
    // The focus belongs to the old picture. The same picture rebuilt keeps it.
    if (item.imageFile !== file) delete item.wideFocus
    else if (typeof item.wideFocus === 'number') await recropWide(catId, item)
  }
  if ((!info || !info.credit) && /^https:\/\//.test(file)) info = { credit: item.imageCredit, source: item.imageSource }
  if (!info || !info.credit) info = (await fileCandidates([file])).get(file)
  if (!info) throw new Error(`no file info for ${file}`)
  item.imageFile = file
  item.imageUrl = rel
  item.imageCredit = info.credit
  item.imageSource = info.source
  delete item.noImage
  return item
}

// Make an image the owner supplied (pasted URL or dropped file) the item's
// primary image. `buf` is the raw image; `credit` is required (the validator
// insists every self-hosted image has one); `source` is where it came from.
// imageFile becomes own:<hash>.<ext>, and the original is kept in the cache
// under that name so enrich-images can rebuild the outputs later.
export async function applyOwnImage(catId, item, { buf, credit, source, logo = false }) {
  if (!credit || !String(credit).trim()) throw Object.assign(new Error('a credit is required'), { status: 400 })
  const meta = await sharp(buf).metadata().catch(() => null)
  if (!meta?.format) throw Object.assign(new Error('that is not an image sharp can read'), { status: 400 })
  const file = `own:${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12)}${logo ? '-logo' : ''}.${meta.format}`
  const cached = originalPath(catId, item.id, file)
  fs.mkdirSync(path.dirname(cached), { recursive: true })
  fs.writeFileSync(cached, buf)
  const rel = relPath(catId, item.id)
  await writeImage(buf, file, path.join(ROOT, 'public', rel), logo)
  delete item.wideFocus
  item.imageFile = file
  item.imageUrl = rel
  item.imageCredit = String(credit).trim()
  if (source) item.imageSource = String(source).trim()
  else delete item.imageSource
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
  delete item.wideFocus
  delete item.imageCredit
  delete item.imageSource
  return item
}

// ---- catalog files ----

// Field order for written catalogs, so diffs stay readable.
const ITEM_ORDER = ['id', 'name', 'wiki', 'search', 'imageFile', 'wideFocus', 'noImage', 'imageUrl', 'imageCredit', 'imageSource', 'meta']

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
  const { id, name, tagline, subcategories, grade, items: _old, ...rest } = cat
  const out = { id, name, ...(tagline ? { tagline } : {}), subcategories, ...(grade ? { grade } : {}), ...rest, items }
  fs.writeFileSync(path.join(CAT_DIR, `${cat.id}.json`), JSON.stringify(out, null, 2) + '\n')
}

export function catalogIds() {
  return fs
    .readdirSync(CAT_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort()
}
