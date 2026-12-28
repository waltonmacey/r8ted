// Nav per design spec section 7: fixed, z-50, h-16, bg-background/90 with
// backdrop-blur-md, 1px outline-variant bottom border. The four domains are
// icons in their accent color (dimmed until hovered); the active one gets a
// 2px accent bottom border. Other links are label-mono, sentence case.
//
// PHASE 9 BUG FIX, and the cause is not obvious. The sign-in dialog (once PasswordGate) used to render
// INSIDE this header. The header carries backdrop-blur-md, and a backdrop-filter
// establishes a containing block for position: fixed descendants, so the gate's
// `fixed inset-0` resolved to the header's 64px tall box rather than to the
// viewport. Measured before the fix: the overlay was 1280x64 at desktop and
// 390x64 at mobile, and the panel's top edge sat at y=-65, hanging off the top
// of the screen at both widths. The gate now renders as a sibling of the header,
// which is the whole fix. Do not move it back inside. (Since Modal became a
// native <dialog> it opens above everything wherever it sits, so this no
// longer bites, but there is no reason to move it.)

import { notesEnabled, useNotes } from '../lib/notes'
import { Link, NavLink } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { DOMAINS } from '../lib/taxonomy'
import { useAuth } from '../lib/auth'
import SignInDialog from './SignInDialog'
import HandleDialog from './HandleDialog'
import MeIcon from './MeIcon'
import ExploreIcon from './ExploreIcon'
import DomainIcon from './DomainIcon'

// Any page can ask for the sign-in dialog (for example a guest's "sign in to
// keep this list"); the nav owns it so it renders outside the header.
export function openSignIn(reason) {
  window.dispatchEvent(new CustomEvent('r8ted:signin', { detail: { reason } }))
}

export default function Nav() {
  const { isAdmin, needsHandle } = useAuth()
  const canEdit = isAdmin
  const [gate, setGate] = useState(null) // null | { reason }
  useEffect(() => {
    const open = (e) => setGate({ reason: e.detail?.reason })
    window.addEventListener('r8ted:signin', open)
    return () => window.removeEventListener('r8ted:signin', open)
  }, [])

  return (
    <>
      <header data-site-nav className="fixed inset-x-0 top-0 z-50 border-b border-outline-variant bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-6 lg:px-16">
        <Link to="/" className="focus-ring font-ui text-xl font-bold tracking-tight">
          R8<span className="text-on-surface-variant">ted</span>
        </Link>
        {/* Domains are icons only; the name shows on hover or keyboard focus
            and is always the link's accessible name. */}
        <nav className="flex items-center gap-0 sm:gap-2">
          {DOMAINS.map((d) => (
            <NavLink
              key={d.id}
              to={`/domain/${d.id}`}
              aria-label={d.name}
              className={({ isActive }) =>
                `group focus-ring relative flex h-16 w-11 items-center justify-center border-b-2 transition-opacity sm:w-20 ${
                  isActive ? '' : 'border-transparent opacity-70 hover:opacity-100 focus-visible:opacity-100'
                }`
              }
              style={({ isActive }) => ({ color: d.accent, ...(isActive ? { borderColor: d.accent } : {}) })}
            >
              <DomainIcon domainId={d.id} size={36} strokeWidth={2.2} className="h-7 w-7 sm:h-9 sm:w-9" />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-full mt-1 hidden whitespace-nowrap sm:block rounded-sm bg-on-surface px-2 py-1 font-body text-[13px] text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {d.name}
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          {/* Admin links make way for the domain icons on phones. */}
          {canEdit && (
            <NavLink
              to="/admin/review"
              className={({ isActive }) =>
                `focus-ring hidden font-body text-label-mono sm:inline ${
                  isActive ? 'text-secondary-container' : 'text-on-surface-variant hover:text-secondary-container'
                }`
              }
            >
              Review
            </NavLink>
          )}
          {canEdit && (
            <NavLink
              to="/admin/images"
              className={({ isActive }) =>
                `focus-ring hidden font-body text-label-mono sm:inline ${
                  isActive ? 'text-secondary-container' : 'text-on-surface-variant hover:text-secondary-container'
                }`
              }
            >
              Images
            </NavLink>
          )}
          {canEdit && notesEnabled && <NotesLink />}
          {/* Explore (every topic's ranking), then you, apart from the four
              subjects. No gap between them on phones so the bar fits 360px.
              Signing in and out lives on the Me page. */}
          <div className="flex items-center sm:gap-1">
          <NavLink
            to="/explore"
            aria-label="Explore"
            className={({ isActive }) =>
              `group focus-ring relative flex h-16 w-11 items-center justify-center border-b-2 text-on-surface transition-opacity sm:w-16 ${
                isActive ? 'border-on-surface' : 'border-transparent opacity-80 hover:opacity-100 focus-visible:opacity-100'
              }`
            }
          >
            <ExploreIcon className="h-7 w-7 sm:h-9 sm:w-9" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-full mt-1 hidden whitespace-nowrap rounded-sm bg-on-surface px-2 py-1 font-body text-[13px] text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:block"
            >
              Explore
            </span>
          </NavLink>
          <NavLink
            to="/me"
            aria-label="Me"
            className={({ isActive }) =>
              `group focus-ring relative -mr-2 flex h-16 w-11 items-center justify-center border-b-2 transition-opacity sm:-mr-3 sm:w-16 ${
                isActive ? 'border-on-surface' : 'border-transparent opacity-80 hover:opacity-100 focus-visible:opacity-100'
              }`
            }
          >
            <MeIcon className="h-7 w-7 sm:h-9 sm:w-9" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-full mt-1 hidden whitespace-nowrap rounded-sm bg-on-surface px-2 py-1 font-body text-[13px] text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:block"
            >
              Me
            </span>
          </NavLink>
          </div>
        </div>
      </div>
    </header>
      {gate && !needsHandle && <SignInDialog reason={gate.reason} onClose={() => setGate(null)} />}
      {needsHandle && <HandleDialog />}
    </>
  )
}

// Open notes, counted, so the punch list is always one tap away.
function NotesLink() {
  const open = useNotes().filter((n) => n.status === 'open').length
  return (
    <NavLink
      to="/admin/notes"
      className={({ isActive }) =>
        `focus-ring hidden font-body text-label-mono sm:inline ${
          isActive ? 'text-secondary-container' : 'text-on-surface-variant hover:text-secondary-container'
        }`
      }
    >
      Notes{open > 0 && <span className="ml-1 text-tertiary">{open}</span>}
    </NavLink>
  )
}
