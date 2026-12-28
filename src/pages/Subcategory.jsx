// Subcategory page (December 2026 redesign, chosen on the concepts canvas
// https://claude.ai/artifact/C4Q5JB7uonNAmsGcn6RHdw). One page, four views
// picked with pills and kept in the URL (?view=, ?catalog=):
//
//  - All: one card per catalog showing R8ted's top 3 (#1 in front, #2 and #3
//    tucked behind it), then each list's #1 and your own.
//  - Latest (?view=explore, the id kept so old links work; renamed from
//    Explore when the site-wide #/explore page arrived): R8ted's top 3 per catalog cycle in a banner (dots to jump,
//    hover to pause), then the newest lists from everyone.
//  - Ranked by you: your lists here, with how they line up against R8ted's
//    ranking, then the catalogs you haven't ranked. Hidden from signed-out
//    visitors unless they have guest lists in this browser.
//  - Compare: per catalog, R8ted's #1 and your #1, and R8ted's full ranking.
//
// December 2026 (owner's decision, option A2 of the "see how others ranked"
// mockups https://claude.ai/artifact/GveqaxNnLjFhHpmEUdVEgm): there is no
// separate official list any more. R8ted's ranking is everyone's lists
// averaged, once a catalog has MIN_LISTS of them (lib/consensus.js); the
// owner's lists are just their own, like anyone's.
//
// Lists not tied to a catalog (custom lists) show under "Other lists" on All.
// A "Rank one of these" row of topic photos leads the page, and the four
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
import { getDomain, getSubcategory, resolveSubId } from '../lib/taxonomy'
import { catalogsForSubcategory, getCatalog } from '../lib/catalogLoader'
import { GUEST } from '../lib/storage'
import { useLists } from '../lib/useStored'
import { useAuth } from '../lib/auth'
import { rankedEntries, compositeText, entryImage, entryHeroImage, onImageError } from '../lib/entries'
import { topEntry, topOverlap, keysOf, ranks, r8tedRanking, MIN_LISTS } from '../lib/consensus'
import { NotFound } from './Domain'

const VIEWS = [
  { id: 'all', label: 'All', hint: "R8ted's top 3 for each topic, from everyone's lists." },
  { id: 'explore', label: 'Latest', hint: "R8ted's rankings, then the newest lists from everyone." },
  { id: 'yours', label: 'Ranked by you', hint: "Your lists here, and what you haven't ranked yet." },
  { id: 'compare', label: 'Compare', hint: "You and R8ted, one topic at a time." },
]

const mono = 'font-body text-[13px]'
const byNewest = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')
const avgText = (n) => n.toFixed(2)
const listsWord = (n) => `${n} ${n === 1 ? 'list' : 'lists'}`
const handleOf = (l) => (l.ownerId === GUEST ? 'you (this browser)' : `@${l.ownerHandle || 'unknown'}`)

