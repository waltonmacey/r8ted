// Admin: review every list (catalog) on the live site, December 2026.
//
// One row per list: where it lives, A to F grade buttons, flags and a note on
// the left; a strip of all its photos on the right (scrolls sideways). The
// bar at the top filters by area, slot and grade (including "C or lower" and
// "D and F" for finding lists to fix or drop) and sorts. Grades, flags and
// notes save to Firestore through src/lib/reviews.js; only the admin sees
// this page or can write them.

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../lib/auth'
import { allCatalogs, catalogStatus, GRADES } from '../lib/catalogLoader'
import { DOMAINS, resolveSubId } from '../lib/taxonomy'
import { entryImage, onImageError } from '../lib/entries'
import { useReviews, REVIEW_FLAGS, NOTE_MAX } from '../lib/reviews'

const SHOW = [
  ['all', 'All'],
  ['ungraded', 'Ungraded'],
  ['flagged', 'Flagged'],
  ['ab', 'A and B'],
  ['low', 'C or lower'],
  ['df', 'D and F'],
  ['hidden', 'Hidden on site'],
]
const SORTS = [
  ['slot', 'By slot, best first'],
  ['worst', 'Worst first'],
  ['name', 'Name'],
  ['recent', 'Recently reviewed'],
]
const RANK = { A: 0, B: 1, C: 2, D: 3, F: 4 }
const rankOf = (g) => (g ? RANK[g] : 2.5) // ungraded sits between C and D

// Where each subcategory lives, for labels, filters and grouping.
const PLACES = new Map()
DOMAINS.forEach((d, di) =>
  d.subcategories.forEach((s, si) => PLACES.set(s.id, { domain: d, sub: s, order: di * 100 + si })),
)
function placeOf(c) {
  for (const id of c.subcategories || []) {
    const p = PLACES.get(resolveSubId(id))
    if (p) return p
  }
  return { domain: { id: 'none', name: 'Unplaced', accent: '#888' }, sub: { id: 'none', name: 'No slot' }, order: 9999 }
}

const selectCls =
  'focus-ring min-h-10 rounded-sm border border-outline-variant bg-surface-container px-3 font-body text-sm text-on-surface'

