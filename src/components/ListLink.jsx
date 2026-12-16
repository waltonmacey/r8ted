// A link to a list that grows its picture into the list page (lib/morph.js).
// The picture is the first image inside the link, or whatever `picture`
// returns when it sits elsewhere, like the home hero's backdrop.

import { Link, useNavigate } from 'react-router-dom'
import { canMorph, morphTo } from '../lib/morph'

export default function ListLink({ id, picture, children, ...rest }) {
  const navigate = useNavigate()
  const to = `/list/${id}`
  function onClick(e) {
    // New tab, new window, download: leave those to the browser.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const el = picture ? picture() : e.currentTarget.querySelector('img')
    if (!el || !canMorph(el)) return
    e.preventDefault()
    morphTo(el, () => navigate(to))
  }
  return (
    <Link to={to} onClick={onClick} {...rest}>
      {children}
    </Link>
  )
}
