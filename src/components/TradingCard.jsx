// The trading card: photos on the front, the same picks as a list on the back.
// Side by side on a computer; on a phone the list sits under the card.
//
// Edit turns the list into rows you can drag by the handle, move with arrows,
// or remove. The handle uses pointer events, so it works with a finger too.

import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CARD_MAX, CARD_START, topOf, topicLabel } from '../lib/card'
import { entryHeroImage, entryImage, onImageError } from '../lib/entries'
import ListLink from './ListLink'
import Icon from './Icon'
import RankSplit from './RankSplit'

export default function TradingCard({ name, cards, waiting, ideas, rankedCount, lists = [], profileTo, onAdd, onChange }) {
  const [wantsEdit, setEditing] = useState(false)
  const editing = wantsEdit && cards.length > 0
  return (
    <section aria-label="Your card" className="me-stage">
      <CardFront name={name} cards={cards} waiting={waiting} ideas={ideas} onAdd={onAdd} />
      <div className={`me-back ${editing ? 'is-editing' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="font-display text-[2.1rem] font-bold leading-none tracking-[-0.04em] lg:text-[2.6rem]">This is me</h1>
          <div className="flex gap-2">
            {(cards.length >= CARD_START || editing) && (
              <button type="button" onClick={onAdd} className="me-btn focus-ring">
                {cards.length >= CARD_MAX ? 'Swap one' : 'Add'}
              </button>
            )}
            {cards.length > 0 && (
              <button type="button" onClick={() => setEditing(!editing)} className="me-btn focus-ring">
                {editing ? 'Done' : 'Edit'}
              </button>
            )}
          </div>
        </div>
        {cards.length === 0 ? (
          <p className="me-quiet mt-5 max-w-sm text-base leading-relaxed">
            Put 4 to 8 of your #1s on your card: the picks that are most you.{' '}
            {waiting > 0 ? 'Tap a spot to choose from what you have ranked.' : 'Tap a topic to rank it, and its winner can go here.'}
          </p>
        ) : (
          <Rows cards={cards} editing={editing} onChange={onChange} />
        )}
        {cards.length > 0 && (
          <p className="me-quiet mt-auto pt-4 text-[15px]">
            {editing
              ? 'Removing a pick keeps its list.'
              : `Picked from ${rankedCount} ranked ${rankedCount === 1 ? 'list' : 'lists'}`}
          </p>
        )}
        {!editing && rankedCount > 0 && (
          <div className="mt-5">
            <RankSplit lists={lists} title="What you rank" />
            {profileTo && (
              <Link to={profileTo} className="focus-ring mt-3 inline-flex min-h-11 items-center font-body text-[15px] font-semibold underline underline-offset-4 hover:no-underline">
                See your public page &rarr;
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

// The front alone. `readOnly` (someone else's card on their profile) draws
// only the picks, with no open spots to fill.
export function CardFront({ name, cards, waiting = 0, ideas = [], onAdd, readOnly = false }) {
  const spots = readOnly ? Math.max(1, cards.length) : Math.max(CARD_START, cards.length)
  const open = spots - cards.length
  const odd = spots % 2 === 1
  // Shrinks long handles so they always fit beside the star.
  const size = Math.min(17.5, 112 / Math.max(name.length, 1))
  return (
    <div className="me-front">
      <div className="me-grid" style={{ gridTemplateRows: odd ? `1.35fr repeat(${(spots - 1) / 2}, minmax(0, 1fr))` : `repeat(${spots / 2}, minmax(0, 1fr))` }}>
        {cards.map((l, i) => {
          const top = topOf(l)
          const wide = (odd && i === 0) || spots > 4
          return (
            <ListLink key={l.id} id={l.id} className={`me-tile focus-ring ${odd && i === 0 ? 'col-span-2' : ''}`}>
              <img
                src={wide ? entryHeroImage(top) : entryImage(top)}
                onError={onImageError(top)}
                alt=""
                className={`absolute inset-0 h-full w-full object-cover ${top.imageUrl?.startsWith('img/') ? '' : 'object-[50%_20%]'}`}
              />
              <span className="me-shade" aria-hidden="true" />
              <span className="sr-only">{topicLabel(l)}: </span>
              <span className={`me-name ${spots > 6 ? 'is-small' : ''}`}>{top.name}</span>
            </ListLink>
          )
        })}
        {Array.from({ length: open }, (_, i) => {
          const idea = i >= waiting ? ideas[i - waiting] : null
          const body = (
            <>
              <Icon name="plus" size={26} />
              <span>{idea ? `#1 ${idea.topic}?` : 'Add a #1'}</span>
            </>
          )
          return idea ? (
            <Link key={`open${i}`} to={idea.to} className="me-open focus-ring" aria-label={`Rank ${idea.name}`}>{body}</Link>
          ) : (
            <button key={`open${i}`} type="button" onClick={onAdd} className="me-open focus-ring">{body}</button>
          )
        })}
      </div>
      <div className="me-plate">
        <span className="min-w-0 whitespace-nowrap font-display font-bold leading-none tracking-[-0.055em]" style={{ fontSize: `${size}cqw` }}>{name}</span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 font-ui text-[13px] font-bold sm:text-base">
          <svg viewBox="0 0 48 48" width="28" height="28" fill="currentColor" aria-hidden="true">
            <path d="M24 5 30 18 44 19.500 33.500 29 36.500 43 24 35.500 11.500 43 14.500 29 4 19.500 18 18Z" />
          </svg>
          R8ted {new Date().getFullYear()}
        </span>
      </div>
      <span className="me-stripe" aria-hidden="true" />
    </div>
  )
}

