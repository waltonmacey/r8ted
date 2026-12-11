// Image sources beyond Wikimedia, for the curation studio:
//
//   tmdb      The Movie Database: posters, backdrops, people. Needs TMDB_KEY
//             (v3 API key) or TMDB_TOKEN (read access token) in .env.local,
//             without a VITE_ prefix so it never reaches the browser bundle.
//   sportsdb  TheSportsDB: team badges, logos, fan art, banners, jerseys;
//             player photos and cutouts. Free public key.
//   music     MusicBrainz search, front covers from the Cover Art Archive.
//
// Unlike Wikimedia these images are copyrighted. The owner chose (2026-12-11)
// to self-host them with a credit, and TMDB's required notice is on the
// credits page.
//
// Each search is one request and returns candidates shaped like Wikimedia's:
// { file, thumb, url, credit, source, from }. `file` is the full-size https
// URL, which is also what an item's imageFile records, so enrich-images can
// download it again later.

const UA = { 'User-Agent': 'r8ted-catalog-images/0.4 (https://waltonmacey.github.io/r8ted/; personal catalog curation)' }

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { ...UA, Accept: 'application/json', ...headers } })
  if (r.status === 401) throw new Error('TMDB refused the key; check TMDB_KEY or TMDB_TOKEN in .env.local')
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`)
  return r.json()
}

// Which sources suit which subcategory, best first. The studio queries these
// alongside Wikimedia when an item is opened.
export const SOURCES_FOR = {
  movies: ['tmdb'],
  'tv-anime': ['tmdb'],
  characters: ['tmdb'],
  'athletes-legends': ['sportsdb'],
  'teams-dynasties': ['sportsdb'],
  'music-audio': ['music'],
}

export const SOURCE_NAMES = { tmdb: 'TMDB', sportsdb: 'TheSportsDB', music: 'Cover Art Archive' }

// ---- TMDB ----

const TMDB_IMG = 'https://image.tmdb.org/t/p'

export async function tmdbSearch(phrase, env) {
  const key = env.TMDB_KEY
  const token = env.TMDB_TOKEN
  if (!key && !token) throw new Error('add TMDB_KEY or TMDB_TOKEN to .env.local to search TMDB')
  const u = new URL('https://api.themoviedb.org/3/search/multi')
  u.searchParams.set('query', phrase)
  u.searchParams.set('include_adult', 'false')
  if (!token) u.searchParams.set('api_key', key)
  const j = await getJson(u, token ? { Authorization: `Bearer ${token}` } : {})
  const out = []
  for (const r of (j.results || []).slice(0, 6)) {
    const title = r.title || r.name
    const year = (r.release_date || r.first_air_date || '').slice(0, 4)
    const label = `${title}${year ? ` (${year})` : ''}`
    const page = `https://www.themoviedb.org/${r.media_type}/${r.id}`
    const add = (p, kind, thumbSize) =>
      p &&
      out.push({
        file: `${TMDB_IMG}/original${p}`,
        thumb: `${TMDB_IMG}/${thumbSize}${p}`,
        url: `${TMDB_IMG}/original${p}`,
        credit: `${label} ${kind} / via TMDB`,
        source: page,
        from: `${kind}: ${label}`,
      })
    add(r.poster_path, 'poster', 'w342')
    add(r.backdrop_path, 'backdrop', 'w300')
    add(r.profile_path, 'photo', 'w185')
  }
  return out
}

// ---- TheSportsDB ----

const SDB = 'https://www.thesportsdb.com/api/v1/json/123'

export async function sportsdbSearch(phrase) {
  // Teams and players in one go; the free tier allows 30 requests a minute.
  const [teams, players] = await Promise.all([
    getJson(`${SDB}/searchteams.php?t=${encodeURIComponent(phrase)}`).catch(() => ({})),
    getJson(`${SDB}/searchplayers.php?p=${encodeURIComponent(phrase)}`).catch(() => ({})),
  ])
  const out = []
  const add = (url, name, kind, page) =>
    url &&
    out.push({
      file: url,
      thumb: `${url}/medium`,
      url,
      credit: `${name} ${kind} / via TheSportsDB`,
      source: page,
      from: `${kind}: ${name}`,
    })
  for (const t of (teams.teams || []).slice(0, 3)) {
    const page = `https://www.thesportsdb.com/team/${t.idTeam}`
    add(t.strBadge, t.strTeam, 'badge', page)
    add(t.strLogo, t.strTeam, 'logo', page)
    for (const k of ['strFanart1', 'strFanart2', 'strFanart3', 'strFanart4']) add(t[k], t.strTeam, 'fan art', page)
    add(t.strBanner, t.strTeam, 'banner', page)
    add(t.strEquipment, t.strTeam, 'jersey', page)
  }
  for (const p of (players.player || []).slice(0, 3)) {
    const page = `https://www.thesportsdb.com/player/${p.idPlayer}`
    add(p.strThumb, p.strPlayer, 'photo', page)
    add(p.strCutout, p.strPlayer, 'cutout', page)
    add(p.strRender, p.strPlayer, 'render', page)
  }
  return out
}

// ---- MusicBrainz + Cover Art Archive ----

export async function musicSearch(phrase) {
  // One MusicBrainz request; the cover URLs are fixed redirects, so no Cover
  // Art Archive request happens until a thumbnail is shown or picked. Release
  // groups without art just show a broken thumbnail in the studio.
  const u = `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(phrase)}&fmt=json&limit=8`
  const j = await getJson(u)
  return (j['release-groups'] || []).map((g) => {
    const artist = (g['artist-credit'] || []).map((a) => a.name + (a.joinphrase || '')).join('')
    const label = `${g.title}${artist ? ` by ${artist}` : ''}`
    return {
      file: `https://coverartarchive.org/release-group/${g.id}/front-1200`,
      thumb: `https://coverartarchive.org/release-group/${g.id}/front-250`,
      url: `https://coverartarchive.org/release-group/${g.id}/front-1200`,
      credit: `${label} cover / via Cover Art Archive`,
      source: `https://musicbrainz.org/release-group/${g.id}`,
      from: `${g['primary-type'] || 'release'}: ${label}`,
    }
  })
}

export function searchSource(source, phrase, env) {
  if (source === 'tmdb') return tmdbSearch(phrase, env)
  if (source === 'sportsdb') return sportsdbSearch(phrase)
  if (source === 'music') return musicSearch(phrase)
  throw Object.assign(new Error(`no source ${source}`), { status: 400 })
}
