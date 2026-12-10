// Image credits. Catalog images come from Wikimedia Commons under free
// licenses, most of which (CC BY, CC BY-SA) require crediting the author and
// naming the license. This page lists every self-hosted catalog image with its
// author, license, and a link to the file's Commons page, grouped by catalog.

import { Link } from 'react-router-dom'
import { allCatalogs } from '../lib/catalogLoader'
import { entryImage, onImageError } from '../lib/entries'

export default function Credits() {
  const groups = allCatalogs()
    .map((c) => ({ catalog: c, items: c.items.filter((i) => i.imageCredit) }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => a.catalog.name.localeCompare(b.catalog.name))
  const total = groups.reduce((n, g) => n + g.items.length, 0)

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/" className="focus-ring hover:text-on-surface">
          Home
        </Link>{' '}
        / Image credits
      </p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Image credits</h1>
      <p className="mt-3 max-w-2xl font-body text-on-surface-variant">
        {total} catalog images come from Wikimedia Commons and are used under their free licenses. Each is
        cropped and resized for R8ted. Follow a link for the original file and full license terms.
      </p>

      {groups.map(({ catalog, items }) => (
        <section key={catalog.id} className="mt-10 border-t border-outline-variant pt-5">
          <h2 className="eyebrow">{catalog.name}</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <img
                  src={entryImage(item)}
                  onError={onImageError(item)}
                  alt=""
                  loading="lazy"
                  className="h-10 w-8 shrink-0 rounded-sm object-cover"
                />
                <span className="min-w-0 font-body text-sm">
                  <span className="text-on-surface">{item.name}</span>
                  <span className="block truncate font-mono text-[11px] text-on-surface-variant">
                    {item.imageSource ? (
                      <a href={item.imageSource} target="_blank" rel="noreferrer" className="hover:text-on-surface">
                        {item.imageCredit}
                      </a>
                    ) : (
                      item.imageCredit
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
