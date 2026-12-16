// List page. Drag reorder is the manual correction tool across every ranked
// slot, regenerating the moved item's rating to fit its destination (sort
// invariant preserved). A featured flag toggle feeds the home page hero.
//
// Phase 6 changes the Power of Eight rendering and adds two edit mode entry
// points. Ranks 1 to 4 are now the compact 2x2 grid (locked decision 1, second
// amendment; r8ted-top4-poc.html variant 03), replacing the Phase 5 tier 1 hero
// card and tier 2 podium row. Tier 3 (ranks 5 to 8) is untouched. Score pass
// opens the dimension sweep; Full reduel throws everything back into a fresh
// breadth-first placement pass.

import NoteButton from '../components/NoteButton'
import { catalogTarget } from '../lib/notes'
import { getCatalog } from '../lib/catalogLoader'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { getDomain, getSubcategory } from '../lib/taxonomy'
import { getStorage, GUEST } from '../lib/storage'
import { openSignIn } from '../components/Nav'
import { Initials } from '../components/AccountMenu'
import { rankedEntries, benchEntries, makeId, entryImage, entryHeroImage, moveAndRefit, onImageError } from '../lib/entries'
import { useAuth } from '../lib/auth'
import { useStoredList } from '../lib/useStored'
import { listTitle, useTitle } from '../lib/useTitle'
import { QuadCard, CompactCard } from '../components/Podium'
import RankNudge from '../components/RankNudge'
import BeyondTable from '../components/BeyondTable'
import EntryEditor from '../components/EntryEditor'
import Icon from '../components/Icon'
import ListEditor from '../components/ListEditor'
import Menu, { MenuItem, MenuLine } from '../components/Menu'
import { SwapPick } from '../components/CardPickers'
import { CARD_MAX, cardLists, ownLists, setCard, topicLabel } from '../lib/card'
import { NotFound } from './Domain'

