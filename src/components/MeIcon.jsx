// The person at the far right of the top bar: one line in each domain color.
import { DOMAINS } from '../lib/taxonomy'

const LINES = [
  'M24 7A8.5 8.5 0 0 0 24 24',
  'M24 7A8.5 8.5 0 0 1 24 24',
  'M24 28.5C14 28.5 7 32 7 42H24',
  'M24 28.5C34 28.5 41 32 41 42H24',
]

export default function MeIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" strokeWidth="2.6" strokeLinecap="butt" strokeLinejoin="round" aria-hidden="true" className={className}>
      {LINES.map((d, i) => (
        <path key={d} d={d} stroke={DOMAINS[i].accent} />
      ))}
    </svg>
  )
}
