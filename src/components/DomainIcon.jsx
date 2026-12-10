// Line icons for the four top-level domains, drawn on a 48-unit grid in one
// stroke weight. Chosen on the domain-icons canvas, Dec 2026. To swap one,
// copy an entry from ALTERNATES into ICONS. <DomainIcon domainId="taco-football">
// also draws an alternate, for previews. Where one shape sits in front of
// another it is first drawn in var(--knock), the color behind the icon, to cut
// a gap; set --knock on the parent when the icon is not on the page background.

const ALTERNATES = {
  'burger-football-fork': (
    <><g transform="translate(24 36) rotate(90) scale(1.222) translate(-10 -24)" strokeWidth="1.15"><path d="M10 22 V42"/><path d="M6 6 V15 C6 19 8 22 10 22 C12 22 14 19 14 15 V6 M10 6 V15"/></g><g transform="translate(13 20) rotate(0) scale(0.893) translate(-13 -22)" stroke="var(--knock, #121414)" fill="var(--knock, #121414)" strokeWidth="6.94"><path d="M4 18 C4 11.5 8.5 8 13 8 C17.5 8 22 11.5 22 18 Z"/><path d="M9.5 12.5 L10.5 12 M15.5 12 L16.5 12.5"/><path d="M4 21.5 C6 23 8 20 10 21.5 C12 23 14 20 16 21.5 C18 23 20 20 22 21.5"/><rect x="4" y="25" width="18" height="4" rx="2"/><path d="M4 32 H22 V33 C22 35 20.5 36 19 36 H7 C5.5 36 4 35 4 33 Z"/></g><g transform="translate(13 20) rotate(0) scale(0.893) translate(-13 -22)"><path d="M4 18 C4 11.5 8.5 8 13 8 C17.5 8 22 11.5 22 18 Z"/><path d="M9.5 12.5 L10.5 12 M15.5 12 L16.5 12.5"/><path d="M4 21.5 C6 23 8 20 10 21.5 C12 23 14 20 16 21.5 C18 23 20 20 22 21.5"/><rect x="4" y="25" width="18" height="4" rx="2"/><path d="M4 32 H22 V33 C22 35 20.5 36 19 36 H7 C5.5 36 4 35 4 33 Z"/></g><g transform="translate(34.5 21) rotate(0) scale(0.971) translate(-35 -23)" stroke="var(--knock, #121414)" fill="var(--knock, #121414)" strokeWidth="6.39"><ellipse cx="35" cy="23" rx="11.5" ry="7.2" transform="rotate(-35 35 23)"/><path d="M31.3 25.6 L38.7 20.4 M31.7 23.1 L33.7 26.1 M34 21.5 L36 24.5 M36.3 19.9 L38.3 22.9"/></g><g transform="translate(34.5 21) rotate(0) scale(0.971) translate(-35 -23)"><ellipse cx="35" cy="23" rx="11.5" ry="7.2" transform="rotate(-35 35 23)"/><path d="M31.3 25.6 L38.7 20.4 M31.7 23.1 L33.7 26.1 M34 21.5 L36 24.5 M36.3 19.9 L38.3 22.9"/></g></>
  ),
  'burger-football': (
    <><g transform="translate(12 24) rotate(0) scale(0.984) translate(-13 -22)"><path d="M4 18 C4 11.5 8.5 8 13 8 C17.5 8 22 11.5 22 18 Z"/><path d="M9.5 12.5 L10.5 12 M15.5 12 L16.5 12.5"/><path d="M4 21.5 C6 23 8 20 10 21.5 C12 23 14 20 16 21.5 C18 23 20 20 22 21.5"/><rect x="4" y="25" width="18" height="4" rx="2"/><path d="M4 32 H22 V33 C22 35 20.5 36 19 36 H7 C5.5 36 4 35 4 33 Z"/></g><g transform="translate(35 24) rotate(0) scale(1.107) translate(-35 -23)"><ellipse cx="35" cy="23" rx="11.5" ry="7.2" transform="rotate(-35 35 23)"/><path d="M31.3 25.6 L38.7 20.4 M31.7 23.1 L33.7 26.1 M34 21.5 L36 24.5 M36.3 19.9 L38.3 22.9"/></g></>
  ),
  'fork-basketball': (
    <><path d="M10 22 V42"/><path d="M6 6 V15 C6 19 8 22 10 22 C12 22 14 19 14 15 V6 M10 6 V15"/><circle cx="31" cy="24" r="12"/><path d="M31 12 V36 M19 24 H43 M22.5 15.5 C26 19 26 29 22.5 32.5 M39.5 15.5 C36 19 36 29 39.5 32.5"/></>
  ),
  'pin-over-peaks': (
    <><path d="M3 41 L15 26 L23 34 L29 28 L45 41 Z"/><path d="M31 24 C31 24 24 16.5 24 11.5 A7 7 0 0 1 38 11.5 C38 16.5 31 24 31 24 Z"/><circle cx="31" cy="11.5" r="2.4"/></>
  ),
  'burger-racket': (
    <><g transform="translate(0 2)"><path d="M4 18 C4 11.5 8.5 8 13 8 C17.5 8 22 11.5 22 18 Z"/><path d="M9.5 12.5 L10.5 12 M15.5 12 L16.5 12.5"/><path d="M4 21.5 C6 23 8 20 10 21.5 C12 23 14 20 16 21.5 C18 23 20 20 22 21.5"/><rect x="4" y="25" width="18" height="4" rx="2"/><path d="M4 32 H22 V33 C22 35 20.5 36 19 36 H7 C5.5 36 4 35 4 33 Z"/></g><ellipse cx="36" cy="15" rx="7.5" ry="9.5"/><path d="M33.5 7.5 V22.5 M38.5 7.5 V22.5 M29 12 H43 M29 18 H43"/><path d="M36 24.5 V30"/><rect x="34.3" y="30" width="3.4" height="13" rx="1.2"/></>
  ),
  'taco-football': (
    <><path d="M2 33 A11.5 11.5 0 0 1 25 33 Z"/><path d="M6 33 A7.5 7.5 0 0 1 21 33"/><path d="M9.5 29 h0.01 M13.5 27 h0.01 M17.5 29 h0.01"/><g transform="translate(1.5 0)"><ellipse cx="35" cy="23" rx="11.5" ry="7.2" transform="rotate(-35 35 23)"/><path d="M31.3 25.6 L38.7 20.4 M31.7 23.1 L33.7 26.1 M34 21.5 L36 24.5 M36.3 19.9 L38.3 22.9"/></g></>
  ),
}

