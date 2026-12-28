// #/me: the viewer's trading card (lib/card.js), then everything they have
// ranked: totals, a wall of their #1 picks, and every list grouped by
// domain with its podium, progress and how it lines up with R8ted's ranking
// of the same catalog (everyone's lists averaged, lib/consensus.js).

import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { DOMAINS, getSubcategory } from '../lib/taxonomy'
import { useLists } from '../lib/useStored'
import { useAuth } from '../lib/auth'
import { rankedEntries, compositeText, entryImage, entryHeroImage, onImageError } from '../lib/entries'
import { keysOf, topOverlap, r8tedRanking } from '../lib/consensus'
import { getCatalog } from '../lib/catalogLoader'
import ListLink from '../components/ListLink'
import { useTitle } from '../lib/useTitle'
import AccountMenu from '../components/AccountMenu'
import TradingCard from '../components/TradingCard'
import { AddPick, SwapPick } from '../components/CardPickers'
import { CARD_MAX, cardLists, ownLists, setCard, suggestions, topOf } from '../lib/card'
import { openSignIn } from '../components/Nav'
import DomainIcon from '../components/DomainIcon'
import SubIcon from '../components/SubIcon'

const CLOSED_KEY = 'r8ted.me.closedDomains'
// Your lists plus everyone's public lists of the same catalogs, enough for
// R8ted's ranking next to each of yours.
const MY_SCOPE = { myCatalogs: true }

const FILTERS = [
  ['all', 'All'],
  ['progress', 'In progress'],
  ['public', 'Public'],
  ['private', 'Private'],
]

