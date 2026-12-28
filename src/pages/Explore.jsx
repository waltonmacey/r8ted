// Explore (#/explore): every topic's ranking on one page. Owner's pick from
// the December 2026 mockups (option E on
// https://claude.ai/artifact/5Cwe5DSbibJuEU95nwfwCw), top to bottom:
//
//  1. Topic of the week as a matchup: R8ted's #1 against its #2 for one
//     ranked topic. Tap a side to see how many lists put it higher.
//  2. "Your list counts here": while topics sit below MIN_LISTS this is
//     "One list away" (x of 3 lists); once most are ranked it turns by itself
//     into "Popular topics you haven't ranked", with close races marked
//     "Too close to call".
//  3. R8ted's rankings as slim rows (#1 big, #2-#5 small), filtered by domain
//     and sorted by activity, list count or name. A row opens in place.
//  4. Just ranked (newest public lists) and new topics nobody has ranked.
//
// Everything is worked out in the browser from the lists useLists() already
// loads, like the subcategory pages. Dates are set by browsers, so anything
// dated in the future is ignored rather than trusted.

import { Link, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import ListLink from '../components/ListLink'
import DomainIcon from '../components/DomainIcon'
import { Initials } from '../components/AccountMenu'
import { useTitle } from '../lib/useTitle'
import { DOMAINS, accentFor } from '../lib/taxonomy'
import { allCatalogs, catalogStatus } from '../lib/catalogLoader'
import { GUEST } from '../lib/storage'
import { useLists, useMyFollowing } from '../lib/useStored'
import { useAuth } from '../lib/auth'
import { rankedEntries, entryImage, entryHeroImage, onImageError } from '../lib/entries'
import { ranks, r8tedRanking, MIN_LISTS } from '../lib/consensus'

const DAY = 86400000
const WEEK = 7 * DAY
// R8ted's #1 and #2 within this much average score (0-10 scale) count as a
// close race.
const CLOSE = 0.3
const ROWS_SHOWN = 8
const SORTS = [
  { id: 'active', label: 'Most active' },
  { id: 'lists', label: 'Most lists' },
  { id: 'az', label: 'A to Z' },
]

const listsWord = (n) => `${n} ${n === 1 ? 'list' : 'lists'}`
const coverOf = (c) => c.items.find((i) => i.imageUrl) || c.items[0]

// Where a catalog lives: its first subcategory, and that subcategory's domain.
function placeOf(catalog) {
  for (const subId of catalog.subcategories || []) {
    for (const d of DOMAINS) {
      const sub = d.subcategories.find((s) => s.id === subId)
      if (sub) return { domain: d, sub }
    }
  }
  return null
}

function stamp(iso, now) {
  const t = iso ? new Date(iso).getTime() : 0
  return Number.isFinite(t) && t <= now + 5 * 60000 ? t : 0
}

export function buildExplore(lists, { isMine, now = Date.now() }) {
  const topics = []
  for (const c of allCatalogs()) {
    if (!catalogStatus(c).included) continue
    const place = placeOf(c)
    if (!place) continue
    const { lists: counted, ranking } = r8tedRanking(lists, c.id)
    const n = counted.length
    const last = Math.max(0, ...counted.map((l) => stamp(l.updatedAt, now)))
    const recent = counted.filter((l) => now - stamp(l.updatedAt, now) < WEEK).length
    const any = lists.some((l) => l.catalogId === c.id && rankedEntries(l.entries).length > 0)
    const mine = lists.some((l) => l.catalogId === c.id && isMine(l))
    const close = Boolean(ranking && ranking.length > 1 && ranking[0].avg - ranking[1].avg < CLOSE)
    topics.push({ catalog: c, ...place, counted, ranking, n, last, recent, any, mine, close })
  }
  return topics
}

const newPath = (t) => `/new/${t.domain.id}/${t.sub.id}?catalog=${t.catalog.id}`
const comparePath = (t) => `/sub/${t.domain.id}/${t.sub.id}?view=compare&catalog=${t.catalog.id}`

export default function Explore() {
  useTitle('Explore')
  const { user, firebaseEnabled } = useAuth()
  const [lists] = useLists()
  const [params, setParams] = useSearchParams()
  const domainId = DOMAINS.some((d) => d.id === params.get('d')) ? params.get('d') : 'all'
  const sort = SORTS.some((s) => s.id === params.get('sort')) ? params.get('sort') : 'active'

  const isMine = (l) => firebaseEnabled && (user ? l.ownerId === user.uid : l.ownerId === GUEST)
  const topics = useMemo(() => buildExplore(lists, { isMine }), [lists, user, firebaseEnabled]) // eslint-disable-line react-hooks/exhaustive-deps
  const counts = pickCounts(topics)
  const { following } = useMyFollowing()

  function set(next) {
    const p = { d: domainId, sort, ...next }
    const out = {}
    if (p.d !== 'all') out.d = p.d
    if (p.sort !== 'active') out.sort = p.sort
    setParams(out, { replace: true })
  }

  return (
    <div className="pb-8">
      <Matchup topics={topics} />
      <Counts counts={counts} />
      <Rankings topics={topics} domainId={domainId} sort={sort} set={set} />
      <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-2">
        <div className="flex flex-col gap-12">
          <FromFollowing lists={lists} following={following} />
          <JustRanked lists={lists} firebaseEnabled={firebaseEnabled} skip={following} />
        </div>
        <NewTopics topics={topics} skip={new Set(counts.cards.map((t) => t.catalog.id))} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 1. Matchup

// One topic a week, from the ranked topics with the most lists, so it holds
// still for the week and still rotates.
function pickWeekly(topics) {
  const ranked = topics.filter((t) => t.ranking && t.ranking.length > 1).sort((a, b) => b.n - a.n || b.last - a.last)
  if (ranked.length === 0) return null
  const pool = ranked.slice(0, 6)
  const week = Math.floor(Date.now() / WEEK)
  return pool[week % pool.length]
}

function Matchup({ topics }) {
  const t = useMemo(() => pickWeekly(topics), [topics])
  const a = t?.ranking[0]
  const b = t?.ranking[1]
  const key = t ? `r8ted:matchup:${t.catalog.id}:${a.key}:${b.key}` : ''
  const [picked, setPicked] = useState(null)
  useEffect(() => {
    setPicked(key ? localStorage.getItem(key) : null)
  }, [key])
  // Nothing ranked yet: a plain page title instead.
  if (!t) return <h1 className="pt-10 font-display text-headline-lg-mobile sm:text-headline-lg">Explore</h1>

  // Of the lists that ranked both, how many put each one higher.
  let aWins = 0
  let both = 0
  for (const l of t.counted) {
    const r = ranks(l)
    const ra = r.get(a.key)
    const rb = r.get(b.key)
    if (!ra || !rb) continue
    both += 1
    if (ra.rank < rb.rank) aWins += 1
  }
  const sides = [
    { id: 'a', c: a, wins: aWins },
    { id: 'b', c: b, wins: both - aWins },
  ]
  function pick(id) {
    setPicked(id)
    try {
      localStorage.setItem(key, id)
    } catch {
      /* private mode: the pick just isn't remembered */
    }
  }
  const mine = sides.find((s) => s.id === picked)
  const verdict = mine && both > 0 ? `You side with ${mine.wins} of ${listsWord(both)}.` : mine ? 'No list has ranked both yet.' : ''

  return (
    <section aria-labelledby="matchup-title" className="relative -mx-4 overflow-hidden border-b border-outline-variant lg:-mx-16">
      <img src={entryHeroImage(a.entry)} onError={onImageError(a.entry)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30 saturate-[.45]" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/40 to-background lg:bg-gradient-to-r lg:from-background lg:via-background/85 lg:to-background/30" />
      <div className="relative mx-auto flex flex-col items-center gap-8 px-4 py-8 text-center lg:flex-row lg:justify-between lg:px-16 lg:py-14 lg:text-left">
        <div className="max-w-xl">
          <Link to={comparePath(t)} className="chip-breadcrumb focus-ring">Topic of the week · {t.catalog.name}</Link>
          <h1 id="matchup-title" className="mt-4 font-display text-[2rem] font-bold leading-tight sm:text-[3.25rem] sm:leading-[1.1]">
            {a.entry.name} or {b.entry.name}?
          </h1>
          <p className="mt-3 font-body text-body-lg text-on-surface-variant">Tap one, then see how everyone's lists split.</p>
          <p className="mt-2 min-h-7 font-body text-body-lg text-on-surface" aria-live="polite">{verdict}</p>
          <div className="mt-5 hidden gap-3 lg:flex">
            <Link to={newPath(t)} className="focus-ring btn-primary">Rank all the {t.catalog.name}</Link>
            <Link to={comparePath(t)} className="focus-ring btn-ghost">See R8ted's ranking</Link>
          </div>
        </div>
        <div className="flex gap-3 sm:gap-6">
          {sides.map((s) => {
            const on = picked === s.id
            const off = picked && !on
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => pick(s.id)}
                aria-pressed={on}
                className="focus-ring group w-[9.5rem] text-center sm:w-[13rem]"
              >
                <img
                  src={entryImage(s.c.entry)}
                  onError={onImageError(s.c.entry)}
                  alt={s.c.entry.name}
                  className={`aspect-[2/3] w-full rounded-md object-cover transition ${on ? 'ring-[3px] ring-secondary-container' : off ? 'brightness-50 saturate-[.3]' : 'img-muted'}`}
                />
                <span className="mt-3 block truncate font-display text-lg font-semibold sm:text-[1.375rem]">{s.c.entry.name}</span>
                <span className={`mt-0.5 block min-h-5 font-mono text-[13px] ${on ? 'text-secondary-container' : 'text-outline'}`}>
                  {picked && both > 0 ? `higher on ${s.wins} of ${both}` : ''}
                </span>
              </button>
            )
          })}
        </div>
        <div className="flex w-full gap-2 lg:hidden">
          <Link to={newPath(t)} className="focus-ring btn-primary flex-1 px-3 text-center">Rank them all</Link>
          <Link to={comparePath(t)} className="focus-ring btn-ghost flex-1 px-3 text-center">R8ted's ranking</Link>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- 2. Your list counts here

// Which topics the counts row shows. Worked out once in Explore, so the topics
// row at the bottom can skip them.
function pickCounts(topics) {
  const unlock = topics.filter((t) => t.n > 0 && t.n < MIN_LISTS && !t.mine).sort((a, b) => b.n - a.n || b.last - a.last)
  const popular = topics
    .filter((t) => t.ranking && !t.mine)
    .sort((a, b) => Number(b.close) - Number(a.close) || b.n - a.n || b.last - a.last)
  const early = unlock.length >= 3
  return { early, cards: (early ? [...unlock, ...popular] : [...popular, ...unlock]).slice(0, 8) }
}

function Counts({ counts: { early, cards } }) {
  if (cards.length === 0) return null

  return (
    <section className="mt-10" aria-labelledby="counts-title">
      <h2 id="counts-title" className="font-ui text-xl font-semibold">{early ? 'One list away' : "Popular topics you haven't ranked"}</h2>
      <p className="mt-1 font-body text-[15px] text-on-surface-variant">
        {early
          ? `R8ted's ranking appears at ${MIN_LISTS} lists. Yours could be the one that unlocks it.`
          : 'What everyone else is ranking. In a close race, your list could flip the #1.'}
      </p>
      <div className="scroll-row -mx-4 mt-4 flex gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:px-0 lg:grid-cols-4">
        {cards.map((t) => (
          <Link
            key={t.catalog.id}
            to={newPath(t)}
            className="focus-ring group flex w-[15rem] shrink-0 items-center gap-3.5 rounded border border-outline-variant bg-surface-container-low p-3.5 hover:border-on-surface-variant sm:w-auto"
          >
            {t.ranking ? (
              <img src={entryImage(t.ranking[0].entry)} onError={onImageError(t.ranking[0].entry)} alt="" loading="lazy" className="img-muted h-[6.75rem] w-[4.5rem] shrink-0 rounded-sm object-cover" />
            ) : (
              <img src={entryImage(coverOf(t.catalog))} onError={onImageError(coverOf(t.catalog))} alt="" loading="lazy" className="h-[6.75rem] w-[4.5rem] shrink-0 rounded-sm object-cover opacity-50 grayscale" />
            )}
            <span className="min-w-0">
              <span className="block truncate font-ui text-[15px] font-bold">{t.catalog.name}</span>
              {t.ranking ? (
                <>
                  <span className="mt-1 block truncate font-display text-base">#1 {t.ranking[0].entry.name}</span>
                  <span className="mt-1 block font-mono text-[12px] text-outline">{listsWord(t.n)}</span>
                  {t.close && <span className="mt-0.5 block whitespace-nowrap font-mono text-[12px] text-tertiary">Too close to call</span>}
                </>
              ) : (
                <>
                  <span className="mt-2.5 flex gap-1.5" aria-hidden="true">
                    {Array.from({ length: MIN_LISTS }, (_, i) => (
                      <span key={i} className="h-1.5 w-6 rounded-sm" style={{ background: i < t.n ? t.domain.accent : '#333535' }} />
                    ))}
                  </span>
                  <span className="mt-2 block font-mono text-[12px] text-outline">{t.n} of {MIN_LISTS} lists</span>
                </>
              )}
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- 3. R8ted's rankings

function Rankings({ topics, domainId, sort, set }) {
  const [open, setOpen] = useState(null)
  const [all, setAll] = useState(false)
  const ranked = topics
    .filter((t) => t.ranking && (domainId === 'all' || t.domain.id === domainId))
    .sort((a, b) =>
      sort === 'lists' ? b.n - a.n || b.last - a.last
        : sort === 'az' ? a.catalog.name.localeCompare(b.catalog.name)
          : b.recent - a.recent || b.last - a.last,
    )
  const shown = all ? ranked : ranked.slice(0, ROWS_SHOWN)
  const anyRanked = topics.some((t) => t.ranking)
  if (!anyRanked) return null

  return (
    <section className="mt-14" aria-labelledby="rankings-title">
      <h2 id="rankings-title" className="font-ui text-xl font-semibold">R8ted's rankings</h2>
      <div className="-mx-4 mt-3 flex items-center justify-between gap-3 border-y border-outline-variant px-3 py-1.5 sm:mx-0 sm:px-0">
        <div role="group" aria-label="Filter by category" className="flex items-center">
          <button
            type="button"
            onClick={() => set({ d: 'all' })}
            aria-pressed={domainId === 'all'}
            className={`focus-ring h-10 rounded px-3 font-body text-sm font-semibold ${domainId === 'all' ? 'bg-on-surface text-background' : 'text-on-surface-variant hover:text-on-surface'}`}
          >
            All
          </button>
          {DOMAINS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => set({ d: d.id })}
              aria-pressed={domainId === d.id}
              aria-label={d.name}
              title={d.name}
              className={`focus-ring flex h-11 w-10 items-center justify-center rounded sm:w-auto sm:gap-2 sm:px-3 ${domainId === d.id ? 'bg-surface-container-high' : 'opacity-70 hover:opacity-100'}`}
              style={{ color: d.accent }}
            >
              <DomainIcon domainId={d.id} size={22} />
              <span className="hidden font-body text-sm font-semibold lg:inline">{d.name}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 font-body text-sm text-on-surface-variant">
          <span className="hidden sm:inline">Sort</span>
          <select
            value={sort}
            onChange={(e) => set({ sort: e.target.value })}
            aria-label="Sort"
            className="focus-ring h-10 rounded border border-outline-variant bg-surface-container px-2 font-body text-sm text-on-surface"
          >
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      </div>

      {ranked.length === 0 ? (
        <p className="mt-6 font-body text-on-surface-variant">No topic here has {MIN_LISTS} lists yet.</p>
      ) : (
        <div className="-mx-4 grid sm:mx-0 lg:grid-cols-2 lg:gap-x-8">
          {shown.map((t) => (
            <Row key={t.catalog.id} t={t} open={open === t.catalog.id} toggle={() => setOpen(open === t.catalog.id ? null : t.catalog.id)} />
          ))}
        </div>
      )}
      {ranked.length > ROWS_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="focus-ring mt-4 min-h-11 font-body text-[15px] text-secondary-container hover:text-secondary">
          {all ? 'Show fewer' : `Show all ${ranked.length}`}
        </button>
      )}
    </section>
  )
}

function Row({ t, open, toggle }) {
  const [first, ...rest] = t.ranking.slice(0, 5)
  const id = `row-${t.catalog.id}`
  return (
    <div className={`border-b border-outline-variant ${open ? 'lg:col-span-2' : ''}`} style={{ boxShadow: `inset 3px 0 0 ${t.domain.accent}` }}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={id}
        className="focus-ring group grid h-24 w-full grid-cols-[60px_minmax(0,1fr)] items-center gap-3 pl-[15px] pr-4 text-left hover:bg-surface-container-low sm:h-[6.75rem] sm:grid-cols-[80px_minmax(0,1fr)_auto] sm:gap-4"
      >
        <span className="relative h-[75px] w-[60px] sm:h-[100px] sm:w-[80px]">
          <img src={entryImage(first.entry)} onError={onImageError(first.entry)} alt="" loading="lazy" className="img-muted h-full w-full rounded-sm object-cover" />
          <span className="absolute bottom-0 left-0 bg-background px-1 font-mono text-[11px] font-bold" style={{ color: t.domain.accent }}>1</span>
        </span>
        <span className="min-w-0">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-ui text-[15px] font-bold sm:text-base">{t.catalog.name}</span>
            <span className="shrink-0 font-mono text-[11px] text-tertiary sm:hidden">{t.recent > 0 ? `+${t.recent} this week` : ''}</span>
          </span>
          <span className="mt-0.5 hidden truncate font-display text-lg font-semibold sm:block">{first.entry.name}</span>
          <span className="mt-0.5 hidden font-mono text-[12px] text-outline sm:block">
            {listsWord(t.n)}
            {t.recent > 0 && <span className="ml-2 text-tertiary">+{t.recent} this week</span>}
          </span>
          {/* Phone: #2 to #5 small, then the #1's name. */}
          <span className="mt-2 flex items-center gap-1 sm:hidden">
            {rest.map((r) => (
              <img key={r.key} src={entryImage(r.entry)} onError={onImageError(r.entry)} alt="" loading="lazy" className="img-muted h-[35px] w-7 rounded-sm object-cover opacity-[.85]" />
            ))}
            <span className="ml-1.5 truncate font-display text-sm">{first.entry.name}</span>
          </span>
        </span>
        <span className="hidden gap-1.5 sm:flex">
          {rest.map((r) => (
            <span key={r.key} className="relative">
              <img src={entryImage(r.entry)} onError={onImageError(r.entry)} alt="" loading="lazy" className="img-muted h-[55px] w-11 rounded-sm object-cover opacity-[.85]" />
              <span className="absolute bottom-0 left-0 bg-background px-1 font-mono text-[11px] text-on-surface-variant">{r.rank}</span>
            </span>
          ))}
        </span>
      </button>
      {open && (
        <div id={id} className="pb-4 pl-[15px] pr-4">
          <ol className="scroll-row -mr-4 flex gap-2 sm:gap-4" aria-label={`R8ted's top 5 ${t.catalog.name}`}>
            {t.ranking.slice(0, 5).map((r) => (
              <li key={r.key} className="w-16 shrink-0 sm:w-28">
                <img src={entryImage(r.entry)} onError={onImageError(r.entry)} alt="" loading="lazy" className="img-muted aspect-[4/5] w-full rounded-sm object-cover sm:aspect-[2/3]" />
                <span className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-[12px] font-bold text-secondary-container">{r.rank}</span>
                  <span className="truncate font-body text-[12px] text-on-surface-variant sm:font-display sm:text-[15px] sm:text-on-surface">{r.entry.name}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex gap-2 sm:max-w-md">
            <Link to={newPath(t)} className="focus-ring btn-primary flex-1 px-3 text-center">Rank it</Link>
            <Link to={comparePath(t)} className="focus-ring btn-ghost flex-1 px-3 text-center">Full ranking</Link>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- 4. Just ranked, new topics

function ago(t) {
  const s = (Date.now() - t) / 1000
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// Lists people ranked lately, newest first: everyone's (minus people you
// follow, who get their own row above), or only people you follow.
function recent(lists, keep, count) {
  const now = Date.now()
  return lists
    .filter((l) => l.visibility !== 'private' && rankedEntries(l.entries).length > 0 && keep(l))
    .map((l) => ({ l, t: stamp(l.updatedAt, now), top: rankedEntries(l.entries).slice(0, 4) }))
    .filter((x) => x.t > 0)
    .sort((a, b) => b.t - a.t)
    .slice(0, count)
}

function FromFollowing({ lists, following }) {
  if (!following || following.size === 0) return null
  const feed = recent(lists, (l) => following.has(l.ownerHandle), 4)
  if (feed.length === 0) return null
  return <Feed id="following-title" title="From people you follow" feed={feed} />
}

function JustRanked({ lists, firebaseEnabled, skip }) {
  const feed = recent(
    lists,
    (l) => (!firebaseEnabled || (l.ownerId && l.ownerId !== GUEST)) && !skip?.has(l.ownerHandle),
    6
  )
  if (feed.length === 0) return null
  return <Feed id="recent-title" title="Just ranked" feed={feed} />
}

function Feed({ id, title, feed }) {
  const who = (l) => (l.ownerHandle ? `@${l.ownerHandle}` : 'Someone')
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-ui text-xl font-semibold">{title}</h2>
      {/* Rows: who, topic and when, then the top 4 numbered and the #1's name. */}
      <div className="mt-2">
        {feed.map(({ l, t, top }) => (
          <ListLink key={l.id} id={l.id} className="focus-ring group grid grid-cols-[36px_minmax(0,1fr)] gap-3 border-b border-outline-variant py-4 hover:bg-surface-container-low">
            <Initials handle={l.ownerHandle} size={36} />
            <span className="min-w-0">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-body text-[15px]"><span className="font-semibold">{who(l)}</span> <span className="text-on-surface-variant">{l.title}</span></span>
                <span className="shrink-0 font-mono text-[12px] text-outline">{ago(t)}</span>
              </span>
              <span className="mt-2.5 flex items-center gap-2">
                {top.map((e, i) => (
                  <span key={e.id || i} className="relative w-10 shrink-0 sm:w-12">
                    <img src={entryImage(e)} onError={onImageError(e)} alt="" loading="lazy" className="img-muted aspect-[4/5] w-full rounded-sm object-cover" />
                    <span className="absolute bottom-0 left-0 bg-background px-1 font-mono text-[11px] font-bold" style={{ color: i === 0 ? accentFor(l.domainId) : undefined }}>{i + 1}</span>
                  </span>
                ))}
                <span className="ml-2 min-w-0 truncate font-display text-lg">#1 {top[0].name}</span>
              </span>
            </span>
          </ListLink>
        ))}
      </div>
    </section>
  )
}

const GRADE_ORDER = { A: 0, B: 1, C: 2 }

// Topics nobody has ranked, while there are enough of them. Once nearly every
// topic has a first list, the same spot becomes topics you haven't ranked,
// quieter ones first (the counts row above already shows the popular ones).
const FRESH_MIN = 4

function NewTopics({ topics, skip }) {
  const byGrade = (a, b) => (GRADE_ORDER[a.catalog.grade] ?? 3) - (GRADE_ORDER[b.catalog.grade] ?? 3)
  const fresh = topics.filter((t) => !t.any).sort(byGrade)
  const firsts = fresh.length >= FRESH_MIN
  const yours = topics.filter((t) => t.any && !t.mine && !skip.has(t.catalog.id)).sort((a, b) => byGrade(a, b) || a.n - b.n)
  const shown = (firsts ? fresh : [...fresh, ...yours]).slice(0, 8)
  if (shown.length === 0) return null
  return (
    <section aria-labelledby="fresh-title">
      <h2 id="fresh-title" className="font-ui text-xl font-semibold">{firsts ? 'New topics · be the first' : "Topics you haven't ranked"}</h2>
      <div className="scroll-row -mx-4 mt-4 flex gap-3 px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
        {shown.map((t) => {
          const cover = coverOf(t.catalog)
          return (
            <Link key={t.catalog.id} to={newPath(t)} className="focus-ring group block w-[8.5rem] shrink-0 sm:w-auto">
              <img src={entryImage(cover)} onError={onImageError(cover)} alt="" loading="lazy" className="img-muted aspect-[4/5] w-full rounded-sm object-cover" />
              <span className="mt-2 block h-[2.4em] overflow-hidden font-ui text-sm font-semibold leading-tight">{t.catalog.name}</span>
              <span className="mt-1 block font-body text-[13px] text-secondary-container">{t.any ? listsWord(t.n) : 'Rank it first'}</span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