const ICONS = {
  'story-screen': (
    <><path d="M6 33 C12 30 18 30 24 33 C30 30 36 30 42 33 V41 C36 38 30 38 24 41 C18 38 12 38 6 41 Z"/><path d="M24 33 V41"/><circle cx="14" cy="9" r="4.5"/><circle cx="24.5" cy="9" r="4.5"/><rect x="9" y="14" width="21" height="14" rx="2.5"/><path d="M30 18 L39 13.5 V28 L30 23.5"/><path d="M9 35.8 C13.5 33.8 18.5 33.8 21.5 35.6 M26.5 35.6 C29.5 33.8 34.5 33.8 39 35.8" strokeWidth="1.4"/></>
  ),
  'sound-play': (
    <><path d="M8 30 V24 A16 16 0 0 1 40 24 V30"/><rect x="5.5" y="27" width="8.5" height="13" rx="3"/><rect x="34" y="27" width="8.5" height="13" rx="3"/><path d="M21 21 L29 26 L21 31 Z"/></>
  ),
  'food-sports': (
    <><g transform="translate(24 22) rotate(-40) scale(1.176) translate(-10 -25)" strokeWidth="1.02"><path d="M10 19 V42"/><path d="M7 8 V14 C7 17 8.5 19 10 19 C11.5 19 13 17 13 14 V8 M10 8 V14"/></g><g transform="translate(24 22) rotate(40) scale(1.188) translate(-39.5 -24)" strokeWidth="1.01"><path d="M40 40 V8 C43 11 43.5 18 43 24 H40"/></g><g transform="translate(18.5 27) rotate(0) scale(0.813) translate(-31 -24)" stroke="var(--knock, #121414)" fill="var(--knock, #121414)" strokeWidth="7.63"><circle cx="31" cy="24" r="12"/><path d="M31 12 V36 M19 24 H43 M22.5 15.5 C26 19 26 29 22.5 32.5 M39.5 15.5 C36 19 36 29 39.5 32.5"/></g><g transform="translate(18.5 27) rotate(0) scale(0.813) translate(-31 -24)"><circle cx="31" cy="24" r="12"/><path d="M31 12 V36 M19 24 H43 M22.5 15.5 C26 19 26 29 22.5 32.5 M39.5 15.5 C36 19 36 29 39.5 32.5"/></g><g transform="translate(29.5 28.5) rotate(0) scale(0.947) translate(-35 -23)" stroke="var(--knock, #121414)" fill="var(--knock, #121414)" strokeWidth="6.55"><ellipse cx="35" cy="23" rx="11.5" ry="7.2" transform="rotate(-35 35 23)"/><path d="M31.3 25.6 L38.7 20.4 M31.7 23.1 L33.7 26.1 M34 21.5 L36 24.5 M36.3 19.9 L38.3 22.9"/></g><g transform="translate(29.5 28.5) rotate(0) scale(0.947) translate(-35 -23)"><ellipse cx="35" cy="23" rx="11.5" ry="7.2" transform="rotate(-35 35 23)"/><path d="M31.3 25.6 L38.7 20.4 M31.7 23.1 L33.7 26.1 M34 21.5 L36 24.5 M36.3 19.9 L38.3 22.9"/></g></>
  ),
  'places-things': (
    <><path d="M3 14 H11 L14 8 H34 L37 14 H45 V40 H3 Z"/><circle cx="24" cy="27" r="10.5"/><path d="M15.5 30.5 L20.5 22.5 L24.5 27.5 L27.5 24.5 L32.5 30.5"/></>
  ),
}

export default function DomainIcon({ domainId, size = 24, strokeWidth = 2, className = '', style }) {
  const body = ICONS[domainId] ?? ALTERNATES[domainId]
  if (!body) return null
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      {body}
    </svg>
  )
}
