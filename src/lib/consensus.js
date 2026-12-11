// Crowd consensus and comparisons for one catalog (subcategory page, December
// 2026). Everything is computed in the browser from the lists already loaded:
// fine while the site is small; step 4 can precompute it once lists number in
// the thousands.
//
// Items are matched across lists by catalogItemRef (`${catalogId}:${itemId}`),
// so renamed or hand-added entries without a ref simply don't take part.

import { composite, rankedEntries } from './entries'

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
