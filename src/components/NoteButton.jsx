// Leave an admin note on whatever is in front of you. Renders nothing outside
// edit mode, or when there is no target (a custom entry has no catalog item).
//
// Two looks: 'overlay', a small square that sits on an image tile, and 'pill',
// a labelled button for headers and rows. Both show how many open notes the
// target already has, and the sheet lists them so the same thing is not noted
// twice.

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useEditMode } from '../lib/EditMode'
import { NOTE_TAGS, addNote, matches, notesEnabled, updateNote, useNotes } from '../lib/notes'

const KIND_NAME = { item: 'item', catalog: 'list', subcategory: 'subcategory', page: 'page' }

function PinIcon({ className }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path
        d="M3 2.5h10v8H8.5L5 13.5v-3H3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M5.5 5.5h5M5.5 7.8h3.5" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

export default function NoteButton({ target, variant = 'pill', className = '' }) {
  const { canEdit } = useEditMode()
  const notes = useNotes()
  const [open, setOpen] = useState(false)
  if (!notesEnabled || !canEdit || !target) return null
  const mine = notes.filter((n) => n.status === 'open' && matches(n, target))
  const label = `Note on ${target.label}${mine.length ? `, ${mine.length} open` : ''}`

  const button =
    variant === 'overlay' ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          e.preventDefault()
          setOpen(true)
        }}
        aria-label={label}
        title={label}
        className={`focus-ring flex h-6 items-center gap-0.5 rounded-sm px-1 backdrop-blur-sm transition-colors ${
          mine.length
            ? 'bg-tertiary text-background'
            : 'bg-background/70 text-on-surface-variant hover:text-on-surface'
        } ${className}`}
      >
        <PinIcon className="h-3.5 w-3.5" />
        {mine.length > 0 && <span className="font-mono text-[10px] font-bold">{mine.length}</span>}
      </button>
    ) : (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          e.preventDefault()
          setOpen(true)
        }}
        title={label}
        className={`focus-ring inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors ${
          mine.length
            ? 'border-tertiary text-tertiary'
            : 'border-outline-variant text-on-surface-variant hover:border-on-surface hover:text-on-surface'
        } ${className}`}
      >
        <PinIcon className="h-3.5 w-3.5" />
        {mine.length ? `${mine.length} note${mine.length > 1 ? 's' : ''}` : 'Note'}
      </button>
    )

  return (
    <>
      {button}
      {open && createPortal(<NoteSheet target={target} existing={mine} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

export function NoteSheet({ target, existing, onClose }) {
  const [tags, setTags] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canSave = tags.length > 0 || text.trim()

  const toggle = (t) => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))

  async function save() {
    if (!canSave) return
    setBusy(true)
    setError('')
    try {
      await addNote(target, { tags, text })
      onClose()
    } catch (err) {
      setBusy(false)
      setError(
        /no route|HTTP 404/i.test(err.message || '')
          ? 'The dev server needs a restart to save notes (stop npm run dev and start it again).'
          : err.message || 'Could not save the note.',
      )
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-background/80 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="note-title"
        className="w-full max-w-lg rounded-lg border border-outline-variant bg-surface-container p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-outline">
          Note on this {KIND_NAME[target.kind]}
        </p>
        <div className="mt-1 flex items-start gap-3">
          {target.preview && (
            <img src={target.preview} alt="" className="h-16 max-w-[7rem] shrink-0 rounded-sm object-cover" />
          )}
          <div className="min-w-0">
            <h2 id="note-title" className="font-display text-headline-md leading-tight">
              {target.label}
            </h2>
            {target.where && (
              <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-outline">
                Seen as the {target.where.what}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {NOTE_TAGS[target.kind].map((t) => {
            const on = tags.includes(t)
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t)}
                className={`focus-ring rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                  on
                    ? 'border-on-surface bg-on-surface text-background'
                    : 'border-outline-variant text-on-surface-variant hover:border-on-surface hover:text-on-surface'
                }`}
              >
                {t}
              </button>
            )
          })}
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save()
          }}
          autoFocus
          rows={3}
          placeholder={
            target.kind === 'item'
              ? 'What would make it better? e.g. use the movie poster'
              : target.kind === 'catalog'
                ? 'e.g. missing Oppenheimer and Tenet; too many sequels'
                : target.kind === 'page'
                  ? 'What is wrong, or what would be better?'
                  : 'e.g. needs fast food chains and cereals'
          }
          className="focus-ring mt-3 w-full resize-y rounded-sm border border-outline-variant bg-background px-3 py-2 font-body text-sm placeholder:text-outline"
        />
        {error && <p className="mt-2 font-body text-sm text-error">{error}</p>}

        <div className="mt-3 flex items-center justify-between gap-3">
          <Link
            to="/admin/notes"
            onClick={onClose}
            className="focus-ring font-mono text-[11px] uppercase tracking-[0.1em] text-on-surface-variant underline underline-offset-2 hover:text-on-surface"
          >
            All notes
          </Link>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="focus-ring font-mono text-[11px] uppercase tracking-[0.1em] text-on-surface-variant hover:text-on-surface"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!canSave || busy}
              className="focus-ring rounded bg-secondary-container px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-primary-container hover:bg-secondary disabled:opacity-30"
            >
              {busy ? 'Saving' : 'Save note'}
            </button>
          </div>
        </div>

        {existing.length > 0 && (
          <div className="mt-5 border-t border-outline-variant pt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-outline">Already open here</p>
            <ul className="mt-2 space-y-2">
              {existing.map((n) => (
                <li key={n.id} className="flex items-start gap-3 font-body text-sm">
                  <span className="min-w-0 flex-1">
                    {n.tags.length > 0 && <span className="font-mono text-[11px] uppercase text-tertiary">{n.tags.join(' · ')} </span>}
                    <span className="text-on-surface-variant">{n.text}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => updateNote(n, { status: 'closed', closedAt: new Date().toISOString() })}
                    className="focus-ring shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-outline hover:text-on-surface"
                  >
                    Close
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
