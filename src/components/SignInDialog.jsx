// Sign-in dialog (accounts, December 2026). Google is the only public way in.
// The owner's old password gate survives behind "Owner sign-in" as a fallback
// (it was PasswordGate.jsx: OWNER_EMAIL is a build constant, so only the
// password is typed). Without Firebase there is nothing to sign in to, so the
// dialog just unlocks the admin pages for this browser.
//
// Renders as a sibling of the nav header, never inside it: the header's
// backdrop-filter would make it the containing block for this fixed overlay
// (see the note in Nav.jsx).

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { OWNER_EMAIL } from '../lib/firebase'

export default function SignInDialog({ onClose, reason }) {
  const { signInWithGoogle, signInOwner, firebaseEnabled } = useAuth()
  const [ownerMode, setOwnerMode] = useState(!firebaseEnabled)
  const needsEmail = firebaseEnabled && !OWNER_EMAIL
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const first = useRef(null)

  useEffect(() => {
    first.current?.focus()
  }, [ownerMode])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function run(fn) {
    setBusy(true)
    setError('')
    const res = await fn()
    setBusy(false)
    if (res.ok) onClose()
    else setError(res.error)
  }

  return (
    <Modal onClose={onClose} label="Sign in">
      <h2 className="font-display text-headline-md font-semibold">{ownerMode && !firebaseEnabled ? 'Admin' : 'Sign in'}</h2>
      {reason && <p className="mt-2 font-body text-sm text-on-surface-variant">{reason}</p>}
      {!ownerMode ? (
        <>
          <p className="mt-2 font-body text-sm text-on-surface-variant">
            Keep your rankings on every device and share them with a link.
          </p>
          <button
            ref={first}
            onClick={() => run(signInWithGoogle)}
            disabled={busy}
            className="focus-ring mt-5 flex w-full items-center justify-center gap-3 rounded border border-outline-variant bg-on-surface px-4 py-3 font-ui text-sm font-semibold text-background hover:opacity-90 disabled:opacity-50"
          >
            <GoogleMark />
            {busy ? 'Waiting for Google' : 'Continue with Google'}
          </button>
        </>
      ) : firebaseEnabled ? (
        <div className="mt-4 space-y-3">
          {needsEmail ? (
            <input
              ref={first}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Owner email"
              autoComplete="username"
              className={inp}
            />
          ) : (
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-on-surface-variant">{OWNER_EMAIL}</p>
          )}
          <input
            ref={needsEmail ? undefined : first}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && run(() => signInOwner(needsEmail ? email.trim() : OWNER_EMAIL, password))}
            placeholder="Password"
            autoComplete="current-password"
            className={inp}
          />
          <button
            onClick={() => run(() => signInOwner(needsEmail ? email.trim() : OWNER_EMAIL, password))}
            disabled={busy}
            className="focus-ring btn-primary disabled:opacity-50"
          >
            {busy ? 'Checking' : 'Sign in'}
          </button>
        </div>
      ) : (
        <>
          <p className="mt-3 font-body text-sm text-on-surface-variant">
            Firebase is not configured, so there are no accounts and every list lives in this browser. Unlock the
            admin pages (images, curation, notes) for this browser?
          </p>
          <button ref={first} onClick={() => run(() => signInOwner())} className="focus-ring btn-primary mt-5">
            Unlock
          </button>
        </>
      )}
      {error && <p className="mt-3 font-mono text-xs text-error">{error}</p>}
      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          onClick={onClose}
          className="focus-ring py-2 font-ui text-sm text-on-surface-variant hover:text-on-surface"
        >
          Cancel
        </button>
        {firebaseEnabled && (
          <button
            onClick={() => {
              setOwnerMode((m) => !m)
              setError('')
            }}
            className="focus-ring font-mono text-[11px] uppercase tracking-widest text-outline hover:text-on-surface-variant"
          >
            {ownerMode ? 'Back to Google' : 'Owner sign-in'}
          </button>
        )}
      </div>
    </Modal>
  )
}

export function Modal({ onClose, label, children }) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        className="w-full max-w-sm rounded border border-outline-variant bg-surface-container p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.4-4.6 7l7.4 5.8c4.3-4 6.9-9.9 6.9-17.3z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}

export const inp =
  'focus-ring w-full border border-outline-variant bg-background px-3 py-2 font-body text-sm text-on-surface placeholder:text-on-surface-variant'
