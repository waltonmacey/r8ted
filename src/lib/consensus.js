// Crowd consensus and comparisons for one catalog (subcategory page, December
// 2026). Everything is computed in the browser from the lists already loaded:
// fine while the site is small; step 4 can precompute it once lists number in
// the thousands.
//
// Items are matched across lists by catalogItemRef (`${catalogId}:${itemId}`),
// so renamed or hand-added entries without a ref simply don't take part.

import { composite, rankedEntries } from './entries'
import { firebaseEnabled as FIREBASE } from './firebase'

const keyOf = (e) => e.catalogItemRef || null

// key -> { rank, entry, score } for one list's ranked entries.
export function ranks(list) {
  const out = new Map()
  if (!list) return out
  rankedEntries(list.entries).forEach((e, i) => {
    const k = keyOf(e)
    if (k && !out.has(k)) out.set(k, { rank: i + 1, entry: e, score: composite(e.scores) })
  })
  return out
}

export function topEntry(list) {
  return list ? rankedEntries(list.entries)[0] || null : null
}

// The crowd's ranking: each item's average composite across the lists that
// scored it, highest first. Ties go to the item more lists agree on.
export function crowdRanking(lists) {
  const acc = new Map()
  for (const l of lists) {
    for (const [k, { entry, score }] of ranks(l)) {
      const a = acc.get(k) || { key: k, entry, total: 0, n: 0 }
      a.total += score
      a.n += 1
      acc.set(k, a)
    }
  }
  return [...acc.values()]
    .map((a) => ({ key: a.key, entry: a.entry, avg: a.total / a.n, n: a.n }))
    .sort((x, y) => y.avg - x.avg || y.n - x.n)
    .map((a, i) => ({ ...a, rank: i + 1 }))
}

// How often each item is someone's #1: [{ key, entry, count }], most first.
export function topPicks(lists) {
  const acc = new Map()
  for (const l of lists) {
    const top = topEntry(l)
    const k = top && keyOf(top)
    if (!k) continue
    const a = acc.get(k) || { key: k, entry: top, count: 0 }
    a.count += 1
    acc.set(k, a)
  }
  return [...acc.values()].sort((a, b) => b.count - a.count)
}

// How many of A's top n are also in B's top n.
export function topOverlap(aKeys, bKeys, n = 5) {
  const b = new Set(bKeys.slice(0, n))
  return aKeys.slice(0, n).filter((k) => b.has(k)).length
}

export function keysOf(list) {
  return [...ranks(list).keys()]
}

// ---------------------------------------------------------------- R8ted's ranking
// December 2026 (owner's decision): there is no separate official list any
// more. R8ted's ranking of a catalog is everyone's lists averaged, shown once
// at least MIN_LISTS lists count. A list counts when it is public and belongs
// to a signed-in account (guest lists live in one browser), one per person
// (their newest). Without Firebase there are no accounts, so every list counts.
export const MIN_LISTS = 3

export function countedLists(lists, catalogId, { firebaseEnabled = FIREBASE } = {}) {
  const pool = lists.filter(
    (l) =>
      l.catalogId === catalogId &&
      rankedEntries(l.entries).length > 0 &&
      (!firebaseEnabled || (l.visibility !== 'private' && l.ownerId && l.ownerId !== 'guest'))
  )
  if (!firebaseEnabled) return pool
  const newest = new Map()
  for (const l of pool) {
    const prev = newest.get(l.ownerId)
    if (!prev || (l.updatedAt || '') > (prev.updatedAt || '')) newest.set(l.ownerId, l)
  }
  return [...newest.values()]
}

// { lists, ranking } where ranking is crowdRanking order, except that items
// most lists ranked come before ones only a few did, so a single high score
// on one list can't top R8ted's ranking. ranking is null below MIN_LISTS.
export function r8tedRanking(lists, catalogId, opts) {
  const counted = countedLists(lists, catalogId, opts)
  if (counted.length < MIN_LISTS) return { lists: counted, ranking: null }
  const half = Math.ceil(counted.length / 2)
  const ranking = crowdRanking(counted)
    .sort((x, y) => Number(y.n >= half) - Number(x.n >= half) || y.avg - x.avg || y.n - x.n)
    .map((a, i) => ({ ...a, rank: i + 1 }))
  return { lists: counted, ranking }
}
