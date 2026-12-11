// Accounts (roadmap step 3, December 2026). Replaces the owner-only edit gate.
//
// With Firebase configured:
//  - Anyone signs in with Google. The owner (VITE_OWNER_EMAIL) is the admin:
//    curation, notes, featuring, moderation. The owner can also still use the
//    old password sign-in as a fallback.
//  - First sign-in asks for a handle (@name). Handles are fixed once chosen:
//    handles/{handle} -> { uid } guarantees uniqueness, users/{uid} -> { handle }.
//  - Signed out is guest mode: lists are kept in this browser and move to the
//    account on sign-in.
//  - Who may edit a list is per list (canEditList), not a global mode.
// Without Firebase (local mode) there are no accounts: every list is editable
// and "Owner sign-in" simply unlocks the admin pages for this browser.

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { firebaseEnabled, getFirebase, OWNER_EMAIL } from './firebase'
import { getStorage, setSession, GUEST } from './storage'
import { isProfane } from './profanity'
import { clearListCache } from './useStored'

const Ctx = createContext(null)

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/
// Keep in step with firestore.rules.
export const RESERVED_HANDLES = [
  'admin', 'r8ted', 'rated', 'official', 'editorial', 'guest', 'root', 'support', 'help',
  'about', 'api', 'me', 'you', 'mod', 'moderator', 'staff', 'system', 'null', 'undefined',
]

export const PROFANE = "That handle isn't allowed. Try another."

export function handleProblem(h) {
  if (!HANDLE_RE.test(h)) return '3 to 20 characters: lowercase letters, numbers, underscore.'
  if (RESERVED_HANDLES.includes(h)) return 'That handle is reserved.'
  return null
}

