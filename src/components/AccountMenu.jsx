// The account control at the top of #/me: "Sign in" when signed out, otherwise
// a menu on the handle (sign out, settings). Deleting the account lives on
// #/settings, out of the way. No Google photo or name is
// shown anywhere (owner decision): just the handle.

import { useAuth } from '../lib/auth'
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
        <MenuItem icon="settings" to="/settings">Settings</MenuItem>
      </Menu>
    </>
  )
}
