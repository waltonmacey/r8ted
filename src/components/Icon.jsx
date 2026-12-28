// Small line icons for buttons and menus. Decorative: the control carries the
// words or an aria-label.

const PATHS = {
  duel: 'M20 4L8 16M4 4l12 12M5.5 13.5l5 5M18.5 13.5l-5 5M8 16l-4 4M16 16l4 4',
  score: 'M5 4v9M5 17v3M12 4v3M12 11v9M19 4v11M19 19v1M3 15h4M10 9h4M17 17h4',
  plus: 'M12 5v14M5 12h14',
  redo: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
  star: 'M12 4l2.5 5.2 5.5.8-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.5-.8z',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  bin: 'M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  pen: 'M4 20l1-4L16 5l3 3L8 19z',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  close: 'M6 6l12 12M18 6L6 18',
  drag: 'M5 8h14M5 12h14M5 16h14',
  card: 'M6 3h12v18H6zM9 17h6M12 6.500l1.200 2.600 2.800.3-2.100 1.900.6 2.800-2.500-1.500-2.500 1.500.6-2.800L8 9.400l2.800-.3z',
  person: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M4 20c0-4 3.500-5.500 8-5.500s8 1.500 8 5.500z',
  out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  share: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6',
}

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
