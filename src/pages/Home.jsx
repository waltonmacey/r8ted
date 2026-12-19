// Landing. December 2026 (owner's pick, option A of the home mockups): the
// photo carousel from the new list page now leads the home page, showing the
// fixed set of lists in lib/featured.js (three key lists and one seasonal one)
// with tabs to switch between them, "Rank your own" to start one and "See
// R8ted's list" for the official take. This replaced the featured-list hero
// and its "Feature on home page" toggle. Below it, the domain cards keep the
// owner's layout D, now under a heading that says where to start.
//
// Accounts (December 2026): a signed-in user (or a guest with lists in this
// browser) gets a "Your lists" row at the bottom.

import DomainIcon from '../components/DomainIcon'
import SubIcon from '../components/SubIcon'
import { Link, useNavigate } from 'react-router-dom'
import ListLink from '../components/ListLink'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DOMAINS, getDomain } from '../lib/taxonomy'
import { useLists } from '../lib/useStored'
import { rankedEntries, entryImage, onImageError } from '../lib/entries'
import { useAuth } from '../lib/auth'
import { GUEST, isEditorial } from '../lib/storage'
import { useTitle } from '../lib/useTitle'
import { allCatalogs, getCatalog, loadCatalogs } from '../lib/catalogLoader'
import { HOME_LISTS } from '../lib/featured'
import { Fan, preloadFan } from '../components/TopicPhotos'

export default function Home() {
  const { user, firebaseEnabled } = useAuth()
  const [lists] = useLists()
  useTitle()
  const yours = firebaseEnabled
    ? lists
        .filter((l) => (user ? l.ownerId === user.uid : l.ownerId === GUEST))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    : []

  return (
    <div>
      <HomeCarousel lists={lists} />

      <section className="mt-12 sm:mt-14">
        <h2 className="font-display text-[1.75rem] font-semibold leading-tight sm:text-[2.25rem]">Pick a category to start ranking</h2>
        <p className="mt-2 font-body text-base text-on-surface-variant sm:text-[17px]">
          Choose a category, pick a topic, tap your favorites, then put them in order.
        </p>
      </section>
      <DomainSection lists={lists} />

      {yours.length > 0 && <YourLists lists={yours} guest={!user} />}
    </div>
  )
}

// ---- the home carousel ----

// Where a catalog lives: its first subcategory and that subcategory's domain.
function placeOf(catalog) {
  for (const d of DOMAINS) {
    const s = d.subcategories.find((x) => catalog.subcategories?.includes(x.id))
    if (s) return { domainId: d.id, subId: s.id }
  }
  return null
}

