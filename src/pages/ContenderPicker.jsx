// Pick your contenders. Phase 8, item A. Sits between the catalog picker and
// the duel session, and amends locked decision 4, which sent the setup form
// straight into a duel.
//
// WHY. The list page is built around ranks 1 to 8. Selecting the contenders is
// selecting the Power of Eight, so creation starts producing the thing the
// podium displays instead of a long tail that has to be sorted before the
// interesting part exists. The bounded range is 8 to 15 items, which measures at
// 17 to 46 picks on the engine. In the shipped catalog library the reachable
// range is narrower: 69 of 73 catalogs hold exactly 12 items and none holds more
// than 15, so the real choice is 8 to 12 of 12, which is 17 to 32 picks. Cutting
// a median catalog to the floor still halves the session, from 32.5 picks to
// 16.9.
//
// WHAT HAPPENS TO THE REST. Nothing new. Every catalog item is still created as
// an entry; the unpicked ones stay on the Bench unscored, exactly where they
// went before this step existed. A later session places them.
//
// SELECTION ORDER MUST NOT BECOME QUEUE ORDER, and this is load bearing rather
// than fastidious. A completed session reproduces the true order exactly
// whatever the queue order was, so tap order cannot bias a finished list. It
// biases the EARLY EXIT, where settleOpen breaks midpoint ties by queue
// sequence. Measured over 40,000 random orders per size, mean signed rank error
// at the gate by queue position, positive meaning flattered:
//
//   queue size   first position   last position   spread
//            8           -0.241          +0.145    0.386 ranks
//           12           -0.393          +0.159    0.553 ranks
//           15           -0.531          +0.164    0.716 ranks
//
// Monotonic in queue position, and it favours the items queued LAST, which is
// the opposite of the intuition that first tapped would win. Under a hundredth
// of a rank per position, but systematic, and it would map straight onto tap
// order if the queue were built in selection order. So the queue is shuffled.
// Catalog order was the other allowed option and is worse, because a catalog is
// itself an authored order and the bias would land on that instead.
//
// DECEMBER 2026: after picking, the user chooses how to rank. Duel keeps all
// of the above: its queue is still shuffled. Arrange is the other choice, and
// there tap order IS meant to matter: it is the starting order of a list the
// user then nudges by hand (#/arrange). So tiles now show their tap number,
// which only Arrange uses.
//
// IMAGERY. 61 of 879 catalog items carry an image, and only 6 of 73 catalogs
// carry any at all, so this grid renders mostly placeholder initials today. Names
// plus meta carry it, but this is the surface that will change most when the
// image pass lands.

import NoteButton from '../components/NoteButton'
import { catalogTarget, entryTarget } from '../lib/notes'
import { getCatalog } from '../lib/catalogLoader'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { getStorage } from '../lib/storage'
import { benchEntries, entryImage, onImageError } from '../lib/entries'
import { MIN_CONTENDERS, MAX_CONTENDERS, sessionEstimate } from '../lib/placement'
import { useEditMode } from '../lib/EditMode'
import { NotFound } from './Domain'

