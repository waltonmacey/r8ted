// Bulk add for the curation studio: one pasted name in, one catalog item out,
// with its image picked automatically and a confidence the studio shows.
//
//   movies, TV & anime     TMDB poster, plus year and director or network
//   books & comics         Open Library cover, plus author and year; a line
//                          may name the author: "Dune by Frank Herbert"
//   everything else        Wikipedia: best article for "<name> <hint>", its
//                          lead image (or logo, for brands); athletes fall
//                          back to TheSportsDB when the article has no free
//                          image
//
// status: 'exact' (trust it), 'unsure' (a best guess is applied; options lets
// the owner swap it), 'none' (added without an image).

import * as wiki from './wiki.mjs'
import { sportsdbSearch } from './sources.mjs'

const TMDB_IMG = 'https://image.tmdb.org/t/p'

// "Notting Hill (1999)" -> { name: 'Notting Hill', year: '1999' }
export function parseLine(line) {
  const clean = String(line || '').trim().replace(/^(?:[-*•]\s+|\d{1,3}[.)]\s+)/, '').trim()
  const m = clean.match(/^(.*?)\s*\((\d{4})\)\s*$/)
  return m ? { name: m[1].trim(), year: m[2] } : { name: clean, year: null }
}

async function tmdb(pathname, params, env) {
  const u = new URL(`https://api.themoviedb.org/3/${pathname}`)
  for (const [k, v] of Object.entries(params || {})) if (v) u.searchParams.set(k, v)
  const headers = env.TMDB_TOKEN ? { Authorization: `Bearer ${env.TMDB_TOKEN}` } : {}
  if (!env.TMDB_TOKEN) {
    if (!env.TMDB_KEY) throw new Error('add TMDB_KEY or TMDB_TOKEN to .env.local')
    u.searchParams.set('api_key', env.TMDB_KEY)
  }
  const r = await fetch(u, { headers })
  if (!r.ok) throw new Error(`TMDB ${r.status}`)
  return r.json()
}

export async function matchTmdb(name, year, kind, env) {
  const isTv = kind === 'tv'
  const j = await tmdb(`search/${kind}`, { query: name, [isTv ? 'first_air_date_year' : 'year']: year, include_adult: 'false' }, env)
  let results = (j.results || []).filter((r) => r.poster_path)
  // A wrong year hint finds nothing; try again without it.
  if (!results.length && year) {
    const k = await tmdb(`search/${kind}`, { query: name, include_adult: 'false' }, env)
    results = (k.results || []).filter((r) => r.poster_path)
  }
  if (!results.length) return { status: 'none' }
  const title = (r) => r.title || r.name
  const yr = (r) => (r.release_date || r.first_air_date || '').slice(0, 4)
  const score = (r) =>
    wiki.titleScore(title(r), name) * 10 + (year && yr(r) === year ? 5 : 0) + Math.min(4, Math.log10(1 + (r.vote_count || 0)))
  const ranked = results.slice(0, 8).sort((a, b) => score(b) - score(a))
  const best = ranked[0]
  const exactTitle = wiki.titleScore(title(best), name) === 3
  // Another film of the same name only casts doubt if it is anywhere near as
  // well known (a remake, not a TV movie nobody rated).
  const sameTitleOthers = ranked
    .slice(1)
    .filter((r) => wiki.titleScore(title(r), name) === 3 && (r.vote_count || 0) * 5 > (best.vote_count || 0))
  const exact = exactTitle && (year ? yr(best) === year : sameTitleOthers.length === 0)

  const option = (r) => {
    const label = `${title(r)}${yr(r) ? ` (${yr(r)})` : ''}`
    return {
      file: `${TMDB_IMG}/original${r.poster_path}`,
      thumb: `${TMDB_IMG}/w342${r.poster_path}`,
      url: `${TMDB_IMG}/original${r.poster_path}`,
      credit: `${label} poster / via TMDB`,
      source: `https://www.themoviedb.org/${kind}/${r.id}`,
      from: label,
    }
  }

  // Details for the key stat line, as the existing film and TV catalogs have.
  const meta = {}
  if (yr(best)) meta[isTv ? 'years' : 'year'] = yr(best)
  try {
    if (isTv) {
      const d = await tmdb(`tv/${best.id}`, {}, env)
      const end = (d.last_air_date || '').slice(0, 4)
      if (yr(best)) meta.years = d.in_production || !end || end === yr(best) ? (d.in_production ? `${yr(best)}-` : yr(best)) : `${yr(best)}-${end}`
      if (d.networks?.[0]?.name) meta.network = d.networks[0].name
    } else {
      const c = await tmdb(`movie/${best.id}/credits`, {}, env)
      const dir = (c.crew || []).filter((p) => p.job === 'Director').map((p) => p.name)
      if (dir.length) meta.director = dir.slice(0, 2).join(', ')
    }
  } catch {
    // Details are a nice-to-have.
  }

  return {
    status: exact ? 'exact' : 'unsure',
    pick: option(best),
    options: ranked.slice(0, 6).map(option),
    meta,
    note: exact ? '' : `matched "${title(best)}${yr(best) ? ` (${yr(best)})` : ''}"`,
  }
}