function HomeCarousel({ lists }) {
  const navigate = useNavigate()
  // Home ships without the catalogs; they arrive a moment later.
  const [ready, setReady] = useState(() => allCatalogs().length > 0)
  useEffect(() => {
    if (!ready) loadCatalogs().then(() => setReady(true), () => {})
  }, [ready])
  const [at, setAt] = useState(0)
  const start = useRef(null)

  const topics = ready
    ? HOME_LISTS.map((h) => {
        const catalog = getCatalog(h.id)
        const place = catalog && placeOf(catalog)
        return catalog && place ? { ...h, catalog, ...place } : null
      }).filter(Boolean)
    : []
  const k = topics.length ? at % topics.length : 0
  const topic = topics[k]

  useEffect(() => {
    if (topics.length > 1) for (const t of topics) preloadFan(t.catalog)
  }, [topics.length])

  // Reserve the height while the catalogs load, so the page does not jump.
  if (!topic) return <section aria-label="Featured lists" className="-mx-4 h-[39rem] border-b border-outline-variant sm:h-[47rem] lg:-mx-16" />

  const { catalog } = topic
  const rankTo = `/new/${topic.domainId}/${topic.subId}?catalog=${catalog.id}`
  const official = lists
    .filter((l) => l.catalogId === catalog.id && isEditorial(l) && l.visibility !== 'private' && rankedEntries(l.entries).length > 0)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0]
  const cover = catalog.items.find((i) => i.imageUrl)
  const move = (d) => setAt((k + d + topics.length) % topics.length)

  // A sideways swipe changes list; a plain tap starts ranking this one.
  function release(e) {
    if (start.current === null) return
    const d = e.clientX - start.current
    start.current = null
    if (Math.abs(d) < 8) navigate(rankTo)
    else if (topics.length > 1 && Math.abs(d) > 36) move(d < 0 ? 1 : -1)
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured lists"
      className="relative -mx-4 overflow-hidden border-b border-outline-variant pb-10 pt-8 sm:pb-14 sm:pt-11 lg:-mx-16"
    >
      {cover && (
        <img
          key={catalog.id}
          src={entryImage(cover)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-[0.16] blur-2xl saturate-[.6]"
        />
      )}
      <div className="relative flex flex-col items-center">
        <div className="px-4 text-center">
          <p className="font-body text-sm text-on-surface-variant">A personal ranking system</p>
          <h1 className="mt-1 font-display text-[2.125rem] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-[3rem]">
            Everything, R8ted.
          </h1>
        </div>

        <div role="group" aria-label="Featured lists" className="scroll-row mt-5 flex max-w-full gap-2 px-4 sm:mt-6 sm:flex-wrap sm:justify-center">
          {topics.map((t, i) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={i === k}
              onClick={() => setAt(i)}
              className={`focus-ring min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 font-body text-[15px] font-semibold transition-colors ${
                i === k
                  ? 'border-on-surface bg-on-surface text-background'
                  : 'border-outline-variant bg-background/60 text-on-surface-variant hover:border-on-surface hover:text-on-surface'
              }`}
            >
              {t.catalog.name}
              {t.seasonal && <span className={`ml-2 text-xs ${i === k ? 'text-[#8a5a00]' : 'text-[#ffba20]'}`}>Seasonal</span>}
            </button>
          ))}
        </div>

        <div
          className="mt-6 w-full cursor-pointer touch-pan-y select-none overflow-hidden sm:mt-7"
          onPointerDown={(e) => {
            if (e.button === 0) start.current = e.clientX
          }}
          onPointerUp={release}
          onPointerCancel={() => (start.current = null)}
          onPointerLeave={() => (start.current = null)}
        >
          <Fan key={catalog.id} catalog={catalog} />
        </div>

        <div className="mt-5 px-4 text-center sm:mt-6">
          <h2 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-white sm:text-[2.25rem]">
            {catalog.name}
          </h2>
          <p className="mt-1.5 font-body text-base text-on-surface-variant sm:text-[17px]">
            {catalog.tagline && <span className="block sm:inline">{catalog.tagline} </span>}
            <span className="block sm:inline">{catalog.items.length} to pick from.</span>
          </p>
        </div>
        <p role="status" className="sr-only">
          {catalog.name}, {k + 1} of {topics.length}
        </p>

        <div className="mt-5 flex w-full gap-2.5 px-4 sm:w-auto sm:gap-3">
          <Link to={rankTo} className="focus-ring btn-primary flex-1 text-center sm:flex-none">
            Rank your own
          </Link>
          {official && (
            <ListLink id={official.id} className="focus-ring btn-ghost flex-1 text-center sm:flex-none">
              See R8ted's<span className="hidden sm:inline"> list</span>
            </ListLink>
          )}
        </div>
      </div>
    </section>
  )
}

