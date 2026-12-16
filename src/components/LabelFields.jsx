// The four things a list scores on, as four text fields. Shared by the new
// list page and the list's own "Edit title and labels".

export const field =
  'focus-ring w-full min-w-0 rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 font-body text-base text-on-surface placeholder:text-outline'

// Same limits as firestore.rules.
export const TITLE_MAX = 120
export const TAGLINE_MAX = 280

export const cleanLabels = (labels) => labels.map((l) => l.trim() || '-')

export default function LabelFields({ labels, onChange, className = 'grid-cols-2' }) {
  return (
    <div className={`grid gap-2 ${className}`}>
      {labels.map((l, i) => (
        <input
          key={i}
          aria-label={`Score label ${i + 1}`}
          value={l}
          maxLength={40}
          onChange={(e) => onChange(labels.map((x, j) => (j === i ? e.target.value : x)))}
          className={field}
        />
      ))}
    </div>
  )
}
