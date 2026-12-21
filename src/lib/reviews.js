// List reviews: the owner's grade, flags and note for each catalog, made on
// the live site from #/admin/review (December 2026).
//
// Two Firestore collections, both written only by the admin:
//   catalogReviews/{catalogId}  { grade, flags[], note, updatedAt }  admin read
//   catalogGrades/{catalogId}   { grade, updatedAt }                  public read
// The grade is copied to catalogGrades so the site can later order and hide
// topics by it without exposing the notes. Until then a catalog's JSON `grade`
// still decides what the site offers; the review grade starts from it.
//
// Without Firebase (local mode) reviews live in this browser's localStorage.

import { useEffect, useState } from 'react'
import { firebaseEnabled, getFirebase } from './firebase'

export const REVIEW_FLAGS = ['Weak photos', 'Missing items', 'Wrong items', 'Too short', 'Rescope', 'Remove list']
export const NOTE_MAX = 1000

const LOCAL_KEY = 'r8ted:catalog-reviews'
const REVIEWS = 'catalogReviews'
const GRADES = 'catalogGrades'

const local = {
  async all() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}')
    } catch {
      return {}
    }
  },
  async save(id, review) {
    const all = await local.all()
    all[id] = review
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all))
  },
}

const remote = {
  async all() {
    const { db } = await getFirebase()
    const { collection, getDocs } = await import('firebase/firestore')
    const snap = await getDocs(collection(db, REVIEWS))
    const out = {}
    snap.forEach((d) => (out[d.id] = d.data()))
    return out
  },
  async save(id, review) {
    const { db } = await getFirebase()
    const { doc, writeBatch } = await import('firebase/firestore')
    const batch = writeBatch(db)
    batch.set(doc(db, REVIEWS, id), review)
    batch.set(doc(db, GRADES, id), { grade: review.grade, updatedAt: review.updatedAt })
    await batch.commit()
  },
}

const store = firebaseEnabled ? remote : local

// Loads every review once; save() updates the shared copy right away and
// rolls back if the write fails.
export function useReviews() {
  const [reviews, setReviews] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let live = true
    store.all().then(
      (all) => live && setReviews(all),
      (err) => {
        if (!live) return
        setError(`Reviews did not load: ${err.message}`)
        setReviews({})
      },
    )
    return () => {
      live = false
    }
  }, [])

  async function save(id, patch) {
    const before = reviews?.[id]
    const next = {
      grade: null,
      flags: [],
      note: '',
      ...before,
      ...patch,
      updatedAt: new Date().toISOString(),
    }
    next.note = String(next.note || '').slice(0, NOTE_MAX)
    setError(null)
    setReviews((all) => ({ ...all, [id]: next }))
    try {
      await store.save(id, next)
    } catch (err) {
      setReviews((all) => ({ ...all, [id]: before }))
      setError(`Not saved: ${err.message}`)
    }
  }

  return { reviews, error, save }
}
