// Catalog-first list creation (core commitment). Setup form: title, tagline,
// 4 score labels inherited from subcategory defaults (editable), catalog picker.
// Catalog items land on the Bench until scored.
//
// PHASE 8 amends locked decision 4, which sent this form straight into a duel
// session: a catalog list now routes through #/pick/{listId} first, so the user
// chooses which items are worth ranking. Since December 2026 every catalog does,
// whatever its size, because the picker is also where the user chooses between
// arranging the list by hand and dueling.

import NoteButton from '../components/NoteButton'
import { catalogTarget, subTarget } from '../lib/notes'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { getDomain, getSubcategory } from '../lib/taxonomy'
import { catalogsForSubcategory, suggestKeyStat, itemRef, imageFields } from '../lib/catalogLoader'
import { getStorage } from '../lib/storage'
import { makeId } from '../lib/entries'
import { useAuth } from '../lib/auth'
import { openSignIn } from '../components/Nav'
import { NotFound } from './Domain'
import { useTitle } from '../lib/useTitle'

export default function NewList() {
  const { domainId, subId } = useParams()
  const navigate = useNavigate()
  const { firebaseEnabled, user, ready } = useAuth()
  const domain = getDomain(domainId)
  const sub = getSubcategory(domainId, subId)
  const catalogs = catalogsForSubcategory(subId)
  useTitle('New list')
  // "Rank it" links on the subcategory page arrive with ?catalog=<id>.
  const [params] = useSearchParams()
  const wanted = catalogs.find((c) => c.id === params.get('catalog'))
  const first = wanted ?? catalogs[0]

  // Title and tagline follow the chosen catalog until the user types their own.
  const [title, setTitle] = useState(first?.name ?? '')
  const [tagline, setTagline] = useState(first?.tagline ?? '')
  const [edited, setEdited] = useState({ title: false, tagline: false })
  const [labels, setLabels] = useState(sub ? sub.defaultScoreLabels.slice() : ['', '', '', ''])
  const [catalogId, setCatalogId] = useState(first?.id ?? '')

  function pickCatalog(c) {
    setCatalogId(c?.id ?? '')
    if (!edited.title) setTitle(c?.name ?? '')
    if (!edited.tagline) setTagline(c?.tagline ?? '')
  }
  const [busy, setBusy] = useState(false)

  if (!domain || !sub) return <NotFound label="subcategory" />
  const guest = firebaseEnabled && ready && !user

  async function create() {
    setBusy(true)
    const catalog = catalogs.find((c) => c.id === catalogId)
    const entries = (catalog?.items ?? []).map((item) => ({
      id: makeId(),
      name: item.name,
      blurb: '',
      keyStat: suggestKeyStat(item),
      ...imageFields(item),
      scores: null, // Bench until scored in the duel
      catalogItemRef: itemRef(catalog, item),
    }))
    const list = {
      id: makeId(),
      title: title.trim(),
      tagline: tagline.trim(),
      domainId,
      subId,
      scoreLabels: labels.map((l) => l.trim() || '-'),
      catalogId: catalog?.id ?? null,
      entries,
    }
    await getStorage().saveList(list)
    // Two or more go to the picker, which offers Arrange or Duel.
    if (entries.length >= 2) navigate(`/pick/${list.id}`)
    else navigate(`/list/${list.id}`)
  }

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to={`/sub/${domainId}/${subId}`} className="focus-ring hover:text-on-surface">
          {sub.name}
        </Link>{' '}
        / New list
      </p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">New list</h1>
      {guest && (
        <p className="mt-3 max-w-xl font-body text-sm text-on-surface-variant">
          You're not signed in, so this list will be saved in this browser.{' '}
          <button onClick={() => openSignIn()} className="focus-ring underline underline-offset-4 hover:text-on-surface">
            Sign in
          </button>{' '}
          to keep it on your account. Lists you make now move over when you do.
        </p>
      )}

      <div className="mt-10 max-w-xl space-y-6">
        <Field label="Title">
          <input value={title} onChange={(e) => { setTitle(e.target.value); setEdited((x) => ({ ...x, title: true })) }} className={inp} placeholder="Point Guards" />
        </Field>
        <Field label="Tagline">
          <input value={tagline} onChange={(e) => { setTagline(e.target.value); setEdited((x) => ({ ...x, tagline: true })) }} className={inp} placeholder="The floor generals, ranked." />
        </Field>
        <div>
          <span className="eyebrow">Score labels (inherited from {sub.name}, editable)</span>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {labels.map((l, i) => (
              <input
                key={i}
                value={l}
                onChange={(e) =>
                  setLabels((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))
                }
                className={inp}
              />
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow">Catalog</span>
            <NoteButton target={subTarget(domainId, sub)} />
          </div>
          {catalogs.length === 0 ? (
            <p className="mt-2 font-body text-sm text-on-surface-variant">
              No catalog is tagged to {sub.name} yet. The list will start empty; add entries with + Custom.
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {catalogs.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded border border-outline-variant bg-surface-container px-4 py-3 hover:border-secondary-container">
                  <input
                    type="radio"
                    name="catalog"
                    checked={catalogId === c.id}
                    onChange={() => pickCatalog(c)}
                  />
                  <span className="min-w-0">
                    <span className="block font-ui text-sm font-medium">{c.name}</span>
                    {c.tagline && <span className="block truncate font-body text-xs text-on-surface-variant">{c.tagline}</span>}
                  </span>
                  <span className="ml-auto shrink-0 font-body text-xs text-on-surface-variant">{c.items.length} items</span>
                  <NoteButton target={catalogTarget(c)} variant="overlay" />
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-3 rounded border border-outline-variant bg-surface-container px-4 py-3 hover:border-secondary-container">
                <input type="radio" name="catalog" checked={catalogId === ''} onChange={() => pickCatalog(null)} />
                <span className="font-ui text-sm font-medium">No catalog</span>
                <span className="ml-auto font-body text-xs text-on-surface-variant">start empty</span>
              </label>
            </div>
          )}
        </div>
        <button
          onClick={create}
          disabled={busy || !title.trim() || !ready}
          className="focus-ring btn-primary disabled:opacity-40"
        >
          {!catalogId
            ? 'Create list'
            : 'Create and pick contenders'}
        </button>
      </div>
    </div>
  )
}

// 16px on phones: iOS zooms the page into any field smaller than that.
const inp =
  'focus-ring w-full min-w-0 border border-outline-variant bg-background px-3 py-2 font-body text-base text-on-surface placeholder:text-on-surface-variant sm:text-sm'

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="eyebrow">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  )
}