export default function MyLists() {
  useTitle('Me')
  const { firebaseEnabled, ready, user, handle } = useAuth()
  const [lists, setLists, reload, loaded] = useLists(MY_SCOPE)
  const [adding, setAdding] = useState(false)
  const [incoming, setIncoming] = useState(null) // waiting for a spot on a full card
  const [cardError, setCardError] = useState('')
  const [filter, setFilter] = useState('all')
  // Categories folded shut, remembered on this device.
  const [closed, setClosed] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]'))
    } catch {
      return new Set()
    }
  })
  const toggleDomain = (id) =>
    setClosed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      try {
        localStorage.setItem(CLOSED_KEY, JSON.stringify([...next]))
      } catch {
        // storage full or blocked: folding still works for this visit
      }
      return next
    })

  const mine = useMemo(
    () =>
      ownLists(lists, { firebaseEnabled, user })
        .slice()
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    [lists, firebaseEnabled, user]
  )
  // R8ted's ranking per catalog (keys in order), to measure agreement against.
  const rankingByCatalog = useMemo(() => {
    const m = new Map()
    for (const id of new Set(mine.map((l) => l.catalogId).filter(Boolean))) {
      const { ranking } = r8tedRanking(lists, id)
      if (ranking) m.set(id, ranking.map((c) => c.key))
    }
    return m
  }, [lists, mine])

  const progress = (l) => {
    const total = l.entries?.length ?? 0
    return { ranked: rankedEntries(l.entries).length, total }
  }
  const shown = mine.filter((l) => {
    if (filter === 'progress') {
      const p = progress(l)
      return p.ranked < p.total || p.ranked === 0
    }
    if (filter === 'public') return l.visibility !== 'private'
    if (filter === 'private') return l.visibility === 'private'
    return true
  })

  const stats = {
    lists: mine.length,
    ranked: mine.reduce((n, l) => n + rankedEntries(l.entries).length, 0),
    duels: mine.reduce((n, l) => n + (l.duels?.length ?? 0), 0),
    subs: new Set(mine.map((l) => `${l.domainId}/${l.subId}`)).size,
  }
  const champions = mine
    .map((l) => ({ list: l, top: rankedEntries(l.entries)[0] }))
    .filter((c) => c.top)
  const guest = firebaseEnabled && ready && !user

  const cards = cardLists(mine)
  const onCard = new Set(cards.map((l) => l.id))
  const waiting = mine.filter((l) => topOf(l) && !onCard.has(l.id))
  const ideas = suggestions(mine, 8)

  function changeCard(ids) {
    const { apply, saved } = setCard(mine, ids)
    setCardError('')
    setLists((ls) => ls.map(apply))
    saved.catch(() => {
      setCardError('Your card could not be saved. Check your connection and try again.')
      reload()
    })
  }
  function add(list) {
    setAdding(false)
    if (cards.length >= CARD_MAX) setIncoming(list)
    else changeCard([...cards.map((l) => l.id), list.id])
  }
  function swap(out) {
    changeCard(cards.map((l) => (l.id === out.id ? incoming.id : l.id)))
    setIncoming(null)
  }

  return (
    <div className="pb-12 pt-5">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <p className="eyebrow">
          <Link to="/" className="focus-ring hover:text-on-surface">Home</Link> / Me
        </p>
        <AccountMenu />
      </div>

      {ready && (loaded || mine.length > 0) ? (
        <TradingCard
          name={handle || 'Me'}
          cards={cards}
          waiting={waiting.length}
          ideas={ideas}
          rankedCount={champions.length}
          lists={mine}
          profileTo={user && handle ? `/u/${handle}` : null}
          onAdd={() => setAdding(true)}
          onChange={changeCard}
        />
      ) : (
        <div className="me-stage" aria-hidden="true"><div className="me-front opacity-20" /></div>
      )}
      {cardError && <p role="alert" className="mt-4 text-center text-[15px] text-error">{cardError}</p>}
      {adding && <AddPick lists={waiting} ideas={ideas} onPick={add} onClose={() => setAdding(false)} />}
      {incoming && <SwapPick incoming={incoming} lists={cards} onPick={swap} onClose={() => setIncoming(null)} />}

      {/* Your lists */}
      <header className="mt-16 flex flex-col gap-6 border-b border-outline-variant pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-headline-lg-mobile sm:text-headline-lg">Your lists</h2>
          <p className="mt-1 font-body text-[15px] text-on-surface-variant">
            {guest ? (
              <>
                Saved in this browser only, card included.{' '}
                <button onClick={() => openSignIn()} className="focus-ring underline underline-offset-4 hover:text-on-surface">
                  Sign in
                </button>{' '}
                to keep them on your account.
              </>
            ) : (
              'Everything you have ranked, in one place.'
            )}
          </p>
        </div>
        <dl className="grid grid-cols-4 gap-px overflow-hidden rounded border border-outline-variant bg-outline-variant">
          {[
            ['Lists', stats.lists],
            ['Ranked', stats.ranked],
            ['Duels', stats.duels],
            ['Categories', stats.subs],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface-container px-4 py-3 sm:px-6">
              <dd className="font-display text-headline-md tabular-nums">{v}</dd>
              <dt className="font-body text-[13px] text-on-surface-variant">{k}</dt>
            </div>
          ))}
        </dl>
      </header>

      {!(ready && loaded) && mine.length === 0 ? (
        <p className="mt-10 font-body text-xs text-on-surface-variant">Loading…</p>
      ) : mine.length === 0 ? (
        <div className="mt-10 rounded border border-dashed border-outline-variant p-10 text-center">
          <p className="font-display text-headline-md">Nothing ranked yet</p>
          <p className="mt-2 font-body text-sm text-on-surface-variant">
            Pick a category, choose a catalog and start dueling.
          </p>
          <Link to="/" className="focus-ring btn-primary mt-6 inline-block">Browse categories</Link>
        </div>
      ) : (
        <>
          {/* Your #1s */}
          {champions.length > 0 && (
            <section className="mt-10">
              <h2 className="font-display text-headline-md">Your #1s</h2>
              <div className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
                {champions.map(({ list, top }) => (
                  <ListLink
                    key={list.id}
                    id={list.id}
                    className="focus-ring group relative flex h-48 w-36 shrink-0 snap-start flex-col justify-end overflow-hidden rounded border border-outline-variant bg-surface-container p-3 hover:border-secondary-container"
                  >
                    <img
                      src={entryImage(top)}
                      onError={onImageError(top)}
                      alt=""
                      loading="lazy"
                      className="img-muted absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" aria-hidden="true" />
                    <div className="relative">
                      <p className="font-ui text-sm font-bold leading-tight">{top.name}</p>
                      <p className="mt-1 truncate font-body text-[13px] text-on-surface-variant">
                        {list.title}
                      </p>
                    </div>
                  </ListLink>
                ))}
              </div>
            </section>
          )}

          {/* Filters */}
          <div className="mt-10 flex flex-wrap gap-2" role="group" aria-label="Filter your lists">
            {FILTERS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                aria-pressed={filter === id}
                className={`focus-ring rounded-full border px-4 py-1.5 font-body text-xs ${
                  filter === id
                    ? 'border-secondary-container text-secondary-container'
                    : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* By domain */}
          {shown.length === 0 && (
            <p className="mt-8 font-body text-sm text-on-surface-variant">No lists match that filter.</p>
          )}
          {DOMAINS.map((d) => {
            const group = shown.filter((l) => l.domainId === d.id)
            if (group.length === 0) return null
            const open = !closed.has(d.id)
            return (
              <section key={d.id} className="mt-10">
                <h2>
                  <button
                    type="button"
                    onClick={() => toggleDomain(d.id)}
                    aria-expanded={open}
                    aria-controls={`me-domain-${d.id}`}
                    className="focus-ring group flex w-full items-center gap-3 border-b border-outline-variant pb-3 text-left"
                  >
                    <span style={{ color: d.accent }} className="h-7 w-7">
                      <DomainIcon domainId={d.id} />
                    </span>
                    <span className="font-display text-headline-md group-hover:text-[color:var(--accent)]" style={{ '--accent': d.accent }}>
                      {d.name}
                    </span>
                    <span className="ml-auto font-body text-xs text-on-surface-variant">
                      {group.length} {group.length === 1 ? 'list' : 'lists'}
                    </span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className={`h-5 w-5 shrink-0 text-on-surface-variant transition-transform duration-200 ${open ? '' : '-rotate-90'}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                </h2>
                {open && (
                  <div id={`me-domain-${d.id}`} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {group.map((l) => (
                      <ListSummary key={l.id} list={l} accent={d.accent} ranking={rankingByCatalog.get(l.catalogId)} />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
          {(() => {
            const orphans = shown.filter((l) => !DOMAINS.some((d) => d.id === l.domainId))
            if (orphans.length === 0) return null
            return (
              <section className="mt-10">
                <h2 className="border-b border-outline-variant pb-3 font-display text-headline-md">Other</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {orphans.map((l) => (
                    <ListSummary key={l.id} list={l} accent="#ffffff" />
                  ))}
                </div>
              </section>
            )
          })()}
        </>
      )}
    </div>
  )
}

function ListSummary({ list, accent, ranking }) {
  const ranked = rankedEntries(list.entries)
  const total = list.entries?.length ?? 0
  const top = ranked[0]
  const sub = getSubcategory(list.domainId, list.subId)
  const catalog = list.catalogId ? getCatalog(list.catalogId) : null
  const done = total > 0 && ranked.length === total
  const agree =
    ranking && ranked.length > 0 ? topOverlap(keysOf(list), ranking) : null

  return (
    <ListLink
      id={list.id}
      className="focus-ring group flex flex-col overflow-hidden rounded border border-outline-variant bg-surface-container transition-colors hover:border-secondary-container"
    >
      <div className="relative h-28 overflow-hidden">
        {top ? (
          <img
            src={entryHeroImage(top)}
            onError={onImageError(top)}
            alt=""
            loading="lazy"
            className="img-muted absolute inset-0 h-full w-full object-cover opacity-60"
          />
        ) : (
          <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${accent}22, transparent)` }} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-container via-surface-container/40 to-transparent" aria-hidden="true" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {list.visibility === 'private' && <Badge>Private</Badge>}
        </div>
        <div className="absolute bottom-2 left-4 right-4">
          <p className="truncate font-ui text-lg font-bold leading-tight">{list.title}</p>
          <p className="flex items-center gap-1.5 truncate font-body text-[13px] text-on-surface-variant">
            {sub && <SubIcon subId={sub.id} size={14} style={{ color: accent }} className="shrink-0" />}
            <span className="truncate">{[sub?.name, catalog?.name].filter(Boolean).join(' / ') || 'Custom'}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        {ranked.length > 0 ? (
          <ol className="space-y-1.5">
            {ranked.slice(0, 3).map((e, i) => (
              <li key={e.id} className="flex items-center gap-2.5">
                <span className="w-5 font-mono text-xs" style={{ color: i === 0 ? accent : undefined }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <img src={entryImage(e)} onError={onImageError(e)} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-sm object-cover" />
                <span className="min-w-0 flex-1 truncate font-body text-sm">{e.name}</span>
                <span className="font-mono text-xs text-tertiary">{compositeText(e.scores)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="font-body text-sm text-on-surface-variant">Nothing ranked yet.</p>
        )}

        <div className="mt-auto space-y-2">
          {total > 0 && (
            <div>
              <div className="flex justify-between font-body text-[13px] text-on-surface-variant">
                <span>{done ? 'All ranked' : `${ranked.length} of ${total} ranked`}</span>
                <span>{ago(list.updatedAt)}</span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-outline-variant">
                <div className="h-full rounded-full" style={{ width: `${(ranked.length / total) * 100}%`, background: accent }} />
              </div>
            </div>
          )}
          {agree != null && (
            <p className="font-body text-[13px] text-on-surface-variant">
              Agrees with R8ted on <span className="text-on-surface">{agree} of the top 5</span>
            </p>
          )}
        </div>
      </div>
    </ListLink>
  )
}

function Badge({ children, accent }) {
  return (
    <span
      className={`rounded-sm border bg-background/80 px-1.5 py-0.5 font-body text-[13px] ${
        accent ? 'border-secondary-container text-secondary-container' : 'border-outline-variant text-on-surface-variant'
      }`}
    >
      {children}
    </span>
  )
}

function ago(iso) {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