// Fisher Yates. The queue handed to the session is shuffled, never the display
// order: the grid stays in catalog order so the user can find things in it.
function shuffled(ids) {
  const a = ids.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function ContenderPicker() {
  const { listId } = useParams()
  const navigate = useNavigate()
  const { canEdit } = useEditMode()
  const [list, setList] = useState(undefined)
  // In tap order: Arrange starts from it, Duel shuffles it.
  const [picked, setPicked] = useState([])
  const [choosing, setChoosing] = useState(false)

  useEffect(() => {
    getStorage().getList(listId).then(setList)
  }, [listId])

  const bench = useMemo(() => (list ? benchEntries(list.entries) : []), [list])

  if (list === undefined) return <p className="py-20 font-mono text-sm text-on-surface-variant">Loading</p>
  if (list === null) return <NotFound label="list" />
  if (!canEdit)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Edit mode required.</h1>
        <p className="mt-2 font-body text-on-surface-variant">Unlock edit mode from the nav to run a session.</p>
      </div>
    )
  if (bench.length === 0)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">The bench is clear.</h1>
        <p className="mt-2 font-body text-on-surface-variant">
          Every entry already holds a slot.{' '}
          <Link to={`/list/${list.id}`} className="focus-ring underline">
            Back to the list
          </Link>
          .
        </p>
      </div>
    )

  const count = picked.length
  // Duel needs MIN_CONTENDERS, or every item when the bench is smaller than
  // that (the seven Harry Potter books), and stops at MAX_CONTENDERS. Arrange
  // takes any number.
  const duelMin = Math.min(MIN_CONTENDERS, bench.length)
  const duelOk = count >= duelMin && count <= MAX_CONTENDERS
  const allPicked = count === bench.length

  function toggle(id) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }
  // Select all keeps what was already tapped first, then adds the rest in
  // grid order, so Arrange starts from the user's picks.
  function selectAll() {
    setPicked((prev) => (allPicked ? [] : [...prev, ...bench.map((e) => e.id).filter((id) => !prev.includes(id))]))
  }

  function duel() {
    if (!duelOk) return
    navigate(`/session/${list.id}`, { state: { queueIds: shuffled(picked) } })
  }
  function arrange() {
    if (!count) return
    navigate(`/arrange/${list.id}`, { state: { newIds: picked } })
  }

  return (
    <div className="py-10 pb-40">
      <p className="eyebrow">
        <Link to={`/list/${list.id}`} className="focus-ring hover:text-on-surface">
          {list.title}
        </Link>{' '}
        / Pick your contenders
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">Pick your contenders</h1>
        <NoteButton target={catalogTarget(getCatalog(list.catalogId))} />
      </div>
      <p className="mt-2.5 max-w-2xl font-body text-[0.8125rem] leading-snug text-on-surface-variant sm:mt-3 sm:text-base sm:leading-normal">
        Tap the ones worth ranking. If you arrange the list yourself, the order you tap is the order it starts
        in. The rest stay on the Bench for later.
      </p>
      <button
        onClick={selectAll}
        className="focus-ring mt-5 rounded-sm border border-outline-variant px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-on-surface-variant hover:border-on-surface hover:text-on-surface"
      >
        {allPicked ? 'Clear all' : `Select all ${bench.length}`}
      </button>

      {/* Four columns at 390, owner decision 2026-08-13. Three columns put
          only 6 of a 15 item catalog on screen before scrolling; four puts most
          of it there, at the cost of an 83px tile where the longest titles clamp
          harder. The 4:5 portrait is kept, so this is a density change and not a
          crop change. */}
      <div className="mt-8 grid grid-cols-4 gap-2 sm:grid-cols-5 sm:gap-2.5 lg:grid-cols-7 lg:gap-3">
        {bench.map((entry) => (
          // min-w-0: a grid item will not shrink below its content by default,
          // and the one-line key stat would stretch the tile past its column.
          <div key={entry.id} className="relative min-w-0">
            <Tile entry={entry} order={picked.indexOf(entry.id) + 1} onToggle={() => toggle(entry.id)} />
            <NoteButton target={entryTarget(entry)} variant="overlay" className="absolute left-1.5 top-1.5" />
          </div>
        ))}
      </div>

      <ConfirmBar count={count} total={bench.length} onContinue={() => setChoosing(true)} />
      {choosing && (
        <ChooseMode
          count={count}
          duelOk={duelOk}
          duelWhy={
            count < duelMin
              ? `Duel needs at least ${duelMin}`
              : count > MAX_CONTENDERS
                ? `Duel takes at most ${MAX_CONTENDERS}`
                : ''
          }
          onArrange={arrange}
          onDuel={duel}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  )
}

// One catalog item. 4:5 portrait per the app's image treatment, name under it,
// meta under that. Muted at rest and full colour when picked, which is the
// design spec's selected state applied to a grid rather than to a duel.
//
// Every tile is exactly the same height on purpose. Names run from "Friends" to
// "It's Always Sunny in Philadelphia", and letting the text block size itself
// gave rows of uneven portraits, which reads as a broken grid rather than as a
// catalog. The name is clamped to two lines over a reserved two line box; the
// full name is in the title attribute and the tooltip.
function Tile({ entry, order, onToggle }) {
  const picked = order > 0
  return (
    <button
      onClick={onToggle}
      aria-pressed={picked}
      title={entry.name}
      className={`focus-ring group relative flex w-full min-w-0 flex-col overflow-hidden rounded-lg border text-left transition-colors ${
        picked
          ? 'border-secondary-container bg-surface-container'
          : 'border-outline-variant bg-surface-container-low hover:border-outline'
      }`}
    >
      <div className="aspect-[4/5] w-full shrink-0 overflow-hidden bg-surface-container-highest">
        <img
          src={entryImage(entry)}
          onError={onImageError(entry)}
          alt=""
          loading="lazy"
          className={`h-full w-full object-cover transition-[filter] duration-500 ${
            picked ? '' : 'saturate-[0.45] brightness-[0.8]'
          }`}
        />
      </div>
      {picked && (
        // Tap order: the starting order if the user chooses Arrange.
        <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-sm bg-secondary-container px-1 font-mono text-[11px] font-semibold text-primary-container">
          {order}
        </span>
      )}
      <div className="shrink-0 px-1.5 pb-1.5 pt-1.5 sm:px-2">
        {/* break-words is load bearing at 84px. line-clamp only adds its
            ellipsis when it truncates a LINE, so a name like "Arrested
            Development" that fits on two lines but whose second word is wider
            than the tile was clipped mid word with no ellipsis, which reads as a
            rendering fault rather than as a truncation. Breaking the word makes
            it a third line, which the clamp then truncates properly. */}
        <p
          className={`line-clamp-2 h-[1.9rem] break-words font-display text-[0.72rem] font-semibold leading-[0.95rem] sm:h-[2.1rem] sm:text-[0.8rem] sm:leading-[1.05rem] ${
            picked ? 'text-on-surface' : 'text-on-surface-variant'
          }`}
        >
          {entry.name}
        </p>
        {/* The key stat is a " | " join of the catalog's two meta fields. At
            84px only the first field fits, and a truncated separator reads as
            broken text, so mobile shows the first field alone. */}
        <p className="mt-0.5 h-[0.75rem] truncate font-mono text-[8px] uppercase leading-[0.75rem] tracking-[0.1em] text-outline">
          <span className="sm:hidden">{(entry.keyStat || '').split(' | ')[0]}</span>
          <span className="hidden sm:inline">{entry.keyStat || ''}</span>
        </p>
      </div>
    </button>
  )
}

// Sticky, because a 30 item grid is several screens on a phone and the confirm
// has to stay reachable from anywhere in it.
//
// PHASE 9: trimmed from 114px to fit the four column change. Four columns alone
// only took the tiles visible without scrolling from 6 of 15 to 8, because the
// bar was taking 114px of an 844px viewport and its counter wrapped to two
// lines. One line of counter, a tighter button and less vertical padding on
// mobile buy back the third row. The bench total drops below 640, where it is
// the least useful of the three numbers.
function ConfirmBar({ count, total, onContinue }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:py-3.5 lg:px-16">
        <p className="min-w-0 font-mono text-[10px] uppercase leading-tight tracking-[0.08em] text-on-surface-variant sm:text-[11px] sm:tracking-[0.1em]">
          <span className="text-on-surface">{String(count).padStart(2, '0')} selected</span>
          <span className="hidden text-outline sm:ml-2 sm:inline">{total} on the bench</span>
        </p>
        <button
          onClick={onContinue}
          disabled={!count}
          className="focus-ring shrink-0 rounded bg-secondary-container px-3 py-2 font-mono text-[10px] uppercase leading-tight tracking-[0.06em] text-primary-container transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-30 sm:px-6 sm:py-3 sm:text-label-caps sm:tracking-[0.1em]"
        >
          {count ? `Rank ${count}` : 'Pick some to start'}
        </button>
      </div>
    </div>
  )
}

