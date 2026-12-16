// Catalogs are static JSON files discovered at build time.
// Drop a new file in src/catalogs/ and it appears in the creation flow. No code changes.
//
// Catalog JSON format:
// {
//   "id": "point-guards",
//   "name": "NBA Point Guards",
//   "subcategories": ["sports", "goat"],   // taxonomy sub ids this catalog is offered under
//   "items": [
//     { "id": "allen-iverson", "name": "Allen Iverson", "imageUrl": "",
//       "meta": { "years": "1996-2010", "team": "76ers" } }
//   ]
// }
// meta fields are optional and can feed keyStat suggestions.
// Item `id` is permanent: lists reference items as `${catalogId}:${itemId}`,
// so an item can be renamed without breaking anything. Never change an id.

//
// The catalogs download separately from the app. Everything below reads them
// synchronously, so something must await loadCatalogs() first: storage.js does
// before it returns lists, and the routes in main.jsx that use catalogs do
// before their page renders.

let catalogs = []
let loading = null

export function loadCatalogs() {
  if (!loading) {
    loading = import('./catalogData').then(
      (m) => {
        catalogs = m.default
      },
      (err) => {
        loading = null // let the next caller try again
        throw err
      },
    )
  }
  return loading
}

export function allCatalogs() {
  return catalogs
}

// ---- inclusion (Step 2b) ----
//
// A catalog is offered on the site only if it passes two checks:
//  1. Images: at least MIN_IMAGE_SHARE of its items have one. A share, not a
//     count, so short catalogs like the seven Harry Potter books can pass.
//  2. Grade: the owner's subjective A to F grade (catalog.grade) is C or
//     better. An ungraded catalog passes for now, so nothing disappears before
//     it has been looked at; flip UNGRADED_PASSES once everything is graded.
// Excluded catalogs drop out of the New List flow only. Lists already built
// from one keep working, since getCatalog still finds it.
export const MIN_IMAGE_SHARE = 0.75
export const GRADES = ['A', 'B', 'C', 'D', 'F']
export const PASSING_GRADES = new Set(['A', 'B', 'C'])
export const UNGRADED_PASSES = true

export function catalogStatus(c, grade = c.grade) {
  const total = c.items.length
  const withImages = c.items.filter((i) => i.imageUrl).length
  const needed = Math.ceil(total * MIN_IMAGE_SHARE)
  const imagesOk = total > 0 && withImages >= needed
  const gradeOk = grade ? PASSING_GRADES.has(grade) : UNGRADED_PASSES
  const reasons = []
  if (!imagesOk) reasons.push(`${withImages} of ${needed} images needed`)
  if (!gradeOk) reasons.push(grade ? `grade ${grade} is below C` : 'not graded yet')
  return { total, withImages, needed, imagesOk, grade: grade || null, gradeOk, included: imagesOk && gradeOk, reasons }
}

export function catalogsForSubcategory(subId) {
  return catalogs.filter(
    (c) => (!c.subcategories || c.subcategories.includes(subId)) && catalogStatus(c).included,
  )
}

export function getCatalog(id) {
  return catalogs.find((c) => c.id === id) || null
}

// Suggest a keyStat string from catalog item metadata, if any.
export function suggestKeyStat(item) {
  if (!item?.meta) return ''
  const parts = Object.values(item.meta).filter(Boolean)
  return parts.join(' | ')
}

// The reference a list entry stores to point back at its catalog item.
export function itemRef(catalog, item) {
  return `${catalog.id}:${item.id}`
}

// Brings a stored list up to date with its catalog, on read:
//  - Lists created before item ids existed stored `${catalogId}:${itemName}`;
//    those refs are rewritten to the id form.
//  - An entry with no image picks up its catalog item's image and credit, so
//    lists made before the image pipeline (Step 2) get pictures without being
//    recreated. Entries whose image was changed by hand (imageEdited) are left
//    alone.
// Returns the same object when nothing changed. Unknown refs are left as is.
export function upgradeRefs(list) {
  const catalog = list?.catalogId ? getCatalog(list.catalogId) : null
  if (!catalog || !Array.isArray(list.entries)) return list
  const prefix = `${catalog.id}:`
  const byName = new Map(catalog.items.map((i) => [i.name, i]))
  const byId = new Map(catalog.items.map((i) => [i.id, i]))
  let changed = false
  const entries = list.entries.map((e) => {
    const ref = e.catalogItemRef
    if (typeof ref !== 'string' || !ref.startsWith(prefix)) return e
    const tail = ref.slice(prefix.length)
    const item = byId.get(tail) || byName.get(tail)
    if (!item) return e
    let next = e
    if (!byId.has(tail)) next = { ...next, catalogItemRef: itemRef(catalog, item) }
    if (!next.imageUrl && !next.imageEdited && item.imageUrl) next = { ...next, ...imageFields(item) }
    if (next !== e) changed = true
    return next
  })
  return changed ? { ...list, entries } : list
}

// The image fields an entry copies from its catalog item.
export function imageFields(item) {
  const out = { imageUrl: item.imageUrl || '' }
  if (item.imageCredit) out.imageCredit = item.imageCredit
  if (item.imageSource) out.imageSource = item.imageSource
  return out
}
