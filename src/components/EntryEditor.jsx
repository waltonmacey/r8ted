// Full entry CRUD in a modal. Delete uses a two-tap arm/confirm, no browser dialogs (POC behavior).

import { useState } from 'react'
import { clampScore, isScored } from '../lib/entries'

export default function EntryEditor({ entry, scoreLabels, onSave, onDelete, onClose }) {
  const [form, setForm] = useState({
    name: entry.name || '',
    blurb: entry.blurb || '',
    keyStat: entry.keyStat || '',
    imageUrl: entry.imageUrl || '',
    scores: isScored(entry.scores) ? entry.scores.slice() : ['', '', '', ''],
  })
  const [armed, setArmed] = useState(false)

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setScore = (i, v) =>
    setForm((f) => {
      const scores = f.scores.slice()
      scores[i] = v
      return { ...f, scores }
    })

  function save() {
    const scores = form.scores.every((s) => s !== '' && s !== null)
      ? form.scores.map(clampScore)
      : null
    // Phase 5: hand-set scores are marked so they survive placeholder
    // regeneration. The mark is only added when the numbers actually changed
    // (editing a blurb on a placeholder-scored entry keeps it a placeholder),
    // and never removed here once earned. Blank scores return the entry to
    // the Bench and drop the mark.
    const payload = { ...entry, ...form, scores }
    // A hand-changed image drops the catalog's credit for the old one and is
    // marked so the catalog fill-in (upgradeRefs) never puts the old one back.
    if ((form.imageUrl || '') !== (entry.imageUrl || '')) {
      delete payload.imageCredit
      delete payload.imageSource
      payload.imageEdited = true
    }
    if (scores === null) {
      delete payload.scoresEdited
    } else {
      const changed =
        !isScored(entry.scores) || entry.scores.some((s, i) => Number(s) !== scores[i])
      if (changed || entry.scoresEdited) payload.scoresEdited = true
      else delete payload.scoresEdited
    }
    onSave(payload)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-5" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded border border-outline-variant bg-surface-container p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-headline-md font-semibold">{entry.id ? 'Edit entry' : 'New entry'}</h2>
        <div className="mt-4 space-y-3">
          <Field label="Name">
            <input value={form.name} onChange={(e) => set('name', e.target.value)} className={inp} />
          </Field>
          <Field label="Blurb">
            <textarea value={form.blurb} onChange={(e) => set('blurb', e.target.value)} rows={2} className={inp} />
          </Field>
          <Field label="Key stat (optional)">
            <input value={form.keyStat} onChange={(e) => set('keyStat', e.target.value)} className={inp} />
          </Field>
          <Field label="Image URL (optional)">
            <input value={form.imageUrl} onChange={(e) => set('imageUrl', e.target.value)} className={inp} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {scoreLabels.map((l, i) => (
              <Field key={i} label={`${l} (0-10)`}>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.5"
                  value={form.scores[i]}
                  onChange={(e) => setScore(i, e.target.value)}
                  className={inp}
                />
              </Field>
            ))}
          </div>
          <p className="font-mono text-[11px] text-on-surface-variant">
            Leave all four scores blank to keep this entry on the Bench.
          </p>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={save}
            disabled={!form.name.trim()}
            className="focus-ring btn-primary disabled:opacity-40"
          >
            Save
          </button>
          <button onClick={onClose} className="focus-ring px-3 py-2 font-ui text-sm text-on-surface-variant hover:text-on-surface">
            Cancel
          </button>
          {entry.id && onDelete && (
            <button
              onClick={() => {
                if (!armed) return setArmed(true)
                onDelete(entry)
                onClose()
              }}
              className={`focus-ring ml-auto px-3 py-2 font-mono text-[11px] uppercase tracking-widest ${
                armed ? 'bg-error text-primary-container' : 'text-on-surface-variant hover:text-error'
              }`}
            >
              {armed ? 'Confirm delete' : 'Delete'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const inp =
  'focus-ring w-full border border-outline-variant bg-background px-3 py-2 font-body text-sm text-on-surface placeholder:text-on-surface-variant'

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="eyebrow">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  )
}
