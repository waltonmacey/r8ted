// Storage adapter. Interface: getLists(), getScoped(scope), getList(id), getProfile(handle), saveList(list),
// deleteList(id), all async, plus listsOwnedBy / importGuestLists /
// deleteAllMine / backfillLegacy for the account flows, and the follow calls
// getFollows / myFollowing / getPeopleLists / follow / unfollow.
//
// A list document: { id, title, tagline, domainId, subId, scoreLabels[4],
//   catalogId, entries: [{ id, name, blurb, keyStat, imageUrl, scores, catalogItemRef }],
//   duels: [{ a, b, winner, mode, ts }],
//   ownerId, ownerHandle, visibility: 'public'|'private', editorial, featured,
//   cardSpot (1 to 8 when its #1 is on the owner's trading card),
//   createdAt, updatedAt }
// catalogItemRef is `${catalogId}:${itemId}`. Older lists stored the item name
// in place of the id; reads upgrade those (see upgradeRefs) and the next save
// persists the upgrade.
//
// ACCOUNTS (step 3, December 2026). With Firebase configured:
//  - Signed in, lists live in Firestore under the user's uid. Reads are
//    "every public list" plus "everything I own"; the admin reads everything.
//  - Signed out (guest), new lists are kept in this browser under GUEST_KEY
//    with ownerId 'guest'. Signing in moves them to the account
//    (importGuestLists).
//  - `editorial` marks the owner's lists: the official, curated face of the
//    site. Only the admin may set it or `featured` (firestore.rules).
// Without Firebase everything is localStorage, as before, and there are no
// accounts.
//
// The auth layer tells this module who is signed in through setSession(), so
// pages keep calling getStorage() without threading the user through.

import { firebaseEnabled, getFirebase } from './firebase'
import { SEED_LISTS } from './seed'
import { loadCatalogs, upgradeRefs } from './catalogLoader'
import { resolveSubId } from './taxonomy'

export const LS_KEY = 'r8ted:lists:v1'
export const GUEST_KEY = 'r8ted:guest-lists:v1'
export const GUEST = 'guest'
const SEED_FLAG = 'r8ted:seeded:v1'
const TAXONOMY_MIGRATION_FLAG = 'r8ted:migrated:taxonomy-4x4'
const BACKFILL_FLAG = 'r8ted:backfill-done:v1'

let session = { uid: null, handle: null, isAdmin: false }
export function setSession(next) {
  session = { uid: null, handle: null, isAdmin: false, ...next }
}
export function getSession() {
  return session
}

function readKey(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || []
  } catch {
    return []
  }
}
function writeKey(key, lists) {
  localStorage.setItem(key, JSON.stringify(lists))
}

// A small keyed store on top of localStorage, used for both the no-Firebase
// mode (LS_KEY) and guest lists (GUEST_KEY).
function localStore(key) {
  return {
    all: () => readKey(key),
    get: (id) => readKey(key).find((l) => l.id === id) || null,
    put(list) {
      const all = readKey(key)
      const i = all.findIndex((l) => l.id === list.id)
      if (i >= 0) all[i] = list
      else all.push(list)
      writeKey(key, all)
      return list
    },
    remove(id) {
      writeKey(key, readKey(key).filter((l) => l.id !== id))
    },
    clear() {
      localStorage.removeItem(key)
    },
  }
}

// Trading card spots (lib/card.js), id -> 1 to 8 or null. Only that field is
// written, so it can't overwrite a list with an older copy, and updatedAt is
// left alone because the list itself hasn't changed.
function putSpots(store, spots) {
  for (const [id, spot] of spots) {
    const list = store.get(id)
    if (!list) continue
    const { cardSpot, ...rest } = list
    store.put(spot ? { ...rest, cardSpot: spot } : rest)
  }
}

