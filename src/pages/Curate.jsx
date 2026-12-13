// Curation studio: edit catalogs and pick their images, saving straight into
// src/catalogs/*.json. Talks to scripts/curate-plugin.mjs, which only exists
// under `npm run dev`, so on the live site this page explains itself instead.
//
//   #/admin/curate             every catalog, with image coverage
//   #/admin/curate/:catalogId  one catalog: items, their data, their images
//
// Per item: rename, edit meta (the key stat details), pin a Wikipedia article,
// set a search phrase, browse image options (the article's lead image,
// Wikidata image and logo, and the other free images in the article), search
// articles and Wikimedia Commons by any phrase, click an option to make it the
// primary image, mark it as having no image, reorder, delete. New items can be
// added at the bottom. Nothing goes live until it is committed and shipped.

import NoteButton from '../components/NoteButton'
import { catalogTarget, useNotes } from '../lib/notes'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { DOMAINS } from '../lib/taxonomy'
import { placeholderImage } from '../lib/entries'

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

const input =
  'focus-ring w-full rounded-sm border border-outline-variant bg-surface-container-low px-2.5 py-1.5 font-body text-sm text-on-surface'
const small = 'font-mono text-[10px] uppercase tracking-[0.1em]'
const chip = `focus-ring rounded-sm border border-outline-variant px-2.5 py-1 ${small} text-on-surface-variant hover:border-on-surface hover:text-on-surface disabled:opacity-40`

export default function Curate() {
  const { catalogId } = useParams()
  const { isAdmin: canEdit } = useAuth()
  if (!import.meta.env.DEV)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">The studio runs locally.</h1>
        <p className="mt-2 max-w-xl font-body text-on-surface-variant">
          It saves into the catalog files on your machine, so it only works under <code>npm run dev</code>. Open it there
          at <code>localhost:5173/r8ted/#/admin/curate</code>, then commit and run <code>npm run ship</code>.
        </p>
      </div>
    )
  if (!canEdit)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Admin only.</h1>
        <p className="mt-2 font-body text-on-surface-variant">Sign in as the admin to curate.</p>
      </div>
    )
  return catalogId ? <CatalogStudio key={catalogId} catalogId={catalogId} /> : <CatalogIndex />
}

// ---- index ----

