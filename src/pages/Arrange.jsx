// Arrange: rank by hand. December 2026, the other choice after picking
// contenders (the first is Duel).
//
// The list starts as the entries already ranked, in their current order,
// followed by the new picks in the order they were tapped. The user moves rows
// with the chevrons (one rank per tap, the same control as the list page) or
// by dragging on desktop, can send a new pick back to the Bench, and saves.
// Nothing is written until Save; the working order lives in sessionStorage so
// a reload does not lose it.
//
// Saving repaints the placeholder chain over the arranged order with
// regenerateFromOrder, the same primitive the duel and the list page use. An
// already-ranked entry that the user moved gives up its hand-edited scores, as
// a drag on the list page does, so the saved order is exactly the arranged one.

import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { getStorage } from '../lib/storage'
import { accentFor } from '../lib/taxonomy'
import { rankedEntries, benchEntries, entryImage, onImageError, regenerateFromOrder } from '../lib/entries'
import { useEditMode } from '../lib/EditMode'
import RankNudge from '../components/RankNudge'
import { NotFound } from './Domain'

const keyFor = (listId) => `r8ted:arrange:${listId}`

export default function Arrange() {
  const { listId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { canEdit } = useEditMode()
  const [list, setList] = useState(undefined)
  const [order, setOrder] = useState(null)
  const [dragIdx, setDragIdx] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getStorage().getList(listId).then(setList)
  }, [listId])

  const ranked = useMemo(() => (list ? rankedEntries(list.entries) : []), [list])
  const benchIds = useMemo(() => new Set(list ? benchEntries(list.entries).map((e) => e.id) : []), [list])

  // Build the starting order once the list has loaded: a saved working order
  // if this tab has one, else ranked entries then the new picks in tap order.
  useEffect(() => {
    if (!list || order) return
    const valid = (ids) => ids.filter((id) => list.entries.some((e) => e.id === id))
    let start = null
    try {
      const saved = JSON.parse(sessionStorage.getItem(keyFor(list.id)))
      if (Array.isArray(saved)) start = valid(saved)
    } catch {
      // ignore a corrupt working copy
    }
    if (!start) {
      const newIds = (location.state?.newIds || []).filter((id) => benchIds.has(id))
      start = [...ranked.map((e) => e.id), ...newIds]
    }
    setOrder(start)
  }, [list, order, ranked, benchIds, location.state])

  useEffect(() => {
    if (list && order) sessionStorage.setItem(keyFor(list.id), JSON.stringify(order))
  }, [list, order])

  if (list === undefined) return <p className="py-20 font-mono text-sm text-on-surface-variant">Loading</p>
  if (list === null) return <NotFound label="list" />
  if (!canEdit)
    return (
      <div className="py-20">
        <h1 className="font-display text-headline-md">Edit mode required.</h1>
        <p className="mt-2 font-body text-on-surface-variant">Unlock edit mode from the nav to arrange a list.</p>
      </div>
    )
  if (!order) return null

  const byId = new Map(list.entries.map((e) => [e.id, e]))
  const accent = accentFor(list.domainId)
  const rankedIndex = new Map(ranked.map((e, i) => [e.id, i]))

  function move(from, to) {
    if (to < 0 || to >= order.length || from === to) return
    setOrder((o) => {
      const next = o.slice()
      const [id] = next.splice(from, 1)
      next.splice(to, 0, id)
      return next
    })
  }
  const toBench = (id) => setOrder((o) => o.filter((x) => x !== id))

  async function save() {
    setSaving(true)
    // Entries that already had a rank and now sit somewhere else drop their
    // hand-edit mark, so the repaint follows the arranged order exactly.
    const pos = new Map(order.map((id, i) => [id, i]))
    const ids = new Set(order)
    const cleared = list.entries.map((e) => {
      if (!ids.has(e.id) || !e.scoresEdited || rankedIndex.get(e.id) === pos.get(e.id)) return e
      const { scoresEdited, ...rest } = e
      return rest
    })
    const entries = regenerateFromOrder(cleared, order)
    await getStorage().saveList({ ...list, entries })
    sessionStorage.removeItem(keyFor(list.id))
    navigate(`/list/${list.id}`)
  }

  function discard() {
    sessionStorage.removeItem(keyFor(list.id))
    navigate(`/pick/${list.id}`)
  }

  const newCount = order.filter((id) => benchIds.has(id)).length

  return (
    <div className="py-10 pb-40">
      <p className="eyebrow">
        <Link to={`/list/${list.id}`} className="focus-ring hover:text-on-surface">
          {list.title}
        </Link>{' '}
        / Arrange
      </p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Arrange the list</h1>
      <p className="mt-2.5 max-w-2xl font-body text-[0.8125rem] leading-snug text-on-surface-variant sm:mt-3 sm:text-base sm:leading-normal">
        Top is best. Move rows with the arrows, or drag them on a computer. Nothing is saved until you press Save.
      </p>

      <ol className="mt-8 flex max-w-3xl flex-col gap-1.5">
        {order.map((id, i) => {
          const e = byId.get(id)
          if (!e) return null
          const isNew = benchIds.has(id)
          return (
            <li
              key={id}
              draggable
              onDragStart={() => setDragIdx(i)}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={(ev) => {
                ev.preventDefault()
                if (dragIdx !== null) move(dragIdx, i)
                setDragIdx(null)
              }}
              onDragEnd={() => setDragIdx(null)}
              className={`flex items-center gap-3 rounded border bg-surface-container px-3 py-2 ${
                dragIdx === i ? 'border-on-surface opacity-60' : 'border-outline-variant'
              } ${i === 7 && order.length > 8 ? 'mb-3' : ''}`}
            >
              <span
                className="w-7 shrink-0 text-right font-mono text-sm tabular-nums"
                style={{ color: i < 8 ? accent : undefined }}
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <img
                src={entryImage(e)}
                onError={onImageError(e)}
                alt=""
                className="h-11 w-9 shrink-0 rounded-sm object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-semibold sm:text-base">{e.name}</p>
                <p className="truncate font-mono text-[10px] uppercase tracking-[0.1em] text-outline">
                  {isNew ? 'new' : `was ${String(rankedIndex.get(id) + 1).padStart(2, '0')}`}
                  {e.keyStat ? ` / ${e.keyStat}` : ''}
                </p>
              </div>
              {isNew && (
                <button
                  onClick={() => toBench(id)}
                  title="Send back to the Bench"
                  aria-label={`Send ${e.name} back to the Bench`}
                  className="focus-ring shrink-0 rounded-sm px-1.5 font-mono text-sm text-outline hover:text-on-surface"
                >
                  ×
                </button>
              )}
              <RankNudge
                layout="row"
                accent={accent}
                move={{ canUp: i > 0, canDown: i < order.length - 1, onMove: (d) => move(i, i + d) }}
              />
            </li>
          )
        })}
      </ol>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:py-3.5 lg:px-16">
          <p className="min-w-0 font-mono text-[10px] uppercase leading-tight tracking-[0.08em] text-on-surface-variant sm:text-[11px] sm:tracking-[0.1em]">
            <span className="text-on-surface">{order.length} ranked</span>
            {newCount > 0 && <span> / {newCount} new</span>}
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <button
              onClick={discard}
              className="focus-ring font-mono text-[10px] uppercase tracking-[0.1em] text-on-surface-variant underline underline-offset-2 hover:text-on-surface sm:text-[11px]"
            >
              Discard
            </button>
            <button
              onClick={save}
              disabled={saving || order.length === 0}
              className="focus-ring rounded bg-secondary-container px-3 py-2 font-mono text-[10px] uppercase leading-tight tracking-[0.06em] text-primary-container transition-colors hover:bg-secondary disabled:opacity-30 sm:px-6 sm:py-3 sm:text-label-caps sm:tracking-[0.1em]"
            >
              {saving ? 'Saving' : 'Save order'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
