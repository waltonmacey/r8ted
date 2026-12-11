// #/admin/notes: every admin note in one place. December 2026.
//
// Three tabs follow a note's life: Open (waiting for work), To review (Claude
// has worked it and left a reply on the note) and Closed.
// Notes are grouped by the list they are about, subcategory notes first, so a
// whole catalog's problems read together.

import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useEditMode } from '../lib/EditMode'
import { deleteNote, notesEnabled, updateNote, useNotes } from '../lib/notes'
import { getCatalog } from '../lib/catalogLoader'
import { getDomain, getSubcategory } from '../lib/taxonomy'
import { entryImage, onImageError } from '../lib/entries'

const TABS = [
  ['open', 'Open'],
  ['review', 'To review'],
  ['closed', 'Closed'],
]

function stage(n) {
  if (n.status === 'closed') return 'closed'
  return n.reply ? 'review' : 'open'
}

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export default function AdminNotes() {
  const { canEdit } = useEditMode()
  const notes = useNotes()
  const [tab, setTab] = useState('open')

  if (!notesEnabled)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Notes run locally.</h1>
        <p className="mt-2 font-body text-on-surface-variant">
          Start the site with npm run dev and open it at localhost to leave and review notes.
        </p>
      </div>
    )
  if (!canEdit)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Edit mode required.</h1>
        <p className="mt-2 font-body text-on-surface-variant">Unlock edit mode from the nav to see notes.</p>
      </div>
    )

  const counts = Object.fromEntries(TABS.map(([k]) => [k, notes.filter((n) => stage(n) === k).length]))
  const shown = notes.filter((n) => stage(n) === tab)

  // Group: subcategory notes under their subcategory, everything else under
  // its catalog.
  const groups = new Map()
  for (const n of shown) {
    const key =
      n.kind === 'subcategory' ? `sub:${n.domainId}/${n.subId}` : n.kind === 'page' ? `page:${n.route}` : `cat:${n.catalogId}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(n)
  }
  // Pages first, then subcategories, then lists.
  const rank = (k) => (k.startsWith('page:') ? 0 : k.startsWith('sub:') ? 1 : 2)
  const ordered = [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b))

  return (
    <div className="py-10 pb-24">
      <p className="eyebrow">Admin / Notes</p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Notes</h1>
      <p className="mt-2.5 max-w-2xl font-body text-[0.8125rem] leading-snug text-on-surface-variant sm:text-base sm:leading-normal">
        Your punch list. In edit mode, tap the floating Note button and click anything on any page, or use the
        note buttons on items, lists and subcategories.
        Claude works the open ones and says what it did; you check the change and close the note. Notes are saved in notes/notes.json and only exist on your local copy.
      </p>

      <div className="mt-6 flex gap-1 border-b border-outline-variant" role="tablist">
        {TABS.map(([k, name]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`focus-ring -mb-px border-b-2 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.1em] ${
              tab === k ? 'border-secondary-container text-on-surface' : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {name} <span className="text-outline">{counts[k]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="mt-10 font-body text-on-surface-variant">
          {tab === 'open'
            ? 'Nothing open. Browse a list or the contender picker in edit mode and tap a note button.'
            : tab === 'review'
              ? 'Nothing waiting for review.'
              : 'No closed notes yet.'}
        </p>
      ) : (
        <div className="mt-6 space-y-8">
          {ordered.map(([key, items]) => (
            <Group key={key} groupKey={key} notes={items} />
          ))}
        </div>
      )}
    </div>
  )
}

