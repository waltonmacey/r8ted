// Nav account control: "Sign in" when signed out, otherwise an initials badge
// and handle that open a small menu (sign out, delete account). No Google
// photo or name is shown anywhere (owner decision): just the handle.

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Modal } from './SignInDialog'

export function Initials({ handle, size = 28 }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high font-ui font-bold uppercase text-on-surface"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {(handle || '?').slice(0, 1)}
    </span>
  )
}

export default function AccountMenu({ onSignIn }) {
  const { firebaseEnabled, user, handle, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (e) => !box.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  const linkCls =
    'focus-ring font-mono text-label-mono uppercase tracking-widest text-on-surface-variant hover:text-secondary-container'

  // Local mode: no accounts, just the admin unlock.
  if (!firebaseEnabled)
    return isAdmin ? (
      <button onClick={signOut} className={linkCls}>Lock admin</button>
    ) : (
      <button onClick={onSignIn} className={linkCls}>Admin</button>
    )

  if (!user)
    return (
      <button onClick={onSignIn} className={linkCls}>
        Sign in
      </button>
    )

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="focus-ring flex items-center gap-2 font-mono text-label-mono tracking-widest text-on-surface-variant hover:text-on-surface"
      >
        <Initials handle={handle} />
        <span className="hidden sm:inline">{handle ? `@${handle}` : 'Account'}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-56 rounded border border-outline-variant bg-surface-container py-1 shadow-lg"
        >
          <p className="border-b border-outline-variant px-4 py-2 font-mono text-[11px] text-outline">
            {handle ? `@${handle}` : 'No handle yet'}
            {isAdmin && ' / admin'}
          </p>
          <MenuItem onClick={() => { setOpen(false); navigate('/me') }}>Your lists</MenuItem>
          <MenuItem onClick={() => { setOpen(false); signOut() }}>Sign out</MenuItem>
          <MenuItem danger onClick={() => { setOpen(false); setConfirmDelete(true) }}>Delete account</MenuItem>
        </div>
      )}
      {confirmDelete && <DeleteAccount onClose={() => setConfirmDelete(false)} />}
    </div>
  )
}

function MenuItem({ children, onClick, danger }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={`focus-ring block w-full px-4 py-2 text-left font-ui text-sm hover:bg-surface-container-high ${
        danger ? 'text-error' : 'text-on-surface'
      }`}
    >
      {children}
    </button>
  )
}

function DeleteAccount({ onClose }) {
  const { deleteAccount, handle } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run() {
    setBusy(true)
    setError('')
    const res = await deleteAccount()
    setBusy(false)
    if (res.ok) {
      onClose()
      navigate('/')
    } else setError(res.error)
  }
  return (
    <Modal onClose={onClose} label="Delete account">
      <h2 className="font-display text-headline-md font-semibold">Delete your account?</h2>
      <p className="mt-2 font-body text-sm text-on-surface-variant">
        This permanently deletes every list you made{handle ? `, frees @${handle},` : ''} and removes your sign-in.
        It can't be undone. Google will ask you to confirm it's you.
      </p>
      {error && <p className="mt-3 font-mono text-xs text-error">{error}</p>}
      <div className="mt-5 flex gap-3">
        <button
          onClick={run}
          disabled={busy}
          className="focus-ring rounded bg-error px-4 py-2 font-ui text-sm font-semibold text-primary-container disabled:opacity-50"
        >
          {busy ? 'Deleting' : 'Delete everything'}
        </button>
        <button onClick={onClose} className="focus-ring px-4 py-2 font-ui text-sm text-on-surface-variant hover:text-on-surface">
          Cancel
        </button>
      </div>
    </Modal>
  )
}