async function matchWiki(cat, name) {
  const { hint, expect, logoFirst } = wiki.hintsFor(cat)
  const found = await wiki.searchArticles(`${name} ${hint}`.trim(), 6, { images: true })
  const ranked = found
    .map((a, index) => ({ a, index, s: wiki.titleScore(a.title, name), fits: expect.test(a.desc) }))
    .sort((p, q) => q.s + (q.fits ? 1 : 0) - (p.s + (p.fits ? 1 : 0)) || p.index - q.index)
  const best = ranked[0]
  if (!best) return { status: 'none' }
  const { candidates } = await wiki.articleCandidates(best.a, 8)
  let options = candidates
  if (logoFirst) options = [...candidates.filter((c) => c.from === 'logo'), ...candidates.filter((c) => c.from !== 'logo')]
  const exact = (best.s === 3 && best.fits) || (best.s >= 2 && best.fits && best.index === 0)
  return {
    status: options.length ? (exact ? 'exact' : 'unsure') : 'none',
    pick: options[0] || null,
    options: options.slice(0, 6),
    wiki: best.a.title,
    note: exact ? '' : `matched article "${best.a.title}"`,
  }
}

// "Dune by Frank Herbert" -> { name: 'Dune', author: 'Frank Herbert' }
export function splitAuthor(name) {
  const m = name.match(/^(.*\S)\s+by\s+(\S.*)$/i)
  return m ? { name: m[1], author: m[2] } : { name, author: null }
}

export async function matchBook(name, author, year) {
  const u = new URL('https://openlibrary.org/search.json')
  u.searchParams.set('title', name)
  if (author) u.searchParams.set('author', author)
  u.searchParams.set('limit', '10')
  u.searchParams.set('fields', 'key,title,author_name,first_publish_year,cover_i,edition_count')
  const r = await fetch(u, { headers: { 'User-Agent': 'r8ted-catalog-curation/1.0' } })
  if (!r.ok) throw new Error(`Open Library ${r.status}`)
  const docs = ((await r.json()).docs || []).filter((d) => d.cover_i)
  if (!docs.length) return { status: 'none' }
  const score = (d) =>
    wiki.titleScore(d.title, name) * 10 +
    (author && (d.author_name || []).some((a) => wiki.norm(a) === wiki.norm(author)) ? 6 : 0) +
    Math.min(5, Math.log10(1 + (d.edition_count || 0)) * 2)
  const ranked = docs.sort((a, b) => score(b) - score(a))
  const best = ranked[0]
  const authorOk = !author || (best.author_name || []).some((a) => wiki.norm(a) === wiki.norm(author))
  const exact = wiki.titleScore(best.title, name) === 3 && authorOk
  const option = (d) => ({
    file: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`,
    thumb: `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`,
    url: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`,
    credit: `${d.title} cover / via Open Library`,
    source: `https://openlibrary.org${d.key}`,
    from: `${d.title}${d.author_name?.[0] ? ` by ${d.author_name[0]}` : ''}`,
  })
  const meta = {}
  if (best.author_name?.[0]) meta.author = author || best.author_name[0]
  if (year || best.first_publish_year) meta.year = String(year || best.first_publish_year)
  return {
    status: exact ? 'exact' : 'unsure',
    pick: option(best),
    options: ranked.slice(0, 6).map(option),
    meta,
    note: exact ? '' : `matched "${best.title}"${best.author_name?.[0] ? ` by ${best.author_name[0]}` : ''}`,
  }
}

export async function autoMatch(cat, name, year, env, { author = null } = {}) {
  const subs = cat.subcategories || []
  if (subs.includes('movies')) return matchTmdb(name, year, 'movie', env)
  if (subs.includes('tv-anime')) return matchTmdb(name, year, 'tv', env)
  if (subs.includes('books-comics')) return matchBook(name, author, year)
  const w = await matchWiki(cat, name)
  if (w.pick || !(subs.includes('athletes-legends') || subs.includes('teams-dynasties'))) return w
  const sdb = (await sportsdbSearch(name).catch(() => [])).filter((o) => /^(photo|cutout|badge|logo)/.test(o.from))
  if (!sdb.length) return w
  return { status: 'unsure', pick: sdb[0], options: sdb.slice(0, 6), wiki: w.wiki, note: 'no free Wikipedia image; TheSportsDB used' }
}
