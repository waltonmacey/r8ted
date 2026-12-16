// Edit a list's title, tagline and score labels.

import { useState } from 'react'
import LabelFields, { TAGLINE_MAX, TITLE_MAX, cleanLabels, field } from './LabelFields'
import Modal from './Modal'

export default function ListEditor({ list, onSave, onClose }) {
  const [title, setTitle] = useState(list.title)
  const [tagline, setTagline] = useState(list.tagline || '')
  const [labels, setLabels] = useState(list.scoreLabels)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await onSave({ title: title.trim(), tagline: tagline.trim(), scoreLabels: cleanLabels(labels) })
      onClose()
    } catch {
      setBusy(false)
      setError('The changes could not be saved. Check your connection and try again.')
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="list-editor-title" className="max-w-md p-6">
      <form onSubmit={save}>
        <h2 id="list-editor-title" className="font-display text-headline-md font-semibold">
          Edit title and labels
        </h2>
        <label className="mt-4 block">
          <span className="eyebrow">Title</span>
          <input data-autofocus value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="mt-3 block">
          <span className="eyebrow">Tagline (optional)</span>
          <input value={tagline} maxLength={TAGLINE_MAX} onChange={(e) => setTagline(e.target.value)} className={`${field} mt-1`} />
        </label>
        <p className="eyebrow mb-1 mt-3">Scored on</p>
        <LabelFields labels={labels} onChange={setLabels} />
        <p className="mt-2 font-body text-[13px] text-on-surface-variant">
          Renaming a label keeps the scores already given.
        </p>
        {error && <p role="alert" className="mt-2 font-body text-sm text-error">{error}</p>}
        <div className="mt-5 flex items-center gap-3">
          <button disabled={!title.trim() || busy} className="focus-ring btn-primary disabled:opacity-40">
            Save
          </button>
          <button type="button" onClick={onClose} className="focus-ring px-3 py-2 font-body text-[15px] text-on-surface-variant hover:text-on-surface">
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  )
}