function localAdapter() {
  const store = localStore(LS_KEY)
  // One-time seed so a fresh install shows the point guards list immediately.
  if (!localStorage.getItem(SEED_FLAG)) {
    if (store.all().length === 0) writeKey(LS_KEY, SEED_LISTS)
    localStorage.setItem(SEED_FLAG, '1')
  }
  // One-time migration to the locked 4x4 taxonomy (2026-08-10 handoff).
  if (!localStorage.getItem(TAXONOMY_MIGRATION_FLAG)) {
    const all = store.all()
    const pg = all.find(
      (l) => l.id === 'seed-point-guards' || (l.catalogId === 'point-guards' && l.domainId === 'leisure')
    )
    if (pg) {
      pg.domainId = 'food-sports'
      pg.subId = 'athletes-legends'
      pg.scoreLabels = ['Peak', 'Longevity', 'Accolades', 'Impact']
      writeKey(LS_KEY, all)
    }
    localStorage.setItem(TAXONOMY_MIGRATION_FLAG, '1')
  }
  return {
    kind: 'local',
    async getLists() {
      return store.all()
    },
    async getList(id) {
      return store.get(id)
    },
    async getScoped() {
      return store.all()
    },
    async getProfile(handle) {
      const lists = store.all().filter((l) => l.ownerHandle === handle && l.visibility !== 'private')
      return { exists: lists.length > 0, lists }
    },
    async saveList(list) {
      return store.put(stamp(list))
    },
    async deleteList(id) {
      store.remove(id)
    },
    async saveCardSpots(spots) {
      putSpots(store, spots)
    },
    // No accounts without Firebase, so nobody follows anyone.
    async getFollows() {
      return { following: [], followers: [] }
    },
    async myFollowing() {
      return []
    },
    async getPeopleLists(handles) {
      return store.all().filter((l) => handles.includes(l.ownerHandle) && l.visibility !== 'private')
    },
    async follow() {},
    async unfollow() {},
  }
}

