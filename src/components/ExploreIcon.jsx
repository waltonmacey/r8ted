// The Explore compass in the top bar (owner's pick, December 2026, option 5 of
// https://claude.ai/artifact/5Cwe5DSbibJuEU95nwfwCw): the ring is one quarter
// in each domain color, like the Me icon, because Explore spans all four.
import { DOMAINS } from '../lib/taxonomy'

const RING = [
  'M24 7A17 17 0 0 1 41 24',
  'M41 24A17 17 0 0 1 24 41',
  'M24 41A17 17 0 0 1 7 24',
  'M7 24A17 17 0 0 1 24 7',
]

export default function ExploreIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" strokeWidth="2.6" strokeLinecap="butt" strokeLinejoin="round" aria-hidden="true" className={className}>
      {RING.map((d, i) => (
        <path key={d} d={d} stroke={DOMAINS[i].accent} />
      ))}
      <path d="M30.5 17.5L26.8 26.8L17.5 30.5L21.2 21.2Z" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  )
}
