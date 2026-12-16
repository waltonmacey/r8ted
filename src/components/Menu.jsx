// A button that opens a menu: a panel under the button on a computer, a sheet
// from the bottom on a phone (the .menu styles in index.css).
//
// Built on a native popover, so a click outside, Escape and the browser's Back
// gesture close it and nothing can cover it. Keyboard: Down opens it, the
// arrows, Home and End move, Tab closes.
//
// Items that need a second tap (confirm) stay open and change their words;
// closing the menu takes the question back.

import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon'

const supported = typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype
const MenuContext = createContext(null)

export default function Menu({ label, shortLabel, title, children }) {
  const id = useId()
  const button = useRef(null)
  const panel = useRef(null)
  const openAtPress = useRef(false)
  const [open, setOpen] = useState(false)

  const isOpen = () => (supported ? panel.current.matches(':popover-open') : open)

  // Under the button, its right edge on the button's; above when there is no
  // room below. Page coordinates, so it scrolls along with the button.
  function place() {
    const p = panel.current
    const b = button.current.getBoundingClientRect()
    const root = document.documentElement
    const left = Math.max(8, Math.min(b.right - p.offsetWidth, root.clientWidth - p.offsetWidth - 8))
    const below = b.bottom + 8
    const fits = below + p.offsetHeight <= window.innerHeight - 8 || b.top - p.offsetHeight < 72
    const parent = supported ? { left: -window.scrollX, top: -window.scrollY } : p.offsetParent.getBoundingClientRect()
    p.style.left = `${left - parent.left}px`
    p.style.top = `${(fits ? below : b.top - 8 - p.offsetHeight) - parent.top}px`
  }

  function show(focusFirst) {
    if (supported) panel.current.showPopover()
    else panel.current.dataset.open = ''
    setOpen(true)
    place()
    if (focusFirst) items()[0]?.focus()
  }
  function hide(refocus) {
    if (supported) {
      if (isOpen()) panel.current.hidePopover()
    } else delete panel.current.dataset.open
    setOpen(false)
    if (refocus) button.current?.focus({ preventScroll: true })
  }
  const items = () => [...panel.current.querySelectorAll('[role="menuitem"]')]

  // Closed by the browser (Escape, a click outside).
  useEffect(() => {
    const p = panel.current
    const onToggle = (e) => setOpen(e.newState === 'open')
    p.addEventListener('toggle', onToggle)
    return () => p.removeEventListener('toggle', onToggle)
  }, [])
  // The same, for browsers without popovers.
  useEffect(() => {
    if (supported || !open) return
    const outside = (e) => {
      if (!panel.current.contains(e.target) && !button.current.contains(e.target)) hide()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function onPanelKey(e) {
    const all = items()
    const i = all.indexOf(document.activeElement)
    const to = { ArrowDown: i + 1, ArrowUp: i < 0 ? all.length - 1 : i - 1, Home: 0, End: all.length - 1 }[e.key]
    if (to !== undefined) {
      e.preventDefault()
      all[(to + all.length) % all.length]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      hide(true)
    } else if (e.key === 'Tab') hide(true)
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        // Pressing the button already closes an open menu, as a click outside
        // it; remember that so the click doesn't open it again.
        onPointerDown={() => (openAtPress.current = isOpen())}
        onClick={(e) => {
          const keyboard = e.detail === 0
          if (keyboard ? isOpen() : openAtPress.current) hide()
          else show(keyboard)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown') return
          e.preventDefault()
          if (isOpen()) items()[0]?.focus()
          else show(true)
        }}
        className="focus-ring flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-sm font-body text-[15px] font-semibold text-on-surface hover:text-white"
      >
        {shortLabel ? (
          <>
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          label
        )}
        <Icon name="down" size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div ref={panel} id={id} popover="auto" className="menu" onKeyDown={onPanelKey}>
        <p className="px-4 pb-2 font-display text-xl font-semibold sm:hidden" aria-hidden="true">
          {title ?? label}
        </p>
        <div role="menu" aria-label={title ?? label}>
          <MenuContext.Provider value={{ open, close: hide }}>{children}</MenuContext.Provider>
        </div>
      </div>
    </>
  )
}

const row =
  'flex w-full min-h-[46px] items-center gap-3.5 px-4 py-2 text-left font-body text-[15px] leading-[1.35] hover:bg-surface-container-highest focus-visible:bg-surface-container-highest focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-secondary-container'

// `to` makes it a link, otherwise onClick runs. `confirm` asks for a second
// tap first, in those words.
export function MenuItem({ icon, children, sub, to, onClick, confirm, danger = false }) {
  const { open, close } = useContext(MenuContext)
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!open) setArmed(false)
  }, [open])

  const body = (
    <>
      <Icon name={icon} />
      <span className="min-w-0 flex-1">
        {armed ? confirm : children}
        {sub && <span className="block text-sm text-on-surface-variant">{sub}</span>}
      </span>
    </>
  )
  const tone = danger || armed ? 'text-error' : 'text-on-surface'
  if (to)
    return (
      <Link role="menuitem" tabIndex={-1} to={to} onClick={() => close()} className={`${row} ${tone}`}>
        {body}
      </Link>
    )
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={() => {
        if (confirm && !armed) return setArmed(true)
        close(true)
        onClick()
      }}
      className={`${row} ${tone}`}
    >
      {body}
    </button>
  )
}

export const MenuLine = () => <hr aria-hidden="true" className="my-1.5 border-outline-variant" />
