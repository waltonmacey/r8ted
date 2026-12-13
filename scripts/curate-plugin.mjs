// Vite plugin behind the curation studio (#/admin/curate). Dev server only
// (`npm run dev`): it edits src/catalogs/*.json and public/img/c/ on this
// machine, so the live site can never write anything. Changes reach the live
// site the usual way, commit then `npm run ship`.
//
// JSON endpoints under /__curate:
//   GET  catalogs                               every catalog, summarised
//   GET  catalog?id=                            one catalog, in full
//   POST candidates  { catalog, item, title? }  image options for an item
//   POST search      { catalog, phrase }        articles + Commons files for a phrase
//   POST select      { catalog, item, file, credit?, source?, thumb?, wiki?, search? }
//   POST source      { catalog, source, phrase }  tmdb | sportsdb | music results
//   GET  sources?catalog=                       the extra sources that suit a catalog
//   POST own-image   { catalog, item, url? | data? (base64), credit, source?, logo? }
//   POST no-image    { catalog, item }
//   POST item        { catalog, item, patch }   name, meta, wiki, search
//   POST add-item    { catalog, name }
//   POST auto-add    { catalog, line }      add one pasted name, image picked automatically
//   POST delete-item { catalog, item }
//   POST move-item   { catalog, item, dir }     dir -1 up, 1 down
//   POST catalog     { catalog, patch }         name, tagline, subcategories, grade (A-F, null clears)
//   POST new-catalog { name, subcategory, tagline? }  an empty catalog file
//
// Writes made here would normally make Vite reload every open page, which
// would throw away the studio's state after each click. handleHotUpdate
// swallows the reload for files this plugin just wrote; other pages pick up
// the change on their next refresh.

import fs from 'node:fs'
import path from 'node:path'
import { loadEnv } from 'vite'

const recentWrites = new Map()