function Group({ groupKey, notes }) {
  let title, sub, links
  if (groupKey.startsWith('page:')) {
    const route = groupKey.slice(5)
    title = notes[0].pageTitle || (route === '/' ? 'Home' : route)
    sub = 'Page'
    links = [[route, 'Open']]
  } else if (groupKey.startsWith('sub:')) {
    const [domainId, subId] = groupKey.slice(4).split('/')
    const s = getSubcategory(domainId, subId)
    title = s?.name ?? subId
    sub = `Subcategory / ${getDomain(domainId)?.name ?? domainId}`
    links = [[`/sub/${domainId}/${subId}`, 'Open']]
  } else {
    const id = groupKey.slice(4)
    const c = getCatalog(id)
    title = c?.name ?? id
    sub = c ? `List / ${c.items.length} items${c.grade ? ` / grade ${c.grade}` : ''}` : 'List (no longer in the library)'
    links = [[`/admin/curate/${id}`, 'Studio']]
  }
  return (
    <section>
      <div className="flex items-baseline gap-3">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-outline">{sub}</span>
        {links.map(([to, name]) => (
          <Link
            key={to}
            to={to}
            className="focus-ring ml-auto font-mono text-[11px] uppercase tracking-[0.1em] text-on-surface-variant underline underline-offset-2 hover:text-on-surface"
          >
            {name}
          </Link>
        ))}
      </div>
      <ul className="mt-2 divide-y divide-outline-variant rounded border border-outline-variant bg-surface-container">
        {notes.map((n) => (
          <NoteRow key={n.id} note={n} />
        ))}
      </ul>
    </section>
  )
}

function NoteRow({ note }) {
  const item = note.kind === 'item' ? getCatalog(note.catalogId)?.items.find((i) => i.id === note.itemId) : null
  const reply = note.reply
  const closed = note.status === 'closed'
  const act = (patch) => updateNote(note, patch)
  return (
    <li className="flex gap-3 p-3">
      {note.kind === 'page' && note.src ? (
        <img src={note.src} alt="" className="h-14 w-11 shrink-0 rounded-sm object-cover" />
      ) : note.kind === 'item' ? (
        <img
          src={entryImage(item || { name: note.label })}
          onError={onImageError(item || { name: note.label })}
          alt=""
          className="h-14 w-11 shrink-0 rounded-sm object-cover"
        />
      ) : (
        <span className="flex h-14 w-11 shrink-0 items-center justify-center rounded-sm border border-dashed border-outline-variant font-mono text-[9px] uppercase text-outline">
          {note.kind === 'catalog' ? 'list' : note.kind === 'page' ? 'page' : 'sub'}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-sm font-semibold">
            {note.kind === 'item' || note.kind === 'page' ? note.label : note.kind === 'catalog' ? 'Whole list' : 'Whole subcategory'}
          </span>
          {note.tags.map((t) => (
            <span key={t} className="font-mono text-[10px] uppercase tracking-[0.08em] text-tertiary">
              {t}
            </span>
          ))}
          <span className="font-mono text-[10px] text-outline">{day(note.createdAt)}</span>
        </p>
        {note.where && (
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-outline">
            <Link to={note.where.route} className="focus-ring hover:text-on-surface">
              Seen as the {note.where.what}
            </Link>
          </p>
        )}
        {note.text && <p className="mt-0.5 font-body text-sm text-on-surface-variant">{note.text}</p>}
        {reply && (
          <p className="mt-1.5 border-l-2 border-secondary-container pl-2 font-body text-sm text-on-surface">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-secondary-container">Claude </span>
            {reply.text}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {closed ? (
          <button onClick={() => act({ status: 'open', closedAt: null })} className={rowBtn}>
            Reopen
          </button>
        ) : (
          <button onClick={() => act({ status: 'closed', closedAt: new Date().toISOString() })} className={rowBtn}>
            {reply ? 'Looks good' : 'Close'}
          </button>
        )}
        <button
          onClick={() => window.confirm('Delete this note?') && deleteNote(note.id)}
          className={`${rowBtn} text-outline`}
        >
          Delete
        </button>
      </div>
    </li>
  )
}

const rowBtn =
  'focus-ring font-mono text-[10px] uppercase tracking-[0.1em] text-on-surface-variant hover:text-on-surface'
