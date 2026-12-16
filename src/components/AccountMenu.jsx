// The account control at the top of #/me: "Sign in" when signed out, otherwise
// a menu on the handle (sign out, delete account). No Google photo or name is
// shown anywhere (owner decision): just the handle.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import Modal from './Modal'
import Menu, { MenuItem } from './Menu'
import { openSignIn } from './Nav'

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

export default function AccountMenu() {
  const { firebaseEnabled, ready, user, handle, isAdmin, signOut } = useAuth()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const linkCls = 'focus-ring min-h-11 font-body text-[15px] font-semibold text-on-surface hover:text-white'

  // Local mode: no accounts, just the admin unlock.
  if (!firebaseEnabled)
    return (
      <button onClick={isAdmin ? signOut : () => openSignIn()} className={linkCls}>{isAdmin ? 'Lock admin' : 'Admin'}</button>
    )
  if (!ready) return null
  if (!user) return <button onClick={() => openSignIn()} className={linkCls}>Sign in</button>

  return (
    <>
      <Menu label={handle ? `@${handle}` : 'Account'} title={isAdmin ? 'Account, admin' : 'Account'}>
        <MenuItem icon="out" onClick={signOut}>Sign out</MenuItem>
        <MenuItem icon="bin" danger onClick={() => setConfirmDelete(true)}>Delete account</MenuItem>
      </Menu>
      {confirmDelete && <DeleteAccount onClose={() => setConfirmDelete(false)} />}
    </>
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
      {error && <p className="mt-3 font-body text-xs text-error">{error}</p>}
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
