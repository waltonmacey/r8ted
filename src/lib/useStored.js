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
import { getStorage, writeCount } from './storage'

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

// Lists fetched this visit, shared by every page so moving around doesn't
// download them again. An entry is reused while it is young, nobody has saved
// since (writeCount) and the same account is signed in (auth version).
// Every list ("all") also answers any narrower scope: pages filter themselves.
const FRESH_MS = 3 * 60000
const memory = new Map() // `${who}|${key}` -> { at, writes, version, lists }

function remembered(who, key, version) {
  const hit = (k) => {
    const m = memory.get(`${who}|${k}`)
    return m && m.version === version && m.writes === writeCount() && Date.now() - m.at < FRESH_MS ? m.lists : null
  }
  return hit(key) ?? (key === 'all' ? null : hit('all'))
}

// useLists() is every list a visitor may see. useLists(scope) asks for less:
// your own lists plus { subIds } and/or { myCatalogs } (storage getScoped).
// The fourth value is false until this account's lists have arrived once.
export function useLists(scope) {
  const { ready, version, user } = useAuth()
  const who = user?.uid ?? 'anon'
  const key = scope ? JSON.stringify(scope) : 'all'
  const [lists, setLists] = useState(() => {
    const m = remembered(who, key, version)
    if (m) return m
    const c = readCache()
    // Before auth settles we don't know who is looking; the last account this
    // browser used is the best guess. After, only that account's copy.
    return c && (!ready || c.who === who) ? c.lists : []
  })
  const [loadedFor, setLoadedFor] = useState(() => (remembered(who, key, version) ? `${who}|${key}` : null))
  const load = useCallback(
    (force) => {
      if (!ready) return
      const m = !force && remembered(who, key, version)
      if (m) {
        setLists(m)
        setLoadedFor(`${who}|${key}`)
        return
      }
      const writes = writeCount()
      const storage = getStorage()
      ;(key === 'all' ? storage.getLists() : storage.getScoped(JSON.parse(key))).then((ls) => {
        memory.set(`${who}|${key}`, { at: Date.now(), writes, version, lists: ls })
        setLists(ls)
        setLoadedFor(`${who}|${key}`)
        if (key === 'all') writeCache(who, ls)
      })
    },
    [ready, who, key, version]
  )
  useEffect(() => load(false), [load])
  const reload = useCallback(() => load(true), [load])
  return [lists, setLists, reload, loadedFor === `${who}|${key}`]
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
  memory.clear()
  mine = { who: null, set: null, loading: false }
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    /* ignore */
  }
}

// ---- follows ----
// Who you follow, loaded once per sign-in and shared by every page. Following
// or unfollowing updates it straight away and bumps `rev`, so follow lists on
// screen reload.
let mine = { who: null, set: null, loading: false }
let rev = 0
const listeners = new Set()
const notify = () => listeners.forEach((fn) => fn())

function useFollowTick() {
  const [, tick] = useState(0)
  useEffect(() => {
    const fn = () => tick((n) => n + 1)
    listeners.add(fn)
    return () => listeners.delete(fn)
  }, [])
  return rev
}

// { following: Set of handles (null while loading or signed out), canFollow, toggle(handle) }
export function useMyFollowing() {
  const { ready, user, handle } = useAuth()
  const who = ready && user && handle ? user.uid : null
  useFollowTick()
  useEffect(() => {
    if (!who || (mine.who === who && (mine.set || mine.loading))) return
    mine = { who, set: null, loading: true }
    getStorage()
      .myFollowing()
      .catch((err) => {
        console.warn('Could not load who you follow', err)
        return []
      })
      .then((hs) => {
        if (mine.who !== who) return
        mine = { who, set: new Set(hs), loading: false }
        notify()
      })
  }, [who])
  const toggle = useCallback(
    async (h) => {
      if (!who || mine.who !== who || !mine.set) return
      const was = mine.set.has(h)
      const flip = (on) => {
        const next = new Set(mine.set)
        if (on) next.add(h)
        else next.delete(h)
        mine = { ...mine, set: next }
        rev++
        notify()
      }
      flip(!was)
      try {
        await (was ? getStorage().unfollow(h) : getStorage().follow(h))
      } catch (err) {
        flip(was)
        throw err
      } finally {
        rev++
        notify()
      }
    },
    [who]
  )
  return { following: who && mine.who === who ? mine.set : null, canFollow: Boolean(who), toggle }
}

// Someone's follow lists: { following: [{ handle, at }], followers: [...] },
// undefined while loading, null if it failed.
export function useFollows(handle) {
  const r = useFollowTick()
  const [state, setState] = useState({ key: null, value: undefined })
  const key = `${handle}|${r}`
  useEffect(() => {
    let live = true
    getStorage()
      .getFollows(handle)
      .then((value) => live && setState({ key, value }))
      .catch((err) => {
        console.warn('Could not load follows', err)
        if (live) setState({ key, value: null })
      })
    return () => {
      live = false
    }
  }, [handle, key])
  // Keep showing the last answer for this person while a reload runs.
  return state.key === key || state.key?.startsWith(`${handle}|`) ? state.value : undefined
}

// Public lists of the given people, for their rows. Uses every list already
// in memory when there is a fresh copy, so no extra reads.
export function usePeopleLists(handles) {
  const { ready, version, user } = useAuth()
  const who = user?.uid ?? 'anon'
  const key = handles.join(',')
  const [state, setState] = useState({ key: null, lists: [] })
  useEffect(() => {
    if (!ready || !key) return
    const all = remembered(who, 'all', version)
    const wanted = new Set(key.split(','))
    if (all) {
      setState({ key, lists: all.filter((l) => wanted.has(l.ownerHandle) && l.visibility !== 'private') })
      return
    }
    let live = true
    getStorage()
      .getPeopleLists([...wanted])
      .then((lists) => live && setState({ key, lists }))
      .catch((err) => {
        console.warn('Could not load people', err)
        if (live) setState({ key, lists: [] })
      })
    return () => {
      live = false
    }
  }, [ready, who, version, key])
  return state.key === key ? state.lists : null
}