export function AuthProvider({ children }) {
  // user: null when signed out; handle: null until chosen.
  const [state, setState] = useState({ ready: !firebaseEnabled, user: null, handle: null })
  const [localAdmin, setLocalAdmin] = useState(false)
  // Bumped whenever who-is-signed-in or what they own changes, so pages refetch.
  const [version, setVersion] = useState(0)
  const bump = useCallback(() => setVersion((v) => v + 1), [])

  // After sign-in with a handle: adopt this browser's guest lists, and for the
  // admin give legacy (pre-accounts) lists an owner.
  const settle = useCallback(async () => {
    const storage = getStorage()
    try {
      await storage.backfillLegacy?.()
    } catch (err) {
      console.warn('Legacy backfill failed', err)
    }
    try {
      await storage.importGuestLists?.()
    } catch (err) {
      console.warn('Guest import failed', err)
    }
    bump()
  }, [bump])

  useEffect(() => {
    if (!firebaseEnabled) return undefined
    let unsub = () => {}
    let live = true
    ;(async () => {
      const { onAuthStateChanged } = await import('firebase/auth')
      const { doc, getDoc } = await import('firebase/firestore')
      const { auth, db } = await getFirebase()
      unsub = onAuthStateChanged(auth, async (u) => {
        if (!u) {
          setSession({})
          if (live) setState({ ready: true, user: null, handle: null })
          bump()
          return
        }
        const isAdmin = Boolean(OWNER_EMAIL && u.email === OWNER_EMAIL)
        const snap = await getDoc(doc(db, 'users', u.uid)).catch(() => null)
        const handle = snap?.exists() ? snap.data().handle : null
        setSession({ uid: u.uid, handle, isAdmin })
        if (!live) return
        setState({ ready: true, user: { uid: u.uid, email: u.email, name: u.displayName, isAdmin }, handle })
        // The admin's legacy backfill needs only the uid, so it runs even
        // before a handle exists (the new rules may not be published yet).
        if (handle || isAdmin) settle()
        else bump()
      })
    })()
    return () => {
      live = false
      unsub()
    }
  }, [bump, settle])

  async function signInWithGoogle() {
    try {
      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth')
      const { auth } = await getFirebase()
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
      return { ok: true }
    } catch (err) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request')
        return { ok: false, error: '' }
      return { ok: false, error: err?.message || 'Sign-in failed.' }
    }
  }

  // The pre-accounts password gate, kept as the owner's fallback.
  async function signInOwner(email, password) {
    if (!firebaseEnabled) {
      setLocalAdmin(true)
      return { ok: true }
    }
    try {
      const { signInWithEmailAndPassword } = await import('firebase/auth')
      const { auth } = await getFirebase()
      await signInWithEmailAndPassword(auth, email, password)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err?.message || 'Sign-in failed.' }
    }
  }

  async function signOut() {
    if (!firebaseEnabled) {
      setLocalAdmin(false)
      return
    }
    const { signOut: out } = await import('firebase/auth')
    const { auth } = await getFirebase()
    clearListCache()
    await out(auth)
  }

  // One transaction: the handle doc must not exist yet, and the user doc is
  // written alongside it, so two people can never take the same name.
  async function claimHandle(raw) {
    const h = raw.trim().toLowerCase()
    const problem = handleProblem(h)
    if (problem) return { ok: false, error: problem }
    if (await isProfane(h)) return { ok: false, error: PROFANE }
    try {
      const { doc, runTransaction, serverTimestamp } = await import('firebase/firestore')
      const { db } = await getFirebase()
      const uid = state.user.uid
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'handles', h)
        if ((await tx.get(ref)).exists()) throw new Error('taken')
        tx.set(ref, { uid })
        tx.set(doc(db, 'users', uid), { handle: h, createdAt: serverTimestamp() })
      })
      setSession({ uid, handle: h, isAdmin: state.user.isAdmin })
      setState((s) => ({ ...s, handle: h }))
      await settle()
      return { ok: true }
    } catch (err) {
      if (err?.message === 'taken') return { ok: false, error: `@${h} is taken.` }
      return { ok: false, error: err?.message || 'Could not save the handle.' }
    }
  }

  async function isHandleFree(raw) {
    const h = raw.trim().toLowerCase()
    if (handleProblem(h)) return false
    try {
      const { doc, getDoc } = await import('firebase/firestore')
      const { db } = await getFirebase()
      return !(await getDoc(doc(db, 'handles', h))).exists()
    } catch {
      return true // unknown; the transaction has the final word
    }
  }

  // Deletes the user's lists, handle and profile, then the sign-in itself.
  // Google accounts confirm with a fresh popup first, because Firebase only
  // deletes a recently signed-in user and a failure halfway would leave an
  // account with no lists.
  async function deleteAccount() {
    try {
      const authFns = await import('firebase/auth')
      const { doc, deleteDoc } = await import('firebase/firestore')
      const { auth, db } = await getFirebase()
      const u = auth.currentUser
      if (!u) return { ok: false, error: 'Not signed in.' }
      if (u.providerData.some((p) => p.providerId === 'google.com')) {
        await authFns.reauthenticateWithPopup(u, new authFns.GoogleAuthProvider())
      }
      await getStorage().deleteAllMine()
      if (state.handle) await deleteDoc(doc(db, 'handles', state.handle))
      await deleteDoc(doc(db, 'users', u.uid))
      await authFns.deleteUser(u)
      clearListCache()
      return { ok: true }
    } catch (err) {
      if (err?.code === 'auth/popup-closed-by-user') return { ok: false, error: '' }
      return { ok: false, error: err?.message || 'Could not delete the account.' }
    }
  }

  const user = state.user
  const isAdmin = firebaseEnabled ? Boolean(user?.isAdmin) : localAdmin

  // Per-list edit rights. Local mode: everything. Signed in: your own lists
  // (and, for the admin, legacy lists that have no owner yet). Signed out:
  // the guest lists in this browser.
  function canEditList(list) {
    if (!list) return false
    if (!firebaseEnabled) return true
    if (!user) return list.ownerId === GUEST
    if (list.ownerId === user.uid) return true
    return isAdmin && !list.ownerId
  }

  const value = {
    firebaseEnabled,
    ready: state.ready,
    user,
    handle: state.handle,
    needsHandle: Boolean(firebaseEnabled && user && !state.handle),
    isAdmin,
    version,
    canEditList,
    signInWithGoogle,
    signInOwner,
    signOut,
    claimHandle,
    isHandleFree,
    deleteAccount,
    refresh: bump,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  return useContext(Ctx)
}
