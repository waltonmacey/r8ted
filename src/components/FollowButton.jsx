// Follow / Following for one person. Signed out, it asks you to sign in.
// Hidden on your own name and while who you follow is still loading.

import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { useMyFollowing } from '../lib/useStored'
import { openSignIn } from './Nav'

export default function FollowButton({ handle, size = 'md', className = '' }) {
  const { user, handle: me, firebaseEnabled } = useAuth()
  const { following, canFollow, toggle } = useMyFollowing()
  const [error, setError] = useState('')
  if (!firebaseEnabled || handle === me) return null
  if (user && !me) return null // still choosing a handle
  if (canFollow && !following) return <span className={`inline-block ${size === 'sm' ? 'h-11 w-[6.5rem]' : 'h-12 w-28'}`} aria-hidden="true" />
  const on = Boolean(following?.has(handle))
  async function click() {
    if (!canFollow) return openSignIn(`Sign in to follow @${handle}.`)
    setError('')
    try {
      await toggle(handle)
    } catch (err) {
      setError(err?.message || "Couldn't save. Try again.")
      setTimeout(() => setError(''), 4000)
    }
  }
  const look = on
    ? 'border border-outline text-on-surface hover:border-on-surface-variant'
    : 'border border-secondary-container bg-secondary-container text-primary-container hover:bg-secondary'
  return (
    <span className={`relative inline-flex ${className}`}>
      <button
        type="button"
        onClick={click}
        aria-pressed={on}
        aria-label={`${on ? 'Following' : 'Follow'} @${handle}`}
        className={`focus-ring inline-flex items-center justify-center rounded font-body font-semibold ${
          size === 'sm' ? 'min-h-11 min-w-[6.5rem] px-3.5 text-[14px]' : 'min-h-12 min-w-28 px-5 text-[15px]'
        } ${look}`}
      >
        {on ? 'Following' : 'Follow'}
      </button>
      <span role="status" className={error ? 'absolute right-0 top-full z-10 mt-1 w-56 rounded bg-surface-container-high p-2 font-body text-[13px] text-on-surface' : 'sr-only'}>
        {error}
      </span>
    </span>
  )
}
