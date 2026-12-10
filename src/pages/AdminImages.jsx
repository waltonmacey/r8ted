// Admin: every catalog image in one place, for reviewing what
// scripts/enrich-images.mjs produced. Edit mode only; reached from the nav
// link that appears when unlocked, or #/admin/images.
//
// Grouped by catalog, three catalogs per row, each item's image two wide with
// its name under it (initials placeholder when it has none). Hovering shows
// the credit. Fixes happen in the curation studio (src/pages/Curate.jsx),
// linked per catalog when running under `npm run dev`.
// Each catalog also names the lists built from it, since those are where a
// wrong image would actually show.

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { allCatalogs, catalogStatus, GRADES, MIN_IMAGE_SHARE } from '../lib/catalogLoader'
import { getStorage } from '../lib/storage'
import { entryImage, onImageError } from '../lib/entries'
import { useEditMode } from '../lib/EditMode'

const SHOW = [
  ['all', 'All catalogs'],
  ['included', 'On the site'],
  ['hidden', 'Hidden'],
  ['ungraded', 'Ungraded'],
]

// Grades are saved by the dev server's curate plugin, like the studio.
async function saveGrade(catalog, grade) {
  const r = await fetch('/__curate/catalog', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ catalog, patch: { grade } }),
  })
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`)
}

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
  const [show, setShow] = useState('all')
  // Grades set on this page since load; the bundled catalogs catch up on refresh.
  const [grades, setGrades] = useState({})
  const [gradeError, setGradeError] = useState(null)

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

  const gradeOf = (c) => (c.id in grades ? grades[c.id] : c.grade) || null
  const statusOf = (c) => catalogStatus(c, gradeOf(c))
  const statuses = catalogs.map(statusOf)
  const counts = {
    all: catalogs.length,
    included: statuses.filter((s) => s.included).length,
    hidden: statuses.filter((s) => !s.included).length,
    ungraded: statuses.filter((s) => !s.grade).length,
  }

  async function grade(c, g) {
    const next = gradeOf(c) === g ? null : g // clicking the current grade clears it
    setGradeError(null)
    setGrades((m) => ({ ...m, [c.id]: next }))
    try {
      await saveGrade(c.id, next)
    } catch (e) {
      setGradeError(`${c.name}: ${e.message}`)
      setGrades((m) => ({ ...m, [c.id]: c.grade || null }))
    }
  }

  const q = query.trim().toLowerCase()
  const groups = catalogs
    .filter((c) => {
      const st = statusOf(c)
      return show === 'all' || (show === 'included' ? st.included : show === 'hidden' ? !st.included : !st.grade)
    })
    .map((c) => ({
      catalog: c,
      items: c.items.filter(
        (i) =>
          (filter === 'all' || kind(i) === filter) &&
          (!q || i.name.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)),
      ),
    }))
    .filter((g) => g.items.length > 0)

  return (
    <div className="py-12">
      <p className="eyebrow">
        Admin / Images
        {import.meta.env.DEV && (
          <>
            {' / '}
            <Link to="/admin/curate" className="focus-ring text-on-surface underline underline-offset-2">
              Open the curation studio
            </Link>
          </>
        )}
      </p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Catalog images</h1>
      <p className="mt-3 max-w-3xl font-body text-sm text-on-surface-variant">
        {totals.all} items across {catalogs.length} catalogs: {totals.local} self-hosted, {totals.external} external
        links, {totals.missing} missing. Hover an image for its credit. To change images or items, use each
        catalog's Curate link, which opens the studio (only under <code className="font-mono text-on-surface">npm run dev</code>).
      </p>
      <p className="mt-2 max-w-3xl font-body text-sm text-on-surface-variant">
        <span className="text-on-surface">
          {counts.included} of {counts.all} catalogs are on the site.
        </span>{' '}
        A catalog is offered when at least {Math.round(MIN_IMAGE_SHARE * 100)}% of its items have images and its grade is C or better (ungraded passes
        for now). Hidden catalogs drop out of the New List flow; lists already made from them keep working.
        {!import.meta.env.DEV && ' Grades can be changed under npm run dev.'}
      </p>
      {gradeError && <p className="mt-2 font-body text-sm text-error">Grade not saved: {gradeError}</p>}

      <div className="sticky top-16 z-10 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-b border-outline-variant bg-background/95 px-4 py-3 backdrop-blur lg:-mx-16 lg:px-16">
        {SHOW.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setShow(id)}
            className={`focus-ring rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] ${
              show === id
                ? 'border-on-surface text-on-surface'
                : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {label} <span className="text-outline">{counts[id]}</span>
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-outline-variant" aria-hidden="true" />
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
          const st = statusOf(catalog)
          return (
            <section
              key={catalog.id}
              className={`rounded-lg border bg-surface-container p-4 ${
                st.included ? 'border-outline-variant' : 'border-dashed border-outline opacity-75'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-semibold leading-tight">{catalog.name}</h2>
                {import.meta.env.DEV && (
                  <Link
                    to={`/admin/curate/${catalog.id}`}
                    className="focus-ring shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-on-surface-variant underline underline-offset-2 hover:text-on-surface"
                  >
                    Curate
                  </Link>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-sm px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] ${
                    st.included ? 'bg-secondary-container/15 text-secondary-container' : 'bg-error/10 text-error'
                  }`}
                  title={st.reasons.join(' / ')}
                >
                  {st.included ? 'On site' : 'Hidden'}
                </span>
                <span
                  className={`font-mono text-[10px] uppercase tracking-[0.1em] ${st.imagesOk ? 'text-on-surface-variant' : 'text-error'}`}
                >
                  {st.withImages}/{st.total} images {st.imagesOk ? '✓' : `(need ${st.needed})`}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-1" role="group" aria-label={`Grade for ${catalog.name}`}>
                <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-outline">Grade</span>
                {GRADES.map((g) => {
                  const on = st.grade === g
                  const passing = ['A', 'B', 'C'].includes(g)
                  return (
                    <button
                      key={g}
                      onClick={() => grade(catalog, g)}
                      disabled={!import.meta.env.DEV}
                      aria-pressed={on}
                      title={import.meta.env.DEV ? (on ? 'Click again to clear' : `Grade ${g}`) : 'Grade under npm run dev'}
                      className={`focus-ring h-7 w-7 rounded-sm border font-mono text-xs ${
                        on
                          ? passing
                            ? 'border-secondary-container bg-secondary-container text-on-secondary-container'
                            : 'border-error bg-error text-background'
                          : 'border-outline-variant text-on-surface-variant enabled:hover:border-on-surface enabled:hover:text-on-surface'
                      } ${g === 'D' ? 'ml-2' : ''} disabled:cursor-default`}
                    >
                      {g}
                    </button>
                  )
                })}
                {!st.grade && <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.1em] text-outline">ungraded</span>}
              </div>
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
                  const k = kind(item)
                  // Under npm run dev a tile opens the studio on its catalog.
                  const Tile = import.meta.env.DEV ? Link : 'div'
                  return (
                    <figure key={item.id} className="min-w-0">
                      <Tile
                        to={`/admin/curate/${catalog.id}`}
                        title={item.imageCredit || (k === 'missing' ? 'No image' : 'External link')}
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
                      </Tile>
                      <figcaption className="mt-1 truncate font-mono text-[10px] text-on-surface-variant" title={item.name}>
                        {item.name}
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