function firestoreAdapter() {
  const guest = localStore(GUEST_KEY)
  async function f() {
    const { db } = await getFirebase()
    const fns = await import('firebase/firestore')
    return { db, ...fns }
  }
  const COL = 'lists'
  const FOLLOWS = 'follows'
  const fromSnap = (snaps) => snaps.flatMap((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))

  async function remoteLists() {
    const { db, collection, getDocs, query, where } = await f()
    const col = collection(db, COL)
    // The admin can read every list (moderation, and the legacy lists that
    // have no visibility yet). Everyone else: public lists plus their own,
    // as two queries, because Firestore rules only allow queries they can
    // prove safe.
    if (session.isAdmin) return fromSnap([await getDocs(col)])
    const queries = [getDocs(query(col, where('visibility', '==', 'public')))]
    if (session.uid) queries.push(getDocs(query(col, where('ownerId', '==', session.uid))))
    const byId = new Map()
    for (const l of fromSnap(await Promise.all(queries))) byId.set(l.id, l)
    return [...byId.values()]
  }

  return {
    kind: 'firestore',
    async getLists() {
      const remote = await remoteLists().catch((err) => {
        console.warn('Could not load lists', err)
        return []
      })
      return [...remote, ...(session.uid ? [] : guest.all())]
    },
    async getList(id) {
      const local = guest.get(id)
      if (local) return local
      try {
        const { db, doc, getDoc } = await f()
        const snap = await getDoc(doc(db, COL, id))
        return snap.exists() ? { id: snap.id, ...snap.data() } : null
      } catch {
        // permission-denied: someone else's private list.
        return null
      }
    },
    // Fewer reads than getLists: your own lists (or this browser's guest
    // lists) plus only the public lists a page needs, by subcategory and/or
    // the catalogs you have lists for. Pages filter further themselves.
    async getScoped({ subIds = [], myCatalogs = false } = {}) {
      const { db, collection, getDocs, query, where } = await f()
      const col = collection(db, COL)
      const own = session.uid ? fromSnap([await getDocs(query(col, where('ownerId', '==', session.uid)))]) : guest.all()
      const pub = []
      const inChunks = (field, ids) => {
        for (let i = 0; i < ids.length; i += 30) pub.push(getDocs(query(col, where('visibility', '==', 'public'), where(field, 'in', ids.slice(i, i + 30)))))
      }
      if (subIds.length) inChunks('subId', subIds)
      if (myCatalogs) inChunks('catalogId', [...new Set(own.map((l) => l.catalogId).filter(Boolean))])
      const byId = new Map()
      for (const l of [...fromSnap(await Promise.all(pub)), ...own]) byId.set(l.id, l)
      return [...byId.values()]
    },

    // A profile page (#/u/:handle): that person's public lists, plus whether
    // the handle exists at all. Only their lists are read, never everyone's.
    async getProfile(handle) {
      const { db, collection, doc, getDoc, getDocs, query, where } = await f()
      const [snap, taken] = await Promise.all([
        getDocs(query(collection(db, COL), where('visibility', '==', 'public'), where('ownerHandle', '==', handle))),
        getDoc(doc(db, 'handles', handle)),
      ])
      return { exists: taken.exists() || !snap.empty, lists: fromSnap([snap]) }
    },
    async saveList(list) {
      const next = stamp(list)
      if (next.ownerId === GUEST) return guest.put(next)
      const { db, doc, setDoc } = await f()
      const { id, ...data } = next
      await setDoc(doc(db, COL, id), data)
      return next
    },
    async deleteList(id) {
      if (guest.get(id)) return guest.remove(id)
      const { db, doc, deleteDoc } = await f()
      await deleteDoc(doc(db, COL, id))
    },

    // All or nothing, so a failed save can't leave two lists on one spot.
    async saveCardSpots(spots) {
      if (!session.uid) return putSpots(guest, spots)
      const { db, doc, writeBatch, deleteField } = await f()
      const batch = writeBatch(db)
      for (const [id, spot] of spots) batch.update(doc(db, COL, id), { cardSpot: spot ?? deleteField() })
      await batch.commit()
    },

    // ---- follows (December 2026) ----
    // One-way, like Instagram: follows/{followerUid}_{followedUid} holds both
    // handles. Anyone may read them; only the follower may create one, and
    // either side may remove it (firestore.rules).

    async getFollows(handle) {
      const { db, collection, getDocs, query, where } = await f()
      const col = collection(db, FOLLOWS)
      const [out, inn] = await Promise.all([
        getDocs(query(col, where('followerHandle', '==', handle))),
        getDocs(query(col, where('followedHandle', '==', handle))),
      ])
      const rows = (snap, key) =>
        snap.docs
          .map((d) => ({ handle: d.data()[key], at: d.data().createdAt?.toMillis?.() ?? 0 }))
          .sort((a, b) => b.at - a.at)
      return { following: rows(out, 'followedHandle'), followers: rows(inn, 'followerHandle') }
    },
    async myFollowing() {
      if (!session.uid) return []
      const { db, collection, getDocs, query, where } = await f()
      const snap = await getDocs(query(collection(db, FOLLOWS), where('followerId', '==', session.uid)))
      return snap.docs.map((d) => d.data().followedHandle)
    },
    // Public lists of a few people, for their rows in a follow list.
    async getPeopleLists(handles) {
      const { db, collection, getDocs, query, where } = await f()
      const col = collection(db, COL)
      const reads = []
      for (let i = 0; i < handles.length; i += 30)
        reads.push(getDocs(query(col, where('visibility', '==', 'public'), where('ownerHandle', 'in', handles.slice(i, i + 30)))))
      return fromSnap(await Promise.all(reads))
    },
    async follow(handle) {
      if (!session.uid || !session.handle) throw new Error('Sign in to follow people.')
      const { db, doc, getDoc, setDoc, serverTimestamp } = await f()
      const taken = await getDoc(doc(db, 'handles', handle))
      if (!taken.exists()) throw new Error(`No one goes by @${handle}.`)
      const uid = taken.data().uid
      await setDoc(doc(db, FOLLOWS, `${session.uid}_${uid}`), {
        followerId: session.uid,
        followerHandle: session.handle,
        followedId: uid,
        followedHandle: handle,
        createdAt: serverTimestamp(),
      })
    },
    async unfollow(handle) {
      if (!session.uid) return
      const { db, doc, getDoc, deleteDoc } = await f()
      const taken = await getDoc(doc(db, 'handles', handle))
      if (taken.exists()) await deleteDoc(doc(db, FOLLOWS, `${session.uid}_${taken.data().uid}`))
    },

    // ---- account flows ----

    guestLists: () => guest.all(),

    // Move this browser's guest lists into the signed-in account.
    async importGuestLists() {
      const lists = guest.all()
      if (!session.uid || !session.handle || lists.length === 0) return 0
      const { db, doc, setDoc } = await f()
      for (const l of lists) {
        const { id, ...data } = { ...l, ownerId: session.uid, ownerHandle: session.handle, visibility: 'public' }
        data.updatedAt = new Date().toISOString()
        await setDoc(doc(db, COL, id), data)
        guest.remove(id)
      }
      return lists.length
    },

    // Account deletion: every list the user owns.
    async deleteAllMine() {
      const { db, collection, getDocs, query, where, deleteDoc } = await f()
      const snap = await getDocs(query(collection(db, COL), where('ownerId', '==', session.uid)))
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)))
      // Who you followed and who followed you go too.
      const follows = await Promise.all(
        ['followerId', 'followedId'].map((k) => getDocs(query(collection(db, FOLLOWS), where(k, '==', session.uid))))
      ).catch((err) => {
        console.warn('Could not remove follows', err)
        return []
      })
      await Promise.all(follows.flatMap((f) => f.docs.map((d) => deleteDoc(d.ref))))
      return snap.size
    },

    // Admin only, once: lists made before accounts have no owner. They are
    // the owner's, so they become the owner's editorial, public lists. Must
    // run before the step 3 firestore.rules are published (see README).
    async backfillLegacy() {
      if (!session.isAdmin || !session.uid) return 0
      // It reads every list, so once per browser is plenty: legacy lists were
      // all fixed in December 2026.
      if (localStorage.getItem(BACKFILL_FLAG) === session.uid) return 0
      const { db, collection, getDocs, doc, updateDoc } = await f()
      const snap = await getDocs(collection(db, COL))
      const legacy = snap.docs.filter((d) => !d.data().ownerId)
      for (const d of legacy) {
        await updateDoc(doc(db, COL, d.id), {
          ownerId: session.uid,
          ownerHandle: session.handle || null,
          visibility: d.data().visibility || 'public',
          editorial: true,
        })
      }
      // The first backfill ran before the owner had picked a handle, so those
      // lists showed as @unknown once official lists went away (December
      // 2026). Give the owner's own handle-less lists their handle.
      const nameless = session.handle
        ? snap.docs.filter((d) => d.data().ownerId === session.uid && !d.data().ownerHandle)
        : []
      for (const d of nameless) await updateDoc(doc(db, COL, d.id), { ownerHandle: session.handle })
      if (session.handle) localStorage.setItem(BACKFILL_FLAG, session.uid)
      return legacy.length + nameless.length
    },
  }
}

