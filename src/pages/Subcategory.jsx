// Subcategory page (December 2026 redesign, chosen on the concepts canvas
// https://claude.ai/artifact/C4Q5JB7uonNAmsGcn6RHdw). One page, four views
// picked with pills and kept in the URL (?view=, ?catalog=):
//
//  - All: one card per catalog. The official list is its face; everyone's
//    lists ("takes") stack behind it with their #1 picks, and your own take
//    sits on the card. Clicking a catalog opens Compare on it.
//  - Explore: the official lists cycle in a banner (dots to jump, hover to
//    pause; official only for now, owner decision), then the newest lists
//    from everyone.
//  - Ranked by you: your lists here, with how they line up against R8ted and
//    the crowd, then the catalogs you haven't ranked. Hidden from signed-out
//    visitors unless they have guest lists in this browser.
//  - Compare: per catalog, R8ted's #1, your #1 and the crowd's #1, and a
//    consensus table (lib/consensus.js).
//
// Lists not tied to a catalog (custom lists) show under "Other lists" on All.
//
// December 2026 (owner's pick, option A of the start-here mockups): new
// visitors didn't know what to do here, so a "Rank one of these" row of topic
// photos now leads the page (it replaces the + New list button), and the four
// views sit below it under "See how others ranked them".

import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import NoteButton from '../components/NoteButton'
import { Stack } from '../components/TopicPhotos'
import ListLink from '../components/ListLink'
import { useTitle } from '../lib/useTitle'
import SubIcon from '../components/SubIcon'
import { Initials } from '../components/AccountMenu'
import { subTarget } from '../lib/notes'
import { getDomain, getSubcategory } from '../lib/taxonomy'
import { catalogsForSubcategory, getCatalog } from '../lib/catalogLoader'
import { isEditorial, GUEST } from '../lib/storage'
import { useLists } from '../lib/useStored'
import { useAuth } from '../lib/auth'
import { rankedEntries, compositeText, entryImage, entryHeroImage, onImageError } from '../lib/entries'
import { crowdRanking, topPicks, topEntry, topOverlap, keysOf, ranks } from '../lib/consensus'
import { NotFound } from './Domain'

const VIEWS = [
  { id: 'all', label: 'All', hint: 'One card per catalog. Pick one to compare.' },
  { id: 'explore', label: 'Explore', hint: 'Official lists, then the newest from everyone.' },
  { id: 'yours', label: 'Ranked by you', hint: "Your lists here, and what you haven't ranked yet." },
  { id: 'compare', label: 'Compare', hint: 'R8ted, you, and the crowd, one catalog at a time.' },
]

const mono = 'font-body text-[13px]'
const byNewest = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')