export default function ListDetail() {
  const { listId } = useParams()
  const navigate = useNavigate()
  const { canEditList, isAdmin, firebaseEnabled, user } = useAuth()
  const justRanked = Boolean(useLocation().state?.ranked)
  const [list, setList] = useStoredList(listId)
  const canEdit = canEditList(list)
  useTitle(listTitle(list))
  const [editing, setEditing] = useState(null)
  const [renaming, setRenaming] = useState(false)
  const [swapping, setSwapping] = useState(null) // the lists on a full card
  const [cardNote, setCardNote] = useState(null) // 'added' | 'removed' | 'failed'
  const [dragIdx, setDragIdx] = useState(null)

  if (list === undefined) return <p className="py-20 font-body text-sm text-on-surface-variant">Loading</p>
  if (list === null) return <NotFound label="list" />

  const domain = getDomain(list.domainId)
  const sub = getSubcategory(list.domainId, list.subId)
  const accent = domain?.accent ?? '#ffffff'
  const ranked = rankedEntries(list.entries)
  const eight = ranked.slice(0, 8)
  const beyond = ranked.slice(8)
  const bench = benchEntries(list.entries)

  async function saveEntry(updated) {
    const entries = updated.id
      ? list.entries.map((e) => (e.id === updated.id ? updated : e))
      : [...list.entries, { ...updated, id: makeId() }]
    const next = { ...list, entries }
    await getStorage().saveList(next)
    setList(next)
  }

  async function deleteEntry(entry) {
    const next = { ...list, entries: list.entries.filter((e) => e.id !== entry.id) }
    await getStorage().saveList(next)
    setList(next)
  }

  async function deleteList() {
    await getStorage().deleteList(list.id)
    navigate(`/sub/${list.domainId}/${list.subId}`)
  }

  async function toggleFeatured() {
    const next = { ...list, featured: !list.featured }
    await getStorage().saveList(next)
    setList(next)
  }

  // Private lists are readable only by their owner (and the admin). A private
  // list cannot stay featured.
  async function toggleVisibility() {
    const priv = list.visibility !== 'private'
    const next = { ...list, visibility: priv ? 'private' : 'public', ...(priv ? { featured: false } : {}) }
    await getStorage().saveList(next)
    setList(next)
  }

  const isGuestList = firebaseEnabled && list.ownerId === GUEST
  const isPrivate = list.visibility === 'private'

  async function saveDetails(details) {
    const next = { ...list, ...details }
    await getStorage().saveList(next)
    setList(next)
  }

  // The trading card on #/me (lib/card.js).
  const onCard = Number.isFinite(list.cardSpot)
  async function changeCard(pickIds) {
    try {
      const mine = ownLists(await getStorage().getLists(), { firebaseEnabled, user })
      const cards = cardLists(mine)
      const ids = pickIds(cards)
      if (!ids) return setSwapping(cards)
      const { apply, saved } = setCard(mine, ids)
      await saved
      setList((l) => {
        const { cardSpot, ...rest } = l
        const spot = apply(mine.find((m) => m.id === l.id) ?? l).cardSpot
        return spot ? { ...rest, cardSpot: spot } : rest
      })
      setSwapping(null)
      setCardNote(ids.includes(list.id) ? 'added' : 'removed')
    } catch {
      setSwapping(null)
      setCardNote('failed')
    }
  }
  const putOnCard = () =>
    changeCard((cards) => {
      const ids = cards.map((l) => l.id)
      if (ids.includes(list.id)) return ids
      return ids.length >= CARD_MAX ? null : [...ids, list.id]
    })
  const takeOffCard = () => changeCard((cards) => cards.map((l) => l.id).filter((id) => id !== list.id))
  const swapFor = (out) => changeCard((cards) => cards.map((l) => (l.id === out.id ? list.id : l.id)))

  const featureItem = (
    <MenuItem icon="star" onClick={toggleFeatured}>
      {list.featured ? 'Remove from home page' : 'Feature on home page'}
    </MenuItem>
  )
  const deleteItem = (
    <MenuItem icon="bin" danger confirm="Tap again to delete" onClick={deleteList}>
      Delete list
    </MenuItem>
  )

  // Drag reorder: drop on a slot to take that rank. The placeholder chain is
  // repainted from the new order, so the composite sort invariant produces it.
  async function dropOn(targetIdx) {
    if (dragIdx === null || dragIdx === targetIdx) return
    const entries = moveAndRefit(list.entries, ranked, dragIdx, targetIdx)
    const next = { ...list, entries }
    await getStorage().saveList(next)
    setList(next)
  }

  // PHASE 9: one rank step per tap, the touch path drag never had. HTML5 drag
  // and drop does not fire on touch devices, so on a phone reorder was absent
  // rather than awkward. Both paths now go through moveAndRefit, so the chain
  // repaint and the composite sort invariant behave identically either way.
  async function nudge(index, delta) {
    const target = index + delta
    if (target < 0 || target >= ranked.length) return
    const entries = moveAndRefit(list.entries, ranked, index, target)
    const next = { ...list, entries }
    await getStorage().saveList(next)
    setList(next)
  }

  // Absent when not in edit mode, which is what makes RankNudge render nothing.
  function moveProps(index) {
    if (!canEdit || ranked.length < 2) return null
    return {
      canUp: index > 0,
      canDown: index < ranked.length - 1,
      onMove: (delta) => nudge(index, delta),
    }
  }

  function dragProps(index) {
    if (!canEdit) return {}
    return {
      draggable: true,
      onDragStart: () => setDragIdx(index),
      onDragOver: (e) => e.preventDefault(),
      onDrop: (e) => {
        e.preventDefault()
        dropOn(index)
      },
      onDragEnd: () => setDragIdx(null),
    }
  }

  const heroImage = eight[0] ? entryHeroImage(eight[0]) : null

  return (
    <div>
      {/* Hero per design spec section 7: 60vh (min 400px), bottom-anchored,
          border-b, breadcrumb chip, display-size uppercase title, body-lg
          standfirst. Backdrop is the number-one entry's image at 60% opacity
          under a background gradient until lists carry dedicated hero art. */}
      <section className="relative -mx-4 flex min-h-[400px] flex-col justify-end border-b border-outline-variant px-4 pb-10 pt-24 lg:-mx-16 lg:px-16 lg:min-h-[60vh]">
        {/* The picture and its gradient are one layer so opening a list can
            grow a card's picture into it (lib/morph.js). */}
        <div {...(heroImage ? { 'data-list-hero': '' } : {})} className="absolute inset-0">
        {heroImage && (
          // PHASE 9, owner decision: object-top became object-center. The
          // number one entry's portrait is 400x500 and this hero is 1280x839 at
          // desktop, so cover scales by 3.2 to 1280x1600 and 761px overflows.
          // Anchored at the top you saw source rows 0 to 262 of 500, the top
          // 52%; centred you see rows 119 to 381, the middle 52%. At 390 the box
          // is 390x399, so the old crop showed the top 82%.
          <img
            src={heroImage}
            onError={onImageError(eight[0])}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center opacity-60"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" aria-hidden="true" />
        </div>
        <div data-list-hero-text className="relative">
          <p className="chip-breadcrumb" style={{ color: accent, borderColor: `${accent}4d` }}>
            <Link to="/" className="focus-ring">Home</Link> /{' '}
            <Link to={`/domain/${list.domainId}`} className="focus-ring">{domain?.name}</Link> /{' '}
            <Link to={`/sub/${list.domainId}/${list.subId}`} className="focus-ring">{sub?.name}</Link>
          </p>
          <h1 className="mt-4 font-display text-headline-lg-mobile uppercase sm:text-display">{list.title}</h1>
          {list.tagline && (
            <p className="mt-3 max-w-xl font-body text-body-lg text-on-surface-variant">{list.tagline}</p>
          )}
          <p className="mt-3 font-body text-[13px]" style={{ color: accent }}>
            {list.scoreLabels.join(' / ')}
          </p>
          {firebaseEnabled && (
            <p className="mt-3 flex items-center gap-2 font-body text-[13px] text-on-surface-variant">
              {list.editorial ? (
                <span>R8ted official</span>
              ) : isGuestList ? (
                <span>Guest list / this browser only</span>
              ) : (
                <>
                  <Initials handle={list.ownerHandle} size={20} />
                  <span className="normal-case tracking-normal">by @{list.ownerHandle || 'unknown'}</span>
                </>
              )}
              {isPrivate && (
                <span className="rounded-sm border border-outline-variant px-1.5 py-0.5 text-outline">Private</span>
              )}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <NoteButton target={catalogTarget(getCatalog(list.catalogId))} />
          </div>
        </div>
      </section>

      {isGuestList && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded border border-secondary-container/40 bg-surface-container-low px-5 py-4">
          <p className="font-body text-sm text-on-surface-variant">
            This list is saved only in this browser. Sign in to keep it, see it on any device, and share it.
          </p>
          <button
            onClick={() => openSignIn('Your guest lists move into your account when you sign in.')}
            className="focus-ring btn-primary"
          >
            Sign in to keep it
          </button>
        </div>
      )}

      {canEdit && ranked.length > 0 && (cardNote || (justRanked && !onCard)) && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded border border-outline-variant bg-surface-container px-5 py-4">
          <p role="status" className="min-w-0 font-display text-xl font-semibold leading-snug">
            {cardNote === 'added'
              ? `${ranked[0].name} is on your card.`
              : cardNote === 'removed'
                ? `${ranked[0].name} is off your card.`
                : cardNote === 'failed'
                  ? 'Your card could not be saved. Check your connection and try again.'
                  : `${ranked[0].name} is your ${topicLabel(list)}.`}
          </p>
          {cardNote === 'added' || cardNote === 'removed' ? (
            <Link to="/me" className="focus-ring btn-ghost">See my card</Link>
          ) : (
            <button type="button" onClick={onCard ? takeOffCard : putOnCard} className="focus-ring btn-primary">
              {cardNote === 'failed' ? 'Try again' : 'Put it on my card'}
            </button>
          )}
        </div>
      )}
      {swapping && (
        <SwapPick
          incoming={list}
          lists={swapping}
          onPick={swapFor}
          onClose={() => setSwapping(null)}
        />
      )}

      <section className="mt-4 sm:mt-8">
        {/* December 2026: a row of up to seven buttons became two menus, one
            for ranking and one for the list itself. On phones the row sits
            above the heading and the menus open as bottom sheets. */}
        <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
          <h2 className="font-display text-headline-md">The Power of Eight</h2>
          {canEdit ? (
            <div className="flex justify-between gap-7 border-b border-outline-variant sm:justify-end sm:border-0">
              {(bench.length > 0 || ranked.length > 0) && (
                <Menu label={ranked.length ? 'Rank again' : 'Rank'}>
                  {(bench.length > 0 || ranked.length > 1) && (
                    <MenuItem icon="duel" to={`/session/${list.id}`} sub="Pick between two at a time.">
                      Duel
                    </MenuItem>
                  )}
                  {ranked.length > 0 && (
                    <MenuItem icon="score" to={`/score/${list.id}`} sub="Go label by label and adjust scores.">
                      Score pass
                    </MenuItem>
                  )}
                  {ranked.length > 1 && (
                    // Scores are not cleared here: the session repaints each
                    // entry as it places, so leaving it half way gives a
                    // scrambled but still fully ranked list, not an empty one.
                    <MenuItem
                      icon="redo"
                      sub="Start the ranking over. Scores reset."
                      confirm="Tap again to start over"
                      onClick={() => navigate(`/session/${list.id}?reduel=1`)}
                    >
                      Full reduel
                    </MenuItem>
                  )}
                </Menu>
              )}
              <button
                type="button"
                onClick={() => setEditing({ scores: null })}
                aria-label="Add an entry"
                className="focus-ring flex min-h-[46px] items-center gap-1.5 rounded-sm font-body text-[15px] font-semibold hover:text-white"
              >
                <Icon name="plus" size={18} />
                Add
              </button>
              <Menu label="List settings" shortLabel="Settings" title="List settings">
                <MenuItem icon="pen" onClick={() => setRenaming(true)}>
                  Edit title and labels
                </MenuItem>
                {ranked.length > 0 && (
                  <MenuItem icon="card" onClick={onCard ? takeOffCard : putOnCard}>
                    {onCard ? 'Take off my card' : 'Put on my card'}
                  </MenuItem>
                )}
                {isAdmin && !isPrivate && featureItem}
                {firebaseEnabled && !isGuestList && (
                  <MenuItem icon="lock" onClick={toggleVisibility}>
                    {isPrivate ? 'Make public' : 'Make private'}
                  </MenuItem>
                )}
                <MenuLine />
                {deleteItem}
              </Menu>
            </div>
          ) : (
            isAdmin && (
              // Moderation: the admin can feature, hide or remove anyone's list.
              <div className="flex justify-end">
                <Menu label="Admin" title="Admin">
                  {!isPrivate && featureItem}
                  <MenuItem icon="lock" onClick={toggleVisibility}>
                    {isPrivate ? 'Make public' : 'Hide (make private)'}
                  </MenuItem>
                  <MenuLine />
                  {deleteItem}
                </Menu>
              </div>
            )
          )}
        </div>
        {canEdit && ranked.length > 1 && (
          <p className="mt-1 font-body text-[13px] text-on-surface-variant">
            Tap the chevrons to move a slot one rank, or drag any slot onto another to take its place. Either
            way the moved item's rating regenerates to fit.
          </p>
        )}
        {eight.length === 0 ? (
          <p className="mt-4 font-body text-on-surface-variant">
            Nothing ranked yet. {canEdit && (bench.length ? 'Open Rank to place the bench.' : 'Press Add for your first entry.')}
          </p>
        ) : (
          <>
            {/* Ranks 1 to 4: compact 2x2 grid on desktop, one stack on mobile.
                POC gap is 10px and the breakpoint is 640px. */}
            <p className="eyebrow mt-5">Ranks 1 to 4</p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {eight.slice(0, 4).map((e, i) => (
                <QuadCard
                  key={e.id}
                  entry={e}
                  rank={i + 1}
                  accent={accent}
                  canEdit={canEdit}
                  onEdit={() => setEditing(e)}
                  dragProps={dragProps(i)}
                  move={moveProps(i)}
                />
              ))}
            </div>
            {eight.length > 4 && (
              <>
                <p className="eyebrow mt-7">Tier 3 / The Contenders</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {eight.slice(4).map((e, i) => (
                    <CompactCard
                      key={e.id}
                      entry={e}
                      rank={i + 5}
                      accent={accent}
                      canEdit={canEdit}
                      onEdit={() => setEditing(e)}
                      dragProps={dragProps(i + 4)}
                      move={moveProps(i + 4)}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>

      <BeyondTable
        entries={beyond}
        startRank={9}
        scoreLabels={list.scoreLabels}
        accent={accent}
        canEdit={canEdit}
        onEdit={setEditing}
        dragPropsFor={(i) => dragProps(8 + i)}
        moveFor={(i) => moveProps(8 + i)}
      />

      {bench.length > 0 && (
        <section className="mt-14">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-headline-md">The Bench</h2>
            <span className="font-body text-xs text-on-surface-variant">{bench.length} waiting</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {bench.map((e) => (
              <button
                key={e.id}
                disabled={!canEdit}
                onClick={() => setEditing(e)}
                className="focus-ring group flex items-center gap-3 rounded border border-dashed border-outline-variant bg-surface-container-lowest py-2 pl-2 pr-4 text-left hover:border-secondary-container disabled:cursor-default"
              >
                <img
                  src={entryImage(e)}
                  onError={onImageError(e)}
                  alt=""
                  className="img-muted h-10 w-8 rounded-sm object-cover"
                  loading="lazy"
                />
                <span className="font-ui text-sm">{e.name}</span>
              </button>
            ))}
          </div>
          {canEdit && (
            <p className="mt-3 font-body text-[13px] text-on-surface-variant">
              Bench entries get placed in the duel session, or tap one to score it by hand.
            </p>
          )}
        </section>
      )}

      {renaming && <ListEditor list={list} onSave={saveDetails} onClose={() => setRenaming(false)} />}
      {editing && (
        <EntryEditor
          entry={editing}
          scoreLabels={list.scoreLabels}
          onSave={saveEntry}
          onDelete={editing.id ? deleteEntry : null}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
