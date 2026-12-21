// Line icons for the sixteen subcategories, drawn to match DomainIcon: a
// 48-unit grid, one stroke weight, round caps, currentColor. Dots (dice pips,
// controller buttons) are zero-length strokes, so they scale with the stroke.
// <SubIcon subId="movies" size={24} />

const ICONS = {
  // ---- Story & Screen ----
  movies: (
    <>
      <rect x="7" y="20" width="34" height="21" rx="2" />
      <path d="M7 14.5 L38.5 7 L40 12.8 L8.5 20.3 Z" />
      <path d="M15.5 12.5 L19 18 M23.5 10.6 L27 16.1 M31.5 8.7 L35 14.2" />
      <path d="M7 27 H41" />
    </>
  ),
  'tv-anime': (
    <>
      <rect x="5" y="14" width="38" height="25" rx="3" />
      <path d="M17 6 L24 14 L31 6" />
      <path d="M16 43 H32" />
      <path d="M20 21.5 L29 26.5 L20 31.5 Z" />
    </>
  ),
  'books-comics': (
    <>
      <path d="M24 13 C19 9 12 9 5 11 V38 C12 36 19 36 24 40 C29 36 36 36 43 38 V11 C36 9 29 9 24 13 Z" />
      <path d="M24 13 V40" />
      <path d="M10 17 C13 16 16 16 19 17 M10 23 C13 22 16 22 19 23 M29 17 C32 16 35 16 38 17 M29 23 C32 22 35 22 38 23" />
    </>
  ),
  characters: (
    <>
      <circle cx="22" cy="16" r="8" />
      <path d="M7 42 C7 32 14 27 22 27 C30 27 37 32 37 42" />
      <path d="M39 5 V12 M35.5 8.5 H42.5" />
      <path d="M42 18 V21 M40.5 19.5 H43.5" />
    </>
  ),

  // ---- Sound & Play ----
  'music-audio': (
    <>
      <path d="M18 36 V11.5 L39 7 V31.5" />
      <path d="M18 18 L39 13.5" />
      <ellipse cx="13" cy="36.5" rx="5" ry="4" />
      <ellipse cx="34" cy="32" rx="5" ry="4" />
    </>
  ),
  'gaming-nostalgia': (
    <>
      <path d="M14 15 H34 C40.5 15 44.5 21.5 44.5 29 C44.5 35 41 38.5 37.5 37.5 C34.5 36.5 33.5 32 30 31 H18 C14.5 32 13.5 36.5 10.5 37.5 C7 38.5 3.5 35 3.5 29 C3.5 21.5 7.5 15 14 15 Z" />
      <path d="M13 21.5 V29.5 M9 25.5 H17" />
      <path d="M32.5 23 L32.5 23 M37 27 L37 27 M28 27 L28 27 M32.5 31 L32.5 31" strokeWidth="3.2" />
    </>
  ),
  'internet-apps': (
    <>
      <rect x="4" y="8" width="40" height="32" rx="3" />
      <path d="M4 16 H44" />
      <path d="M9 12 L9 12 M13.5 12 L13.5 12 M18 12 L18 12" strokeWidth="3" />
      <path d="M23 22 L23 36 L26.8 32.3 L29.5 38 L32.2 36.8 L29.6 31.2 L35 31 Z" />
    </>
  ),
  'hobbies-activities': (
    <>
      <rect x="4" y="21" width="20" height="20" rx="3.5" />
      <path d="M9 26 L9 26 M19 26 L19 26 M14 31 L14 31 M9 36 L9 36 M19 36 L19 36" strokeWidth="3.4" />
      <g transform="rotate(18 34 16)">
        <rect x="26" y="8" width="16" height="16" rx="3" />
        <path d="M30.5 12.5 L30.5 12.5 M37.5 19.5 L37.5 19.5" strokeWidth="3.4" />
      </g>
    </>
  ),

  // ---- Food & Sports ----
  'food-drink': (
    <>
      <path d="M7 21 C7 13.5 14.5 9 24 9 C33.5 9 41 13.5 41 21 Z" />
      <path d="M17 14.5 L18.5 14 M24 13 L25.5 13 M30 14 L31.5 14.5" />
      <path d="M7 26 C10 28 13 24 16 26 C19 28 22 24 25 26 C28 28 31 24 34 26 C37 28 40 24 41 26" />
      <rect x="7" y="29.5" width="34" height="5" rx="2.5" />
      <path d="M7 37.5 H41 V38 C41 40 39.5 41 37.5 41 H10.5 C8.5 41 7 40 7 38 Z" />
    </>
  ),
  restaurants: (
    <>
      <path d="M6 18 L9.5 8 H38.5 L42 18" />
      <path d="M6 18 C6 21.5 12 21.5 12 18 C12 21.5 18 21.5 18 18 C18 21.5 24 21.5 24 18 C24 21.5 30 21.5 30 18 C30 21.5 36 21.5 36 18 C36 21.5 42 21.5 42 18 Z" />
      <path d="M9 21 V41 H39 V21" />
      <rect x="21" y="28" width="8" height="13" />
      <rect x="12.5" y="26" width="5.5" height="6" />
      <rect x="32" y="26" width="5.5" height="6" />
    </>
  ),
  'athletes-legends': (
    <>
      <path d="M15 7 H33 V18 C33 24 29 28 24 28 C19 28 15 24 15 18 Z" />
      <path d="M15 11 H9 C9 18 11 21.5 15 21.5 M33 11 H39 C39 18 37 21.5 33 21.5" />
      <path d="M24 28 V35" />
      <rect x="16.5" y="35" width="15" height="6" rx="1.5" />
    </>
  ),
  'teams-dynasties': (
    <>
      <path d="M17 6.5 L10 9.5 L4.5 18 L10 22.5 L13 19.5 V42 H35 V19.5 L38 22.5 L43.5 18 L38 9.5 L31 6.5 C30 9.5 27.5 11.5 24 11.5 C20.5 11.5 18 9.5 17 6.5 Z" />
      <path d="M21 22 L24.5 19.5 V34" />
    </>
  ),

  // ---- Places & Things ----
  'cities-travel': (
    <>
      <path d="M4 42 H44" />
      <path d="M7 42 V23 H15 V42" />
      <path d="M15 42 V12 H25 V42" />
      <path d="M25 42 V27 H32 V42" />
      <path d="M32 42 V17 H41 V42" />
      <path d="M20 12 V6" />
      <path d="M18.5 18 H21.5 M18.5 24 H21.5 M18.5 30 H21.5 M35 23 H38 M35 29 H38" />
    </>
  ),
  'outdoors-parks': (
    <>
      <path d="M16 6 L8 19 H12 L6 30 H26 L20 19 H24 Z" />
      <path d="M16 30 V41" />
      <path d="M34 15 L28 25 H31 L26.5 33 H41.5 L37 25 H40 Z" />
      <path d="M34 33 V41" />
      <path d="M4 41 H44" />
    </>
  ),
  // Placeholder (2026-12-21) until the owner picks icons for the reworked slots.
  'sights-stops': (
    <>
      <circle cx="24" cy="19" r="13" />
      <circle cx="24" cy="19" r="2.5" />
      <path d="M24 6 V32 M11 19 H37 M14.8 9.8 L33.2 28.2 M33.2 9.8 L14.8 28.2" />
      <path d="M24 21.5 L16 42 M24 21.5 L32 42" />
      <path d="M10 42 H38" />
    </>
  ),
  'gear-tech': (
    <>
      <rect x="13" y="14" width="22" height="20" rx="5" />
      <path d="M17 14 L18 5 H30 L31 14 M17 34 L18 43 H30 L31 34" />
      <path d="M24 19 V24 L28 26" />
      <path d="M35 22 H37 V26 H35" />
    </>
  ),
  'style-brands': (
    <>
      <path d="M5 33 V24.5 C5 22.5 6.5 21 9 21 C13 21 15.5 19 17 14.5 L22.5 15.5 C22.5 19 25.5 21.5 29.5 23 L39 26.5 C42 27.5 43.5 30 43.5 33 Z" />
      <path d="M5 33 V36.5 C5 37.5 5.5 38 6.5 38 H42 C43 38 43.5 37.5 43.5 36.5 V33" />
      <path d="M19.5 20 L23 18 M22 23.5 L25.5 21.5 M25 26.5 L28 24.5" />
    </>
  ),
}


