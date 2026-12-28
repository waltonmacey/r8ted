// #/u/:handle: someone's public page. Their trading card is the hero, then
// what they rank, and tabs: their public lists, who they follow, and who
// follows them (?tab=following / ?tab=followers). Only that person's public
// lists are read (storage getProfile), never the whole site's.

import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useProfile, useFollows, usePeopleLists } from '../lib/useStored'
import { useTitle } from '../lib/useTitle'
import { DOMAINS, accentFor } from '../lib/taxonomy'
import { rankedEntries, entryImage, onImageError } from '../lib/entries'
import { cardLists, topOf } from '../lib/card'
import { getCatalog } from '../lib/catalogLoader'
import { CardFront } from '../components/TradingCard'
import RankSplit from '../components/RankSplit'
import ListLink from '../components/ListLink'
import Icon from '../components/Icon'
import FollowButton from '../components/FollowButton'
import { Initials } from '../components/AccountMenu'

const FIRST = 12 // lists shown before "Show all"
const PEOPLE_FIRST = 30 // people shown before "Show all"
const TABS = [
  { id: 'lists', name: 'Lists' },
  { id: 'following', name: 'Following' },
  { id: 'followers', name: 'Followers' },
]

// Big for a short handle, shrinking so a long one still fits on one line in
// its column (29.375rem wide, or the screen on a phone).
function headingSize(handle) {
  const k = ((handle.length + 1) * 0.62).toFixed(2)
  return `min(4.5rem, calc(90vw / ${k}), calc(29.375rem / ${k}))`
}

const newest = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')

export default function Profile() {
  const handle = (useParams().handle || '').toLowerCase()
  useTitle(`@${handle}`)
  const { handle: myHandle } = useAuth()
  const profile = useProfile(handle)

  if (profile === undefined)
    return (
      <div className="pb-12 pt-5">
        <Crumbs handle={handle} />
        <div className="me-stage" aria-hidden="true"><div className="me-front opacity-20" /></div>
      </div>
    )
  if (profile === null || !profile.exists)
    return (
      <div className="pb-12 pt-5">
        <Crumbs handle={handle} />
        <h1 className="mt-10 font-display text-headline-md">{profile === null ? "This page didn't load." : `No one goes by @${handle}.`}</h1>
        <p className="mt-2 font-body text-on-surface-variant">
          {profile === null ? 'Check your connection, then reload.' : 'Check the spelling, or find people on Explore.'}
        </p>
        <Link to="/explore" className="focus-ring btn-primary mt-5 inline-block">Explore</Link>
      </div>
    )
  return <Page handle={handle} lists={profile.lists} mine={handle === myHandle} />
}

function Crumbs({ handle }) {
  return (
    <p className="eyebrow flex min-h-11 items-center">
      <Link to="/" className="focus-ring hover:text-on-surface">Home</Link>&nbsp;/ @{handle}
    </p>
  )
}

function Page({ handle, lists, mine }) {
  const [params] = useSearchParams()
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'lists'
  const ranked = lists.filter(topOf).sort(newest)
  const onCard = cardLists(lists)
  // No card yet: their latest #1s stand in, so the page is never blank.
  const cards = onCard.length > 0 ? onCard : ranked.slice(0, 4)
  const since = lists.map((l) => l.createdAt).filter(Boolean).sort()[0]
  const sinceText = since ? new Date(since).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : null
  const facts = [
    onCard.length > 0 && `${onCard.length} #1${onCard.length === 1 ? '' : 's'} on the card`,
    `${ranked.length} ${ranked.length === 1 ? 'list' : 'lists'} ranked`,
    sinceText && `since ${sinceText}`,
  ].filter(Boolean)

  return (
    <div className="pb-12 pt-5">
      <Crumbs handle={handle} />
      <section className="me-stage">
        {cards.length > 0 ? (
          <CardFront name={handle} cards={cards} readOnly />
        ) : (
          <div className="me-front items-center justify-center text-center font-display text-xl font-semibold">Nothing ranked yet</div>
        )}
        <div className="flex w-[min(100%,29.375rem)] flex-col">
          <h1 className="font-display font-bold leading-none tracking-[-0.03em] [overflow-wrap:anywhere]" style={{ fontSize: headingSize(handle) }}>
            @{handle}
          </h1>
          <p className="mt-3 font-body text-[17px] text-on-surface-variant">{facts.join(' · ')}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <FollowButton handle={handle} />
            <ShareButton handle={handle} quiet={!mine} />
            {mine && (
              <Link to="/me" className="focus-ring btn-ghost inline-flex items-center">Edit your card</Link>
            )}
          </div>
          <div className="mt-8">
            <RankSplit lists={lists} title={`What @${handle} ranks`} />
          </div>
        </div>
      </section>
      <Tabs tab={tab} />
      {tab === 'lists' ? (
        <Lists handle={handle} lists={ranked} />
      ) : (
        <People handle={handle} kind={tab} mine={mine} />
      )}
    </div>
  )
}

