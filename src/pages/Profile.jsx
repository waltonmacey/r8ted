// #/u/:handle: someone's public page. Their trading card is the hero, then
// what they rank and their public lists. Only that person's public lists are
// read (storage getProfile), never the whole site's.

import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useProfile } from '../lib/useStored'
import { useTitle } from '../lib/useTitle'
import { DOMAINS, accentFor } from '../lib/taxonomy'
import { rankedEntries, entryImage, onImageError } from '../lib/entries'
import { cardLists, topOf } from '../lib/card'
import { getCatalog } from '../lib/catalogLoader'
import { CardFront } from '../components/TradingCard'
import RankSplit from '../components/RankSplit'
import ListLink from '../components/ListLink'
import Icon from '../components/Icon'

const FIRST = 12 // lists shown before "Show all"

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
            <ShareButton handle={handle} />
            {mine && (
              <Link to="/me" className="focus-ring btn-ghost inline-flex items-center">Edit your card</Link>
            )}
          </div>
          <div className="mt-8">
            <RankSplit lists={lists} title={`What @${handle} ranks`} />
          </div>
        </div>
      </section>
      <Lists handle={handle} lists={ranked} />
    </div>
  )
}

// Phones get their own share sheet; elsewhere the link is copied.
function ShareButton({ handle }) {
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
      <button type="button" onClick={share} className="focus-ring btn-primary inline-flex items-center gap-2">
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
  if (lists.length === 0) return null
  const present = DOMAINS.filter((d) => lists.some((l) => l.domainId === d.id))
  const shown = domain === 'all' ? lists : lists.filter((l) => l.domainId === domain)
  const visible = all ? shown : shown.slice(0, FIRST)
  const chip = (on) =>
    `focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded px-3.5 font-body text-[14px] ${
      on ? 'bg-on-surface font-semibold text-background' : 'border border-outline-variant text-on-surface-variant hover:text-on-surface'
    }`
  return (
    <section className="mt-16 border-t border-outline-variant pt-9" aria-labelledby="profile-lists">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <h2 id="profile-lists" className="font-display text-headline-md [overflow-wrap:anywhere]">@{handle}'s lists</h2>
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
