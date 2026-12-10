// Admin: every catalog image in one place, for reviewing what
// scripts/enrich-images.mjs produced. Edit mode only; reached from the nav
// link that appears when unlocked, or #/admin/images.
//
// Grouped by catalog, three catalogs per row, each item's image two wide with
// its name under it (initials placeholder when it has none). Hovering shows
// the credit; clicking copies the "catalogId:itemId" key to use in
// scripts/image-overrides.json to fix it.
// Each catalog also names the lists built from it, since those are where a
// wrong image would actually show.

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { allCatalogs } from '../lib/catalogLoader'
import { getStorage } from '../lib/storage'
import { entryImage, onImageError } from '../lib/entries'
import { useEditMode } from '../lib/EditMode'

const FILTERS = [
  ['all', 'All'],
  ['missing', 'Missing'],
  ['local', 'Self-hosted'],
  ['external', 'External link'],
]

function kind(item) {
  const url = item.imageUrl || ''
  if (!url) return 'missing'
  return url.startsWith('img/') ? 'local' : 'external'
}

export default function AdminImages() {
  const { canEdit } = useEditMode()
  const [lists, setLists] = useState([])
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(null)

  useEffect(() => {
    getStorage().getLists().then(setLists)
  }, [])

  const catalogs = useMemo(() => allCatalogs().slice().sort((a, b) => a.name.localeCompare(b.name)), [])
  const listsByCatalog = useMemo(() => {
    const m = new Map()
    for (const l of lists) if (l.catalogId) m.set(l.catalogId, [...(m.get(l.catalogId) || []), l])
    return m
  }, [lists])

  const totals = useMemo(() => {
    const t = { all: 0, missing: 0, local: 0, external: 0 }
    for (const c of catalogs) for (const i of c.items) {
      t.all++
      t[kind(i)]++
    }
    return t
  }, [catalogs])

  if (!canEdit)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Edit mode required.</h1>
        <p className="mt-2 font-body text-on-surface-variant">Unlock edit mode from the nav to review images.</p>
      </div>
    )

  const q = query.trim().toLowerCase()
  const groups = catalogs
    .map((c) => ({
      catalog: c,
      items: c.items.filter(
        (i) =>
          (filter === 'all' || kind(i) === filter) &&
          (!q || i.name.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)),
      ),
    }))
    .filter((g) => g.items.length > 0)

  async function copyKey(key) {
    try {
      await navigator.clipboard.writeText(`"${key}": `)
      setCopied(key)
      setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500)
    } catch {
      // Clipboard can be blocked; the key is visible on the card anyway.
    }
  }

  return (
    <div className="py-12">
      <p className="eyebrow">Admin / Images</p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Catalog images</h1>
      <p className="mt-3 max-w-3xl font-body text-sm text-on-surface-variant">
        {totals.all} items across {catalogs.length} catalogs: {totals.local} self-hosted, {totals.external} external
        links, {totals.missing} missing. To fix one, click its image to copy its key (hover shows the credit), add it to{' '}
        <code className="font-mono text-on-surface">scripts/image-overrides.json</code> with{' '}
        <code className="font-mono text-on-surface">{'{ "page": "Article title" }'}</code> or{' '}
        <code className="font-mono text-on-surface">"skip"</code>, then rerun{' '}
        <code className="font-mono text-on-surface">node scripts/enrich-images.mjs &lt;catalog&gt;</code>.
      </p>

      <div className="sticky top-16 z-10 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-b border-outline-variant bg-background/95 px-4 py-3 backdrop-blur lg:-mx-16 lg:px-16">
        {FILTERS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`focus-ring rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] ${
              filter === id
                ? 'border-on-surface text-on-surface'
                : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {label} <span className="text-outline">{totals[id]}</span>
          </button>
        ))}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name"
          className="focus-ring ml-auto w-48 rounded-sm border border-outline-variant bg-surface-container px-3 py-1.5 font-body text-sm"
        />
      </div>

      {/* Three catalogs per row on desktop, each a column of images two wide. */}
      <div className="mt-8 grid items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
        {groups.map(({ catalog, items }) => {
          const used = listsByCatalog.get(catalog.id) || []
          const have = catalog.items.filter((i) => i.imageUrl).length
          return (
            <section key={catalog.id} className="rounded-lg border border-outline-variant bg-surface-container p-4">
              <h2 className="font-display text-lg font-semibold leading-tight">{catalog.name}</h2>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-on-surface-variant">
                {have} of {catalog.items.length} have images
              </p>
              <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-outline">
                {used.length === 0 ? 'no lists yet' : 'lists: '}
                {used.map((l, i) => (
                  <span key={l.id}>
                    {i > 0 && ', '}
                    <Link to={`/list/${l.id}`} className="focus-ring text-on-surface-variant underline underline-offset-2">
                      {l.title || 'Untitled'}
                    </Link>
                  </span>
                ))}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {items.map((item) => {
                  const key = `${catalog.id}:${item.id}`
                  const k = kind(item)
                  return (
                    <figure key={item.id} className="min-w-0">
                      <button
                        onClick={() => copyKey(key)}
                        title={`${item.imageCredit || (k === 'missing' ? 'No image' : 'External link')}\nClick to copy ${key}`}
                        className={`focus-ring block aspect-[4/5] w-full overflow-hidden rounded-sm border bg-surface-variant ${
                          k === 'missing' ? 'border-dashed border-outline' : 'border-outline-variant'
                        }`}
                      >
                        <img
                          src={entryImage(item)}
                          onError={onImageError(item)}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <figcaption className="mt-1 truncate font-mono text-[10px] text-on-surface-variant" title={item.name}>
                        {copied === key ? <span className="text-on-surface">copied key</span> : item.name}
                      </figcaption>
                    </figure>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      {groups.length === 0 && <p className="mt-10 font-body text-on-surface-variant">Nothing matches.</p>}
    </div>
  )
}
