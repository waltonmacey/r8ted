// New list: choose a topic, tap your picks, rank them. December 2026 redesign;
// this replaced a form that asked for a title, labels and a catalog up front.
//
// One route, four screens, all in the address so Back works:
//   /new/:domain/:sub                 the carousel of topics
//   /new/:domain/:sub?view=all        every topic as a small stack of photos
//   /new/:domain/:sub?catalog=<id>    pick from that topic ("Rank it" links)
//   /new/:domain/:sub?catalog=blank   start empty
//
// Nothing is saved until Arrange or Duel is pressed. Picks and a typed title
// are kept per topic, so switching topics and back loses nothing. Tap order is
// the starting order for Arrange; Duel shuffles it (see ContenderPicker).
//
// Saving leaves /pick/:id behind in the history with the picks, so Back from
// Arrange or Duel lands on the saved list instead of making a second one.

import NoteButton from '../components/NoteButton'
import { catalogTarget, itemTarget, subTarget } from '../lib/notes'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { accentFor, getDomain, getSubcategory, resolveSubId } from '../lib/taxonomy'
import { catalogsForSubcategory, suggestKeyStat, itemRef, imageFields } from '../lib/catalogLoader'
import { getStorage } from '../lib/storage'
import { entryImage, makeId, onImageError } from '../lib/entries'
import { MIN_CONTENDERS, MAX_CONTENDERS } from '../lib/placement'
import { useAuth } from '../lib/auth'
import { openSignIn } from '../components/Nav'
import Icon from '../components/Icon'
import LabelFields, { TAGLINE_MAX, TITLE_MAX, cleanLabels, field } from '../components/LabelFields'
import { Fan, Stack, preloadFan } from '../components/TopicPhotos'
import { shuffled } from './ContenderPicker'
import { NotFound } from './Domain'
import { useTitle } from '../lib/useTitle'

const BLANK = 'blank'
const textLink = 'focus-ring min-h-11 whitespace-nowrap font-body text-[15px] text-on-surface underline underline-offset-4 hover:text-white'
const quietLink = 'focus-ring min-h-11 font-body text-[15px] text-on-surface-variant hover:text-on-surface'

export default function NewList() {
  const { domainId, subId: rawSubId } = useParams()
  const subId = resolveSubId(rawSubId) // old links to a retired slot
  // A fresh start for each subcategory.
  return <Flow key={`${domainId}/${subId}`} domainId={domainId} subId={subId} />
}

