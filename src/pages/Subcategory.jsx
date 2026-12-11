import { Link, useParams } from 'react-router-dom'
import NoteButton from '../components/NoteButton'
import { subTarget } from '../lib/notes'
import { useEffect, useState } from 'react'
import { getDomain, getSubcategory } from '../lib/taxonomy'
import { getStorage } from '../lib/storage'
import { rankedEntries, compositeText, entryHeroImage, onImageError } from '../lib/entries'
import { useEditMode } from '../lib/EditMode'
import { NotFound } from './Domain'

export default function Subcategory() {
  const { domainId, subId } = useParams()
  const domain = getDomain(domainId)
  const sub = getSubcategory(domainId, subId)
  const { canEdit } = useEditMode()
  const [lists, setLists] = useState([])
  useEffect(() => {
    getStorage().getLists().then(setLists)
  }, [])

  if (!domain || !sub) return <NotFound label="subcategory" />
  const mine = lists.filter((l) => l.domainId === domainId && l.subId === subId)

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
        {canEdit && (
          <Link
            to={`/new/${domainId}/${subId}`}
            className="focus-ring btn-primary"
          >
            + New list
          </Link>
        )}
      </div>

      {mine.length === 0 ? (
        <p className="mt-12 font-body text-on-surface-variant">
          No lists yet.{' '}
          {canEdit ? 'Start one with + New list.' : 'Unlock edit mode to start one.'}
        </p>
      ) : (
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((l) => {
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
                      style={{ color: domain.accent, textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}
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
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