// Fills ownership on first save and keeps updatedAt current. A list made by
// the admin is editorial; a list made signed out belongs to the guest store.
function stamp(list) {
  const now = new Date().toISOString()
  const next = { ...list, updatedAt: now }
  if (!next.createdAt) next.createdAt = now
  if (!next.ownerId) {
    if (!firebaseEnabled) next.ownerId = 'local'
    else if (session.uid) {
      next.ownerId = session.uid
      next.ownerHandle = session.handle
      if (session.isAdmin) next.editorial = true
    } else next.ownerId = GUEST
  }
  if (!next.visibility) next.visibility = 'public'
  return next
}

// Every adapter's reads pass through upgradeRefs, so pages only ever see
// id-based catalog refs whichever backend is active. If the catalogs fail to
// download the lists still show, just without the upgrade.
function withUpgrades(adapter) {
  const catalogsReady = () => loadCatalogs().catch((err) => console.warn('Could not load catalogs', err))
  return {
    ...adapter,
    async getLists() {
      const [lists] = await Promise.all([adapter.getLists(), catalogsReady()])
      return lists.map(upgrade)
    },
    async getList(id) {
      const [list] = await Promise.all([adapter.getList(id), catalogsReady()])
      return list ? upgrade(list) : list
    },
    async getProfile(handle) {
      const [profile] = await Promise.all([adapter.getProfile(handle), catalogsReady()])
      return { ...profile, lists: profile.lists.map(upgrade) }
    },
    async getPeopleLists(handles) {
      const [lists] = await Promise.all([adapter.getPeopleLists(handles), catalogsReady()])
      return lists.map(upgrade)
    },
    // A narrower read that falls back to everything if it fails (say a query
    // the database rejects), so a page never comes up empty because of it.
    async getScoped(scope) {
      const load = adapter.getScoped(scope).catch((err) => {
        console.warn('Scoped read failed, loading every list', err)
        return adapter.getLists()
      })
      const [lists] = await Promise.all([load, catalogsReady()])
      return lists.map(upgrade)
    },
    ...counted(adapter, ['saveList', 'deleteList', 'saveCardSpots', 'importGuestLists', 'deleteAllMine', 'backfillLegacy']),
  }
}

// Every write bumps this, so lists kept in memory (useLists) know to reload.
let writes = 0
export const writeCount = () => writes
function counted(adapter, names) {
  const out = {}
  for (const name of names) {
    if (!adapter[name]) continue
    out[name] = async (...args) => {
      try {
        return await adapter[name](...args)
      } finally {
        writes++
      }
    }
  }
  return out
}

// Catalog refs, plus a retired subcategory id mapped to the one that replaced it.
function upgrade(list) {
  const next = upgradeRefs(list)
  const subId = resolveSubId(next.subId)
  return subId === next.subId ? next : { ...next, subId }
}

let instance = null
export function getStorage() {
  if (!instance) instance = withUpgrades(firebaseEnabled ? firestoreAdapter() : localAdapter())
  return instance
}

// Lists count as official when the owner made them. In local mode (no
// accounts) every list does.
export function isEditorial(list) {
  return !firebaseEnabled || Boolean(list.editorial)
}
