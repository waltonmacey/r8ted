// Pieces shared by a profile (#/u/:handle) and your own page (#/me): the
// share button, the Lists / Following / Followers tabs and the people lists.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useFollows, usePeopleLists } from '../lib/useStored'
import { getCatalog } from '../lib/catalogLoader'
import { entryImage, onImageError } from '../lib/entries'
import { cardLists, topOf } from '../lib/card'
import FollowButton from './FollowButton'
import Icon from './Icon'
import { Initials } from './AccountMenu'

const PEOPLE_FIRST = 30 // people shown before "Show all"
const TABS = [
  { id: 'lists', name: 'Lists' },
  { id: 'following', name: 'Following' },
  { id: 'followers', name: 'Followers' },
]
export const tabFrom = (params) => (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'lists')
const newest = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')

// Phones get their own share sheet; elsewhere the link is copied.
export function ShareButton({ handle, quiet }) {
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

// Lists / Following / Followers. Links, so each tab has its own address.
export function Tabs({ tab, listsName = 'Lists' }) {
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
          {t.id === 'lists' ? listsName : t.name}
        </Link>
      ))}
    </nav>
  )
}

// Who someone follows, or who follows them. Each person opens their profile;
// the button follows or unfollows right there.
export function People({ handle, kind, mine }) {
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
