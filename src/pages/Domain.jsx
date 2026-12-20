// Domain browse page: one card per subcategory. Each card is a topic shelf,
// three of the subcategory's topics (catalogs) as poster tiles with their
// counts, so you can see what you can rank in there before clicking in.
// Topics with the most lists come first, then A grades, then bigger
// catalogs. Tile art is each topic's first photo, shown in full color.
// Chosen 2026-12-20 over a poster fan and a poster strip.

import { Link, useParams } from 'react-router-dom'
import { getDomain } from '../lib/taxonomy'
import DomainIcon from '../components/DomainIcon'
import SubIcon from '../components/SubIcon'
import { useLists } from '../lib/useStored'
import { useTitle } from '../lib/useTitle'
import { entryImage, onImageError } from '../lib/entries'
import { catalogsForSubcategory } from '../lib/catalogLoader'

const SHELF = 3

function shelf(subId, lists) {
  const listsOf = (c) => lists.filter((l) => l.catalogId === c.id).length
  return catalogsForSubcategory(subId)
    .map((c) => ({ catalog: c, lists: listsOf(c), cover: c.items.find((i) => i.imageUrl) }))
    .sort(
      (a, b) =>
        b.lists - a.lists ||
        Number(b.catalog.grade === 'A') - Number(a.catalog.grade === 'A') ||
        b.catalog.items.length - a.catalog.items.length,
    )
}

export default function Domain() {
  const { domainId } = useParams()
  const domain = getDomain(domainId)
  useTitle(domain?.name)
  const [lists] = useLists()

  if (!domain) return <NotFound label="domain" />

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/" className="focus-ring hover:text-on-surface">Home</Link> / {domain.name}
      </p>
      <div className="mt-3 flex items-center gap-5">
        <DomainIcon domainId={domain.id} size={64} style={{ color: domain.accent }} className="shrink-0" />
        <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">{domain.name}</h1>
      </div>
      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {domain.subcategories.map((s) => {
          const here = lists.filter((l) => l.domainId === domain.id && l.subId === s.id)
          const count = here.length
          const topics = shelf(s.id, here)
          const more = topics.length - SHELF
          return (
            <Link
              key={s.id}
              to={`/sub/${domain.id}/${s.id}`}
              className="group focus-ring flex min-w-0 flex-col gap-4 rounded border border-outline-variant bg-surface-container p-4 transition-all hover:border-[color:var(--accent)] hover:shadow-[0_0_15px_var(--accent-glow)] sm:gap-5 sm:p-6"
              style={{ '--accent': domain.accent, '--accent-glow': `${domain.accent}33` }}
            >
              <div className="flex items-center gap-3 sm:gap-4">
                <SubIcon subId={s.id} size={36} strokeWidth={2.2} className="shrink-0" style={{ color: domain.accent }} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-[1.5rem] font-bold leading-tight transition-colors group-hover:text-[color:var(--accent)] sm:text-[1.875rem]">
                    {s.name}
                  </h2>
                  <p className="mt-1 truncate font-body text-sm text-on-surface-variant" title={s.scope}>{s.scope}</p>
                </div>
                <span
                  className="hidden shrink-0 rounded border px-2 py-1 font-body text-label-mono sm:inline-block"
                  style={{ color: domain.accent, borderColor: `${domain.accent}4d`, background: `${domain.accent}1a` }}
                >
                  {count} {count === 1 ? 'list' : 'lists'}
                </span>
              </div>
              {topics.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                  {topics.slice(0, SHELF).map(({ catalog, cover }) => (
                    <div key={catalog.id} className="min-w-0">
                      <div className="aspect-[4/5] overflow-hidden rounded-sm bg-surface-container-high">
                        {cover && (
                          <img
                            src={entryImage(cover)}
                            onError={onImageError(cover)}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        )}
                      </div>
                      <p className="mt-2 truncate font-body text-sm font-semibold text-on-surface" title={catalog.name}>
                        {catalog.name}
                      </p>
                      <p className="font-body text-xs text-on-surface-variant">{catalog.items.length} picks</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-sm text-on-surface-variant">No topics yet. Start a blank list.</p>
              )}
              <p className="font-body text-[13px]" style={{ color: domain.accent }}>
                <span className="sm:hidden">
                  {count} {count === 1 ? 'list' : 'lists'} &middot;{' '}
                </span>
                {more > 0 ? `+${more} more ${more === 1 ? 'topic' : 'topics'}` : 'See all'} &rarr;
              </p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export function NotFound({ label }) {
  return (
    <div className="py-20">
      <h1 className="font-display text-headline-md">Nothing here.</h1>
      <p className="mt-2 font-body text-on-surface-variant">That {label} does not exist. <Link className="underline" to="/">Back home</Link>.</p>
    </div>
  )
}
