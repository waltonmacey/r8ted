import { Link, useParams } from 'react-router-dom'
import NoteButton from '../components/NoteButton'
import { subTarget } from '../lib/notes'
import { getDomain, getSubcategory } from '../lib/taxonomy'
import { isEditorial } from '../lib/storage'
import { useLists } from '../lib/useStored'
import { rankedEntries, compositeText, entryHeroImage, onImageError } from '../lib/entries'
import { useAuth } from '../lib/auth'
import { NotFound } from './Domain'

// Accounts (December 2026, owner decision): the owner's editorial lists come
// first as the official set; everyone else's public lists (and your own, in
// whatever visibility) follow under Community, newest first.

export default function Subcategory() {
  const { domainId, subId } = useParams()
  const domain = getDomain(domainId)
  const sub = getSubcategory(domainId, subId)
  const { firebaseEnabled } = useAuth()
  const [lists] = useLists()

  if (!domain || !sub) return <NotFound label="subcategory" />
  const here = lists.filter((l) => l.domainId === domainId && l.subId === subId)
  const official = here.filter(isEditorial)
  const community = here
    .filter((l) => !isEditorial(l))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/" className="focus-ring hover:text-on-surface">Home</Link> /{' '}
        <Link to={`/domain/${domainId}`} className="focus-ring hover:text-on-surface">{domain.name}</Link> / {sub.name}
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-headline-lg-mobile sm:text-headline-lg">{sub.name}</h1>
          <NoteButton target={subTarget(domainId, sub)} />
        </div>
        <Link to={`/new/${domainId}/${subId}`} className="focus-ring btn-primary">
          + New list
        </Link>
      </div>

      {here.length === 0 ? (
        <p className="mt-12 font-body text-on-surface-variant">No lists yet. Start one with + New list.</p>
      ) : (
        <>
          {official.length > 0 && <ListGrid lists={official} accent={domain.accent} />}
          {firebaseEnabled && community.length > 0 && (
            <>
              <h2 className="eyebrow mt-14">Community</h2>
              <ListGrid lists={community} accent={domain.accent} byline className="mt-4" />
            </>
          )}
        </>
      )}
    </div>
  )
}

function ListGrid({ lists, accent, byline = false, className = 'mt-10' }) {
  return (
    <div className={`${className} grid gap-4 sm:grid-cols-2 lg:grid-cols-3`}>
      {lists.map((l) => {
        const ranked = rankedEntries(l.entries)
        const top = ranked[0]
        return (
          <Link
            key={l.id}
            to={`/list/${l.id}`}
            className="group focus-ring overflow-hidden rounded border border-outline-variant bg-surface-container transition-colors hover:border-secondary-container"
          >
            {top && (
              <div className="relative aspect-[16/9] overflow-hidden">
                <img src={entryHeroImage(top)} onError={onImageError(top)} alt="" className="img-muted h-full w-full object-cover" loading="lazy" />
                <span
                  className="absolute bottom-2 right-3 font-mono text-xl font-bold"
                  style={{ color: accent, textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}
                >
                  {compositeText(top.scores)}
                </span>
              </div>
            )}
            <div className="p-5">
              <h2 className="font-ui text-lg font-bold">{l.title}</h2>
              {l.tagline && <p className="mt-1 font-body text-sm text-on-surface-variant">{l.tagline}</p>}
              <p className="mt-4 font-mono text-[11px] uppercase tracking-widest text-on-surface-variant">
                {ranked.length} ranked{top ? ` / #1 ${top.name}` : ''}
              </p>
              {byline && (
                <p className="mt-2 font-mono text-[11px] text-outline">
                  {l.ownerId === 'guest' ? 'guest list / this browser' : `by @${l.ownerHandle || 'unknown'}`}
                  {l.visibility === 'private' && ' / private'}
                </p>
              )}
            </div>
          </Link>
        )
      })}
    </div>
  )
}