function Rows({ cards, editing, onChange }) {
  const list = useRef(null)
  const drag = useRef(null)
  const [view, setView] = useState(null) // { id, dy, to } while dragging
  const [said, setSaid] = useState('')
  const ids = cards.map((l) => l.id)

  function move(from, to) {
    if (to < 0 || to >= ids.length || to === from) return
    const next = ids.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
    setSaid(`${topOf(cards[from]).name} moved to spot ${to + 1} of ${ids.length}`)
  }

  function start(e, i) {
    if (e.button !== 0 || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const mids = [...list.current.children].map((r) => {
      const b = r.getBoundingClientRect()
      return b.top + b.height / 2
    })
    drag.current = { pointer: e.pointerId, y: e.clientY, scroll: window.scrollY, i, mids, to: i }
    setView({ id: ids[i], dy: 0, to: i })
  }
  function track(e) {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    const dy = e.clientY - d.y + window.scrollY - d.scroll
    const at = d.mids[d.i] + dy
    d.to = d.mids.filter((m, k) => k !== d.i && m < at).length
    setView({ id: ids[d.i], dy, to: d.to })
  }
  function end(e, keep) {
    const d = drag.current
    if (!d || (e.pointerId !== undefined && e.pointerId !== d.pointer)) return
    drag.current = null
    setView(null)
    if (keep) move(d.i, d.to)
  }

  return (
    <>
      <ol ref={list} className="me-rows">
        {cards.map((l, i) => {
          const top = topOf(l)
          const lifted = view?.id === l.id
          const from = view ? ids.indexOf(view.id) : -1
          const mark = view && view.to !== from && i === view.to ? (view.to < from ? 'drop-above' : 'drop-below') : ''
          return (
            <li key={l.id} className={`me-row ${lifted ? 'is-lifted' : ''} ${mark}`} style={lifted ? { translate: `0 ${view.dy}px` } : undefined}>
              {editing && (
                <span
                  className="me-handle"
                  title="Drag to reorder"
                  aria-hidden="true"
                  onPointerDown={(e) => start(e, i)}
                  onPointerMove={track}
                  onPointerUp={(e) => end(e, true)}
                  onPointerCancel={(e) => end(e, false)}
                  onLostPointerCapture={(e) => end(e, false)}
                >
                  <Icon name="drag" size={20} />
                </span>
              )}
              <span className="me-words">
                <span className="me-quiet me-topic">{topicLabel(l)}</span>
                <span className="me-pick">{top.name}</span>
              </span>
              {editing && (
                <span className="flex shrink-0">
                  <button type="button" className="me-tool focus-ring" disabled={i === 0} aria-label={`Move ${top.name} up`} onClick={() => move(i, i - 1)}>
                    <Icon name="up" size={20} />
                  </button>
                  <button type="button" className="me-tool focus-ring" disabled={i === ids.length - 1} aria-label={`Move ${top.name} down`} onClick={() => move(i, i + 1)}>
                    <Icon name="down" size={20} />
                  </button>
                  <button
                    type="button"
                    className="me-tool focus-ring"
                    aria-label={`Take ${top.name} off your card`}
                    onClick={() => {
                      onChange(ids.filter((id) => id !== l.id))
                      setSaid(`${top.name} is off your card`)
                    }}
                  >
                    <Icon name="close" size={20} />
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status">{said}</p>
    </>
  )
}
