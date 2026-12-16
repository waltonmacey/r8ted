// The two pop-ups behind the trading card: choose a #1 to add, and choose
// which one makes way when the card is full.

import { Link } from 'react-router-dom'
import Modal from './Modal'
import { entryImage, onImageError } from '../lib/entries'
import { topOf, topicLabel } from '../lib/card'

const tile = 'focus-ring group block w-full min-w-0 rounded text-left'

function Photo({ entry }) {
  return (
    <span className="block aspect-[4/5] overflow-hidden rounded border border-outline-variant bg-surface-variant group-hover:border-on-surface">
      <img src={entryImage(entry)} onError={onImageError(entry)} alt="" loading="lazy" className="img-muted h-full w-full object-cover object-[50%_25%]" />
    </span>
  )
}

function Grid({ lists, onPick, verb }) {
  return (
    <ul className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4">
      {lists.map((l) => {
        const top = topOf(l)
        return (
          <li key={l.id} className="min-w-0">
            <button type="button" onClick={() => onPick(l)} aria-label={`${verb} ${top.name}, ${topicLabel(l)}`} className={tile}>
              <Photo entry={top} />
              <span className="mt-2 block text-[13px] leading-tight text-on-surface-variant">{topicLabel(l)}</span>
              <span className="mt-0.5 line-clamp-2 font-display text-[15px] font-semibold leading-tight [overflow-wrap:break-word] sm:text-[17px]">{top.name}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

const Cancel = ({ onClose }) => (
  <button type="button" onClick={onClose} className="focus-ring btn-ghost mt-6">Cancel</button>
)

export function AddPick({ lists, ideas, onPick, onClose }) {
  return (
    <Modal onClose={onClose} labelledBy="add-pick" sheet className="max-w-2xl p-5 sm:p-7">
      <h2 id="add-pick" className="font-display text-headline-md font-semibold">
        {lists.length ? 'Pick a #1 for your card' : 'Every #1 you have is on your card'}
      </h2>
      {lists.length > 0 && <Grid lists={lists} onPick={onPick} verb="Add" />}
      {ideas.length > 0 && (
        <>
          <h3 className={`font-display text-xl font-semibold ${lists.length ? 'mt-8' : 'mt-5'}`}>Rank something new</h3>
          <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4">
            {ideas.map((s) => (
              <li key={s.id} className="min-w-0">
                <Link to={s.to} className={tile}>
                  <Photo entry={s.item} />
                  <span className="mt-2 block font-display text-[15px] font-semibold leading-tight sm:text-[17px]">{s.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Cancel onClose={onClose} />
    </Modal>
  )
}

export function SwapPick({ incoming, lists, onPick, onClose }) {
  return (
    <Modal onClose={onClose} labelledBy="swap-pick" sheet className="max-w-2xl p-5 sm:p-7">
      <h2 id="swap-pick" className="font-display text-headline-md font-semibold">Your card is full</h2>
      <p className="mt-1 text-[15px] text-on-surface-variant">
        Which one should {topOf(incoming).name} replace? It stays in your lists.
      </p>
      <Grid lists={lists} onPick={onPick} verb="Replace" />
      <Cancel onClose={onClose} />
    </Modal>
  )
}
