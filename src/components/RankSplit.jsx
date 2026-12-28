// "What you rank": one bar in the four domain colors, sized by how many lists
// with a #1 someone has in each domain, with a count per domain under it.
// Used on the back of your own card (#/me) and on profile pages (#/u/:handle).
// Text takes the card back's colors when it sits there (--quiet, --line: the
// back is cream on wide screens), and the page's own colors elsewhere.

import { DOMAINS } from '../lib/taxonomy'
import { topOf } from '../lib/card'

const QUIET = 'var(--quiet, #c5c6ca)'
// A hairline so the white segment still shows on the cream card back.
const EDGE = 'inset 0 0 0 1px var(--line, transparent)'

export default function RankSplit({ lists, title, note }) {
  const parts = DOMAINS.map((d) => ({ ...d, n: lists.filter((l) => l.domainId === d.id && topOf(l)).length })).filter((d) => d.n > 0)
  if (parts.length === 0) return null
  const total = parts.reduce((n, d) => n + d.n, 0)
  return (
    <section aria-label={title} className="w-full">
      <h2 className="font-body text-[15px]" style={{ color: QUIET }}>
        {title}
        {note && <span> · {note}</span>}
      </h2>
      <div className="mt-2.5 flex h-2.5 gap-[3px]" role="img" aria-label={parts.map((d) => `${d.name} ${d.n}`).join(', ')}>
        {parts.map((d) => (
          <span key={d.id} style={{ flexGrow: d.n, background: d.accent, minWidth: 6, boxShadow: EDGE }} title={`${d.name}: ${d.n} of ${total}`} />
        ))}
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5" aria-hidden="true">
        {parts.map((d) => (
          <li key={d.id} className="flex min-w-0 items-center gap-1.5 font-body text-[14px]" style={{ color: QUIET }}>
            <span className="h-2 w-2 shrink-0" style={{ background: d.accent, boxShadow: EDGE }} />
            <span className="truncate">{d.name}</span>
            <span className="font-mono opacity-75">{d.n}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
