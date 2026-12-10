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

const modules = import.meta.glob('../catalogs/*.json', { eager: true })

const catalogs = Object.values(modules)
  .map((m) => m.default || m)
  .filter((c) => c && c.id && Array.isArray(c.items))

export function allCatalogs() {
  return catalogs
}

export function catalogsForSubcategory(subId) {
  return catalogs.filter((c) => !c.subcategories || c.subcategories.includes(subId))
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

// Lists created before item ids existed stored `${catalogId}:${itemName}`.
// Rewrite those to the id form when the catalog still has an item by that
// name. Returns the same object when nothing changed, so callers can cheaply
// tell whether an upgrade happened. Unknown refs are left as they are.
export function upgradeRefs(list) {
  const catalog = list?.catalogId ? getCatalog(list.catalogId) : null
  if (!catalog || !Array.isArray(list.entries)) return list
  const prefix = `${catalog.id}:`
  const byName = new Map(catalog.items.map((i) => [i.name, i]))
  const ids = new Set(catalog.items.map((i) => i.id))
  let changed = false
  const entries = list.entries.map((e) => {
    const ref = e.catalogItemRef
    if (typeof ref !== 'string' || !ref.startsWith(prefix)) return e
    const tail = ref.slice(prefix.length)
    if (ids.has(tail)) return e
    const item = byName.get(tail)
    if (!item) return e
    changed = true
    return { ...e, catalogItemRef: itemRef(catalog, item) }
  })
  return changed ? { ...list, entries } : list
}
