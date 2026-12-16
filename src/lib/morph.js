// Opening a list from a picture: the picture grows into the list page's hero.
//
// Uses the browser's View Transitions. The picture being opened and the hero
// share a transition name while <html> has the `morphing` class (the names are
// in index.css), and the browser animates one into the other. Browsers without
// it, and people who ask for less motion, just get the page.

import { flushSync } from 'react-dom'

// How long the old page may stay on screen while the list loads. The browser
// freezes the page for this, so it is short: past it, the page simply opens.
const WAIT_MS = 600

export const canMorph = (picture) =>
  Boolean(document.startViewTransition) &&
  picture.getClientRects().length > 0 && // some thumbnails are hidden on phones
  !document.documentElement.classList.contains('morphing') &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function heroReady() {
  return new Promise((resolve) => {
    const check = () => {
      const img = document.querySelector('[data-list-hero] img')
      if (img?.complete) done()
    }
    const done = () => {
      observer.disconnect()
      document.removeEventListener('load', check, true)
      clearTimeout(timer)
      resolve()
    }
    const observer = new MutationObserver(check)
    const timer = setTimeout(done, WAIT_MS)
    observer.observe(document.body, { childList: true, subtree: true })
    document.addEventListener('load', check, true) // image loads don't bubble
    check()
  })
}

export function morphTo(picture, go) {
  const root = document.documentElement
  picture.style.viewTransitionName = 'list-hero'
  root.classList.add('morphing')
  const transition = document.startViewTransition(async () => {
    picture.style.viewTransitionName = ''
    flushSync(go)
    await heroReady()
  })
  // A second tap mid-way skips the first transition, which rejects `ready`.
  transition.ready.catch(() => {})
  transition.finished
    .catch(() => {})
    .finally(() => {
      picture.style.viewTransitionName = ''
      root.classList.remove('morphing')
    })
}