// Phones get their own share sheet; elsewhere the link is copied.
function ShareButton({ handle, quiet }) {
  const [said, setSaid] = useState('')
  const url = `${location.origin}${location.pathname}#/u/${handle}`
  async function share() {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: `@${handle} on R8ted`, text: `@${handle}'s #1s on R8ted`, url })
      } catch {
        // closed the sheet: nothing to say
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setSaid('Link copied')
    } catch {
      setSaid(url)
    }
    setTimeout(() => setSaid(''), 2500)
  }
  return (
    <>
      <button type="button" onClick={share} className={`focus-ring inline-flex items-center gap-2 ${quiet ? 'btn-ghost' : 'btn-primary'}`}>
        <Icon name="share" size={18} />
        {said === 'Link copied' ? 'Link copied' : 'Share profile'}
      </button>
      <span role="status" className={said && said !== 'Link copied' ? 'basis-full break-all font-mono text-[13px] text-on-surface-variant' : 'sr-only'}>
        {said}
      </span>
    </>
  )
}

function Lists({ handle, lists }) {
  const [domain, setDomain] = useState('all')
  const [all, setAll] = useState(false)
  if (lists.length === 0) return <p className="mt-8 font-body text-on-surface-variant">No public lists yet.</p>
  const present = DOMAINS.filter((d) => lists.some((l) => l.domainId === d.id))
  const shown = domain === 'all' ? lists : lists.filter((l) => l.domainId === domain)
  const visible = all ? shown : shown.slice(0, FIRST)
  const chip = (on) =>
    `focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded px-3.5 font-body text-[14px] ${
      on ? 'bg-on-surface font-semibold text-background' : 'border border-outline-variant text-on-surface-variant hover:text-on-surface'
    }`
  return (
    <section className="pt-6" aria-labelledby="profile-lists">
      <h2 id="profile-lists" className="sr-only">@{handle}'s lists</h2>
      <div>
        {present.length > 1 && (
          <div className="scroll-row -mx-4 flex gap-2 px-4 lg:mx-0 lg:px-0" role="group" aria-label="Filter by area">
            <button type="button" aria-pressed={domain === 'all'} onClick={() => setDomain('all')} className={chip(domain === 'all')}>
              All {lists.length}
            </button>
            {present.map((d) => (
              <button key={d.id} type="button" aria-pressed={domain === d.id} onClick={() => setDomain(d.id)} className={chip(domain === d.id)}>
                <span className="h-2 w-2" style={{ background: d.accent }} aria-hidden="true" />
                {d.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {visible.map((l) => (
          <ListCard key={l.id} list={l} />
        ))}
      </div>
      {!all && shown.length > FIRST && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => setAll(true)} className="focus-ring btn-ghost">Show all {shown.length}</button>
        </div>
      )}
    </section>
  )
}

function ListCard({ list }) {
  const top = rankedEntries(list.entries)
  const one = top[0]
  const rest = top.slice(1, 4).map((e, i) => `${i + 2}\u00a0${e.name}`).join(' · ')
  const topic = getCatalog(list.catalogId)?.name ?? list.title
  return (
    <ListLink id={list.id} className="focus-ring group flex h-[8.5rem] gap-4 rounded border border-outline-variant bg-surface-container-low p-3 hover:border-on-surface-variant sm:h-[9.75rem] sm:p-3.5">
      <img src={entryImage(one)} onError={onImageError(one)} alt="" loading="lazy" className="img-muted aspect-[3/4] h-full shrink-0 rounded-sm object-cover" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-mono text-[12px]" style={{ color: accentFor(list.domainId) }}>{topic}</span>
        <span className="mt-1 line-clamp-2 font-display text-[1.2rem] font-semibold leading-tight sm:text-[1.35rem]">1 · {one.name}</span>
        {rest && <span className="mt-1.5 line-clamp-2 font-body text-[14px] leading-snug text-on-surface-variant">{rest}</span>}
      </span>
    </ListLink>
  )
}

// Lists / Following / Followers. Links, so each tab has its own address.
function Tabs({ tab }) {
  return (
    <nav aria-label="Profile sections" className="mt-14 flex border-b border-outline-variant sm:gap-1">
      {TABS.map((t) => (
        <Link
          key={t.id}
          to={t.id === 'lists' ? '.' : `?tab=${t.id}`}
          replace
          aria-current={tab === t.id ? 'page' : undefined}
          className={`focus-ring flex min-h-12 flex-1 items-center justify-center px-4 font-body text-[15px] font-semibold sm:flex-none ${
            tab === t.id ? 'text-on-surface shadow-[inset_0_-2px_0_theme(colors.secondary.container)]' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          {t.name}
        </Link>
      ))}
    </nav>
  )
}

// Who someone follows, or who follows them. Each person opens their profile;
// the button follows or unfollows right there.
function People({ handle, kind, mine }) {
  const follows = useFollows(handle)
  const [all, setAll] = useState(false)
  const rows = follows?.[kind] ?? []
  const shown = all ? rows : rows.slice(0, PEOPLE_FIRST)
  const lists = usePeopleLists(shown.map((r) => r.handle))
  if (follows === undefined)
    return <div className="mt-6 h-40 animate-pulse rounded bg-surface-container-low" aria-label="Loading" />
  if (follows === null) return <p className="mt-8 font-body text-on-surface-variant">This list didn't load. Check your connection, then reload.</p>
  if (rows.length === 0) {
    const empty =
      kind === 'following'
        ? mine
          ? "You don't follow anyone yet."
          : `@${handle} doesn't follow anyone yet.`
        : mine
          ? 'No followers yet. Share your page to get some.'
          : `No one follows @${handle} yet.`
    return (
      <div className="mt-8">
        <p className="font-body text-on-surface-variant">{empty}</p>
        {mine && kind === 'following' && (
          <Link to="/explore" className="focus-ring btn-ghost mt-4 inline-block">Find people on Explore</Link>
        )}
      </div>
    )
  }
  return (
    <section aria-label={kind === 'following' ? `People @${handle} follows` : `People who follow @${handle}`} className="pt-2">
      <ul className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-2 lg:gap-x-14">
        {shown.map((r) => (
          <PersonRow key={r.handle} handle={r.handle} lists={lists} />
        ))}
      </ul>
      {!all && rows.length > PEOPLE_FIRST && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => setAll(true)} className="focus-ring btn-ghost">Show all {rows.length}</button>
        </div>
      )}
    </section>
  )
}

function PersonRow({ handle, lists }) {
  const theirs = (lists ?? []).filter((l) => l.ownerHandle === handle)
  const ranked = theirs.filter(topOf).sort(newest)
  const card = cardLists(theirs)
  const picks = (card.length > 0 ? card : ranked).slice(0, 3)
  const first = picks[0]
  const line = first
    ? `#1 ${getCatalog(first.catalogId)?.name ?? first.title}: ${topOf(first).name}`
    : lists === null
      ? '\u00a0'
      : 'Nothing ranked yet'
  return (
    <li className="flex items-center gap-3 border-b border-outline-variant py-3 sm:gap-4">
      <Link to={`/u/${handle}`} className="focus-ring group flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        <Initials handle={handle} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[1.2rem] font-semibold group-hover:underline">@{handle}</span>
          <span className="block truncate font-body text-[13px] text-on-surface-variant">{line}</span>
        </span>
        <span className="flex shrink-0 gap-1" aria-hidden="true">
          {picks.map((l, i) => {
            const e = topOf(l)
            // Phones show only the #1, so a long handle keeps its room.
            return <img key={l.id} src={entryImage(e)} onError={onImageError(e)} alt="" loading="lazy" className={`img-muted aspect-[3/4] w-8 rounded-sm object-cover sm:w-9 ${i > 0 ? 'hidden sm:block' : ''}`} />
          })}
        </span>
      </Link>
      <FollowButton handle={handle} size="sm" />
    </li>
  )
}