export default function curatePlugin() {
  return {
    name: 'r8ted-curate',
    apply: 'serve',
    handleHotUpdate(ctx) {
      const t = recentWrites.get(path.resolve(ctx.file))
      if (t && Date.now() - t < 3000) return []
    },
    async configureServer(server) {
      // Loaded lazily so a production build never touches sharp.
      const wiki = await import('./lib/wiki.mjs')
      const images = await import('./lib/images.mjs')
      const sources = await import('./lib/sources.mjs')
      const autoadd = await import('./lib/autoadd.mjs')
      const { readCatalog, catalogIds, applyImage, applyOwnImage, clearImage, CAT_DIR } = images
      // Read on every use, so a key added to .env.local works without a restart.
      const secrets = () => loadEnv(server.config.mode, server.config.root, 'TMDB_')

      function save(cat) {
        recentWrites.set(path.resolve(path.join(CAT_DIR, `${cat.id}.json`)), Date.now())
        images.writeCatalog(cat)
      }
      function findItem(cat, id) {
        const item = cat.items.find((i) => i.id === id)
        if (!item) throw Object.assign(new Error(`no item ${id} in ${cat.id}`), { status: 404 })
        return item
      }
      const candidateCache = new Map()

      // Notes are read fresh on every request, so edits Claude makes to the
      // file by hand (replies) show up without a restart.
      const NOTES = path.resolve(server.config.root, 'notes/notes.json')
      const readNotes = () => (fs.existsSync(NOTES) ? JSON.parse(fs.readFileSync(NOTES, 'utf8')) : [])
      const writeNotes = (all) => {
        fs.mkdirSync(path.dirname(NOTES), { recursive: true })
        fs.writeFileSync(NOTES, JSON.stringify(all, null, 2) + '\n')
      }

      // A new item with an id unique in the catalog.
      function newItem(cat, name) {
        const clean = String(name || '').trim()
        if (!clean) throw Object.assign(new Error('name required'), { status: 400 })
        const base =
          clean
            .normalize('NFKD')
            .replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/&/g, ' and ')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'item'
        let id = base
        for (let n = 2; cat.items.some((i) => i.id === id); n++) id = `${base}-${n}`
        return { id, name: clean, imageUrl: '' }
      }

      const routes = {
        'GET catalogs': async () =>
          catalogIds().map((id) => {
            const c = readCatalog(id)
            return {
              id,
              name: c.name,
              subcategories: c.subcategories,
              count: c.items.length,
              withImages: c.items.filter((i) => i.imageUrl).length,
            }
          }),

        'GET catalog': async (q) => readCatalog(q.get('id')),

        'POST candidates': async ({ catalog, item: itemId, title }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          let target = title || item.wiki
          let articles = []
          if (!target) {
            // The search also brings back each article's file names, so the
            // top hit needs no second lookup.
            const { hint } = wiki.hintsFor(cat)
            articles = await wiki.searchArticles(item.search || `${item.name} ${hint}`.trim(), 6, { images: true })
            target = articles[0]
          }
          if (!target) return { article: null, candidates: [], articles }
          const key = typeof target === 'string' ? target : target.title
          if (!candidateCache.has(key)) candidateCache.set(key, await wiki.articleCandidates(target))
          const strip = ({ images: _i, ...a }) => a
          const out = candidateCache.get(key)
          return { ...out, article: out.article && strip(out.article), articles: articles.map(strip) }
        },

        'GET sources': async (q) => {
          const cat = readCatalog(q.get('catalog'))
          const ids = [...new Set((cat.subcategories || []).flatMap((s) => sources.SOURCES_FOR[s] || []))]
          return { suggested: ids, all: Object.entries(sources.SOURCE_NAMES).map(([id, name]) => ({ id, name })) }
        },

        'POST source': async ({ source, phrase }) => ({ files: await sources.searchSource(source, phrase, secrets()) }),

        'POST search': async ({ phrase }) => {
          const articles = await wiki.searchArticles(phrase, 8)
          const files = await wiki.commonsSearch(phrase, 12)
          return { articles, files }
        },

        'POST select': async ({ catalog, item: itemId, file, credit, source, thumb, wiki: pin, search }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          if (pin !== undefined) item.wiki = pin || undefined
          if (search !== undefined) item.search = search || undefined
          await applyImage(catalog, item, file, credit ? { credit, source, thumb } : { thumb })
          save(cat)
          return item
        },

        // An image the owner supplies: a pasted URL (fetched here) or a file
        // dropped in the browser (sent as base64).
        'POST own-image': async ({ catalog, item: itemId, url, data, credit, source, logo }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          let buf
          if (data) buf = Buffer.from(String(data).replace(/^data:[^,]*,/, ''), 'base64')
          else if (url && /^https?:\/\//.test(url)) {
            // Wikimedia wants the identified agent; other sites often refuse
            // anything that does not look like a browser.
            const ua = /(^|\.)(wikimedia|wikipedia)\.org$/.test(new URL(url).hostname)
              ? 'r8ted-catalog-images/0.4 (https://waltonmacey.github.io/r8ted/; personal catalog curation)'
              : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
            const r = await fetch(url, { headers: { 'User-Agent': ua } })
            if (!r.ok) throw Object.assign(new Error(`fetching that URL failed (${r.status})`), { status: 400 })
            buf = Buffer.from(await r.arrayBuffer())
          } else throw Object.assign(new Error('paste an http(s) image URL or drop a file'), { status: 400 })
          if (buf.length > 25e6) throw Object.assign(new Error('image is over 25 MB'), { status: 400 })
          await applyOwnImage(catalog, item, { buf, credit, source: source || (data ? '' : url), logo: !!logo })
          save(cat)
          return item
        },

        'POST no-image': async ({ catalog, item: itemId }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          clearImage(catalog, item)
          item.noImage = true
          save(cat)
          return item
        },

        'POST item': async ({ catalog, item: itemId, patch }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          for (const k of ['name', 'wiki', 'search']) {
            if (patch[k] === undefined) continue
            const v = String(patch[k] ?? '').trim()
            if (k === 'name' && !v) throw Object.assign(new Error('name cannot be empty'), { status: 400 })
            item[k] = v || undefined
          }
          if (patch.meta !== undefined) {
            const meta = {}
            for (const [k, v] of Object.entries(patch.meta || {})) {
              const key = String(k).trim()
              const val = String(v ?? '').trim()
              if (key && val) meta[key] = val
            }
            if (Object.keys(meta).length) item.meta = meta
            else delete item.meta
          }
          if (patch.noImage === false) delete item.noImage
          save(cat)
          return item
        },

        'POST add-item': async ({ catalog, name }) => {
          const cat = readCatalog(catalog)
          const item = newItem(cat, name)
          cat.items.push(item)
          save(cat)
          return item
        },

        // Bulk add, one line per call so the studio can show progress. A name
        // already in the catalog is skipped. A best-guess image is applied
        // even when unsure, with the options returned for a one-click swap.
        'POST auto-add': async ({ catalog, line }) => {
          let { name, year } = autoadd.parseLine(line)
          let cat = readCatalog(catalog)
          let author = null
          if ((cat.subcategories || []).includes('books-comics')) ({ name, author } = autoadd.splitAuthor(name))
          if (!name) throw Object.assign(new Error('empty line'), { status: 400 })
          const dupe = cat.items.find((i) => wiki.norm(i.name) === wiki.norm(name))
          if (dupe) return { status: 'duplicate', item: dupe, options: [] }
          const m = await autoadd.autoMatch(cat, name, year, secrets(), { author })
          cat = readCatalog(catalog)
          const item = newItem(cat, name)
          if (m.wiki) item.wiki = m.wiki
          if (m.meta && Object.keys(m.meta).length) item.meta = m.meta
          cat.items.push(item)
          let note = m.note || ''
          if (m.pick) {
            try {
              await applyImage(catalog, item, m.pick.file, { credit: m.pick.credit, source: m.pick.source, thumb: m.pick.thumb })
            } catch (e) {
              note = `image failed: ${e.message}`
            }
          }
          save(cat)
          return { status: item.imageUrl ? m.status : 'none', item, options: m.options || [], note }
        },

        'POST delete-item': async ({ catalog, item: itemId }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          clearImage(catalog, item)
          cat.items = cat.items.filter((i) => i.id !== itemId)
          save(cat)
          return { ok: true }
        },

        'POST move-item': async ({ catalog, item: itemId, dir }) => {
          const cat = readCatalog(catalog)
          const i = cat.items.findIndex((x) => x.id === itemId)
          const j = i + (dir < 0 ? -1 : 1)
          if (i < 0 || j < 0 || j >= cat.items.length) return { ok: false }
          ;[cat.items[i], cat.items[j]] = [cat.items[j], cat.items[i]]
          save(cat)
          return { ok: true }
        },

        // ---- admin notes (src/lib/notes.js), kept in notes/notes.json ----
        'GET notes': async () => readNotes(),
        'POST notes-add': async ({ note }) => {
          const all = readNotes()
          all.unshift(note)
          writeNotes(all)
          return note
        },
        'POST notes-update': async ({ id, patch }) => {
          const all = readNotes()
          const n = all.find((x) => x.id === id)
          if (!n) throw Object.assign(new Error(`no note ${id}`), { status: 404 })
          Object.assign(n, patch)
          writeNotes(all)
          return n
        },
        'POST notes-delete': async ({ id }) => {
          writeNotes(readNotes().filter((x) => x.id !== id))
          return { ok: true }
        },

        'POST new-catalog': async ({ name, subcategory, tagline }) => {
          const clean = String(name || '').trim()
          if (!clean || !subcategory) throw Object.assign(new Error('name and subcategory required'), { status: 400 })
          const id = newItem({ items: [] }, clean).id
          if (catalogIds().includes(id)) throw Object.assign(new Error(`a catalog "${id}" already exists`), { status: 400 })
          const cat = { id, name: clean, subcategories: [subcategory], items: [] }
          if (tagline && String(tagline).trim()) cat.tagline = String(tagline).trim()
          save(cat)
          return cat
        },

        'POST catalog': async ({ catalog, patch }) => {
          const cat = readCatalog(catalog)
          if (patch.name !== undefined) {
            const v = String(patch.name).trim()
            if (v) cat.name = v
          }
          if (patch.tagline !== undefined) {
            const v = String(patch.tagline ?? '').trim()
            if (v) cat.tagline = v
            else delete cat.tagline
          }
          if (Array.isArray(patch.subcategories) && patch.subcategories.length) cat.subcategories = patch.subcategories
          if (patch.grade !== undefined) {
            if (patch.grade === null || patch.grade === '') delete cat.grade
            else if (['A', 'B', 'C', 'D', 'F'].includes(patch.grade)) cat.grade = patch.grade
            else throw Object.assign(new Error('grade must be A, B, C, D or F'), { status: 400 })
          }
          save(cat)
          return cat
        },
      }

      server.middlewares.use('/__curate', async (req, res) => {
        const url = new URL(req.url, 'http://local')
        const key = `${req.method} ${url.pathname.replace(/^\/+|\/+$/g, '')}`
        const route = routes[key]
        res.setHeader('Content-Type', 'application/json')
        if (!route) {
          res.statusCode = 404
          res.end(JSON.stringify({ error: `no route ${key}` }))
          return
        }
        try {
          let arg = url.searchParams
          if (req.method === 'POST') {
            let body = ''
            for await (const chunk of req) body += chunk
            arg = body ? JSON.parse(body) : {}
          }
          res.end(JSON.stringify(await route(arg)))
        } catch (e) {
          res.statusCode = e.status || 500
          res.end(JSON.stringify({ error: e.message }))
        }
      })
    },
  }
}
