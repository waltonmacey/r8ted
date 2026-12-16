// Every pop-up on the site. A native <dialog> opened with showModal(), so the
// browser keeps Tab inside it, makes the page behind it inert, and gives focus
// back to whatever opened it.
//
// The dialog itself is the full-screen dimmed backdrop and lays out the panel
// inside it. Put data-autofocus on the control that should get focus first;
// without one the browser picks the first control.
//
// onClose runs on Escape and on a click outside. Leave it out for a pop-up
// that can't be dismissed.

import { useLayoutEffect, useRef } from 'react'

export default function Modal({ onClose, label, labelledBy, sheet = false, className = 'max-w-sm p-6', children }) {
  const ref = useRef(null)
  const pressedOutside = useRef(false)

  useLayoutEffect(() => {
    const d = ref.current
    d.showModal()
    d.querySelector('[data-autofocus]')?.focus()
    // Closing before React removes it is what returns focus to the opener.
    return () => d.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      aria-labelledby={labelledBy}
      className={`modal flex justify-center ${sheet ? 'items-end p-4 sm:items-center' : 'items-center p-5'}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose?.()
      }}
      // Browsers close on a second Escape even when the first was refused.
      onClose={(e) => {
        const d = e.currentTarget
        if (e.target !== d || d.open || !d.isConnected) return
        if (onClose) onClose()
        else d.showModal()
      }}
      // Press and release must both land outside, so dragging a text selection
      // out of a field doesn't close the pop-up.
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (pressedOutside.current && e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className={`max-h-full w-full overflow-y-auto rounded border border-outline-variant bg-surface-container ${className}`}>
        {children}
      </div>
    </dialog>
  )
}
