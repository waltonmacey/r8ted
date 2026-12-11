// First sign-in: pick a handle. Handles are fixed once chosen (owner decision,
// December 2026; renaming may come with profiles), so the dialog says so. It
// cannot be dismissed, only completed or abandoned by signing out.

import { useEffect, useRef, useState } from 'react'
import { useAuth, handleProblem, PROFANE } from '../lib/auth'
import { isProfane } from '../lib/profanity'
import { Modal, inp } from './SignInDialog'

function suggest(user) {
  const base = (user?.name || user?.email?.split('@')[0] || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20)
  return base.length >= 3 ? base : ''
}

export default function HandleDialog() {
  const { user, claimHandle, isHandleFree, signOut } = useAuth()
  const [value, setValue] = useState(() => suggest(user))
  const [status, setStatus] = useState(null) // null | 'free' | 'taken' | 'profane'
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const h = value.trim().toLowerCase()
  const problem = h ? handleProblem(h) : null

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  // Live availability, debounced.
  useEffect(() => {
    setStatus(null)
    if (!h || problem) return undefined
    let live = true
    const t = setTimeout(async () => {
      if (await isProfane(h)) {
        if (live) setStatus('profane')
        return
      }
      const free = await isHandleFree(h)
      if (live) setStatus(free ? 'free' : 'taken')
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h, problem])

  async function submit() {
    if (!h || problem || busy) return
    setBusy(true)
    setError('')
    const res = await claimHandle(h)
    setBusy(false)
    if (!res.ok) setError(res.error)
  }

  return (
    <Modal onClose={() => {}} label="Choose a handle">
      <h2 className="font-display text-headline-md font-semibold">Choose a handle</h2>
      <p className="mt-2 font-body text-sm text-on-surface-variant">
        It shows on your public lists instead of your name. You can't change it later.
      </p>
      <div className="mt-4 flex items-center gap-2">
        <span className="font-mono text-on-surface-variant">@</span>
        <input
          ref={input}
          value={value}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          maxLength={20}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="your_handle"
          className={inp}
        />
      </div>
      <p className="mt-2 min-h-[1rem] font-mono text-[11px]">
        {problem ? (
          <span className="text-on-surface-variant">{problem}</span>
        ) : status === 'free' ? (
          <span className="text-secondary-container">@{h} is available</span>
        ) : status === 'profane' ? (
          <span className="text-error">{PROFANE}</span>
        ) : status === 'taken' ? (
          <span className="text-error">@{h} is taken</span>
        ) : null}
      </p>
      {error && <p className="mt-2 font-mono text-xs text-error">{error}</p>}
      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          onClick={submit}
          disabled={!h || Boolean(problem) || status === 'taken' || status === 'profane' || busy}
          className="focus-ring btn-primary disabled:opacity-40"
        >
          {busy ? 'Saving' : 'Save handle'}
        </button>
        <button
          onClick={signOut}
          className="focus-ring font-mono text-[11px] uppercase tracking-widest text-outline hover:text-on-surface-variant"
        >
          Sign out
        </button>
      </div>
    </Modal>
  )
}
