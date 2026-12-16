// Landing. Domain cards keep the Phase 2 layout the owner prefers (accent
// top bar, slash-separated mono subcategory line, list count), recolored to
// the Ash 1 tokens. Phase 5 puts the featured list into the hero as a muted
// full-bleed background (owner picked this over a card row and a side visual,
// 2026-08-11, per r8ted-home-hero-poc.html tab 03): the leader entry's image
// runs behind Everything, R8ted. under heavy gradients, a small chip names
// the list, and multiple featured lists crossfade on a timer. Fed by the
// featured flag toggled on each list page; editorial content is owner-only,
// nothing is seeded.
//
// December 2026, from the owner's notes: dots under the chip show that the hero
// cycles and jump between featured lists; hovering pauses it. (A poster
// panel for portrait-only leaders was tried and rejected: the owner prefers
// full bleed, with better wide images where they matter.)
//
// Accounts (December 2026): only the admin can feature a list, and a signed-in
// user (or a guest with lists in this browser) gets a "Your lists" row. The
// old one-time localStorage to Firestore migration panel is gone.

import DomainIcon from '../components/DomainIcon'
import SubIcon from '../components/SubIcon'
import { Link } from 'react-router-dom'
import ListLink from '../components/ListLink'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DOMAINS, getDomain } from '../lib/taxonomy'
import { useLists } from '../lib/useStored'
import { rankedEntries, compositeText, entryImage, entryHeroImage, onImageError } from '../lib/entries'
import { useAuth } from '../lib/auth'
import { GUEST } from '../lib/storage'
import { useTitle } from '../lib/useTitle'

export default function Home() {
  const { isAdmin: canEdit, user, firebaseEnabled } = useAuth()
  const [lists] = useLists()
  useTitle()
  const backdrop = useRef(null)
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [heroLoaded, setHeroLoaded] = useState(false)
  // Featured hero only works with a leader image to show. Private lists never
  // feature, even for the admin who can read them.
  const featured = lists.filter(
    (l) => l.featured && l.visibility !== 'private' && rankedEntries(l.entries).length > 0
  )
  const yours = firebaseEnabled
    ? lists
        .filter((l) => (user ? l.ownerId === user.uid : l.ownerId === GUEST))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    : []

  // A timeout per slide rather than an interval, so choosing a dot restarts
  // the full seven seconds instead of cutting the next slide short.
  useEffect(() => {
    if (featured.length < 2 || paused) return undefined
    const t = setTimeout(() => setSlide((s) => s + 1), 7000)
    return () => clearTimeout(t)
  }, [featured.length, slide, paused])

  const active = featured.length ? slide % featured.length : 0
  const current = featured[active]
  // Download the backdrop on show and the one after it, not all of them at
  // once. One that has been shown stays, so it can fade out.
  const shown = useRef(new Set())
  if (featured.length) {
    shown.current.add(current.id)
    if (current !== featured[(active + 1) % featured.length] && heroLoaded) shown.current.add(featured[(active + 1) % featured.length].id)
  }
  const currentLeader = current ? rankedEntries(current.entries)[0] : null

  return (
    <div>
      <section
        className="relative -mx-4 overflow-hidden border-b border-outline-variant px-4 py-16 sm:py-24 lg:-mx-16 lg:px-16"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Featured backdrop: leader imagery kept deliberately quiet (low
            opacity, saturation cut) so the hero type stays the subject. */}
        {featured.map((l, i) => {
          const leader = rankedEntries(l.entries)[0]
          return (
            <div
              key={l.id}
              ref={i === active ? backdrop : undefined}
              className={`absolute inset-0 transition-opacity duration-1000 ${
                i === active ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden="true"
            >
              {shown.current.has(l.id) && <img
                src={entryHeroImage(leader)}
                onLoad={() => setHeroLoaded(true)}
                onError={onImageError(leader)}
                alt=""
                className="h-full w-full object-cover opacity-50 brightness-95 saturate-[.55]"
                // PHASE 9, owner decision: was 'center 22%', which anchored the
                // crop near the top of the frame. A 4:5 portrait covering a wide
                // hero overflows vertically by a large margin, so 22% showed the
                // upper fifth and cut everything below it. Centred is the honest
                // default until entries can carry their own focal point.
                style={{ objectPosition: 'center center' }}
              />}
            </div>
          )
        })}
        {featured.length > 0 && (
          <>
            <div
              className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/45 to-background/10"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent"
              aria-hidden="true"
            />
          </>
        )}
        <div className="relative">
          <p className="eyebrow">A personal ranking system</p>
          <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-display">
            Everything,
            <br />
            R8ted.
          </h1>
          <p className="mt-5 max-w-xl font-body text-body-lg text-on-surface-variant">
            Four scores per entry, one composite, eight cards at the top. The rest live beyond the eight.
          </p>
          {current && currentLeader && (
            <ListLink
              id={current.id}
              picture={() => backdrop.current?.querySelector('img')}
              className="focus-ring mt-6 inline-flex flex-wrap items-center gap-2 rounded-sm border border-secondary-container/30 bg-surface/50 px-3 py-1.5 font-body text-[13px] text-secondary-container backdrop-blur transition-colors hover:border-secondary-container/60"
            >
              <span>Featured</span>
              <span className="text-outline-variant">/</span>
              <span>{current.title}</span>
              <span className="text-outline-variant">/</span>
              <span className="text-on-surface-variant">
                01 {currentLeader.name} {compositeText(currentLeader.scores)}
              </span>
            </ListLink>
          )}
          {featured.length > 1 && (
            <div className="mt-5 flex items-center gap-2" role="group" aria-label="Featured lists">
              {featured.map((l, i) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSlide(i)}
                  aria-label={`Show ${l.title}`}
                  aria-current={i === active}
                  className={`focus-ring h-2 rounded-full transition-all duration-300 ${
                    i === active ? 'w-5 bg-secondary-container' : 'w-2 bg-on-surface/25 hover:bg-on-surface/60'
                  }`}
                />
              ))}
            </div>
          )}
          {canEdit && featured.length === 0 && (
            <p className="mt-6 font-body text-[13px] text-on-surface-variant">
              No featured lists yet. Feature one from its list page to put its imagery behind this hero.
            </p>
          )}
        </div>
      </section>

      <DomainSection lists={lists} />

      {yours.length > 0 && <YourLists lists={yours} guest={!user} />}
    </div>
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
    <section ref={ref} className="mt-12 grid gap-6 sm:grid-cols-2">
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