// Two alternates per subcategory, drawn for the icon review (Dec 2026); after
// the owner picked Characters C, Internet B, Food B, Restaurants B and Gear C,
// each replaced icon took its alternate's slot. To
// swap one in, copy it over the entry in ICONS. <SubIcon subId="movies:b" />
// also draws an alternate, for previews.
const ALTERNATES = {
  'movies:b': (
    <>
      <circle cx="22" cy="24" r="17" />
      <circle cx="22" cy="13" r="3.8" />
      <circle cx="33" cy="24" r="3.8" />
      <circle cx="22" cy="35" r="3.8" />
      <circle cx="11" cy="24" r="3.8" />
      <path d="M22 24 L22 24" strokeWidth="3.4" />
      <path d="M22 41 H45" />
    </>
  ),
  'movies:c': (
    <>
      <path d="M11 20 L15.5 43 H32.5 L37 20 Z" />
      <path d="M19.5 20 L21 43 M28.5 20 L27 43" />
      <path d="M11 20 C8.5 15.5 12.5 11.5 16.5 13.5 C17.5 8 25 7 26.5 12 C29.5 8.5 36.5 10.5 35 15.5 C38.5 16 39 20 37 20" />
    </>
  ),
  'tv-anime:b': (
    <>
      <rect x="5" y="12" width="38" height="28" rx="4" />
      <rect x="9" y="16" width="23" height="20" rx="3" />
      <circle cx="37.5" cy="21" r="2" />
      <circle cx="37.5" cy="29" r="2" />
      <path d="M16 4 L22 12 M32 4 L26 12" />
      <path d="M11 40 L9 44 M37 40 L39 44" />
    </>
  ),
  'tv-anime:c': (
    <>
      <rect x="4" y="9" width="40" height="27" rx="2.5" />
      <path d="M24 36 V42 M16 42 H32" />
      <path d="M24 14 C25 19.5 27 21.5 32 22.5 C27 23.5 25 25.5 24 31 C23 25.5 21 23.5 16 22.5 C21 21.5 23 19.5 24 14 Z" />
    </>
  ),
  'books-comics:b': (
    <>
      <rect x="8" y="32" width="32" height="9" rx="1.5" />
      <rect x="11" y="23" width="28" height="9" rx="1.5" />
      <rect x="7" y="14" width="29" height="9" rx="1.5" />
      <path d="M14 32 V41 M33 23 V32 M12 14 V23" />
      <path d="M17 9 L30 6" />
    </>
  ),
  'books-comics:c': (
    <>
      <path d="M8 7 H40 C42 7 43 8 43 10 V29 C43 31 42 32 40 32 H21 L12 40 V32 H8 C6 32 5 31 5 29 V10 C5 8 6 7 8 7 Z" />
      <path d="M24 12.5 V21.5" />
      <path d="M24 26.5 L24 26.5" strokeWidth="3.6" />
    </>
  ),
  'characters:b': (
    <>
      <path d="M24 5 L40 11 V22 C40 32 33 39 24 43 C15 39 8 32 8 22 V11 Z" />
      <path d="M24 14.5 L26.7 20.2 L32.8 20.9 L28.3 25.1 L29.5 31.2 L24 28.2 L18.5 31.2 L19.7 25.1 L15.2 20.9 L21.3 20.2 Z" />
    </>
  ),
  'characters:c': (
    <>
      <path d="M4 19 C10 15 18 16 24 20.5 C30 16 38 15 44 19 C44 28 39 33 32.5 33 C28.5 33 26 30 24 27.5 C22 30 19.5 33 15.5 33 C9 33 4 28 4 19 Z" />
      <path d="M11.5 23.5 C13.5 21.5 17 21.5 19.5 24 C17 26 13.5 26 11.5 23.5 Z" />
      <path d="M36.5 23.5 C34.5 21.5 31 21.5 28.5 24 C31 26 34.5 26 36.5 23.5 Z" />
    </>
  ),
  'music-audio:b': (
    <>
      <circle cx="24" cy="24" r="19" />
      <circle cx="24" cy="24" r="6" />
      <path d="M24 24 L24 24" strokeWidth="3.4" />
      <path d="M24 10 A14 14 0 0 1 38 24" />
      <path d="M24 38 A14 14 0 0 1 10 24" />
    </>
  ),
  'music-audio:c': (
    <>
      <rect x="17.5" y="4" width="13" height="22" rx="6.5" />
      <path d="M17.5 13 H30.5 M17.5 18 H30.5" />
      <path d="M11 20 C11 28.5 16.5 33 24 33 C31.5 33 37 28.5 37 20" />
      <path d="M24 33 V41 M16.5 42 H31.5" />
    </>
  ),
  'gaming-nostalgia:b': (
    <>
      <rect x="11" y="4" width="26" height="40" rx="3.5" />
      <rect x="15" y="8" width="18" height="14" rx="1.5" />
      <path d="M18.5 29 V36 M15 32.5 H22" />
      <path d="M29.5 33.5 L29.5 33.5 M33.5 30 L33.5 30" strokeWidth="3.4" />
      <path d="M28 40.5 L30 38.5 M31.5 40.5 L33.5 38.5" />
    </>
  ),
  'gaming-nostalgia:c': (
    <>
      <rect x="7" y="33" width="34" height="9" rx="2.5" />
      <path d="M24 33 V17" />
      <circle cx="24" cy="11.5" r="5.5" />
      <rect x="31" y="28.5" width="6" height="4.5" rx="1.5" />
    </>
  ),
  'internet-apps:b': (
    <>
      <rect x="13" y="4" width="22" height="40" rx="4" />
      <path d="M21 39.5 H27" />
      <rect x="17" y="10" width="6.5" height="6.5" rx="1.5" />
      <rect x="24.5" y="10" width="6.5" height="6.5" rx="1.5" />
      <rect x="17" y="19.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="24.5" y="19.5" width="6.5" height="6.5" rx="1.5" />
    </>
  ),
  'internet-apps:c': (
    <>
      <circle cx="24" cy="24" r="18" />
      <ellipse cx="24" cy="24" rx="8" ry="18" />
      <path d="M6 24 H42" />
      <path d="M9 15 H39 M9 33 H39" />
    </>
  ),
  'hobbies-activities:b': (
    <>
      <path d="M9 15 H18 C16.5 10 20 6.5 24 6.5 C28 6.5 31.5 10 30 15 H39 V24 C34 22.5 30.5 26 30.5 30 C30.5 34 34 37.5 39 36 V42 H9 V33 C13 34.5 16.5 31.5 16.5 28 C16.5 24.5 13 21.5 9 23 Z" />
    </>
  ),
  'hobbies-activities:c': (
    <>
      <g transform="rotate(-14 20 27)">
        <rect x="9" y="11" width="20" height="28" rx="2.5" />
      </g>
      <g transform="rotate(12 28 27)">
        <rect x="18" y="11" width="20" height="28" rx="2.5" fill="var(--knock, #121414)" />
        <path d="M28 31 C22 26.5 23 21 26 21 C27.2 21 28 22 28 23 C28 22 28.8 21 30 21 C33 21 34 26.5 28 31 Z" />
      </g>
    </>
  ),
  'food-drink:b': (
    <>
      <path d="M14 18 H34 L31 43 H17 Z" />
      <rect x="12" y="13" width="24" height="5" rx="1.5" />
      <path d="M26 13 L29.5 5 H35" />
      <path d="M15.5 27 H32.5" />
    </>
  ),
  'food-drink:c': (
    <>
      <path d="M9 17 H32 V34 C32 38 29 41 25 41 H16 C12 41 9 38 9 34 Z" />
      <path d="M32 21 H35 C38 21 40 23 40 26 C40 29 38 31 35 31 H32" />
      <path d="M16 5 C14 8 18 9.5 16 12.5 M23 5 C21 8 25 9.5 23 12.5" />
    </>
  ),
  'restaurants:b': (
    <>
      <path d="M9 33 C9 24.5 15.5 18 24 18 C32.5 18 39 24.5 39 33" />
      <path d="M5 33 H43" />
      <path d="M8 38 H40" />
      <path d="M24 18 V14.5" />
      <circle cx="24" cy="12" r="2.5" />
      <path d="M15 28 C16 25 18 23 20.5 22" />
    </>
  ),
  'restaurants:c': (
    <>
      <circle cx="24" cy="25" r="11" />
      <circle cx="24" cy="25" r="6.5" />
      <path d="M4.5 8 V15 C4.5 17 6 18.5 7.5 18.5 C9 18.5 10.5 17 10.5 15 V8 M7.5 8 V15 M7.5 18.5 V41" />
      <path d="M40.5 8 C44 11 44 20 40.5 23 V41" />
    </>
  ),
  'athletes-legends:b': (
    <>
      <path d="M15 4 H21 L24 11 L27 4 H33 L27.5 17.5 M15 4 L20.5 17.5" />
      <circle cx="24" cy="30" r="12" />
      <path d="M22 26 L25 24 V36" />
    </>
  ),
  'athletes-legends:c': (
    <>
      <circle cx="24" cy="27" r="15" />
      <path d="M24 12 V7.5 M19.5 6 H28.5" />
      <path d="M24 27 L30 21" />
      <path d="M36 15 L38.5 12.5" />
      <path d="M24 16 V17.5 M35 27 H33.5 M24 38 V36.5 M13 27 H14.5" />
    </>
  ),
  'teams-dynasties:b': (
    <>
      <path d="M9 5 V43" />
      <path d="M9 8 L42 17.5 L9 27 Z" />
      <path d="M15 14.5 L28 17.5 L15 20.5" />
    </>
  ),
  'teams-dynasties:c': (
    <>
      <path d="M6 35 L9 14 L18 24 L24 9 L30 24 L39 14 L42 35 Z" />
      <path d="M7 41 H41" />
      <path d="M24 29 L24 29 M15 30 L15 30 M33 30 L33 30" strokeWidth="3.4" />
    </>
  ),
  'cities-travel:b': (
    <>
      <path d="M24 4.5 C26 4.5 27 6.5 27 9.5 V19 L42 27 V31 L27 26.5 V36 L32 39.5 V43 L24 41 L16 43 V39.5 L21 36 V26.5 L6 31 V27 L21 19 V9.5 C21 6.5 22 4.5 24 4.5 Z" />
    </>
  ),
  'cities-travel:c': (
    <>
      <path d="M5 13 L16 9 L32 13 L43 9 V35 L32 39 L16 35 L5 39 Z" />
      <path d="M16 9 V35 M32 13 V39" />
      <path d="M9 30 C13 27 17 29 21 25 C24 22 27 23 30 20 M35 16 L39 20 M39 16 L35 20" />
    </>
  ),
  'outdoors-parks:b': (
    <>
      <path d="M3 41 L17 18 L25 30 L31 22 L45 41 Z" />
      <path d="M12.5 25.5 L15 23 L17 25 L19 23 L21.5 25.5" />
      <circle cx="36" cy="11" r="5" />
    </>
  ),
  'outdoors-parks:c': (
    <>
      <path d="M6 40 L22 9 L38 40 Z" />
      <path d="M22 25 L17 40 M22 25 L27 40" />
      <path d="M3 40 H45" />
      <path d="M38 6 V10 M36 8 H40" />
    </>
  ),
  'gear-tech:b': (
    <>
      <circle cx="24" cy="24" r="12" />
      <circle cx="24" cy="24" r="5" />
      <path d="M24 5 V10 M24 38 V43 M5 24 H10 M38 24 H43 M10.6 10.6 L14 14 M34 34 L37.4 37.4 M37.4 10.6 L34 14 M14 34 L10.6 37.4" strokeWidth="4.5" />
    </>
  ),
  'gear-tech:c': (
    <>
      <rect x="9" y="10" width="30" height="21" rx="2" />
      <path d="M4 35 H44 L41.5 39.5 H6.5 Z" />
      <path d="M21 35 H27" />
    </>
  ),
  'style-brands:b': (
    <>
      <path d="M24 15 V11.5 C24 8 27 6.5 29 8.5" />
      <path d="M24 15 L5 28 C3.5 29 4.5 31.5 6 31.5 H42 C43.5 31.5 44.5 29 43 28 Z" />
      <path d="M13 37 H35" />
    </>
  ),
  'style-brands:c': (
    <>
      <path d="M4 18 H20 V23 C20 28 17 31 12.5 31 C8 31 5 28 4.5 23 Z" />
      <path d="M28 18 H44 L43.5 23 C43 28 40 31 35.5 31 C31 31 28 28 28 23 Z" />
      <path d="M20 20.5 C22 18.5 26 18.5 28 20.5" />
      <path d="M4 18 L2 14.5 M44 18 L46 14.5" />
    </>
  ),
}

export const SUB_ICON_IDS = Object.keys(ICONS)

export default function SubIcon({ subId, size = 24, strokeWidth = 2, className = '', style }) {
  const body = ICONS[subId] ?? ALTERNATES[subId]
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
