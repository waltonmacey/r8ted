// Data hooks that wait for auth to settle and refetch when the signed-in user
// changes: a private list is only readable once Firebase knows who is asking.

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './auth'
import { getStorage } from './storage'

export function useLists() {
  const { ready, version } = useAuth()
  const [lists, setLists] = useState([])
  const reload = useCallback(() => {
    if (ready) getStorage().getLists().then(setLists)
  }, [ready])
  useEffect(reload, [reload, version])
  return [lists, setLists, reload]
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
