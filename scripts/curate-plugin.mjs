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
//   POST select      { catalog, item, file, credit?, source?, wiki?, search? }
//   POST no-image    { catalog, item }
//   POST item        { catalog, item, patch }   name, meta, wiki, search
//   POST add-item    { catalog, name }
//   POST delete-item { catalog, item }
//   POST move-item   { catalog, item, dir }     dir -1 up, 1 down
//   POST catalog     { catalog, patch }         name, subcategories, grade (A-F, null clears)
//
// Writes made here would normally make Vite reload every open page, which
// would throw away the studio's state after each click. handleHotUpdate
// swallows the reload for files this plugin just wrote; other pages pick up
// the change on their next refresh.

import fs from 'node:fs'
import path from 'node:path'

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
      const { readCatalog, catalogIds, applyImage, clearImage, CAT_DIR } = images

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
            const { hint } = wiki.hintsFor(cat)
            articles = await wiki.searchArticles(item.search || `${item.name} ${hint}`.trim(), 6)
            target = articles[0]?.title
          }
          if (!target) return { article: null, candidates: [], articles }
          if (!candidateCache.has(target)) candidateCache.set(target, await wiki.articleCandidates(target))
          return { ...candidateCache.get(target), articles }
        },

        'POST search': async ({ phrase }) => {
          const articles = await wiki.searchArticles(phrase, 8)
          const files = await wiki.commonsSearch(phrase, 12)
          return { articles, files }
        },

        'POST select': async ({ catalog, item: itemId, file, credit, source, wiki: pin, search }) => {
          const cat = readCatalog(catalog)
          const item = findItem(cat, itemId)
          if (pin !== undefined) item.wiki = pin || undefined
          if (search !== undefined) item.search = search || undefined
          await applyImage(catalog, item, file, credit ? { credit, source } : null)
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
          const item = { id, name: clean, imageUrl: '' }
          cat.items.push(item)
          save(cat)
          return item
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

        'POST catalog': async ({ catalog, patch }) => {
          const cat = readCatalog(catalog)
          if (patch.name !== undefined) {
            const v = String(patch.name).trim()
            if (v) cat.name = v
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