export default function Subcategory() {
  const { domainId, subId } = useParams()
  const domain = getDomain(domainId)
  const sub = getSubcategory(domainId, subId)
  const { user, firebaseEnabled } = useAuth()
  const [lists] = useLists()
  const [params, setParams] = useSearchParams()

  useTitle(sub?.name)

  if (!domain || !sub) return <NotFound label="subcategory" />
  const accent = domain.accent

  const here = lists.filter((l) => l.domainId === domainId && l.subId === subId)
  const isMine = (l) => firebaseEnabled && (user ? l.ownerId === user.uid : l.ownerId === GUEST)
  const mine = here.filter(isMine).sort(byNewest)

  // Every catalog offered here, plus any an existing list was built from.
  const offered = catalogsForSubcategory(subId)
  const catalogs = [...offered]
  for (const l of here) {
    const c = l.catalogId && getCatalog(l.catalogId)
    if (c && !catalogs.some((x) => x.id === c.id)) catalogs.push(c)
  }
  const groups = catalogs.map((c) => {
    const ls = here.filter((l) => l.catalogId === c.id)
    const official = ls.filter((l) => isEditorial(l) && rankedEntries(l.entries).length > 0).sort(byNewest)[0] || null
    const takes = ls.filter((l) => !isEditorial(l) && rankedEntries(l.entries).length > 0)
    return { catalog: c, official, takes, mine: ls.filter(isMine).sort(byNewest)[0] || null }
  })
  const other = here.filter((l) => !l.catalogId || !getCatalog(l.catalogId))

  const showYours = mine.length > 0 || Boolean(firebaseEnabled && user)
  const views = VIEWS.filter((v) => v.id !== 'yours' || showYours)
  const requested = params.get('view')
  const view = views.some((v) => v.id === requested) ? requested : 'all'
  const hint = views.find((v) => v.id === view).hint

  function go(v, catalog) {
    const next = { view: v }
    if (catalog) next.catalog = catalog
    setParams(next)
  }

  const ctx = { domainId, subId, accent, sub, groups, mine, other, here, isMine, go, params }

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/" className="focus-ring hover:text-on-surface">Home</Link> /{' '}
        <Link to={`/domain/${domainId}`} className="focus-ring hover:text-on-surface">{domain.name}</Link> / {sub.name}
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <SubIcon subId={sub.id} size={52} strokeWidth={2.2} className="shrink-0" style={{ color: domain.accent }} />
          <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">{sub.name}</h1>
          <NoteButton target={subTarget(domainId, sub)} />
        </div>
        {offered.length === 0 && (
          <Link to={`/new/${domainId}/${subId}`} className="focus-ring btn-primary">
            + New list
          </Link>
        )}
      </div>

      {offered.length > 0 && <RankRow catalogs={offered} domainId={domainId} subId={subId} />}

      <h2 className={`font-display text-[1.5rem] font-semibold leading-tight sm:text-[1.75rem] ${offered.length > 0 ? 'mt-12 border-t border-outline-variant pt-8' : 'mt-8'}`}>
        See how others ranked them
      </h2>
      <nav aria-label="Views" className="mt-4 flex flex-wrap items-center gap-2.5">
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => go(v.id)}
            aria-pressed={view === v.id}
            className={`focus-ring rounded-full border px-4 py-2 font-body text-xs transition-colors ${
              view === v.id
                ? 'border-secondary-container bg-secondary-container/10 text-secondary-container'
                : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {v.label}
            {v.id === 'yours' && mine.length > 0 && <span className="ml-1.5 opacity-75">{mine.length}</span>}
          </button>
        ))}
        <span className="ml-2 hidden font-body text-sm text-outline sm:inline">{hint}</span>
      </nav>

      {view === 'all' && <AllView {...ctx} />}
      {view === 'explore' && <ExploreView {...ctx} />}
      {view === 'yours' && <YoursView {...ctx} />}
      {view === 'compare' && <CompareView {...ctx} />}
    </div>
  )
}

// ---------------------------------------------------------------- All

// ---------------------------------------------------------------- Rank one of these

// The first few topics as photo stacks, each starting a list of its own. A
// row that swipes on phones, a grid on wider screens.
const ROW_MAX = 5

function RankRow({ catalogs, domainId, subId }) {
  const base = `/new/${domainId}/${subId}`
  return (
    <section className="mt-8">
      <h2 className="font-display text-[1.5rem] font-semibold leading-tight sm:text-[1.75rem]">Rank one of these</h2>
      <p className="mt-1.5 font-body text-[15px] text-on-surface-variant sm:text-base">
        Pick a topic, tap your favorites, then put them in order.
      </p>
      <div className="scroll-row -mx-4 mt-4 flex gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {catalogs.slice(0, ROW_MAX).map((c) => (
          <Link
            key={c.id}
            to={`${base}?catalog=${c.id}`}
            className="focus-ring group block w-[11.5rem] shrink-0 rounded-lg border border-outline-variant bg-surface-container-low p-3 transition-colors hover:border-outline sm:w-auto sm:p-3.5"
          >
            <Stack catalog={c} />
            <span className="mt-3 block truncate font-display text-[1.0625rem] font-semibold leading-tight text-white" title={c.name}>
              {c.name}
            </span>
            <span className="mt-0.5 block font-body text-[13px] text-on-surface-variant">{c.items.length} to pick from</span>
            <span className="mt-2 block font-body text-[15px] font-semibold text-secondary-container group-hover:text-secondary">
              Rank it →
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 font-body text-[15px]">
        {catalogs.length > ROW_MAX && (
          <>
            <Link to={`${base}?view=all`} className="focus-ring inline-flex min-h-11 items-center text-secondary-container hover:text-secondary">
              All {catalogs.length} topics
            </Link>
            <span className="text-outline">or</span>
          </>
        )}
        <Link to={`${base}?catalog=blank`} className="focus-ring inline-flex min-h-11 items-center text-secondary-container hover:text-secondary">
          {catalogs.length > ROW_MAX ? 'start a blank list' : 'Start a blank list'}
        </Link>
      </p>
    </section>
  )
}

function AllView({ groups, other, accent, domainId, subId, go }) {
  const active = groups
    .filter((g) => g.official || g.takes.length || g.mine)
    .sort((a, b) => Number(Boolean(b.official)) - Number(Boolean(a.official)) || b.takes.length - a.takes.length)
  const empty = groups.filter((g) => !g.official && !g.takes.length && !g.mine)

  return (
    <>
      {active.length === 0 && other.length === 0 ? (
        <p className="mt-12 font-body text-on-surface-variant">No lists yet. Rank one of the topics above to start.</p>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {active.map((g) => (
            <CatalogCard key={g.catalog.id} g={g} accent={accent} domainId={domainId} subId={subId} go={go} />
          ))}
        </div>
      )}
      {empty.length > 0 && (
        <p className={`${mono} mt-9 text-outline`}>
          Nobody's ranked yet:{' '}
          {empty.map((g, i) => (
            <span key={g.catalog.id}>
              {i > 0 && ' / '}
              <Link
                to={`/new/${domainId}/${subId}?catalog=${g.catalog.id}`}
                className="focus-ring underline-offset-4 hover:text-secondary-container hover:underline"
              >
                {g.catalog.name}
              </Link>
            </span>
          ))}
        </p>
      )}
      {other.length > 0 && (
        <>
          <h2 className="mt-14 font-display text-headline-md">Other lists</h2>
          <ListGrid lists={other} accent={accent} />
        </>
      )}
    </>
  )
}

function CatalogCard({ g, accent, domainId, subId, go }) {
  const { catalog, official, takes, mine } = g
  const officialTop = topEntry(official)
  const crowd = crowdRanking(takes)
  const face = officialTop || crowd[0]?.entry || catalog.items.find((i) => i.imageUrl) || null
  const picks = topPicks(takes).slice(0, 3)
  const handles = [...new Set(takes.map((t) => t.ownerHandle).filter(Boolean))]
  const myTop = topEntry(mine)
  const compare = () => go('compare', catalog.id)

  return (
    <article
      className={`flex flex-col overflow-hidden rounded border bg-surface-container ${
        mine ? 'border-secondary-container shadow-[0_0_0_1px_theme(colors.secondary.container)]' : 'border-outline-variant'
      }`}
    >
      <button type="button" onClick={compare} className="focus-ring group relative block h-56 overflow-hidden text-left">
        {face && (
          <img
            src={entryHeroImage(face)}
            onError={onImageError(face)}
            alt=""
            loading="lazy"
            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 ${
              official ? 'opacity-70' : 'opacity-55 saturate-[.6]'
            }`}
            style={{ objectPosition: 'center 25%' }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-container to-transparent" aria-hidden="true" />
        <span
          className={`${mono} absolute left-4 top-4 rounded-sm border bg-background/75 px-2 py-1 ${
            official ? 'border-secondary-container/50 text-secondary-container' : 'border-outline-variant text-on-surface-variant'
          }`}
        >
          {official ? 'R8ted official' : 'Community only'}
        </span>
        <div className="absolute inset-x-5 bottom-3 flex items-end justify-between gap-3">
          <h2 className="font-ui text-2xl font-bold sm:text-[28px]">{catalog.name}</h2>
          {officialTop && (
            <span className="font-mono text-xl font-bold" style={{ color: accent }}>
              {compositeText(officialTop.scores)}
            </span>
          )}
        </div>
      </button>
      <div className="flex flex-1 flex-col gap-3.5 p-5">
        <p className={`${mono} text-on-surface-variant`}>
          {officialTop
            ? `Official #1 ${officialTop.name} / ${rankedEntries(official.entries).length} ranked`
            : crowd[0]
              ? `No official list yet / crowd's #1 ${crowd[0].entry.name}`
              : 'No official list yet'}
        </p>
        {takes.length > 0 && (
          <div className="flex items-center gap-3">
            {handles.length > 0 && (
              <div className="flex">
                {handles.slice(0, 4).map((h, i) => (
                  <span key={h} className={i ? '-ml-2' : ''}>
                    <Initials handle={h} size={28} />
                  </span>
                ))}
              </div>
            )}
            <span className="font-body text-[15px]">
              <strong>
                {takes.length} {takes.length === 1 ? 'take' : 'takes'}
              </strong>{' '}
              <span className="text-on-surface-variant">from the community</span>
            </span>
          </div>
        )}
        {picks.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className={`${mono} text-outline`}>Their #1 picks</p>
            <div className="flex flex-wrap gap-2">
              {picks.map((p) => (
                <span
                  key={p.key}
                  className="inline-flex items-center gap-2 rounded-full border border-outline-variant py-[3px] pl-[3px] pr-3 font-body text-[13px]"
                >
                  <img
                    src={entryImage(p.entry)}
                    onError={onImageError(p.entry)}
                    alt=""
                    className="h-[26px] w-[26px] rounded-full object-cover"
                  />
                  {p.entry.name}
                  <span className="font-mono text-on-surface-variant">×{p.count}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {mine && myTop && (
          <div className="flex items-center gap-3.5 rounded border border-secondary-container/45 bg-secondary-container/[0.06] px-3.5 py-2.5">
            <img src={entryImage(myTop)} onError={onImageError(myTop)} alt="" className="h-[45px] w-9 rounded-sm object-cover" />
            <div className="min-w-0 flex-1">
              <p className={`${mono} text-secondary-container`}>
                Your take{mine.visibility === 'private' ? ' / private' : ''}
              </p>
              <p className="mt-0.5 font-body text-sm">
                #1 {myTop.name}{' '}
                <span className="font-mono" style={{ color: accent }}>
                  {compositeText(myTop.scores)}
                </span>
                {official && (
                  <span className="text-on-surface-variant">
                    {' '}
                    / agrees with R8ted on {topOverlap(keysOf(mine), keysOf(official))} of the top 5
                  </span>
                )}
              </p>
            </div>
            <Link
              to={`/list/${mine.id}`}
              className="focus-ring whitespace-nowrap font-body text-xs text-secondary-container hover:text-secondary"
            >
              Open yours →
            </Link>
          </div>
        )}
        <div className="mt-auto flex flex-wrap gap-5 font-body text-xs">
          <button type="button" onClick={compare} className="focus-ring text-secondary-container hover:text-secondary">
            Compare →
          </button>
          {!mine && (
            <Link
              to={`/new/${domainId}/${subId}?catalog=${catalog.id}`}
              className="focus-ring text-on-surface-variant hover:text-on-surface"
            >
              Rank it yourself
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}

// ---------------------------------------------------------------- Explore

function ExploreView({ groups, here, accent, sub, domainId, subId }) {
  const officials = groups
    .map((g) => g.official)
    .filter(Boolean)
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || byNewest(a, b))
  const feed = here.filter((l) => !isEditorial(l) && l.visibility !== 'private').sort(byNewest)

  return (
    <>
      {officials.length > 0 && <OfficialCarousel lists={officials} accent={accent} />}
      <div className="mt-12 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-headline-md">Community</h2>
        {feed.length > 0 && <span className={`${mono} text-on-surface-variant`}>Newest first</span>}
      </div>
      {feed.length === 0 ? (
        <p className="mt-4 font-body text-on-surface-variant">
          Nobody else has ranked anything in {sub.name} yet.{' '}
          <Link to={`/new/${domainId}/${subId}`} className="focus-ring text-secondary-container underline underline-offset-4">
            Be the first.
          </Link>
        </p>
      ) : (
        <div className="mt-4 overflow-hidden rounded border border-outline-variant bg-surface-container-low">
          {feed.map((l) => {
            const top = topEntry(l)
            return (
              <ListLink
                key={l.id}
                id={l.id}
                className="focus-ring grid grid-cols-[32px_1fr_auto] items-center gap-4 border-b border-surface-container-highest px-4 py-3 last:border-b-0 hover:bg-surface-container md:grid-cols-[32px_170px_1fr_260px_90px_80px]"
              >
                <Initials handle={l.ownerId === GUEST ? 'g' : l.ownerHandle} size={32} />
                <span className="hidden font-body text-[13px] text-on-surface-variant md:block">
                  {l.ownerId === GUEST ? 'this browser' : `@${l.ownerHandle || 'unknown'}`}
                </span>
                <span className="font-ui text-base font-bold">{l.title}</span>
                <span className="hidden items-center gap-2.5 font-body text-sm md:flex">
                  {top && (
                    <>
                      <img src={entryImage(top)} onError={onImageError(top)} alt="" className="h-[35px] w-7 rounded-sm object-cover" />
                      <span className="truncate">#1 {top.name}</span>
                      <span className="font-mono" style={{ color: accent }}>
                        {compositeText(top.scores)}
                      </span>
                    </>
                  )}
                </span>
                <span className="hidden font-body text-xs text-on-surface-variant md:block">
                  {rankedEntries(l.entries).length} ranked
                </span>
                <span className="text-right font-body text-xs text-outline">{ago(l.updatedAt)}</span>
              </ListLink>
            )
          })}
        </div>
      )}
    </>
  )
}

// The official lists, one at a time, crossfading every seven seconds like the
// Home hero; dots jump between them and hovering pauses.
function OfficialCarousel({ lists, accent }) {
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (lists.length < 2 || paused) return undefined
    const t = setTimeout(() => setSlide((s) => s + 1), 7000)
    return () => clearTimeout(t)
  }, [lists.length, slide, paused])
  const active = slide % lists.length
  const current = lists[active]

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Official lists"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative mt-8 h-[400px] overflow-hidden rounded border border-outline-variant sm:h-[380px]"
    >
      {lists.map((l, i) => {
        const ranked = rankedEntries(l.entries)
        return (
          <div
            key={l.id}
            aria-hidden={i !== active}
            data-official-slide={i === active ? 'on' : undefined}
            className={`absolute inset-0 transition-opacity duration-1000 ${i === active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          >
            <img
              src={entryHeroImage(ranked[0])}
              onError={onImageError(ranked[0])}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-60"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/40 to-background/10" aria-hidden="true" />
            <div className="absolute inset-x-6 bottom-16 flex flex-col gap-3.5 sm:inset-x-10">
              <span className={`${mono} self-start rounded-sm border border-secondary-container/50 px-2 py-1 text-secondary-container`}>
                R8ted official
              </span>
              <h2 className="font-display text-4xl font-bold uppercase tracking-tight sm:text-[52px] sm:leading-[1.05]">{l.title}</h2>
              <p className={mono} style={{ color: accent }}>
                {l.scoreLabels.join(' / ')}
              </p>
              <div className="mt-1 hidden flex-wrap gap-3 sm:flex">
                {ranked.slice(0, 3).map((e, r) => (
                  <div key={e.id} className="flex items-center gap-3 rounded border border-outline-variant bg-background/70 py-2 pl-2 pr-3.5">
                    <span className="font-mono text-[13px] font-bold" style={{ color: accent }}>
                      0{r + 1}
                    </span>
                    <img src={entryImage(e)} onError={onImageError(e)} alt="" className="h-[50px] w-10 rounded-sm object-cover" />
                    <span className="font-ui text-[15px] font-bold">{e.name}</span>
                    <span className="font-mono text-[13px] text-on-surface-variant">{compositeText(e.scores)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      })}
      {lists.length > 1 && (
        <div className="absolute bottom-7 left-6 flex items-center gap-2 sm:left-10" role="group" aria-label="Choose an official list">
          {lists.map((l, i) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={`Show ${l.title}`}
              aria-current={i === active}
              className={`focus-ring h-2 rounded-full transition-all duration-300 ${
                i === active ? 'w-5 bg-secondary-container' : 'w-2 bg-on-surface/30 hover:bg-on-surface/60'
              }`}
            />
          ))}
          <span className={`${mono} ml-2.5 text-on-surface-variant`}>
            {active + 1} / {lists.length}
          </span>
        </div>
      )}
      <ListLink
        id={current.id}
        picture={() => document.querySelector('[data-official-slide="on"] img')}
        className="focus-ring absolute bottom-6 right-6 font-body text-xs text-secondary-container hover:text-secondary sm:right-10"
      >
        Open list →
      </ListLink>
    </section>
  )
}

// ---------------------------------------------------------------- Ranked by you

function YoursView({ mine, groups, accent, domainId, subId, sub, go }) {
  const unranked = groups.filter((g) => !g.mine)
  return (
    <>
      {mine.length === 0 ? (
        <p className="mt-10 font-body text-on-surface-variant">You haven't ranked anything in {sub.name} yet.</p>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {mine.map((l) => {
            const g = groups.find((x) => x.catalog.id === l.catalogId)
            const top = topEntry(l)
            const crowdKeys = g ? crowdRanking(g.takes.filter((t) => t.id !== l.id)).map((c) => c.key) : []
            return (
              <article
                key={l.id}
                className="grid overflow-hidden rounded border border-outline-variant bg-surface-container sm:grid-cols-[200px_1fr]"
              >
                {top ? (
                  <img
                    src={entryImage(top)}
                    onError={onImageError(top)}
                    alt=""
                    className="h-48 w-full object-cover opacity-75 sm:h-full sm:min-h-[240px]"
                    style={{ objectPosition: 'center 20%' }}
                  />
                ) : (
                  <div className="h-48 bg-surface-container-high sm:h-full" />
                )}
                <div className="flex flex-col gap-3 p-6">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-ui text-2xl font-bold">{l.title}</h2>
                    <span className={`${mono} rounded-sm border border-outline-variant px-1.5 py-0.5 text-on-surface-variant`}>
                      {l.ownerId === GUEST ? 'This browser' : l.visibility === 'private' ? 'Private' : 'Public'}
                    </span>
                  </div>
                  <p className={`${mono} text-on-surface-variant`}>
                    {g ? g.catalog.name : 'Custom list'} / updated {ago(l.updatedAt)}
                  </p>
                  {top ? (
                    <p className="font-body text-[15px]">
                      #1 {top.name}{' '}
                      <span className="font-mono" style={{ color: accent }}>
                        {compositeText(top.scores)}
                      </span>
                    </p>
                  ) : (
                    <p className="font-body text-[15px] text-on-surface-variant">Nothing ranked yet.</p>
                  )}
                  {g && top && (
                    <p className="font-body text-sm text-on-surface-variant">
                      {g.official
                        ? `Agrees with R8ted on ${topOverlap(keysOf(l), keysOf(g.official))} of the top 5.`
                        : 'No official list to compare yet.'}
                      <br />
                      {crowdKeys.length
                        ? `Agrees with the crowd on ${topOverlap(keysOf(l), crowdKeys)} of the top 5.`
                        : 'No other lists to compare with yet.'}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-5 pt-2 font-body text-xs">
                    <Link to={`/list/${l.id}`} className="focus-ring text-secondary-container hover:text-secondary">
                      Open list →
                    </Link>
                    {g && (
                      <button type="button" onClick={() => go('compare', g.catalog.id)} className="focus-ring text-on-surface-variant hover:text-on-surface">
                        Compare
                      </button>
                    )}
                    <Link to={`/session/${l.id}`} className="focus-ring text-on-surface-variant hover:text-on-surface">
                      Keep ranking
                    </Link>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {unranked.length > 0 && (
        <>
          <h2 className="mt-12 font-display text-headline-md">Not ranked by you yet</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {unranked.map((g) => (
              <Link
                key={g.catalog.id}
                to={`/new/${domainId}/${subId}?catalog=${g.catalog.id}`}
                className="focus-ring flex flex-col gap-2 rounded border border-dashed border-outline-variant p-5 hover:border-secondary-container"
              >
                <span className="font-ui text-[17px] font-bold">{g.catalog.name}</span>
                <span className="font-body text-[13px] text-on-surface-variant">
                  {g.takes.length
                    ? `${g.takes.length} ${g.takes.length === 1 ? 'take' : 'takes'}${g.official ? ' + official' : ''}`
                    : g.official
                      ? 'Official list only'
                      : 'Nobody yet: be first'}
                </span>
                <span className="mt-1.5 font-body text-xs text-secondary-container">+ Rank it</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Compare

function CompareView({ groups, accent, domainId, subId, params, go }) {
  // Same order as All: official first, then ones you've ranked, then most takes.
  const options = groups
    .filter((g) => g.official || g.takes.length || g.mine)
    .sort(
      (a, b) =>
        Number(Boolean(b.official)) - Number(Boolean(a.official)) ||
        Number(Boolean(b.mine)) - Number(Boolean(a.mine)) ||
        b.takes.length - a.takes.length
    )
  if (options.length === 0)
    return <p className="mt-10 font-body text-on-surface-variant">Nothing to compare yet. Rank a catalog to start.</p>
  const g = options.find((x) => x.catalog.id === params.get('catalog')) || options[0]
  const { official, mine } = g
  const crowdLists = g.takes.filter((t) => !mine || t.id !== mine.id)
  const crowd = crowdRanking(crowdLists)
  const officialRanks = ranks(official)
  const myRanks = ranks(mine)
  const crowdRanks = new Map(crowd.map((c) => [c.key, c]))
  const officialTop = topEntry(official)
  const myTop = topEntry(mine)

  // Rows: the crowd's order when there is a crowd, else the official order.
  const rows = (crowd.length
    ? crowd.map((c) => ({ key: c.key, entry: c.entry, avg: c.avg }))
    : [...officialRanks].map(([key, r]) => ({ key, entry: r.entry, avg: null }))
  ).slice(0, 10)

  let outlier = null
  if (mine && crowd.length) {
    for (const [key, r] of myRanks) {
      if (r.rank > 5) continue
      const c = crowdRanks.get(key)
      if (!c) continue
      const gap = Math.abs(c.rank - r.rank)
      if (!outlier || gap > outlier.gap) outlier = { gap, name: r.entry.name, crowdRank: c.rank }
    }
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <span className={`${mono} mr-1 text-outline`}>Catalog</span>
        {options.map((o) => (
          <button
            key={o.catalog.id}
            type="button"
            onClick={() => go('compare', o.catalog.id)}
            aria-pressed={o === g}
            className={`focus-ring rounded-full border px-3.5 py-1.5 font-body text-xs ${
              o === g ? 'border-current' : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
            }`}
            style={o === g ? { color: accent } : undefined}
          >
            {o.mine && <span className="mr-1.5 text-secondary-container">●</span>}
            {o.catalog.name}
          </button>
        ))}
      </div>

      <section className="mt-6 grid gap-px overflow-hidden rounded border border-outline-variant bg-outline-variant md:grid-cols-3">
        <Panel label="R8ted official #1" color="text-on-surface-variant" entry={officialTop}
          line={officialTop ? `${compositeText(officialTop.scores)} / the official list` : null}
          empty="No official list yet" />
        <Panel label="Your #1" color="text-secondary-container" entry={myTop} ring
          line={myTop ? `${compositeText(myTop.scores)} / ${mine.title}` : null}
          empty={
            <Link to={`/new/${domainId}/${subId}?catalog=${g.catalog.id}`} className="focus-ring btn-primary inline-block">
              Rank it to see where you land
            </Link>
          } />
        <Panel label="The crowd's #1" entry={crowd[0]?.entry} style={{ color: accent }}
          line={crowd[0] ? `${crowd[0].avg.toFixed(2)} average across ${crowdLists.length} ${crowdLists.length === 1 ? 'list' : 'lists'}` : null}
          empty="No community lists yet" />
      </section>

      {mine && myTop && (official || crowd.length > 0) && (
        <p className="mt-3.5 rounded border border-secondary-container/45 bg-secondary-container/[0.06] px-4 py-3 font-body text-sm">
          {official && <>You agree with R8ted on <strong>{topOverlap(keysOf(mine), keysOf(official))} of the top 5</strong>. </>}
          {crowd.length > 0 && <>You agree with the crowd on <strong>{topOverlap(keysOf(mine), crowd.map((c) => c.key))}</strong>. </>}
          {outlier && outlier.gap > 0 && (
            <>Your biggest outlier: <strong>{outlier.name}</strong>, the crowd has them {ordinal(outlier.crowdRank)}.</>
          )}
        </p>
      )}

      {rows.length > 0 && (
        <>
          <div className="mt-10 flex items-baseline justify-between gap-4">
            <h2 className="font-display text-headline-md">{crowd.length ? 'Crowd consensus' : 'The official ranking'}</h2>
            {official && (
              <Link to={`/list/${official.id}`} className="focus-ring font-body text-xs text-secondary-container">
                Official list →
              </Link>
            )}
          </div>
          <div className="mt-3 overflow-x-auto rounded border border-outline-variant">
            <table className="w-full min-w-[560px] border-collapse bg-surface-container-low font-body text-sm">
              <thead>
                <tr>
                  {['Crowd', 'Item', crowd.length ? 'Avg score' : 'Score', 'R8ted rank', 'Your rank'].map((h) => (
                    <th key={h} className={`${mono} px-4 py-2.5 text-left font-normal ${h === 'Your rank' ? 'text-secondary-container' : 'text-outline'}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = crowdRanks.get(r.key)
                  const o = officialRanks.get(r.key)
                  const y = myRanks.get(r.key)
                  return (
                    <tr key={r.key} className="border-t border-surface-container-highest">
                      <td className="px-4 py-2.5 font-mono font-bold">{c ? pad(c.rank) : '—'}</td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-3 font-ui text-base font-bold">
                          <img src={entryImage(r.entry)} onError={onImageError(r.entry)} alt="" className="h-[35px] w-7 rounded-sm object-cover" />
                          {r.entry.name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono" style={{ color: accent }}>
                        {r.avg !== null ? r.avg.toFixed(2) : compositeText(o?.entry.scores)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-on-surface-variant">{o ? pad(o.rank) : '—'}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-secondary-container">{y ? pad(y.rank) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {g.takes.length > 0 && (
        <div className="mt-7 flex flex-col gap-2 rounded border border-outline-variant px-5 py-4">
          <span className="font-body text-[15px]">
            <strong>
              {g.takes.length} {g.takes.length === 1 ? 'list ranks' : 'lists rank'} {g.catalog.name}
            </strong>
          </span>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-body text-[13px]">
            {g.takes.map((t) => (
              <Link key={t.id} to={`/list/${t.id}`} className="focus-ring text-on-surface-variant hover:text-secondary-container">
                {t.ownerId === GUEST ? 'yours (this browser)' : `@${t.ownerHandle || 'unknown'}`}: {t.title}
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

function Panel({ label, color = '', style, entry, line, empty, ring = false }) {
  return (
    <div className={`relative h-72 overflow-hidden bg-background ${ring && entry ? 'outline outline-2 -outline-offset-2 outline-secondary-container' : ''}`}>
      {entry && (
        <>
          <img
            src={entryHeroImage(entry)}
            onError={onImageError(entry)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-55"
            style={{ objectPosition: 'center 22%' }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/30 to-transparent" aria-hidden="true" />
        </>
      )}
      <div className="absolute inset-x-6 bottom-5">
        <p className={`${mono} ${color}`} style={style}>
          {label}
        </p>
        {entry ? (
          <>
            <p className="mt-1.5 font-display text-[32px] font-bold leading-[1.05]">{entry.name}</p>
            <p className="mt-2 font-body text-xs text-on-surface-variant">{line}</p>
          </>
        ) : (
          <div className="mt-3 font-body text-sm text-on-surface-variant">{empty}</div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- shared

function ListGrid({ lists, accent }) {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {lists.map((l) => {
        const ranked = rankedEntries(l.entries)
        const top = ranked[0]
        return (
          <ListLink
            key={l.id}
            id={l.id}
            className="group focus-ring overflow-hidden rounded border border-outline-variant bg-surface-container transition-colors hover:border-secondary-container"
          >
            {top && (
              <div className="relative aspect-[16/9] overflow-hidden">
                <img src={entryHeroImage(top)} onError={onImageError(top)} alt="" className="img-muted h-full w-full object-cover" loading="lazy" />
                <span
                  className="absolute bottom-2 right-3 font-mono text-xl font-bold"
                  style={{ color: accent, textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}
                >
                  {compositeText(top.scores)}
                </span>
              </div>
            )}
            <div className="p-5">
              <h3 className="font-ui text-lg font-bold">{l.title}</h3>
              {l.tagline && <p className="mt-1 font-body text-sm text-on-surface-variant">{l.tagline}</p>}
              <p className={`${mono} mt-4 text-on-surface-variant`}>
                {ranked.length} ranked{top ? ` / #1 ${top.name}` : ''}
              </p>
              {!isEditorial(l) && (
                <p className="mt-2 font-body text-[13px] text-outline">
                  {l.ownerId === GUEST ? 'guest list / this browser' : `by @${l.ownerHandle || 'unknown'}`}
                  {l.visibility === 'private' && ' / private'}
                </p>
              )}
            </div>
          </ListLink>
        )
      })}
    </div>
  )
}

const pad = (n) => String(n).padStart(2, '0')

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

function ago(iso) {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
