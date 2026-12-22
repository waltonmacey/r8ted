// Account settings, reached from the handle menu on #/me. Deleting the account
// lives here, at the bottom and behind a typed confirmation, so it is hard to
// hit by accident.

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useTitle } from '../lib/useTitle'
import Modal from '../components/Modal'
import { openSignIn } from '../components/Nav'

export default function Settings() {
  useTitle('Settings')
  const { firebaseEnabled, ready, user, handle, signOut } = useAuth()
  const [confirmDelete, setConfirmDelete] = useState(false)

  let body
  if (!firebaseEnabled) body = <p className="mt-6 font-body text-on-surface-variant">Accounts are off in this copy of R8ted.</p>
  else if (!ready) body = null
  else if (!user)
    body = (
      <p className="mt-6 font-body text-on-surface-variant">
        <button onClick={() => openSignIn()} className="focus-ring font-semibold text-on-surface underline underline-offset-2">
          Sign in
        </button>{' '}
        to see your settings.
      </p>
    )
  else
    body = (
      <>
        <section className="mt-8 border-t border-outline-variant pt-5">
          <h2 className="eyebrow">Account</h2>
          <p className="mt-3 font-body text-on-surface">{handle ? `@${handle}` : 'No handle yet'}</p>
          <button
            onClick={signOut}
            className="focus-ring mt-4 min-h-11 rounded border border-outline-variant px-4 font-ui text-sm font-semibold text-on-surface hover:bg-surface-container-high"
          >
            Sign out
          </button>
        </section>

        <section className="mt-16 border-t border-outline-variant pt-5">
          <h2 className="eyebrow">Delete account</h2>
          <p className="mt-3 max-w-xl font-body text-sm text-on-surface-variant">
            Permanently deletes every list you made and frees your handle. This can't be undone.
          </p>
          <button
            onClick={() => setConfirmDelete(true)}
            className="focus-ring mt-4 min-h-11 font-ui text-sm font-semibold text-error underline underline-offset-2"
          >
            Delete my account
          </button>
        </section>
        {confirmDelete && <DeleteAccount onClose={() => setConfirmDelete(false)} />}
      </>
    )

  return (
    <div className="py-12">
      <p className="eyebrow">
        <Link to="/me" className="focus-ring hover:text-on-surface">
          Me
        </Link>{' '}
        / Settings
      </p>
      <h1 className="mt-3 font-display text-headline-lg-mobile sm:text-headline-lg">Settings</h1>
      {body}
    </div>
  )
}

const WORD = 'DELETE'

function DeleteAccount({ onClose }) {
  const { deleteAccount, handle } = useAuth()
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = typed.trim().toUpperCase() === WORD

  async function run() {
    if (!ok) return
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
      <label className="mt-4 block font-body text-sm text-on-surface">
        Type {WORD} to confirm
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="focus-ring mt-2 block w-full rounded border border-outline-variant bg-surface-container px-3 py-2 font-ui text-base text-on-surface"
        />
      </label>
      {error && <p className="mt-3 font-body text-xs text-error">{error}</p>}
      <div className="mt-5 flex gap-3">
        <button
          onClick={run}
          disabled={!ok || busy}
          className="focus-ring rounded bg-error px-4 py-2 font-ui text-sm font-semibold text-primary-container disabled:opacity-40"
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
