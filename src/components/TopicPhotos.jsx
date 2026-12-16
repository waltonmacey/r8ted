// A topic (catalog) shown as a run of its own photos, for the new list page.
// Fan: the big carousel picture, one photo in front and the rest behind it on
// both sides. Stack: the small version on the All topics screen.
// Sizes and offsets are in index.css.

import { entryImage, onImageError } from '../lib/entries'

const photos = (catalog, n) => catalog.items.filter((i) => i.imageUrl).slice(0, n)

export function preloadFan(catalog) {
  for (const item of photos(catalog, 7)) new Image().src = entryImage(item)
}

export function Fan({ catalog }) {
  return (
    <div key={catalog.id} className="fan" aria-hidden="true">
      {photos(catalog, 7).map((item, i) => (
        <span key={item.id} className="fan-card" data-depth={Math.ceil(i / 2)} data-side={i % 2 ? 'left' : 'right'}>
          <img src={entryImage(item)} onError={onImageError(item)} alt="" draggable={false} />
        </span>
      ))}
    </div>
  )
}

export function Stack({ catalog }) {
  return (
    <span className="stack" aria-hidden="true">
      {photos(catalog, 5).map((item, i) => (
        <span key={item.id} className="stack-card" data-depth={i}>
          <img src={entryImage(item)} onError={onImageError(item)} alt="" loading="lazy" className="img-muted" />
        </span>
      ))}
    </span>
  )
}
