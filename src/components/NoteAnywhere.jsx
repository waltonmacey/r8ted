// Note anything: a floating button, in edit mode, on every page. Tap it, then
// click whatever caught your eye; the note sheet opens for that thing.
//
// What a click becomes:
//  - An image that belongs to a catalog item (matched by URL, including the
//    -wide hero variant) becomes a note on that item, with `where` recording
//    the page and which crop was seen. So "the home hero is blurry" lands on
//    the item whose image it is.
//  - Any other image becomes a page note with its src.
//  - Anything else becomes a page note describing the element by its text.
//
// The click is found with elementsFromPoint rather than the event target,
// because hero images sit under gradient overlays: the topmost element under
// the pointer is usually the overlay, not the picture.
//
// While picking, clicks are swallowed in the capture phase so links do not
// navigate. Escape cancels.

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useEditMode } from '../lib/EditMode'
import { allCatalogs } from '../lib/catalogLoader'
import { NoteSheet } from './NoteButton'
import { notesEnabled } from '../lib/notes'

const ROUTE_NAMES = [
  [/^\/$/, 'Home'],
  [/^\/domain\//, 'Domain page'],
  [/^\/sub\//, 'Subcategory page'],
  [/^\/list\//, 'List page'],
  [/^\/new\//, 'New list'],
  [/^\/pick\//, 'Contender picker'],
  [/^\/session\//, 'Duel'],
  [/^\/arrange\//, 'Arrange'],
  [/^\/admin\//, 'Admin'],
]
const routeName = (path) => ROUTE_NAMES.find(([re]) => re.test(path))?.[1] ?? path

// Image URL to catalog item. Built once; catalogs are static per build.
function useImageIndex() {
  return useMemo(() => {
    const m = new Map()
    for (const c of allCatalogs())
      for (const it of c.items) {
        if (!it.imageUrl) continue
        const hit = { catalogId: c.id, item: it }
        m.set(it.imageUrl, { ...hit, crop: 'portrait' })
        if (it.imageUrl.endsWith('.webp')) m.set(it.imageUrl.replace(/\.webp$/, '-wide.webp'), { ...hit, crop: 'wide' })
      }
    return m
  }, [])
}

// The thing under the pointer worth noting: walking down from the top, the
// first element that is an image, has a background image, or holds text of
// its own. Empty overlays (the hero gradients) are skipped, so clicking open
// hero space notes the picture, while clicking the title on top of it notes
// the title.
const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
function pickAt(x, y) {
  const stack = document
    .elementsFromPoint(x, y)
    .filter((el) => !el.closest('[data-note-ui]') && el !== document.body && el !== document.documentElement && el.id !== 'root')
  const hit = stack.find((el) => {
    if (el.tagName === 'IMG' || ownText(el)) return true
    const b = getComputedStyle(el).backgroundImage
    return b && b !== 'none' && b.includes('url(')
  })
  // Text inside a link or button notes the control, which describes better.
  return hit ? hit.closest('a, button') || hit : stack[0] || null
}

const srcOf = (el) => {
  if (el.tagName === 'IMG') return el.getAttribute('src') || el.currentSrc
  const m = getComputedStyle(el).backgroundImage.match(/url\(["']?(.*?)["']?\)/)
  return m ? m[1] : null
}

// Resolve against the app base so both "img/c/x.webp" and an absolute URL
// match the catalog's stored value.
function normalise(src) {
  if (!src) return src
  const base = `${location.origin}${import.meta.env.BASE_URL}`
  return src.startsWith(base) ? src.slice(base.length) : src
}

function describe(el) {
  const text = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('alt') || '').trim().replace(/\s+/g, ' ')
  const tag = el.tagName.toLowerCase()
  const kind = /^h[1-6]$/.test(tag) ? 'heading' : tag === 'img' ? 'image' : tag === 'button' ? 'button' : tag === 'a' ? 'link' : 'element'
  return text ? `${kind}: "${text.slice(0, 80)}${text.length > 80 ? '…' : ''}"` : kind
}

export default function NoteAnywhere() {
  const { canEdit } = useEditMode()
  const { pathname } = useLocation()
  const index = useImageIndex()
  const [picking, setPicking] = useState(false)
  const [box, setBox] = useState(null)
  const [target, setTarget] = useState(null)

  useEffect(() => {
    if (!picking) return
    const move = (e) => {
      const el = pickAt(e.clientX, e.clientY)
      if (!el) return setBox(null)
      const r = el.getBoundingClientRect()
      setBox({ top: r.top, left: r.left, width: r.width, height: r.height, label: describe(el) })
    }
    const swallow = (e) => {
      if (e.target.closest?.('[data-note-ui]')) return
      e.preventDefault()
      e.stopPropagation()
    }
    const click = (e) => {
      if (e.target.closest?.('[data-note-ui]')) return
      swallow(e)
      const el = pickAt(e.clientX, e.clientY)
      setPicking(false)
      setBox(null)
      if (el) setTarget(toTarget(el))
    }
    const key = (e) => e.key === 'Escape' && (setPicking(false), setBox(null))
    window.addEventListener('mousemove', move, true)
    window.addEventListener('click', click, true)
    window.addEventListener('mousedown', swallow, true)
    window.addEventListener('pointerdown', swallow, true)
    window.addEventListener('keydown', key)
    document.body.style.cursor = 'crosshair'
    return () => {
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('click', click, true)
      window.removeEventListener('mousedown', swallow, true)
      window.removeEventListener('pointerdown', swallow, true)
      window.removeEventListener('keydown', key)
      document.body.style.cursor = ''
    }
  }, [picking]) // eslint-disable-line react-hooks/exhaustive-deps

  function toTarget(el) {
    const route = pathname
    const h1 = document.querySelector('main h1')?.innerText.trim()
    const page = routeName(route)
    const pageTitle = h1 && route !== '/' && !route.startsWith('/admin') ? `${page}: ${h1}` : page
    const src = srcOf(el)
    if (src) {
      const hit = index.get(normalise(src))
      if (hit) {
        const what = `${hit.crop === 'wide' ? 'wide crop' : 'image'} on ${page}`
        return {
          kind: 'item',
          catalogId: hit.catalogId,
          itemId: hit.item.id,
          label: hit.item.name,
          where: { route, what },
          preview: src,
        }
      }
      return { kind: 'page', route, pageTitle, what: `image on ${page}`, src: normalise(src), label: `Image on ${page}`, preview: src }
    }
    return { kind: 'page', route, pageTitle, what: describe(el), label: describe(el) }
  }

  if (!notesEnabled || !canEdit) return null

  return createPortal(
    <div data-note-ui>
      {box && (
        <div
          className="pointer-events-none fixed z-[70] rounded-sm border-2 border-tertiary bg-tertiary/10"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        >
          <span className="absolute -top-6 left-0 max-w-[60vw] truncate whitespace-nowrap rounded-sm bg-tertiary px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-background">
            {box.label}
          </span>
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          setPicking((p) => !p)
          setBox(null)
        }}
        aria-pressed={picking}
        title={picking ? 'Click anything to note it, Esc to cancel' : 'Note anything on this page'}
        className={`focus-ring fixed bottom-24 left-4 z-[65] flex items-center gap-2 rounded-full border px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] shadow-lg transition-colors ${
          picking
            ? 'border-tertiary bg-tertiary text-background'
            : 'border-outline-variant bg-surface-container-high text-on-surface-variant hover:border-tertiary hover:text-tertiary'
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
          <path d="M3 2.5h10v8H8.5L5 13.5v-3H3z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M8 4.5v4M6 6.5h4" stroke="currentColor" strokeWidth="1.3" />
        </svg>
        {picking ? 'Click anything · Esc' : 'Note'}
      </button>
      {target && <NoteSheet target={target} existing={[]} onClose={() => setTarget(null)} />}
    </div>,
    document.body,
  )
}
