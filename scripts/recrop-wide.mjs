// Redo the wide (1200x675) crop of every item that has a `wideFocus`, from its
// cached original. Usage: node scripts/recrop-wide.mjs [catalogId ...]
// With no ids it does every catalog.

import { catalogIds, readCatalog, recropWide } from './lib/images.mjs'

const ids = process.argv.slice(2)
let n = 0
for (const id of ids.length ? ids : catalogIds()) {
  for (const item of readCatalog(id).items) {
    if (typeof item.wideFocus !== 'number') continue
    await recropWide(id, item)
    n++
  }
}
console.log(`${n} wide crops redone`)