function CatalogIndex() {
  const [cats, setCats] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    api('catalogs').then(setCats, (e) => setError(e.message))
  }, [])
  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/admin/images" className="focus-ring hover:text-on-surface">
          Admin
        </Link>{' '}
        / Curate
      </p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Curation studio</h1>
      <p className="mt-3 max-w-2xl font-body text-sm text-on-surface-variant">
        Pick a catalog to edit its items and choose their images. Saves go straight into the catalog files; commit and
        ship to publish.
      </p>
      <NewCatalog />
      {error && <p className="mt-6 font-body text-sm text-error">{error}</p>}
      {!cats && !error && <p className={`mt-6 ${small} text-on-surface-variant`}>Loading</p>}
      {cats && (
        <div className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map((c) => (
            <Link
              key={c.id}
              to={`/admin/curate/${c.id}`}
              className="focus-ring flex items-center justify-between gap-3 rounded-sm border border-outline-variant bg-surface-container px-4 py-3 hover:border-on-surface"
            >
              <span className="font-body text-sm text-on-surface">{c.name}</span>
              <span className={`${small} ${c.withImages === c.count ? 'text-on-surface-variant' : 'text-outline'}`}>
                {c.withImages}/{c.count}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

// ---- one catalog ----

function CatalogStudio({ catalogId }) {
  const [cat, setCat] = useState(null)
  const [error, setError] = useState(null)
  const [newName, setNewName] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [subsNote, setSubsNote] = useState('')
  const subsRef = useRef([])
  const subsSeq = useRef(0)
  const subsChain = useRef(Promise.resolve())
  // Everything saves as it happens (fields on blur, buttons on click), so the
  // page says so and shows the last save, rather than offering a Save button.
  const [status, setStatus] = useState({ saving: 0, at: null, error: null })
  const track = async (fn) => {
    setStatus((s) => ({ ...s, saving: s.saving + 1, error: null }))
    try {
      const out = await fn()
      setStatus((s) => ({ ...s, saving: s.saving - 1, at: new Date() }))
      return out
    } catch (e) {
      setStatus((s) => ({ ...s, saving: s.saving - 1, error: e.message }))
      throw e
    }
  }

  const reload = () => api(`catalog?id=${encodeURIComponent(catalogId)}`).then(setCat, (e) => setError(e.message))
  // Image sources beyond Wikimedia (TMDB, TheSportsDB, Cover Art Archive):
  // the ones that suit this catalog are searched automatically.
  const [sources, setSources] = useState({ suggested: [], all: [] })
  useEffect(() => {
    api(`sources?catalog=${encodeURIComponent(catalogId)}`).then(setSources, () => {})
  }, [catalogId, cat?.subcategories?.join()])
  useEffect(() => {
    subsSeq.current = 0
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogId])

  if (cat && subsSeq.current === 0) subsRef.current = cat.subcategories

  if (error) return <p className="py-20 font-body text-error">{error}</p>
  if (!cat) return <p className={`py-20 ${small} text-on-surface-variant`}>Loading</p>

  const replaceItem = (item) => setCat((c) => ({ ...c, items: c.items.map((i) => (i.id === item.id ? item : i)) }))

  async function patchCatalog(patch) {
    try {
      setCat(await track(() => api('catalog', { catalog: cat.id, patch })))
    } catch {
      // shown in the status bar
    }
  }
  function toggleSub(id) {
    const cur = subsRef.current
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
    if (!next.length) {
      setSubsNote('A catalog needs at least one subcategory.')
      return
    }
    setSubsNote('')
    subsRef.current = next
    setCat((c) => ({ ...c, subcategories: next }))
    const n = ++subsSeq.current
    subsChain.current = subsChain.current
      .then(() => track(() => api('catalog', { catalog: cat.id, patch: { subcategories: next } })))
      .then((saved) => {
        if (n === subsSeq.current) setCat((c) => ({ ...c, subcategories: saved.subcategories }))
      })
      .catch(() => {})
  }
  async function addItem() {
    if (!newName.trim()) return
    const item = await track(() => api('add-item', { catalog: cat.id, name: newName }))
    setCat((c) => ({ ...c, items: [...c.items, item] }))
    setNewName('')
  }
  async function move(id, dir) {
    await track(() => api('move-item', { catalog: cat.id, item: id, dir }))
    reload()
  }
  async function remove(id) {
    await track(() => api('delete-item', { catalog: cat.id, item: id }))
    setCat((c) => ({ ...c, items: c.items.filter((i) => i.id !== id) }))
  }

  const shown = onlyMissing ? cat.items.filter((i) => !i.imageUrl) : cat.items
  const have = cat.items.filter((i) => i.imageUrl).length

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/admin/curate" className="focus-ring hover:text-on-surface">
          Curate
        </Link>{' '}
        / {cat.id}
      </p>
      <SaveBar status={status} />
      <OpenNotes catalog={cat} />
      <input
        defaultValue={cat.name}
        onBlur={(e) => e.target.value.trim() !== cat.name && patchCatalog({ name: e.target.value })}
        className="focus-ring mt-3 w-full bg-transparent font-display text-headline-lg-mobile outline-none sm:text-headline-lg"
        aria-label="Catalog name"
      />
      <input
        key={`tagline-${cat.id}`}
        defaultValue={cat.tagline || ''}
        onBlur={(e) => e.target.value.trim() !== (cat.tagline || '') && patchCatalog({ tagline: e.target.value })}
        placeholder="Tagline, e.g. Served cold, ranked."
        className="focus-ring mt-1 w-full bg-transparent font-body text-base text-on-surface-variant outline-none placeholder:text-outline"
        aria-label="Catalog tagline"
      />
      {/* Subcategories decide which New List pages offer this catalog. A click
          flips the chip at once and saves the whole set; saves go out in
          order and the latest set always wins, so quick clicks cannot undo
          each other. */}
      <div className="mt-4 rounded border border-outline-variant p-3">
        <p className={`${small} text-on-surface-variant`}>
          Shown in these subcategories: click to add or remove. {subsNote}
        </p>
        <div className="mt-3 flex flex-col gap-2.5">
          {DOMAINS.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-1.5">
              <span className={`${small} w-36 shrink-0 text-outline`}>{d.name}</span>
              {d.subcategories.map((s) => {
                const on = cat.subcategories.includes(s.id)
                return (
                  <button
                    key={s.id}
                    aria-pressed={on}
                    onClick={() => toggleSub(s.id)}
                    className={`focus-ring rounded-sm border px-2.5 py-1 ${small} transition-colors ${
                      on
                        ? 'border-on-surface bg-on-surface text-background'
                        : 'border-outline-variant text-on-surface-variant hover:border-on-surface hover:text-on-surface'
                    }`}
                  >
                    {on ? '✓ ' : '+ '}
                    {s.name}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <span className={`${small} text-on-surface-variant`}>
          {cat.items.length} items / {have} with images
        </span>
        <label className={`${small} flex items-center gap-1.5 text-on-surface-variant`}>
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          only missing
        </label>
        <span className={`${small} text-outline`}>The first subcategory sets the search hint.</span>
      </div>

      <div className="mt-6 space-y-3">
        {shown.map((item) => (
          <ItemRow
            key={item.id}
            catalog={cat}
            item={item}
            index={cat.items.indexOf(item)}
            count={cat.items.length}
            onChange={replaceItem}
            sources={sources}
            track={track}
            onMove={move}
            onDelete={remove}
          />
        ))}
      </div>

      <BulkAdd
        catalog={cat}
        track={track}
        onAdded={(item) => setCat((c) => (c.items.some((i) => i.id === item.id) ? c : { ...c, items: [...c.items, item] }))}
        onChange={replaceItem}
      />

      <div className="mt-4 flex max-w-xl gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addItem()}
          placeholder="New item name"
          className={input}
        />
        <button onClick={addItem} className="focus-ring btn-primary shrink-0">
          Add without image
        </button>
      </div>
    </div>
  )
}

// ---- bulk add ----
//
// Paste names, one per line ("Notting Hill (1999)" pins the year). Each goes
// to /__curate/auto-add in turn, which adds the item and applies the best
// image it finds: a TMDB poster for film and TV, otherwise the Wikipedia lead
// image (TheSportsDB as a fallback for athletes and teams). Rows marked
// unsure show the other options; a click swaps the image.

const STATUS = {
  exact: ['Matched', 'border-secondary-container text-secondary-container'],
  unsure: ['Check this', 'border-tertiary text-tertiary'],
  none: ['No image', 'border-error text-error'],
  duplicate: ['Already in catalog', 'border-outline-variant text-on-surface-variant'],
  error: ['Failed', 'border-error text-error'],
  pending: ['Working', 'border-outline-variant text-outline'],
}

function BulkAdd({ catalog, track, onAdded, onChange }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false)
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const subs = catalog.subcategories || []
  const source = subs.some((s) => s === 'movies' || s === 'tv-anime')
    ? 'TMDB'
    : subs.includes('books-comics')
      ? 'Open Library (add "by Author" to pin the book)'
      : 'Wikipedia'

  async function run() {
    if (!lines.length || busy) return
    setBusy(true)
    const start = rows.length
    setRows((r) => [...r, ...lines.map((line) => ({ line, status: 'pending' }))])
    setText('')
    for (let i = 0; i < lines.length; i++) {
      let row
      try {
        const out = await track(() => api('auto-add', { catalog: catalog.id, line: lines[i] }))
        row = { line: lines[i], ...out }
        if (out.status !== 'duplicate') onAdded(out.item)
      } catch (e) {
        row = { line: lines[i], status: 'error', note: e.message }
      }
      setRows((r) => r.map((x, j) => (j === start + i ? row : x)))
    }
    setBusy(false)
  }

  async function swap(idx, option) {
    const row = rows[idx]
    const item = await track(() =>
      api('select', {
        catalog: catalog.id,
        item: row.item.id,
        file: option.file,
        credit: option.credit,
        source: option.source,
        thumb: option.thumb,
      })
    )
    onChange(item)
    setRows((r) => r.map((x, j) => (j === idx ? { ...x, item, status: 'exact', picked: option.file } : x)))
  }

  const counts = rows.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {})

  return (
    <section className="mt-10 rounded border border-outline-variant p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-headline-md">Bulk add</h2>
        <span className={`${small} text-outline`}>Images from {source}. Add (1999) after a title to pin the year.</span>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={'One per line\nNotting Hill (1999)\nWhen Harry Met Sally\nCrazy Rich Asians'}
        className={`${input} mt-3 font-mono`}
      />
      <div className="mt-2 flex items-center gap-3">
        <button onClick={run} disabled={busy || !lines.length} className="focus-ring btn-primary disabled:opacity-40">
          {busy ? 'Adding…' : `Add ${lines.length || ''} with images`}
        </button>
        {rows.length > 0 && (
          <span className={`${small} text-on-surface-variant`}>
            {Object.entries(counts)
              .map(([k, n]) => `${n} ${STATUS[k][0].toLowerCase()}`)
              .join(' / ')}
          </span>
        )}
        {rows.length > 0 && !busy && (
          <button onClick={() => setRows([])} className={chip}>
            Clear results
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <ul className="mt-4 divide-y divide-outline-variant border-t border-outline-variant">
          {rows.map((r, idx) => {
            const [label, cls] = STATUS[r.status] || STATUS.error
            const img = r.item?.imageUrl
            return (
              <li key={idx} className="py-3">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded-sm border border-outline-variant bg-surface-variant">
                    {img && <img src={img.startsWith('http') ? img : `${import.meta.env.BASE_URL}${img}?v=${r.picked || ''}`} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-body text-sm text-on-surface">{r.item?.name || r.line}</p>
                    <p className={`truncate ${small} text-outline`}>
                      {[r.item?.meta && Object.values(r.item.meta).join(' / '), r.note].filter(Boolean).join(' — ')}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-sm border px-2 py-0.5 ${small} ${cls}`}>{label}</span>
                </div>
                {r.status === 'unsure' && r.options?.length > 1 && (
                  <Grid items={r.options} current={r.picked || r.item?.imageFile} onPick={(o) => swap(idx, o)} />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ---- new catalog ----

function NewCatalog() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [sub, setSub] = useState('movies')
  const [tagline, setTagline] = useState('')
  const [error, setError] = useState('')
  async function create() {
    setError('')
    try {
      const cat = await api('new-catalog', { name, subcategory: sub, tagline })
      navigate(`/admin/curate/${cat.id}`)
    } catch (e) {
      setError(e.message)
    }
  }
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className={`${chip} mt-6`}>
        + New catalog
      </button>
    )
  return (
    <div className="mt-6 grid max-w-2xl gap-2 rounded border border-outline-variant p-4 sm:grid-cols-2">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Rom Coms" className={input} />
      <select value={sub} onChange={(e) => setSub(e.target.value)} className={input}>
        {DOMAINS.map((d) => (
          <optgroup key={d.id} label={d.name}>
            {d.subcategories.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Tagline (optional)" className={`${input} sm:col-span-2`} />
      <div className="flex items-center gap-3 sm:col-span-2">
        <button onClick={create} disabled={!name.trim()} className="focus-ring btn-primary disabled:opacity-40">
          Create and add items
        </button>
        <button onClick={() => setOpen(false)} className={chip}>
          Cancel
        </button>
        {error && <span className="font-body text-sm text-error">{error}</span>}
      </div>
    </div>
  )
}

// ---- one item ----

// Sticky line under the nav: saving, saved at, or the last error.
function SaveBar({ status }) {
  const text = status.error
    ? `Not saved: ${status.error}`
    : status.saving > 0
      ? 'Saving…'
      : status.at
        ? `All changes saved / last at ${status.at.toLocaleTimeString()}`
        : 'Changes save automatically: fields when you leave them, buttons when clicked'
  return (
    <div className="sticky top-16 z-10 -mx-4 mb-2 border-b border-outline-variant bg-background/95 px-4 py-2 backdrop-blur lg:-mx-16 lg:px-16">
      <p className={`${small} ${status.error ? 'text-error' : status.saving ? 'text-on-surface' : 'text-on-surface-variant'}`}>
        {text}
      </p>
    </div>
  )
}

function ItemRow({ catalog, item, index, count, onChange, onMove, onDelete, track, sources }) {
  const [extra, setExtra] = useState({}) // source id -> { files, error, loading }
  const loadExtra = (p, ids) =>
    ids.forEach((id) => {
      setExtra((x) => ({ ...x, [id]: { ...x[id], loading: true, error: null } }))
      api('source', { catalog: catalog.id, source: id, phrase: p }).then(
        (r) => setExtra((x) => ({ ...x, [id]: { files: r.files, phrase: p } })),
        (e) => setExtra((x) => ({ ...x, [id]: { error: e.message, phrase: p } })),
      )
    })
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [options, setOptions] = useState(null) // { article, candidates, articles }
  const [found, setFound] = useState(null) // { articles, files } from a phrase search
  const [phrase, setPhrase] = useState(item.search || item.name)
  const [bust, setBust] = useState(0)
  const [armed, setArmed] = useState(false)
  const [meta, setMeta] = useState(Object.entries(item.meta || {}))

  const [saved, setSaved] = useState(false)
  async function run(label, fn) {
    setBusy(label)
    setError(null)
    const saving = label.startsWith('Saving')
    try {
      const out = await (saving ? track(fn) : fn())
      if (saving) {
        setSaved(true)
        setTimeout(() => setSaved(false), 1800)
      }
      return out
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(null)
    }
  }

  const loadOptions = (title) =>
    run('Loading options', async () => {
      setOptions(await api('candidates', { catalog: catalog.id, item: item.id, title }))
    })

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && !options) {
      loadOptions()
      loadExtra(item.search || item.name, sources.suggested)
    }
  }

  const search = () => searchFor(phrase)
  // Opens the options panel and shows results for a phrase. Used by the
  // panel's search box and by the item's Search phrase field.
  const searchFor = (p) =>
    run('Searching', async () => {
      setPhrase(p)
      setOpen(true)
      loadExtra(p, sources.suggested)
      setFound(await api('search', { catalog: catalog.id, phrase: p }))
    })

  const choose = (cand, { wiki, search: phraseUsed } = {}) =>
    run('Saving image', async () => {
      const next = await api('select', {
        catalog: catalog.id,
        item: item.id,
        file: cand.file,
        credit: cand.credit,
        source: cand.source,
        thumb: cand.thumb,
        wiki,
        search: phraseUsed,
      })
      onChange(next)
      setBust(Date.now())
    })

  const saveOwn = (body) =>
    run('Saving image', async () => {
      onChange(await api('own-image', { catalog: catalog.id, item: item.id, ...body }))
      setBust(Date.now())
    })

  const patch = (p) =>
    run('Saving', async () => {
      onChange(await api('item', { catalog: catalog.id, item: item.id, patch: p }))
      // A newly pinned article means the open options are stale.
      if (p.wiki !== undefined) {
        setOptions(null)
        if (open) setOptions(await api('candidates', { catalog: catalog.id, item: item.id }))
      }
    })

  const noImage = () =>
    run('Saving', async () => {
      onChange(await api('no-image', { catalog: catalog.id, item: item.id }))
    })

  const src = item.imageUrl
    ? `${item.imageUrl}${item.imageUrl.startsWith('img/') && bust ? `?v=${bust}` : ''}`
    : placeholderImage(item.name)

  return (
    <section className="rounded-lg border border-outline-variant bg-surface-container p-3">
      <div className="flex gap-4">
        <button onClick={toggle} className="focus-ring w-24 shrink-0" title="Show image options">
          <div
            className={`aspect-[4/5] overflow-hidden rounded-sm border ${
              item.imageUrl ? 'border-outline-variant' : 'border-dashed border-outline'
            }`}
          >
            <img src={src} alt={item.name} className="h-full w-full object-cover" />
          </div>
          <span className={`mt-1 block ${small} text-on-surface-variant`}>{open ? 'hide' : 'options'}</span>
        </button>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <input
              defaultValue={item.name}
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== item.name && patch({ name: e.target.value })}
              className={`${input} font-semibold`}
              aria-label="Name"
            />
            <span className={`shrink-0 ${small} text-outline`} title="Permanent id">
              {item.id}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className={`${small} text-outline`}>Wikipedia article</span>
              <input
                defaultValue={item.wiki || ''}
                onBlur={(e) => e.target.value.trim() !== (item.wiki || '') && patch({ wiki: e.target.value })}
                placeholder="not pinned"
                className={input}
              />
            </label>
            <label className="block">
              <span className={`${small} text-outline`}>Search phrase</span>
              <input
                defaultValue={item.search || ''}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v === (item.search || '')) return
                  patch({ search: v })
                  if (v) searchFor(v)
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                placeholder="uses the name / type a phrase to search"
                className={input}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            {meta.map(([k, v], i) => (
              <span key={i} className="flex gap-1">
                <input
                  value={k}
                  onChange={(e) => setMeta(meta.map((m, j) => (j === i ? [e.target.value, m[1]] : m)))}
                  onBlur={() => patch({ meta: Object.fromEntries(meta) })}
                  className={`${input} w-28`}
                  aria-label="Detail label"
                />
                <input
                  value={v}
                  onChange={(e) => setMeta(meta.map((m, j) => (j === i ? [m[0], e.target.value] : m)))}
                  onBlur={() => patch({ meta: Object.fromEntries(meta) })}
                  className={`${input} w-40`}
                  aria-label="Detail value"
                />
              </span>
            ))}
            <button onClick={() => setMeta([...meta, ['', '']])} className={chip}>
              + detail
            </button>
          </div>

          <p className={`truncate ${small} text-outline`} title={item.imageCredit || ''}>
            {item.noImage ? 'marked: no image' : item.imageCredit || (item.imageUrl ? 'external image' : 'no image yet')}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div className="flex gap-1">
            <button onClick={() => onMove(item.id, -1)} disabled={index === 0} className={chip} aria-label="Move up">
              ↑
            </button>
            <button onClick={() => onMove(item.id, 1)} disabled={index === count - 1} className={chip} aria-label="Move down">
              ↓
            </button>
          </div>
          <button onClick={noImage} disabled={item.noImage} className={chip}>
            No image
          </button>
          <button
            onClick={() => (armed ? onDelete(item.id) : setArmed(true))}
            onBlur={() => setArmed(false)}
            className={`${chip} ${armed ? 'border-error text-error' : ''}`}
          >
            {armed ? 'Confirm delete' : 'Delete'}
          </button>
        </div>
      </div>

      {(busy || error || saved) && (
        <p className={`mt-2 ${small} ${error ? 'text-error' : saved && !busy ? 'text-secondary-container' : 'text-on-surface-variant'}`}>
          {error || (busy ? `${busy}…` : 'Saved')}
        </p>
      )}

      {open && (
        <div className="mt-3 border-t border-outline-variant pt-3">
          {options?.article && (
            <p className={`${small} text-on-surface-variant`}>
              From{' '}
              <a
                href={`https://en.wikipedia.org/wiki/${encodeURIComponent(options.article.title.replace(/ /g, '_'))}`}
                target="_blank"
                rel="noreferrer"
                className="text-on-surface underline underline-offset-2"
              >
                {options.article.title}
              </a>{' '}
              {options.article.desc && `/ ${options.article.desc}`}
            </p>
          )}
          {options && options.candidates.length === 0 && (
            <p className={`${small} text-outline`}>No free images in this article. Try a search below.</p>
          )}
          <Grid
            items={options?.candidates || []}
            current={item.imageFile}
            onPick={(c) => choose(c, { wiki: options.article?.title })}
          />

          {options?.articles?.length > 1 && (
            <div className="mt-3">
              <p className={`${small} text-outline`}>Other articles</p>
              <ArticleList articles={options.articles.slice(1)} onPick={(a) => loadOptions(a.title)} />
            </div>
          )}

          <div className="mt-4 flex max-w-xl gap-2">
            <input
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search()}
              placeholder="Search Wikipedia and Commons"
              className={input}
            />
            <button onClick={search} className="focus-ring btn-ghost shrink-0">
              Search
            </button>
          </div>
          {sources.all.map(({ id, name }) => {
            const r = extra[id]
            const suggested = sources.suggested.includes(id)
            if (!r && !suggested) return null
            return (
              <div key={id} className="mt-4">
                <p className={`${small} text-outline`}>
                  {name}
                  {r?.phrase && ` / "${r.phrase}"`}
                  {r?.loading && ' / loading…'}
                  {r?.files && r.files.length === 0 && ' / nothing found'}
                </p>
                {r?.error && <p className={`${small} text-error`}>{r.error}</p>}
                <Grid items={r?.files || []} current={item.imageFile} onPick={(c) => choose(c)} />
              </div>
            )
          })}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`${small} text-outline`}>Also search "{phrase}" on</span>
            {sources.all.map(({ id, name }) => (
              <button key={id} onClick={() => loadExtra(phrase, [id])} className={chip}>
                {name}
              </button>
            ))}
          </div>

          <OwnImage onSave={saveOwn} disabled={!!busy} />
          {found && (
            <div className="mt-3 space-y-3">
              {found.articles.length > 0 && (
                <div>
                  <p className={`${small} text-outline`}>Articles: open one to see its images</p>
                  <ArticleList articles={found.articles} onPick={(a) => loadOptions(a.title)} />
                </div>
              )}
              <div>
                <p className={`${small} text-outline`}>Commons files</p>
                {found.files.length === 0 && <p className={`${small} text-outline`}>none</p>}
                <Grid items={found.files} current={item.imageFile} onPick={(c) => choose(c, { search: phrase })} />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

// Your own image: paste an image URL, paste a copied image (Ctrl+V), or drop
// or choose a file. A credit is required, as for every self-hosted image.
function OwnImage({ onSave, disabled }) {
  const [url, setUrl] = useState('')
  const [data, setData] = useState(null) // { name, dataUrl }
  const [credit, setCredit] = useState('')
  const [logo, setLogo] = useState(false)
  const [over, setOver] = useState(false)

  function takeFile(file) {
    if (!file || !file.type.startsWith('image/')) return
    const r = new FileReader()
    r.onload = () => {
      setData({ name: file.name || 'pasted image', dataUrl: r.result })
      setUrl('')
    }
    r.readAsDataURL(file)
  }
  function onPaste(e) {
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'))
    if (file) {
      e.preventDefault()
      takeFile(file)
    }
  }
  function urlChange(v) {
    setUrl(v)
    setData(null)
    if (!credit) {
      try {
        setCredit(`via ${new URL(v).hostname.replace(/^www\./, '')}`)
      } catch {
        // not a URL yet
      }
    }
  }
  const preview = data?.dataUrl || (/^https?:\/\//.test(url) ? url : null)
  const ready = (data || preview) && credit.trim()
  async function save() {
    await onSave(data ? { data: data.dataUrl, credit, logo } : { url, credit, logo })
    setUrl('')
    setData(null)
    setCredit('')
    setLogo(false)
  }

  return (
    <div
      onPaste={onPaste}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        takeFile(e.dataTransfer.files?.[0])
      }}
      className={`mt-4 flex max-w-2xl gap-3 rounded border border-dashed p-3 ${over ? 'border-on-surface bg-surface-container-high' : 'border-outline-variant'}`}
    >
      <div className="aspect-[4/5] w-16 shrink-0 overflow-hidden rounded-sm border border-outline-variant bg-surface">
        {preview && <img src={preview} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className={`${small} text-outline`}>Your own image: paste a URL, paste a copied image, or drop / choose a file</p>
        <div className="flex gap-2">
          <input
            value={data ? data.name : url}
            onChange={(e) => urlChange(e.target.value)}
            placeholder="https://… image URL"
            className={input}
          />
          <label className={`${chip} shrink-0 cursor-pointer`}>
            File
            <input type="file" accept="image/*" className="hidden" onChange={(e) => takeFile(e.target.files?.[0])} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={credit}
            onChange={(e) => setCredit(e.target.value)}
            placeholder="Credit (required), e.g. Photo: Jane Doe / via example.com"
            className={`${input} min-w-0 flex-1`}
          />
          <label className={`${small} flex items-center gap-1 text-on-surface-variant`} title="Fit the whole image on a plain ground instead of cropping">
            <input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} /> logo
          </label>
          <button onClick={save} disabled={!ready || disabled} className="focus-ring btn-ghost shrink-0 disabled:opacity-40">
            Use this image
          </button>
        </div>
      </div>
    </div>
  )
}

function Grid({ items, current, onPick }) {
  if (!items.length) return null
  return (
    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
      {items.map((c) => (
        <button
          key={c.file}
          onClick={() => onPick(c)}
          title={`${c.file}\n${c.credit}`}
          className={`focus-ring group text-left ${c.file === current ? 'ring-2 ring-secondary-container' : ''} rounded-sm`}
        >
          <div className="aspect-[4/5] overflow-hidden rounded-sm border border-outline-variant bg-surface-variant">
            <img
              src={c.thumb}
              alt=""
              loading="lazy"
              // Cover Art Archive has no art for some releases; hide those.
              onError={(e) => (e.currentTarget.closest('button').style.display = 'none')}
              className={`h-full w-full group-hover:opacity-80 ${
                /^(badge|logo|cutout|render|jersey|banner|backdrop)/.test(c.from || '') ? 'object-contain' : 'object-cover'
              }`}
            />
          </div>
          <span className={`mt-0.5 block truncate ${small} text-outline`}>
            {c.file === current ? 'primary' : c.from || 'option'}
          </span>
        </button>
      ))}
    </div>
  )
}

function ArticleList({ articles, onPick }) {
  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {articles.map((a) => (
        <button
          key={a.title}
          onClick={() => onPick(a)}
          className="focus-ring flex max-w-xs items-center gap-2 rounded-sm border border-outline-variant px-2 py-1 text-left hover:border-on-surface"
        >
          {a.thumb && <img src={a.thumb} alt="" className="h-8 w-8 shrink-0 rounded-sm object-cover" />}
          <span className="min-w-0">
            <span className="block truncate font-body text-xs text-on-surface">{a.title}</span>
            <span className={`block truncate ${small} text-outline`}>{a.desc}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

// The owner's open notes on this catalog and its items, so they are in view
// while working on it here.
function OpenNotes({ catalog }) {
  const notes = useNotes().filter((n) => n.status === 'open' && n.kind !== 'subcategory' && n.catalogId === catalog.id)
  return (
    <div className="mt-3 rounded border border-outline-variant bg-surface-container px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-outline">
          {notes.length ? `${notes.length} open note${notes.length > 1 ? 's' : ''}` : 'No open notes'}
        </p>
        <NoteButton target={catalogTarget(catalog)} />
      </div>
      {notes.length > 0 && (
        <ul className="mt-2 space-y-1">
          {notes.map((n) => (
            <li key={n.id} className="font-body text-sm">
              <span className="font-semibold">{n.kind === 'item' ? n.label : 'Whole list'}</span>
              {n.tags.length > 0 && <span className="ml-2 font-mono text-[10px] uppercase text-tertiary">{n.tags.join(' · ')}</span>}
              {n.text && <span className="ml-2 text-on-surface-variant">{n.text}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
