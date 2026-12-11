// Profanity check for user-chosen text (handles today). Uses the `obscenity`
// library: it sees through leetspeak (sh1t), stretched letters (fuuuck) and
// look-alike characters, and its allowlist keeps words like "assassin" and
// "Scunthorpe" clear. Loaded on demand so it stays out of the main bundle.
//
// Handles use underscores as spaces, so each one is checked two ways: with
// underscores as spaces, and with them removed (catches f_u_c_k).
// Client-side only: Firestore rules can't run a library, so a determined
// person could bypass it through the API. The admin can still delete lists,
// and the handle registry is visible in the console.

// Titles this site is likely to see that the dataset would otherwise flag.
// Each is also allowed with its spaces removed, to match the joined variant.
const EXTRA_ALLOWED = ['moby dick', 'dick tracy', 'dick van dyke', 'philip k dick', 'dick clark'].flatMap((t) => [t, t.replace(/ /g, '')])

let matcher = null
async function getMatcher() {
  if (!matcher) {
    const { RegExpMatcher, englishDataset, englishRecommendedTransformers } = await import('obscenity')
    const built = englishDataset.build()
    matcher = new RegExpMatcher({
      ...built,
      whitelistedTerms: [...(built.whitelistedTerms || []), ...EXTRA_ALLOWED],
      ...englishRecommendedTransformers,
    })
  }
  return matcher
}

export async function isProfane(text) {
  const m = await getMatcher()
  const t = String(text || '')
  return [t.replace(/_/g, ' '), t.replace(/_/g, '')].some((v) => m.hasMatch(v))
}
