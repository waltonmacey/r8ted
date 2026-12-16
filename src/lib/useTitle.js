// The browser tab's name. Pages call it above any early return, passing
// nothing while they are still loading.

import { useEffect } from 'react'

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | R8ted` : 'R8ted'
  }, [title])
}

// "Christopher Nolan, ranked", unless the title already says so.
export function listTitle(list) {
  if (!list) return ''
  const ranked = list.entries?.some((e) => Array.isArray(e.scores))
  return ranked && !/\brank/i.test(list.title) ? `${list.title}, ranked` : list.title
}