function Flow({ domainId, subId }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { ready } = useAuth()
  const domain = getDomain(domainId)
  const sub = getSubcategory(domainId, subId)
  const catalogs = catalogsForSubcategory(subId)
  const [params] = useSearchParams()
  const wanted = params.get('catalog')
  const chosen = catalogs.find((c) => c.id === wanted)
  const blank = wanted === BLANK || catalogs.length === 0
  const screen = chosen ? 'pick' : blank ? 'blank' : params.get('view') === 'all' ? 'all' : 'carousel'

  const [topicId, setTopicId] = useState(chosen?.id ?? catalogs[0]?.id)
  const topic = chosen ?? catalogs.find((c) => c.id === topicId) ?? catalogs[0]
  const [labels, setLabels] = useState(() => sub?.defaultScoreLabels.slice() ?? ['', '', '', ''])
  const [picks, setPicks] = useState({}) // catalog id -> item ids, in tap order
  const [texts, setTexts] = useState({}) // catalog id -> { title, tagline } once typed
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useTitle(chosen ? `Rank ${chosen.name}` : 'New list')

  // The carousel comes back to the topic last looked at.
  useEffect(() => {
    if (chosen) setTopicId(chosen.id)
  }, [chosen])
  // Braces matter: newer browsers return a promise from scrollTo.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  if (!domain || !sub) return <NotFound label="subcategory" />

  const base = `/new/${domainId}/${subId}`
  const open = (id, replace = false) => navigate(`${base}?catalog=${id}`, { replace })
  const toAll = () => navigate(`${base}?view=all`)
  const back = () => (location.key === 'default' ? navigate(base, { replace: true }) : navigate(-1))

  async function save({ catalog, title, tagline }) {
    const entries = (catalog?.items ?? []).map((item) => ({
      id: makeId(),
      name: item.name,
      blurb: '',
      keyStat: suggestKeyStat(item),
      ...imageFields(item),
      scores: null, // on the Bench until ranked
      catalogItemRef: itemRef(catalog, item),
    }))
    const list = {
      id: makeId(),
      title: title.trim(),
      tagline: tagline.trim(),
      domainId,
      subId,
      scoreLabels: cleanLabels(labels),
      catalogId: catalog?.id ?? null,
      entries,
    }
    setBusy(true)
    setError('')
    try {
      await getStorage().saveList(list)
      return list
    } catch {
      setBusy(false)
      setError('The list could not be saved. Check your connection and try again.')
      return null
    }
  }

  async function rank(mode) {
    const typed = texts[chosen.id]
    const list = await save({
      catalog: chosen,
      title: typed?.title.trim() || chosen.name,
      tagline: typed?.tagline ?? chosen.tagline ?? '',
    })
    if (!list) return
    const entryFor = new Map(chosen.items.map((item, i) => [item.id, list.entries[i].id]))
    const ids = (picks[chosen.id] ?? []).map((id) => entryFor.get(id))
    navigate(`/pick/${list.id}`, { replace: true, state: { picked: ids } })
    if (mode === 'duel') navigate(`/session/${list.id}`, { state: { queueIds: shuffled(ids) } })
    else navigate(`/arrange/${list.id}`, { state: { newIds: ids } })
  }

  async function createBlank(text) {
    const list = await save({ catalog: null, ...text })
    if (list) navigate(`/list/${list.id}`, { replace: true })
  }

  const shared = { domainId, sub, accent: accentFor(domainId), catalogs, topic, open, toAll, back }
  if (screen === 'blank')
    return (
      <BlankList {...shared} labels={labels} setLabels={setLabels} busy={busy || !ready} error={error} onCreate={createBlank} />
    )
  if (screen === 'all') return <AllTopics {...shared} />
  if (screen === 'carousel') return <Carousel {...shared} onTopic={setTopicId} />
  return (
    <Pick
      {...shared}
      labels={labels}
      setLabels={setLabels}
      text={texts[topic.id] ?? { title: topic.name, tagline: topic.tagline ?? '' }}
      setText={(t) => setTexts((prev) => ({ ...prev, [topic.id]: t }))}
      picked={picks[topic.id] ?? []}
      setPicked={(ids) => setPicks((prev) => ({ ...prev, [topic.id]: ids }))}
      busy={busy || !ready}
      error={error}
      onRank={rank}
    />
  )
}

function SubLink({ domainId, sub, accent, className = '' }) {
  return (
    <Link
      to={`/sub/${domainId}/${sub.id}`}
      style={{ color: accent }}
      className={`focus-ring font-body text-sm hover:underline hover:underline-offset-4 ${className}`}
    >
      {sub.name}
    </Link>
  )
}

// ---- choose a topic ----