export default function Subcategory() {
  const { domainId, subId: rawSubId } = useParams()
  const subId = resolveSubId(rawSubId) // old links to a retired slot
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
    const { lists: counted, ranking } = r8tedRanking(here, c.id)
    return { catalog: c, counted: counted.sort(byNewest), ranking, mine: here.filter((l) => l.catalogId === c.id && isMine(l)).sort(byNewest)[0] || null }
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

  const ctx = { domainId, subId, accent, sub, groups, mine, other, here, isMine, go, params, firebaseEnabled }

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

// ---------------------------------------------------------------- All

function AllView({ groups, other, accent, domainId, subId, go }) {
  const active = groups
    .filter((g) => g.counted.length || g.mine)
    .sort((a, b) => Number(Boolean(b.ranking)) - Number(Boolean(a.ranking)) || b.counted.length - a.counted.length)
  const empty = groups.filter((g) => !g.counted.length && !g.mine)

  return (
    <>
      {active.length === 0 && other.length === 0 ? (
        <p className="mt-12 font-body text-on-surface-variant">No lists yet. Rank one of the topics above to start.</p>
      ) : (
        <div className="mt-8 flex flex-col gap-6">
          {active.map((g) => (
            <TopicCard key={g.catalog.id} g={g} domainId={domainId} subId={subId} go={go} />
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

// How the leader sits across the lists: "#1 on all 3 lists", "Top 2 on all 3
// lists", or "On 4 of 5 lists".
function leaderLine(leader, counted) {
  const places = counted.map((l) => ranks(l).get(leader.key)?.rank).filter(Boolean)
  const worst = Math.max(...places)
  if (places.length === counted.length && worst <= 3) {
    return worst === 1 ? `#1 on all ${counted.length} lists` : `Top ${worst} on all ${counted.length} lists`
  }
  return `On ${places.length} of ${counted.length} lists`
}

// R8ted's #1 in front with #2 and #3 tucked behind it, smaller and darker.
// Sizes scale from one unit so the phone version is the same shape.
function TopStack({ top }) {
  const [first, second, third] = top
  const back = (c, w, left, rank, dim, z) =>
    c && (
      <div className="absolute bottom-0" style={{ left: `calc(var(--u) * ${left})`, width: `calc(var(--u) * ${w})`, height: `calc(var(--u) * ${w * 1.5})`, zIndex: z }}>
        <img src={entryImage(c.entry)} onError={onImageError(c.entry)} alt="" loading="lazy"
          className="h-full w-full rounded-md object-cover" style={{ filter: `brightness(${dim})` }} />
        <span className="absolute right-1.5 top-1.5 rounded bg-background/85 px-1.5 py-0.5 font-mono text-[13px] font-bold">#{rank}</span>
      </div>
    )
  return (
    <div className="relative shrink-0 [--u:0.7px] sm:[--u:1px]" style={{ width: `calc(var(--u) * ${third ? 372 : second ? 296 : 200})`, height: 'calc(var(--u) * 300)' }}>
      {back(third, 136, 236, 3, 0.55, 1)}
      {back(second, 160, 136, 2, 0.7, 2)}
      <div className="absolute left-0 top-0 z-[3] rounded-md shadow-[12px_0_24px_rgba(0,0,0,.55)]" style={{ width: 'calc(var(--u) * 200)', height: 'calc(var(--u) * 300)' }}>
        <img src={entryImage(first.entry)} onError={onImageError(first.entry)} alt="" loading="lazy" className="img-muted h-full w-full rounded-md object-cover" />
        <span className="absolute left-2 top-2 rounded bg-secondary-container px-2 py-0.5 font-mono text-base font-bold text-primary-container">#1</span>
      </div>
    </div>
  )
}

const FIRSTS_MAX = 6

function TopicCard({ g, domainId, subId, go }) {
  const { catalog, counted, ranking, mine } = g
  const top = ranking ? ranking.slice(0, 3) : []
  const myTop = topEntry(mine)
  const firsts = counted.map((l) => ({ list: l, entry: topEntry(l) })).filter((f) => f.entry)
  const leaderKey = top[0]?.key
  const compare = () => go('compare', catalog.id)
  const need = MIN_LISTS - counted.length

  return (
    <article className={`flex flex-col gap-5 rounded-lg border bg-surface-container p-[18px] sm:p-7 ${mine ? 'border-secondary-container/60' : 'border-outline-variant'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-ui text-2xl font-bold leading-tight sm:text-[1.875rem]">
          <button type="button" onClick={compare} className="focus-ring text-left hover:text-secondary-container">{catalog.name}</button>
        </h3>
        <span className="font-body text-sm text-on-surface-variant">
          {ranking ? `Decided by ${listsWord(counted.length)}` : `${counted.length} of ${MIN_LISTS} lists so far`}
        </span>
      </div>

      {ranking ? (
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-10">
          <TopStack top={top} />
          <div className="flex min-w-0 flex-col gap-2.5">
            <span className="self-start rounded border border-secondary-container/50 px-2 py-0.5 font-body text-[13px] text-secondary-container">R8ted's top 3</span>
            <p className="font-display text-[1.875rem] font-bold leading-[1.05] sm:text-5xl">{top[0].entry.name}</p>
            <p className="font-body text-sm text-on-surface-variant sm:text-base">
              <span className="font-mono text-secondary-container">{avgText(top[0].avg)} average</span> · {leaderLine(top[0], counted)}
            </p>
            {top.length > 1 && (
              <ol className="mt-1 flex flex-col gap-1.5 border-t border-outline-variant pt-2.5">
                {top.slice(1).map((c) => (
                  <li key={c.key} className="flex items-baseline gap-2.5 font-body text-[15px]">
                    <span className="w-7 font-mono font-bold text-secondary-container">#{c.rank}</span>
                    <span className="font-ui font-medium">{c.entry.name}</span>
                    <span className="font-mono text-[13px] text-on-surface-variant">{avgText(c.avg)}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-5">
          <div className="w-28 shrink-0 sm:w-36"><Stack catalog={catalog} /></div>
          <p className="font-body text-[15px] text-on-surface-variant sm:text-base">
            R8ted's ranking shows once {MIN_LISTS} people have ranked {catalog.name}.{' '}
            <span className="text-on-surface">{need === 1 ? 'One more list to go.' : `${need} more lists to go.`}</span>
          </p>
        </div>
      )}

      {firsts.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-outline-variant pt-4">
          <span className="font-body text-sm text-on-surface-variant">Each list's #1</span>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {firsts.slice(0, FIRSTS_MAX).map(({ list, entry }) => (
              <ListLink key={list.id} id={list.id} className="focus-ring group flex min-w-0 items-center gap-2.5 rounded-md p-1 hover:bg-surface-container-high">
                <img src={entryImage(entry)} onError={onImageError(entry)} alt="" loading="lazy"
                  className={`h-[60px] w-10 shrink-0 rounded object-cover ${entry.catalogItemRef && entry.catalogItemRef === leaderKey ? 'outline outline-2 -outline-offset-2 outline-secondary-container' : ''}`} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-ui text-[15px] font-bold leading-tight">{entry.name}</span>
                  <span className="truncate font-body text-[13px] text-on-surface-variant">{handleOf(list)}'s #1</span>
                </span>
              </ListLink>
            ))}
          </div>
          {firsts.length > FIRSTS_MAX && (
            <button type="button" onClick={compare} className="focus-ring self-start font-body text-[13px] text-secondary-container hover:text-secondary">
              +{firsts.length - FIRSTS_MAX} more lists
            </button>
          )}
        </div>
      )}

      {mine && myTop && (
        <div className="flex items-center gap-3.5 rounded border border-secondary-container/45 bg-secondary-container/[0.06] px-3.5 py-2.5">
          <img src={entryImage(myTop)} onError={onImageError(myTop)} alt="" className="h-[45px] w-[30px] shrink-0 rounded-sm object-cover" />
          <p className="min-w-0 flex-1 font-body text-sm">
            <span className="text-secondary-container">Your #1</span> {myTop.name}
            {ranking && (
              <span className="text-on-surface-variant"> · agrees with R8ted on {topOverlap(keysOf(mine), ranking.map((c) => c.key))} of the top 5</span>
            )}
            {mine.visibility === 'private' && <span className="text-on-surface-variant"> · private, so it doesn't count</span>}
          </p>
          <Link to={`/list/${mine.id}`} className="focus-ring whitespace-nowrap font-body text-[13px] text-secondary-container hover:text-secondary">
            Open yours →
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!mine && (
          <Link to={`/new/${domainId}/${subId}?catalog=${catalog.id}`} className="focus-ring btn-primary">
            Rank it yourself
          </Link>
        )}
        <button type="button" onClick={compare} className="focus-ring inline-flex min-h-11 items-center px-2 font-ui text-[15px] font-medium text-secondary-container hover:text-secondary">
          {ranking ? "See R8ted's full ranking →" : `See the ${listsWord(counted.length)} →`}
        </button>
      </div>
    </article>
  )
}

// ---------------------------------------------------------------- Explore

function ExploreView({ groups, here, accent, sub, domainId, subId, go }) {
  const slides = groups.filter((g) => g.ranking).sort((a, b) => b.counted.length - a.counted.length)
  const feed = here.filter((l) => l.visibility !== 'private' && rankedEntries(l.entries).length > 0).sort(byNewest)

  return (
    <>
      {slides.length > 0 && <RankingCarousel slides={slides} accent={accent} go={go} />}
      <div className="mt-12 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-headline-md">Everyone's lists</h2>
        {feed.length > 0 && <span className={`${mono} text-on-surface-variant`}>Newest first</span>}
      </div>
      {feed.length === 0 ? (
        <p className="mt-4 font-body text-on-surface-variant">
          Nobody has ranked anything in {sub.name} yet.{' '}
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

// R8ted's top 3 for each ranked topic, one at a time, crossfading every seven
// seconds like the Home hero; dots jump between them and hovering pauses.
function RankingCarousel({ slides, accent, go }) {
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (slides.length < 2 || paused) return undefined
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const t = setTimeout(() => setSlide((s) => s + 1), 7000)
    return () => clearTimeout(t)
  }, [slides.length, slide, paused])
  const active = slide % slides.length
  const current = slides[active]

  return (
    <section
      aria-roledescription="carousel"
      aria-label="R8ted's rankings"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative mt-8 h-[400px] overflow-hidden rounded border border-outline-variant sm:h-[380px]"
    >
      {slides.map((g, i) => {
        const top = g.ranking.slice(0, 3)
        return (
          <div
            key={g.catalog.id}
            aria-hidden={i !== active}
            className={`absolute inset-0 transition-opacity duration-1000 ${i === active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          >
            <img
              src={entryHeroImage(top[0].entry)}
              onError={onImageError(top[0].entry)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-60"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/40 to-background/10" aria-hidden="true" />
            <div className="absolute inset-x-6 bottom-16 flex flex-col gap-3.5 sm:inset-x-10">
              <span className={`${mono} self-start rounded-sm border border-secondary-container/50 px-2 py-1 text-secondary-container`}>
                R8ted's top 3 · from {listsWord(g.counted.length)}
              </span>
              <h2 className="font-display text-4xl font-bold uppercase tracking-tight sm:text-[52px] sm:leading-[1.05]">{g.catalog.name}</h2>
              <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
                {top.map((c) => (
                  <div key={c.key} className="flex items-center gap-3 self-start rounded border border-outline-variant bg-background/70 py-1.5 pl-2 pr-3.5 sm:py-2">
                    <span className="font-mono text-[13px] font-bold" style={{ color: accent }}>
                      0{c.rank}
                    </span>
                    <img src={entryImage(c.entry)} onError={onImageError(c.entry)} alt="" className="hidden h-[50px] w-10 rounded-sm object-cover sm:block" />
                    <span className="font-ui text-[15px] font-bold">{c.entry.name}</span>
                    <span className="font-mono text-[13px] text-on-surface-variant">{avgText(c.avg)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      })}
      {slides.length > 1 && (
        <div className="absolute bottom-7 left-6 flex items-center gap-2 sm:left-10" role="group" aria-label="Choose a topic">
          {slides.map((g, i) => (
            <button
              key={g.catalog.id}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={`Show ${g.catalog.name}`}
              aria-current={i === active}
              className={`focus-ring h-2 rounded-full transition-all duration-300 ${
                i === active ? 'w-5 bg-secondary-container' : 'w-2 bg-on-surface/30 hover:bg-on-surface/60'
              }`}
            />
          ))}
          <span className={`${mono} ml-2.5 text-on-surface-variant`}>
            {active + 1} / {slides.length}
          </span>
        </div>
      )}
      <button
        type="button"
        onClick={() => go('compare', current.catalog.id)}
        className="focus-ring absolute bottom-6 right-6 font-body text-xs text-secondary-container hover:text-secondary sm:right-10"
      >
        Full ranking →
      </button>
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
                      {g.ranking
                        ? `Agrees with R8ted on ${topOverlap(keysOf(l), g.ranking.map((c) => c.key))} of the top 5.`
                        : `R8ted's ranking shows once ${MIN_LISTS} people rank ${g.catalog.name} (${g.counted.length} so far).`}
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
                  {g.ranking
                    ? `R8ted's #1: ${g.ranking[0].entry.name}`
                    : g.counted.length
                      ? `${listsWord(g.counted.length)} so far`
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
  // Same order as All: ranked topics first, then ones you've ranked, then most lists.
  const options = groups
    .filter((g) => g.counted.length || g.mine)
    .sort(
      (a, b) =>
        Number(Boolean(b.ranking)) - Number(Boolean(a.ranking)) ||
        Number(Boolean(b.mine)) - Number(Boolean(a.mine)) ||
        b.counted.length - a.counted.length
    )
  if (options.length === 0)
    return <p className="mt-10 font-body text-on-surface-variant">Nothing to compare yet. Rank a topic to start.</p>
  const g = options.find((x) => x.catalog.id === params.get('catalog')) || options[0]
  const { mine, ranking, counted } = g
  const myRanks = ranks(mine)
  const rankingByKey = new Map((ranking || []).map((c) => [c.key, c]))
  const leader = ranking?.[0]
  const myTop = topEntry(mine)
  const rows = (ranking || []).slice(0, 10)

  let outlier = null
  if (mine && ranking) {
    for (const [key, r] of myRanks) {
      if (r.rank > 5) continue
      const c = rankingByKey.get(key)
      if (!c) continue
      const gap = Math.abs(c.rank - r.rank)
      if (!outlier || gap > outlier.gap) outlier = { gap, name: r.entry.name, rank: c.rank }
    }
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <span className={`${mono} mr-1 text-outline`}>Topic</span>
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

      <section className="mt-6 grid gap-px overflow-hidden rounded border border-outline-variant bg-outline-variant md:grid-cols-2">
        <Panel label="R8ted's #1" color="text-secondary-container" entry={leader?.entry}
          line={leader ? `${avgText(leader.avg)} average across ${listsWord(counted.length)}` : null}
          empty={`R8ted's ranking shows once ${MIN_LISTS} people rank it. ${counted.length} so far.`} />
        <Panel label="Your #1" color="text-secondary-container" entry={myTop} ring
          line={myTop ? `${compositeText(myTop.scores)} / ${mine.title}` : null}
          empty={
            <Link to={`/new/${domainId}/${subId}?catalog=${g.catalog.id}`} className="focus-ring btn-primary inline-block">
              Rank it to see where you land
            </Link>
          } />
      </section>

      {mine && myTop && ranking && (
        <p className="mt-3.5 rounded border border-secondary-container/45 bg-secondary-container/[0.06] px-4 py-3 font-body text-sm">
          You agree with R8ted on <strong>{topOverlap(keysOf(mine), ranking.map((c) => c.key))} of the top 5</strong>.{' '}
          {outlier && outlier.gap > 0 && (
            <>Your biggest outlier: <strong>{outlier.name}</strong>, R8ted has it {ordinal(outlier.rank)}.</>
          )}
        </p>
      )}

      {rows.length > 0 && (
        <>
          <h2 className="mt-10 font-display text-headline-md">R8ted's ranking</h2>
          <p className="mt-1 font-body text-sm text-on-surface-variant">Every list's scores, averaged. Picks most lists ranked come first.</p>
          <div className="mt-3 overflow-x-auto rounded border border-outline-variant">
            <table className="w-full border-collapse bg-surface-container-low font-body text-sm">
              <thead>
                <tr>
                  {[['R8ted', ''], ['Pick', ''], ['Avg', ''], ['Lists', 'hidden sm:table-cell'], ['Yours', '']].map(([h, cls]) => (
                    <th key={h} className={`${mono} px-2.5 py-2.5 text-left font-normal sm:px-4 ${cls} ${h === 'Yours' ? 'text-secondary-container' : 'text-outline'}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const y = myRanks.get(r.key)
                  return (
                    <tr key={r.key} className="border-t border-surface-container-highest">
                      <td className="px-2.5 py-2.5 font-mono font-bold sm:px-4">{pad(r.rank)}</td>
                      <td className="px-2.5 py-2.5 sm:px-4">
                        <span className="flex items-center gap-2.5 font-ui text-[15px] font-bold leading-tight sm:gap-3 sm:text-base">
                          <img src={entryImage(r.entry)} onError={onImageError(r.entry)} alt="" className="h-[35px] w-7 shrink-0 rounded-sm object-cover" />
                          <span className="flex min-w-0 flex-col">
                            {r.entry.name}
                            <span className="font-body text-[13px] font-normal text-on-surface-variant sm:hidden">on {r.n} of {counted.length} lists</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono sm:px-4" style={{ color: accent }}>{avgText(r.avg)}</td>
                      <td className="hidden px-4 py-2.5 font-mono text-on-surface-variant sm:table-cell">{r.n} of {counted.length}</td>
                      <td className="px-2.5 py-2.5 font-mono font-bold text-secondary-container sm:px-4">{y ? pad(y.rank) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {counted.length > 0 && (
        <div className="mt-7 flex flex-col gap-2 rounded border border-outline-variant px-5 py-4">
          <span className="font-body text-[15px]">
            <strong>
              {counted.length} {counted.length === 1 ? 'list counts' : 'lists count'} toward R8ted's {g.catalog.name}
            </strong>
          </span>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-body text-[13px]">
            {counted.map((t) => (
              <Link key={t.id} to={`/list/${t.id}`} className="focus-ring text-on-surface-variant hover:text-secondary-container">
                {handleOf(t)}: {t.title}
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
    <div className={`relative overflow-hidden bg-background ${entry ? 'h-72' : 'h-44 md:h-72'} ${ring && entry ? 'outline outline-2 -outline-offset-2 outline-secondary-container' : ''}`}>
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
              {l.ownerId && (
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
