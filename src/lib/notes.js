// Admin notes: the owner's punch list for catalog quality. December 2026.
//
// While browsing in edit mode the owner leaves a note on an item ("better
// image"), a catalog ("missing entries: Oppenheimer") or a subcategory ("needs
// more lists"). Claude works the open notes in a session and records what it
// did as `reply: { at, text }` on the note; the owner reviews the change and
// closes the note from #/admin/notes.
//
// A note: { id, kind: 'item'|'catalog'|'subcategory', catalogId, itemId,
//   domainId, subId, label, tags[], text, status: 'open'|'closed',
//   createdAt, closedAt }, plus for note-anything: kind 'page' with route,
//   what and src, or `where` on an item note.
//
// One shared in-memory copy with subscribers, so every note button's count
// updates together.

import { useEffect, useState } from 'react'

export const NOTE_TAGS = {
  item: ['Better image', 'Remove', 'Fix info', 'Rename'],
  catalog: ['Missing entries', 'Better images', 'Remove entries', 'Rescope', 'Retire'],
  subcategory: ['Needs more lists', 'List idea'],
  page: ['Better image', 'Layout', 'Wording', 'Bug', 'Idea'],
}

// Local only: notes live in notes/notes.json, written by the dev server
// (scripts/curate-plugin.mjs), like the curation studio's catalog edits. The
// live site has no notes at all.
export const notesEnabled = import.meta.env.DEV

async function api(route, body) {
  const r = await fetch(`/__curate/${route}`, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }))
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
  return j
}

const adapter = {
  all: () => (notesEnabled ? api('notes') : Promise.resolve([])),
  add: (note) => api('notes-add', { note }),
  update: (id, patch) => api('notes-update', { id, patch }),
  remove: (id) => api('notes-delete', { id }),
}
let notes = null
let loading = null
const subs = new Set()
const emit = () => subs.forEach((fn) => fn(notes))

function load() {
  if (!loading) {
    loading = adapter
      .all()
      .then((all) => {
        notes = all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        emit()
      })
      .catch((err) => {
        console.error('notes: load failed', err)
        notes = []
        emit()
      })
  }
  return loading
}

export function useNotes() {
  const [state, setState] = useState(notes)
  useEffect(() => {
    subs.add(setState)
    load()
    if (notes) setState(notes)
    return () => subs.delete(setState)
  }, [])
  return state || []
}

const newId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export async function addNote(target, { tags, text }) {
  const { preview, ...fields } = target // preview is for the sheet only
  const note = {
    id: newId(),
    ...fields,
    tags,
    text: text.trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
  }
  await adapter.add(note)
  notes = [note, ...(notes || [])]
  emit()
  return note
}

export async function updateNote(note, patch) {
  const next = { ...note, ...patch }
  await adapter.update(note.id, patch)
  notes = (notes || []).map((n) => (n.id === note.id ? next : n))
  emit()
}

export async function deleteNote(id) {
  await adapter.remove(id)
  notes = (notes || []).filter((n) => n.id !== id)
  emit()
}

// Note-anything mode: a note on whatever was clicked. Item notes made this way
// also carry `where` ({ route, what }) saying where the item was seen; page
// notes carry route, what, and src when an image was clicked.
// Does this note belong to this target? Item notes match on catalog and item,
// catalog notes on the catalog, subcategory notes on the subcategory.
export function matches(note, target) {
  if (note.kind !== target.kind || target.kind === 'page') return false
  if (target.kind === 'item') return note.catalogId === target.catalogId && note.itemId === target.itemId
  if (target.kind === 'catalog') return note.catalogId === target.catalogId
  return note.domainId === target.domainId && note.subId === target.subId
}

// Targets from the shapes pages already hold.
export const itemTarget = (catalogId, item) =>
  catalogId && item ? { kind: 'item', catalogId, itemId: item.id, label: item.name } : null

// A list entry carries `${catalogId}:${itemId}`; custom entries have no ref.
export function entryTarget(entry) {
  const ref = entry?.catalogItemRef
  if (!ref) return null
  const i = ref.indexOf(':')
  return { kind: 'item', catalogId: ref.slice(0, i), itemId: ref.slice(i + 1), label: entry.name }
}

export const catalogTarget = (catalog) =>
  catalog ? { kind: 'catalog', catalogId: catalog.id, label: catalog.name } : null

export const subTarget = (domainId, sub) =>
  sub ? { kind: 'subcategory', domainId, subId: sub.id, label: sub.name } : null
