// The trading card on #/me: 4 to 8 of your #1s.
//
// A card pick is a list, not a thing: the list carries `cardSpot` (1 to 8) and
// the card shows whatever is #1 on it right now. So the card keeps itself
// current, deleting a list takes it off, and a guest's card moves into their
// account with their lists. It needs no document or security rule of its own.

import { GUEST, getStorage } from './storage'
import { rankedEntries } from './entries'
import { DOMAINS } from './taxonomy'
import { catalogStatus, getCatalog } from './catalogLoader'
import { patchListCache } from './useStored'

export const CARD_MAX = 8
export const CARD_START = 4 // spots an unfinished card shows

export const topOf = (list) => rankedEntries(list.entries ?? [])[0] ?? null

export function ownLists(lists, { firebaseEnabled, user }) {
  if (!firebaseEnabled) return lists
  return lists.filter((l) => l.ownerId === (user ? user.uid : GUEST))
}

// The lists on the card, in order. A list with nothing ranked has no #1 to show.
export function cardLists(mine) {
  return mine
    .filter((l) => Number.isFinite(l.cardSpot) && topOf(l))
    .sort((a, b) => a.cardSpot - b.cardSpot || (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, CARD_MAX)
}

// Make the card exactly these lists, in this order. Returns `mine` updated
// straight away plus a promise for the save.
export function setCard(mine, ids) {
  const spots = new Map()
  for (const l of mine) {
    const i = ids.indexOf(l.id)
    const spot = i < 0 ? null : i + 1
    if ((l.cardSpot ?? null) !== spot) spots.set(l.id, spot)
  }
  const apply = (l) => {
    if (!spots.has(l.id)) return l
    const { cardSpot, ...rest } = l
    const spot = spots.get(l.id)
    return spot ? { ...rest, cardSpot: spot } : rest
  }
  const saved = spots.size
    ? getStorage().saveCardSpots(spots).then(() => patchListCache(apply))
    : Promise.resolve()
  return { apply, saved }
}

// "heist movie" in "#1 heist movie". Catalogs not named here read
// "#1 in Heist Movies", so a new catalog works before it gets a line.
const TOPICS = {
  '90s-toys': '90s toy',
  'animated-shows': 'animated show',
  'anime-protagonists': 'anime protagonist',
  'arcade-classics': 'arcade game',
  'bbq-joints': 'BBQ joint',
  'board-games': 'board game',
  'breakfast-foods': 'breakfast food',
  'burger-chains': 'burger chain',
  candy: 'candy',
  'card-games': 'card game',
  cars: 'car',
  'childhood-consoles': 'childhood console',
  'christmas-movies': 'Christmas movie',
  'classic-rock-bands': 'classic rock band',
  'clothing-brands': 'clothing brand',
  'college-football-dynasties': 'college football dynasty',
  'college-towns': 'college town',
  countries: 'country',
  'everyday-apps': 'everyday app',
  'fast-food-chains': 'fast food chain',
  'gaming-handhelds': 'gaming handheld',
  'harry-potter-books': 'Harry Potter book',
  'head-coaches': 'head coach',
  headphones: 'headphones',
  'heavyweight-boxers': 'heavyweight boxer',
  'heist-movies': 'heist movie',
  'hiking-trails': 'hiking trail',
  'hip-hop-albums': 'hip-hop album',
  'iconic-memes': 'meme',
  'kitchen-tools': 'kitchen tool',
  'limited-series': 'limited series',
  'memphis-neighborhoods': 'Memphis neighborhood',
  'mlb-dynasties': 'MLB dynasty',
  'movie-monsters': 'movie monster',
  'movie-villains': 'movie villain',
  'n64-games': 'N64 game',
  'national-parks': 'national park',
  'natural-wonders': 'natural wonder',
  'nba-players': 'NBA player',
  'nba-title-teams': 'NBA title team',
  'nfl-dynasty-runs': 'NFL dynasty',
  'nfl-quarterbacks': 'NFL quarterback',
  'nfl-running-backs': 'NFL running back',
  'nolan-films': 'Christopher Nolan film',
  'olympic-basketball-teams': 'Olympic basketball team',
  'one-hit-wonders': 'one-hit wonder',
  'outdoor-activities': 'outdoor activity',
  'party-games': 'party game',
  'pickup-sports': 'pickup sport',
  'pixar-films': 'Pixar film',
  'pizza-chains': 'pizza chain',
  'pizza-styles': 'pizza style',
  podcasts: 'podcast',
  'point-guards': 'NBA point guard',
  'prestige-dramas': 'prestige drama',
  rappers: 'rapper',
  'revenge-movies': 'revenge movie',
  'rom-coms': 'rom-com',
  'school-books': 'school book',
  'sci-fi-novels': 'sci-fi novel',
  'shonen-anime': 'shonen anime',
  'sitcom-characters': 'sitcom character',
  sitcoms: 'sitcom',
  smartphones: 'smartphone',
  'sneaker-silhouettes': 'sneaker',
  'social-platforms': 'social platform',
  sodas: 'soda',
  'sports-movies': 'sports movie',
  steakhouses: 'steakhouse',
  'streetwear-brands': 'streetwear brand',
  'sunglasses-brands': 'sunglasses brand',
  superheroes: 'superhero',
  'tennessee-state-parks': 'Tennessee state park',
  'us-beaches': 'US beach',
  'us-cities': 'US city',
  'video-game-characters': 'video game character',
  'watch-brands': 'watch brand',
  'websites-all-time': 'website',
  'world-cities': 'world city',
  'world-cuisines': 'world cuisine',
  'ya-series': 'YA series',
  'youtube-channels': 'YouTube channel',
  'zelda-games': 'Zelda game',
}

export function topicLabel(list) {
  const topic = TOPICS[list.catalogId]
  if (topic) return `#1 ${topic}`
  return `#1 in ${getCatalog(list.catalogId)?.name ?? list.title}`
}

// What to rank next, broad and personal topics first.
const SUGGESTED = [
  'classic-rock-bands', 'heist-movies', 'childhood-consoles', 'sci-fi-novels', 'college-football-dynasties',
  'sneaker-silhouettes', 'sitcoms', 'national-parks', 'clothing-brands', 'cars', 'rappers', 'world-cities',
  'rom-coms', 'sodas', 'nba-players', 'watch-brands', 'candy', 'superheroes', 'school-books', 'fast-food-chains',
]

export function suggestions(mine, count) {
  const out = []
  for (const id of SUGGESTED) {
    if (out.length === count) break
    const catalog = getCatalog(id)
    if (!catalog || !catalogStatus(catalog).included) continue
    const started = mine.filter((l) => l.catalogId === id)
    if (started.some(topOf)) continue
    const subId = catalog.subcategories?.[0]
    const domain = DOMAINS.find((d) => d.subcategories.some((s) => s.id === subId))
    if (!domain) continue
    out.push({
      id,
      topic: TOPICS[id],
      name: catalog.name,
      item: catalog.items.find((i) => i.imageUrl),
      to: started[0] ? `/list/${started[0].id}` : `/new/${domain.id}/${subId}?catalog=${id}`,
    })
  }
  return out
}