function Carousel({ domainId, sub, accent, catalogs, topic, onTopic, open, toAll }) {
  const k = catalogs.indexOf(topic)
  const many = catalogs.length > 1
  const at = (d) => catalogs[(k + d + catalogs.length) % catalogs.length]
  const move = (d) => onTopic(at(d).id)
  const start = useRef(null)
  const begin = () => open(topic.id)

  // So the next photos are there when an arrow is pressed.
  useEffect(() => {
    if (!many) return
    preloadFan(at(1))
    preloadFan(at(-1))
  }, [topic.id])

  // A sideways drag or swipe changes topic; a plain tap opens this one.
  function release(e) {
    if (start.current === null) return
    const d = e.clientX - start.current
    start.current = null
    if (Math.abs(d) < 8) begin()
    else if (many && Math.abs(d) > 36) move(d < 0 ? 1 : -1)
  }

  const arrow = (d, className) => (
    <button
      type="button"
      onClick={() => move(d)}
      aria-label={d < 0 ? 'Previous topic' : 'Next topic'}
      className={`focus-ring grid h-12 w-12 place-items-center rounded-lg border text-on-surface transition-colors hover:border-on-surface ${className}`}
    >
      <Icon name={d < 0 ? 'left' : 'right'} size={22} />
    </button>
  )
  const overlay = 'absolute top-1/2 z-10 -mt-6 hidden border-outline bg-surface-container-lowest/80 sm:grid'

  return (
    <section aria-roledescription="carousel" aria-label="Topics" className="pb-4 pt-4 sm:pt-6">
      <div className="flex items-center justify-between gap-3 sm:block sm:text-center">
        <div>
          <SubLink domainId={domainId} sub={sub} accent={accent} />
          <h1 className="font-body text-lg font-medium leading-snug sm:mt-0.5 sm:text-on-surface-variant">
            What do you want to rank?
          </h1>
        </div>
        {many && (
          <button type="button" onClick={toAll} className={`${textLink} sm:hidden`}>
            See all {catalogs.length}
          </button>
        )}
      </div>

      {many && (
        <div className="mx-auto mt-1 hidden max-w-[1000px] flex-wrap justify-center gap-x-[30px] sm:flex">
          {catalogs.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c === topic}
              onClick={() => onTopic(c.id)}
              className={`focus-ring min-h-11 whitespace-nowrap border-b-2 font-body text-[15px] font-medium transition-colors ${
                c === topic ? 'border-secondary-container text-white' : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="relative -mx-4 mt-5 sm:mt-6 lg:-mx-16">
        <div
          className="cursor-pointer touch-pan-y select-none overflow-hidden"
          onPointerDown={(e) => {
            if (e.button === 0) start.current = e.clientX
          }}
          onPointerUp={release}
          onPointerCancel={() => (start.current = null)}
          onPointerLeave={() => (start.current = null)}
        >
          <Fan key={topic.id} catalog={topic} />
        </div>
        {many && arrow(-1, `${overlay} left-4 lg:left-16`)}
        {many && arrow(1, `${overlay} right-4 lg:right-16`)}
      </div>

      {many && (
        <div className="mt-3.5 flex items-center justify-between sm:hidden">
          {arrow(-1, 'border-outline-variant')}
          {catalogs.length <= 12 ? (
            <span aria-hidden="true" className="flex gap-2">
              {catalogs.map((c) => (
                <span
                  key={c.id}
                  className={`h-2 rounded-full ${c === topic ? 'w-4 bg-white' : 'w-2 bg-outline'}`}
                />
              ))}
            </span>
          ) : (
            <span aria-hidden="true" className="font-body text-sm text-on-surface-variant">
              {k + 1} of {catalogs.length}
            </span>
          )}
          {arrow(1, 'border-outline-variant')}
        </div>
      )}

      {/* Two lines of name are reserved on phones, so the button below stays
          put while flicking through topics. */}
      <div className="flex min-h-[7.5rem] flex-col items-center justify-center pt-4 text-center sm:min-h-0 sm:pt-5">
        <h2 className="max-w-full break-words font-display text-[2.125rem] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-[3.25rem]">
          {topic.name}
        </h2>
        {topic.tagline && <p className="mt-1.5 font-body text-base text-on-surface-variant sm:text-lg">{topic.tagline}</p>}
      </div>
      <p role="status" className="sr-only">
        {topic.name}, {k + 1} of {catalogs.length}
      </p>

      <div className="mt-4 flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:justify-center sm:gap-6">
        <button type="button" onClick={begin} className="focus-ring btn-primary">
          Rank these
        </button>
        {many && (
          <button type="button" onClick={toAll} className={`${textLink} hidden sm:block`}>
            See all {catalogs.length}
          </button>
        )}
        <button type="button" onClick={() => open(BLANK)} className={quietLink}>
          Start with a blank list
        </button>
      </div>
      <div className="mt-3 flex justify-center gap-2">
        <NoteButton target={subTarget(domainId, sub)} />
        <NoteButton target={catalogTarget(topic)} />
      </div>
    </section>
  )
}

function AllTopics({ domainId, sub, accent, catalogs, open, back }) {
  return (
    <div className="py-4 sm:py-6">
      <button type="button" onClick={back} className={`${quietLink} flex items-center gap-1.5`}>
        <Icon name="left" size={18} />
        Back
      </button>
      <SubLink domainId={domainId} sub={sub} accent={accent} className="mt-1 inline-block" />
      <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">All topics</h1>
      <div className="mt-5 grid gap-4 sm:mt-8 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3">
        {catalogs.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => open(c.id)}
            className="focus-ring group flex min-w-0 items-center gap-4 rounded-lg text-left sm:block"
          >
            <span className="block w-[206px] max-w-[58%] shrink-0 sm:w-full sm:max-w-none">
              <Stack catalog={c} />
            </span>
            <span className="block min-w-0 flex-1 sm:mt-3.5">
              <span className="block break-words font-display text-[1.1875rem] font-semibold leading-[1.15] text-white group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 sm:text-[1.625rem]">
                {c.name}
              </span>
              <span className="mt-0.5 block font-body text-sm text-on-surface-variant">{c.items.length} to choose from</span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={() => open(BLANK)} className={`${quietLink} mt-8`}>
        Start with a blank list
      </button>
    </div>
  )
}

// ---- pick and rank ----

function TopicRow({ catalogs, topic, open, toAll }) {
  const row = useRef(null)
  // Phones: the row scrolls, and the current topic is always in view.
  useLayoutEffect(() => {
    const el = row.current
    const b = el?.querySelector('[aria-pressed="true"]')
    if (b) el.scrollLeft = b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2
  }, [topic.id])
  return (
    <div className="sticky top-16 z-30 -mx-4 flex gap-2 border-b border-outline-variant bg-background py-2.5 pl-4 sm:static sm:mx-0 sm:mt-2.5 sm:border-0 sm:p-0">
      <button
        type="button"
        onClick={toAll}
        className="focus-ring flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg bg-surface-container-high px-3 font-body text-[15px] font-medium text-white hover:bg-surface-container-highest sm:px-3.5"
      >
        <Icon name="grid" size={18} />
        All
      </button>
      <div className="relative min-w-0 flex-1">
        <div ref={row} className="scroll-row relative flex gap-2 pr-10 sm:flex-wrap sm:overflow-visible sm:pr-0">
          {catalogs.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c === topic}
              onClick={() => open(c.id, true)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg border px-3.5 font-body text-[15px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-secondary-container sm:px-4 ${
                c === topic
                  ? 'border-on-surface bg-on-surface text-background'
                  : 'border-outline-variant text-on-surface hover:border-on-surface'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-11 bg-gradient-to-r from-transparent to-background sm:hidden"
        />
      </div>
    </div>
  )
}

function Pick(props) {
  const { domainId, sub, accent, catalogs, topic, labels, setLabels, text, setText, picked, setPicked, busy, error, onRank } = props
  const [naming, setNaming] = useState(false)
  const [scoring, setScoring] = useState(false)
  useEffect(() => setNaming(false), [topic.id])

  const items = topic.items
  const count = picked.length
  const allPicked = count === items.length
  const duelMin = Math.min(MIN_CONTENDERS, items.length)
  const duelOk = count >= duelMin && count <= MAX_CONTENDERS
  const duelWhy = duelOk ? '' : count < duelMin ? `Duel needs ${duelMin}` : `Duel takes up to ${MAX_CONTENDERS}`

  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  // Select all keeps what was tapped first in front.
  const selectAll = () =>
    setPicked(allPicked ? [] : [...picked, ...items.map((i) => i.id).filter((id) => !picked.includes(id))])

  return (
    <div className={`${count ? 'pb-44 lg:pb-28' : 'pb-24'} sm:pt-5`}>
      <SubLink domainId={domainId} sub={sub} accent={accent} className="hidden sm:inline-block" />
      {catalogs.length > 1 && <TopicRow {...props} />}

      <div className="mt-2.5 sm:mt-5">
        {naming ? (
          <form
            className="max-w-xl space-y-2"
            onSubmit={(e) => {
              e.preventDefault()
              setNaming(false)
            }}
          >
            <input
              autoFocus
              aria-label="List title"
              value={text.title}
              maxLength={TITLE_MAX}
              placeholder={topic.name}
              onChange={(e) => setText({ ...text, title: e.target.value })}
              className={`${field} font-display !text-2xl font-semibold`}
            />
            <div className="flex items-center gap-3">
              <input
                aria-label="Tagline"
                value={text.tagline}
                maxLength={TAGLINE_MAX}
                placeholder="Tagline (optional)"
                onChange={(e) => setText({ ...text, tagline: e.target.value })}
                className={field}
              />
              <button className={textLink}>Done</button>
            </div>
          </form>
        ) : (
          <div className="flex items-center gap-1 sm:gap-2">
            <h1 className="min-w-0 break-words font-display text-[1.875rem] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[2.875rem]">
              {text.title.trim() || topic.name}
            </h1>
            <button
              type="button"
              onClick={() => setNaming(true)}
              aria-label="Rename the list"
              title="Rename the list"
              className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-sm text-on-surface-variant hover:text-on-surface"
            >
              <Icon name="pen" />
            </button>
            <NoteButton target={catalogTarget(topic)} />
          </div>
        )}

        {scoring ? (
          <div className="mt-2">
            <p className="font-body text-sm text-on-surface-variant sm:text-[15px]">
              Score each pick on these four things. Type your own.
            </p>
            <div className="mt-1.5 flex max-w-3xl items-center gap-3">
              <LabelFields labels={labels} onChange={setLabels} className="min-w-0 flex-1 grid-cols-2 lg:grid-cols-4" />
              <button type="button" onClick={() => setScoring(false)} className={textLink}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 sm:mt-2 sm:gap-2">
            <span className="w-full font-body text-sm text-on-surface-variant sm:w-auto sm:text-[15px]">Scored on</span>
            {cleanLabels(labels).map((l, i) => (
              <span
                key={i}
                className="max-w-full truncate rounded-sm border border-outline-variant px-2 py-1 font-body text-sm text-white sm:px-[11px] sm:text-[15px]"
              >
                {l}
              </span>
            ))}
            <button type="button" onClick={() => setScoring(true)} className={`${textLink} ml-1`}>
              Change
            </button>
          </div>
        )}
      </div>

      <GuestNotice />

      <div className="mt-1 flex items-center justify-between gap-3 sm:mt-2">
        <p className="font-body text-[15px] text-on-surface-variant sm:text-[17px]">Tap your picks, best first.</p>
        <button type="button" onClick={selectAll} className={quietLink}>
          {allPicked ? 'Clear all' : `Select all ${items.length}`}
        </button>
      </div>

      <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3.5 lg:grid-cols-6">
        {items.map((item) => (
          <div key={item.id} className="relative min-w-0">
            <PickTile item={item} order={picked.indexOf(item.id) + 1} onToggle={() => toggle(item.id)} />
            <NoteButton target={itemTarget(topic.id, item)} variant="overlay" className="absolute left-1.5 top-1.5" />
          </div>
        ))}
      </div>

      {/* Arrange and Duel as two equal cards (owner's pick, December 2026):
          the old filled Arrange button made Duel look like the lesser choice. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant bg-surface-container-low pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex min-h-[4.75rem] max-w-[1440px] flex-col justify-center gap-2.5 px-4 py-3 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:px-16">
          <p role="status" className="min-w-0 font-body leading-tight">
            {error ? (
              <span className="text-sm text-error">{error}</span>
            ) : count ? (
              <>
                <span className="font-semibold">{count} picked.</span>{' '}
                <span className="text-on-surface-variant">Now put them in order.</span>
              </>
            ) : (
              <span className="text-on-surface-variant">Pick some to start</span>
            )}
          </p>
          {count > 0 && (
            <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:gap-4 lg:w-[42rem]">
              <RankCard
                title="Arrange"
                text="You know your order. Drag to fix it."
                disabled={busy}
                onClick={() => onRank('arrange')}
              />
              <RankCard
                title="Duel"
                text={duelWhy || 'Not sure? Pick between two at a time.'}
                disabled={busy || !duelOk}
                onClick={() => onRank('duel')}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function RankCard({ title, text, disabled, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="focus-ring min-w-0 rounded-lg border border-outline bg-surface-container px-3 py-2.5 text-left transition-colors enabled:hover:border-on-surface enabled:hover:bg-surface-container-high disabled:opacity-40 sm:px-5 sm:py-3"
    >
      <span className="block font-display text-lg font-semibold leading-tight text-white sm:text-[1.375rem]">
        {title} <span aria-hidden="true" className="text-secondary-container">→</span>
      </span>
      <span className="mt-0.5 block font-body text-[13px] leading-snug text-on-surface-variant sm:text-sm">{text}</span>
    </button>
  )
}

// Every tile is the same height: two lines are reserved for the name on
// phones, one on desktop. The full name is in the tooltip.
function PickTile({ item, order, onToggle }) {
  const on = order > 0
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={item.name}
      className={`focus-ring group relative block w-full overflow-hidden rounded-lg border bg-surface-container-low text-left transition-colors ${
        on ? 'border-secondary-container' : 'border-outline-variant hover:border-outline'
      }`}
    >
      <img
        src={entryImage(item)}
        onError={onImageError(item)}
        alt=""
        loading="lazy"
        className={`aspect-[4/5] w-full bg-surface-container-highest object-cover ${on ? '' : 'img-muted'}`}
      />
      {on && (
        <span className="absolute right-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-sm bg-secondary-container px-1 font-body text-sm font-semibold text-primary-container">
          {order}
        </span>
      )}
      <span className="block px-[7px] pb-[7px] pt-1.5 sm:px-[11px] sm:pb-2.5 sm:pt-2">
        <span className="line-clamp-2 h-[2.125rem] break-words font-display text-sm font-semibold leading-[1.0625rem] sm:line-clamp-1 sm:h-5 sm:leading-5">
          {item.name}
        </span>
        <span className="hidden h-[1.125rem] truncate font-body text-[13px] leading-[1.125rem] text-on-surface-variant sm:block">
          {suggestKeyStat(item).split(' | ')[0]}
        </span>
      </span>
    </button>
  )
}

function GuestNotice() {
  const { firebaseEnabled, user, ready } = useAuth()
  if (!firebaseEnabled || !ready || user) return null
  return (
    <p className="mt-2 max-w-2xl font-body text-sm text-on-surface-variant">
      You're not signed in, so this list saves in this browser only.{' '}
      <button type="button" onClick={() => openSignIn()} className="focus-ring underline underline-offset-4 hover:text-on-surface">
        Sign in
      </button>{' '}
      to keep it on your account.
    </p>
  )
}

// ---- start empty ----

function BlankList({ domainId, sub, accent, catalogs, labels, setLabels, busy, error, onCreate, back }) {
  const [title, setTitle] = useState('')
  const [tagline, setTagline] = useState('')
  return (
    <div className="py-4 sm:py-6">
      {catalogs.length > 0 && (
        <button type="button" onClick={back} className={`${quietLink} flex items-center gap-1.5`}>
          <Icon name="left" size={18} />
          Back
        </button>
      )}
      <SubLink domainId={domainId} sub={sub} accent={accent} className="mt-1 inline-block" />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">Blank list</h1>
        {catalogs.length === 0 && <NoteButton target={subTarget(domainId, sub)} />}
      </div>
      <p className="mt-1 font-body text-on-surface-variant">
        {catalogs.length === 0 && `${sub.name} has no ready-made topics yet. `}Name it, then add your own entries.
      </p>
      <GuestNotice />
      <form
        className="mt-6 max-w-xl space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim() && !busy) onCreate({ title, tagline })
        }}
      >
        <label className="block">
          <span className="eyebrow">Title</span>
          <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} className={`${field} mt-1`} />
        </label>
        <label className="block">
          <span className="eyebrow">Tagline (optional)</span>
          <input value={tagline} maxLength={TAGLINE_MAX} onChange={(e) => setTagline(e.target.value)} className={`${field} mt-1`} />
        </label>
        <div>
          <p className="eyebrow mb-1">Scored on</p>
          <LabelFields labels={labels} onChange={setLabels} />
        </div>
        {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}
        <button disabled={busy || !title.trim()} className="focus-ring btn-primary disabled:opacity-40">
          Create list
        </button>
      </form>
    </div>
  )
}