// ---- Your lists ----
// The viewer's newest lists, below the categories: each a row with the
// subcategory's icon in its domain color, the #1 pick's image beside it, then
// title, #1 and count. Six at most; See all opens #/me.
function YourLists({ lists, guest }) {
  return (
    <section className="mt-16">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-headline-md">
          <Link to="/me" className="focus-ring hover:text-secondary-container">Your lists</Link>
        </h2>
        <div className="flex items-baseline gap-4">
          {guest && (
            <span className="hidden font-body text-[13px] text-on-surface-variant sm:inline">
              Saved in this browser
            </span>
          )}
          <Link to="/me" className="focus-ring font-body text-xs text-secondary-container hover:text-secondary">
            See all{lists.length > 6 ? ` ${lists.length}` : ''} →
          </Link>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lists.slice(0, 6).map((l) => {
          const ranked = rankedEntries(l.entries)
          const top = ranked[0]
          const domain = getDomain(l.domainId)
          const accent = domain?.accent ?? '#ffffff'
          return (
            <ListLink
              key={l.id}
              id={l.id}
              className="focus-ring group flex items-center gap-3 rounded border border-outline-variant bg-surface-container p-3 transition-colors hover:border-[color:var(--a)]"
              style={{ '--a': accent }}
            >
              <span
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded"
                style={{ color: accent, background: `${accent}14`, border: `1px solid ${accent}40` }}
              >
                <SubIcon subId={l.subId} size={30} strokeWidth={2.2} />
              </span>
              <span className="h-14 w-11 shrink-0 overflow-hidden rounded-sm border border-outline-variant bg-surface-variant">
                {top && (
                  <img
                    src={entryImage(top)}
                    onError={onImageError(top)}
                    alt=""
                    loading="lazy"
                    className="img-muted h-full w-full object-cover"
                  />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-ui text-base font-bold leading-tight group-hover:text-[color:var(--a)]">
                  {l.title}
                </span>
                <span className="mt-0.5 block truncate font-body text-xs text-on-surface-variant">
                  {top ? `#1 ${top.name}` : 'Nothing ranked yet'}
                </span>
                <span className="mt-1 block truncate font-body text-[13px] text-outline">
                  {ranked.length} ranked
                  {l.visibility === 'private' ? ' / private' : ''}
                </span>
              </span>
            </ListLink>
          )
        })}
      </div>
    </section>
  )
}

// ---- Domain cards ----
//
// December 2026, owner note: "could we see a proof of concept where these
// subcategories are displayed in a different way, sleeker, maybe vertical or
// grouped to the side of the top level category name". Four layouts were
// tried side by side; the owner chose this one: the two-up card grid, a larger
// icon and name on the left, and the subcategories as a vertical column of
// pills on the right, each a link of its own. Every chip column, across all
// cards, takes the width of the widest chip anywhere, so the columns line up.
function DomainSection({ lists }) {
  const countFor = (d, s) => lists.filter((l) => l.domainId === d.id && (!s || l.subId === s.id)).length
  const plural = (n) => `${n} ${n === 1 ? 'list' : 'lists'}`
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => {
      el.style.removeProperty('--chip-w')
      const widths = [...el.querySelectorAll('[data-chips]')].map((c) => c.getBoundingClientRect().width)
      el.style.setProperty('--chip-w', `${Math.ceil(Math.max(0, ...widths))}px`)
    }
    measure()
    document.fonts?.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
    // Again when the lists arrive: the counts they add widen the chips.
  }, [lists])
  return (
    <section ref={ref} className="mt-6 grid gap-6 sm:grid-cols-2">
      {DOMAINS.map((d) => (
        <div
          key={d.id}
          className="relative grid grid-cols-1 items-center gap-5 rounded border border-outline-variant bg-surface-container p-5 sm:grid-cols-[1fr_auto] sm:p-6 [--knock:#1e2020]"
          style={{ '--a': d.accent }}
        >
          <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: d.accent }} />
          <Link to={`/domain/${d.id}`} className="group focus-ring flex items-center gap-4 self-stretch sm:flex-col sm:items-start sm:justify-center">
            {/* Phones: icon beside the name, chips full width underneath. */}
            <DomainIcon domainId={d.id} size={64} className="h-12 w-12 shrink-0 sm:h-16 sm:w-16" style={{ color: d.accent }} />
            <div>
              <h2 className="font-ui text-2xl font-bold leading-tight sm:text-3xl tracking-tight transition-colors group-hover:text-[color:var(--a)]">
                {d.name}
              </h2>
              <p className="mt-1 font-body text-[13px] text-outline">{plural(countFor(d))}</p>
            </div>
          </Link>
          <div data-chips className="flex w-full flex-col items-stretch gap-2 sm:w-[var(--chip-w,auto)]">
            {d.subcategories.map((s) => {
              const n = countFor(d, s)
              return (
                <Link
                  key={s.id}
                  to={`/sub/${d.id}/${s.id}`}
                  className="focus-ring inline-flex items-center justify-between gap-3 whitespace-nowrap rounded-full border border-outline-variant px-3.5 py-1.5 font-body text-[13px] text-on-surface-variant transition-colors hover:border-[color:var(--a)] hover:text-[color:var(--a)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <SubIcon subId={s.id} size={16} />
                    {s.name}
                  </span>
                  {n > 0 && <span className="text-outline">{n}</span>}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </section>
  )
}