export default function AdminReview() {
  useTitle('List review')
  const { isAdmin } = useAuth()
  const { reviews, error, save } = useReviews()
  const [area, setArea] = useState('all')
  const [slot, setSlot] = useState('all')
  const [show, setShow] = useState('all')
  const [sort, setSort] = useState('slot')
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
    if (!reviews) return []
    return allCatalogs().map((c) => {
      const review = reviews[c.id]
      const grade = review ? review.grade : c.grade || null
      return { c, place: placeOf(c), review, grade, flags: review?.flags || [], status: catalogStatus(c, grade) }
    })
  }, [reviews])

  if (!isAdmin) {
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Admin only.</h1>
        <p className="mt-2 font-body text-on-surface-variant">Sign in as the admin to review lists.</p>
      </div>
    )
  }

  const slots = area === 'all' ? [] : DOMAINS.find((d) => d.id === area)?.subcategories || []
  const q = query.trim().toLowerCase()
  const shown = rows
    .filter((r) => area === 'all' || r.place.domain.id === area)
    .filter((r) => slot === 'all' || r.place.sub.id === slot)
    .filter((r) => !q || r.c.name.toLowerCase().includes(q))
    .filter((r) => {
      if (show === 'ungraded') return !r.grade
      if (show === 'flagged') return r.flags.length > 0
      if (show === 'ab') return r.grade === 'A' || r.grade === 'B'
      if (show === 'low') return ['C', 'D', 'F'].includes(r.grade)
      if (show === 'df') return r.grade === 'D' || r.grade === 'F'
      if (show === 'hidden') return !r.status.included
      return true
    })
    .sort((a, b) => {
      if (sort === 'name') return a.c.name.localeCompare(b.c.name)
      if (sort === 'worst') return rankOf(b.grade) - rankOf(a.grade) || a.c.name.localeCompare(b.c.name)
      if (sort === 'recent') return (b.review?.updatedAt || '').localeCompare(a.review?.updatedAt || '')
      return a.place.order - b.place.order || rankOf(a.grade) - rankOf(b.grade) || a.c.name.localeCompare(b.c.name)
    })

  const counts = {
    lists: rows.length,
    ungraded: rows.filter((r) => !r.grade).length,
    flagged: rows.filter((r) => r.flags.length).length,
    hidden: rows.filter((r) => !r.status.included).length,
  }

  return (
    <div className="py-12">
      <p className="eyebrow">Admin</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">List review</h1>
        <p className="flex flex-wrap gap-x-5 gap-y-1 font-body text-sm text-on-surface-variant">
          <span><strong className="text-on-surface">{counts.lists}</strong> lists</span>
          <span><strong className="text-on-surface">{counts.ungraded}</strong> ungraded</span>
          <span><strong className="text-tertiary">{counts.flagged}</strong> flagged</span>
          <span><strong className="text-on-surface">{counts.hidden}</strong> hidden on site</span>
          <CopyReviews rows={rows} />
        </p>
      </div>
      {error && <p className="mt-3 font-body text-sm text-error" role="alert">{error}</p>}

      <div className="z-10 -mx-4 mt-6 flex flex-wrap items-end gap-3 md:sticky md:top-16 border-b border-outline-variant bg-background/95 px-4 py-3 backdrop-blur lg:-mx-16 lg:px-16">
        <label className="flex flex-col gap-1 font-body text-[13px] text-on-surface-variant">
          Area
          <select value={area} onChange={(e) => { setArea(e.target.value); setSlot('all') }} className={selectCls}>
            <option value="all">All areas</option>
            {DOMAINS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-body text-[13px] text-on-surface-variant">
          Slot
          <select value={slot} onChange={(e) => setSlot(e.target.value)} disabled={area === 'all'} className={`${selectCls} disabled:opacity-50`}>
            <option value="all">All slots</option>
            {slots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-body text-[13px] text-on-surface-variant">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={selectCls}>
            {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-body text-[13px] text-on-surface-variant">
          Search
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="List name"
            className={`${selectCls} w-40`}
          />
        </label>
        <div className="flex flex-wrap gap-1.5 lg:ml-auto" role="group" aria-label="Show">
          {SHOW.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setShow(id)}
              aria-pressed={show === id}
              className={`focus-ring min-h-10 rounded-full border px-3.5 font-body text-sm ${
                show === id
                  ? 'border-secondary-container bg-secondary-container font-semibold text-background'
                  : 'border-outline-variant text-on-surface-variant hover:border-on-surface hover:text-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!reviews ? (
        <p className="mt-8 font-body text-sm text-on-surface-variant">Loading reviews</p>
      ) : shown.length === 0 ? (
        <p className="mt-8 font-body text-sm text-on-surface-variant">No lists match.</p>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          <p className="font-body text-[13px] text-outline">{shown.length} shown</p>
          {shown.map((r, i) => {
            const newGroup = sort === 'slot' && (i === 0 || shown[i - 1].place.sub.id !== r.place.sub.id)
            return (
              <div key={r.c.id}>
                {newGroup && (
                  <h2 className="mb-3 mt-4 font-body text-label-mono uppercase tracking-wider" style={{ color: r.place.domain.accent }}>
                    {r.place.domain.name} › {r.place.sub.name}
                  </h2>
                )}
                <ReviewRow row={r} save={save} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ReviewRow({ row, save }) {
  const { c, place, grade, flags, review, status } = row
  const [flagging, setFlagging] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const note = review?.note || ''
  const missing = c.items.filter((i) => !i.imageUrl).length

  function pickGrade(g) {
    save(c.id, { grade: grade === g ? null : g, flags, note })
  }
  function toggleFlag(f) {
    save(c.id, { grade, note, flags: flags.includes(f) ? flags.filter((x) => x !== f) : [...flags, f] })
  }
  function saveNote() {
    setEditing(false)
    if (draft.trim() !== note) save(c.id, { grade, flags, note: draft.trim() })
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-4 md:flex-row">
      <div className="flex min-w-0 flex-col gap-2.5 md:w-[300px] md:shrink-0">
        <p className="font-body text-[13px] text-on-surface-variant">
          <span style={{ color: place.domain.accent }}>{place.domain.name}</span> › {place.sub.name}
        </p>
        <h3 className="font-display text-2xl font-semibold leading-tight">{c.name}</h3>
        <p className="font-body text-[13px] text-on-surface-variant">
          {c.items.length} items
          {missing > 0 && <span className="text-error"> · {missing} without photos</span>}
          {' · '}
          <span className={status.included ? 'text-secondary-container' : 'text-error'} title={status.reasons.join(' / ')}>
            {status.included ? 'On site' : 'Hidden'}
          </span>
        </p>

        <div className="flex gap-1.5" role="group" aria-label={`Grade for ${c.name}`}>
          {GRADES.map((g) => {
            const on = grade === g
            const passing = g === 'A' || g === 'B' || g === 'C'
            return (
              <button
                key={g}
                onClick={() => pickGrade(g)}
                aria-pressed={on}
                title={on ? 'Click again to clear' : `Grade ${g}`}
                className={`focus-ring h-11 w-11 rounded-md border font-body text-base font-semibold ${
                  on
                    ? passing
                      ? 'border-secondary-container bg-secondary-container text-background'
                      : 'border-error bg-error text-background'
                    : 'border-outline-variant text-on-surface-variant hover:border-on-surface hover:text-on-surface'
                }`}
              >
                {g}
              </button>
            )
          })}
        </div>

        {flags.length > 0 && !flagging && (
          <div className="flex flex-wrap gap-1.5">
            {flags.map((f) => (
              <span key={f} className="rounded-full bg-tertiary px-2.5 py-0.5 font-body text-[13px] font-semibold text-background">
                {f}
              </span>
            ))}
          </div>
        )}
        {flagging && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Flags">
            {REVIEW_FLAGS.map((f) => {
              const on = flags.includes(f)
              return (
                <button
                  key={f}
                  onClick={() => toggleFlag(f)}
                  aria-pressed={on}
                  className={`focus-ring min-h-9 rounded-full border px-3 font-body text-[13px] ${
                    on ? 'border-tertiary bg-tertiary font-semibold text-background' : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {f}
                </button>
              )
            })}
          </div>
        )}

        {editing ? (
          <div className="flex flex-col gap-2">
            <textarea
              autoFocus
              value={draft}
              maxLength={NOTE_MAX}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              placeholder="What would make this list better?"
              className="focus-ring rounded-sm border border-outline-variant bg-background p-2 font-body text-sm text-on-surface"
            />
            <div className="flex gap-2">
              <button onClick={saveNote} className="focus-ring btn-primary min-h-10">Save note</button>
              <button onClick={() => setEditing(false)} className="focus-ring min-h-10 px-3 font-body text-sm text-on-surface-variant hover:text-on-surface">Cancel</button>
            </div>
          </div>
        ) : (
          note && <p className="whitespace-pre-line font-body text-sm leading-snug text-on-surface-variant">{note}</p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {!editing && (
            <button
              onClick={() => { setDraft(note); setEditing(true) }}
              className="focus-ring min-h-10 rounded-md border border-outline-variant bg-surface-container-high px-3.5 font-body text-sm text-on-surface hover:border-on-surface"
            >
              {note ? 'Edit note' : 'Add note'}
            </button>
          )}
          <button
            onClick={() => setFlagging((v) => !v)}
            aria-expanded={flagging}
            className="focus-ring min-h-10 rounded-md border border-outline-variant bg-surface-container-high px-3.5 font-body text-sm text-on-surface hover:border-on-surface"
          >
            {flagging ? 'Done' : 'Flag issue'}
          </button>
          {place.sub.id !== 'none' && (
            <Link
              to={`/sub/${place.domain.id}/${place.sub.id}`}
              className="focus-ring px-1 font-body text-sm text-secondary-container underline underline-offset-2"
            >
              Open slot
            </Link>
          )}
          {import.meta.env.DEV && (
            <Link to={`/admin/curate/${c.id}`} className="focus-ring px-1 font-body text-sm text-on-surface-variant underline underline-offset-2">
              Curate
            </Link>
          )}
        </div>
      </div>

      <ul className="-mx-4 flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0" aria-label={`${c.name} photos`}>
        {c.items.map((it) => (
          <li key={it.id} className="relative h-[165px] w-[132px] shrink-0 snap-start overflow-hidden rounded-md bg-surface-container-high">
            <img
              src={entryImage(it)}
              onError={onImageError(it)}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/85 to-transparent px-1.5 pb-1 pt-4 font-body text-[12px] text-white" title={it.name}>
              {it.name}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Copies every reviewed list (grade, flags, note) as plain text, to paste into
// a Claude session: the reviews live in Firestore, which only the admin can read.
function CopyReviews({ rows }) {
  const [done, setDone] = useState('')
  const reviewed = rows.filter((r) => r.review && (r.review.grade || r.review.flags?.length || r.review.note))
  async function copy() {
    const text = [
      `R8ted list reviews, copied ${new Date().toISOString().slice(0, 16)} (${reviewed.length} lists)`,
      ...reviewed.map(({ c, place, review }) =>
        [
          `\n## ${c.name} [${c.id}] ${place.domain.name} > ${place.sub.name}`,
          `grade: ${review.grade || '-'}`,
          review.flags?.length ? `flags: ${review.flags.join(', ')}` : null,
          review.note ? `note: ${review.note}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setDone(`Copied ${reviewed.length}`)
    } catch {
      setDone('Copy failed')
    }
    setTimeout(() => setDone(''), 2500)
  }
  return (
    <button onClick={copy} disabled={!reviewed.length} className="focus-ring font-semibold text-on-surface underline underline-offset-2 disabled:opacity-40">
      {done || 'Copy reviews for Claude'}
    </button>
  )
}