// How to rank the picks. Arrange is first: it is the quick path, and it works
// for any number of picks.
function ChooseMode({ count, duelOk, duelWhy, onArrange, onDuel, onClose }) {
  const card =
    'focus-ring flex flex-col gap-2 rounded-lg border p-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="choose-title"
        className="w-full max-w-2xl rounded-lg border border-outline-variant bg-surface-container p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="choose-title" className="font-display text-headline-md">
          How do you want to rank {count}?
        </h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button
            onClick={onArrange}
            autoFocus
            className={`${card} border-secondary-container hover:bg-surface-container-high`}
          >
            <span className="font-mono text-label-caps uppercase tracking-[0.1em] text-secondary-container">
              Arrange the list
            </span>
            <span className="font-body text-sm text-on-surface-variant">
              See them as a list in the order you tapped, then move them up and down until it is right.
            </span>
          </button>
          <button
            onClick={onDuel}
            disabled={!duelOk}
            className={`${card} border-outline-variant enabled:hover:border-on-surface enabled:hover:bg-surface-container-high`}
          >
            <span className="font-mono text-label-caps uppercase tracking-[0.1em] text-on-surface">Duel</span>
            <span className="font-body text-sm text-on-surface-variant">
              {duelOk
                ? `Pick between two at a time, about ${sessionEstimate(count)} picks. Tap order does not matter.`
                : `${duelWhy}. Pick between two at a time.`}
            </span>
          </button>
        </div>
        <button
          onClick={onClose}
          className="focus-ring mt-4 font-mono text-[11px] uppercase tracking-[0.1em] text-on-surface-variant underline underline-offset-2 hover:text-on-surface"
        >
          Back to picking
        </button>
      </div>
    </div>
  )
}
