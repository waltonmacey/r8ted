// Data hooks that wait for auth to settle and refetch when the signed-in user
// changes: a private list is only readable once Firebase knows who is asking.
//
// Speed: every browse page needs every list, and a cold load waits on the
// Firebase SDK, the auth check and two queries. useLists shows the last result
// this browser saw straight away (kept per account in localStorage), then
// swaps in the fresh one. The cache is only ever read for display: nothing
// saves a list that came out of it.

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './auth'
import { getStorage } from './storage'

const CACHE_KEY = 'r8ted:lists-cache:v1'
const MAX_BYTES = 2_000_000

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || null
  } catch {
    return null
  }
}

function writeCache(who, lists) {
  try {
    const text = JSON.stringify({ who, lists })
    if (text.length > MAX_BYTES) localStorage.removeItem(CACHE_KEY)
    else localStorage.setItem(CACHE_KEY, text)
  } catch {
    // Storage full or blocked: the cache is optional.
  }
}

// Keep the saved copy in step with a small change, so the next page doesn't
// flash the old version first.
export function patchListCache(change) {
  const c = readCache()
  if (c) writeCache(c.who, c.lists.map(change))
}

// The fourth value is false until this account's lists have arrived once.
export function useLists() {
  const { ready, version, user } = useAuth()
  const who = user?.uid ?? 'anon'
  const [lists, setLists] = useState(() => {
    const c = readCache()
    // Before auth settles we don't know who is looking; the last account this
    // browser used is the best guess. After, only that account's copy.
    return c && (!ready || c.who === who) ? c.lists : []
  })
  const [loadedFor, setLoadedFor] = useState(null)
  const reload = useCallback(() => {
    if (!ready) return
    getStorage()
      .getLists()
      .then((ls) => {
        setLists(ls)
        setLoadedFor(who)
        writeCache(who, ls)
      })
  }, [ready, who])
  useEffect(reload, [reload, version])
  return [lists, setLists, reload, loadedFor === who]
}

// A public profile: { exists, lists } once loaded, undefined while loading,
// null if it could not be read. Public lists need no sign-in, so this doesn't
// wait for auth.
export function useProfile(handle) {
  const [state, setState] = useState({ handle: null, profile: undefined })
  useEffect(() => {
    let live = true
    getStorage()
      .getProfile(handle)
      .then((profile) => live && setState({ handle, profile }))
      .catch((err) => {
        console.warn('Could not load profile', err)
        if (live) setState({ handle, profile: null })
      })
    return () => {
      live = false
    }
  }, [handle])
  return state.handle === handle ? state.profile : undefined
}

// undefined while loading, null when missing or not readable.
export function useStoredList(listId) {
  const { ready, version } = useAuth()
  const [list, setList] = useState(undefined)
  const reload = useCallback(() => {
    if (ready) getStorage().getList(listId).then(setList)
  }, [ready, listId])
  useEffect(reload, [reload, version])
  return [list, setList, reload]
}

// Clear the cached lists, e.g. on sign-out or account deletion.
export function clearListCache() {
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    /* ignore */
  }
}
