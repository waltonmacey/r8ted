import React, { lazy, Suspense, useLayoutEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import './index.css'
import { AuthProvider, useAuth } from './lib/auth'
import { loadCatalogs } from './lib/catalogLoader'
import Nav from './components/Nav'
import Footer from './components/Footer'
import Home from './pages/Home'

// Home comes with the first download. Every other page is a file of its own,
// fetched when it is first needed, so visitors never download the curation
// tools. `catalogs: true` also waits for the catalogs, which those pages read
// as soon as they render.
function page(load, { catalogs = false } = {}) {
  const get = () => Promise.all([load(), catalogs && loadCatalogs()]).then(([m]) => m)
  const Page = lazy(() => get().then(loaded, failed))
  Page.preload = get
  return Page
}

// A deploy replaces these files, so a tab opened before it can ask for one
// that is gone. Reloading picks up the new version; if that was just tried,
// say so instead of looping.
const RELOADED = 'r8ted:reloaded-at'
function loaded(m) {
  sessionStorage.removeItem(RELOADED)
  return m
}
function failed(err) {
  console.warn('Page did not load', err)
  if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) > 30000) {
    sessionStorage.setItem(RELOADED, String(Date.now()))
    location.reload()
    return new Promise(() => {})
  }
  return { default: LoadFailed }
}
function LoadFailed() {
  return (
    <div className="py-20">
      <h1 className="font-display text-headline-md">This page didn't load.</h1>
      <p className="mt-2 font-body text-on-surface-variant">Check your connection, then reload.</p>
      <button onClick={() => location.reload()} className="focus-ring btn-primary mt-5">Reload</button>
    </div>
  )
}

const Domain = page(() => import('./pages/Domain'), { catalogs: true })
const Subcategory = page(() => import('./pages/Subcategory'), { catalogs: true })
const ListDetail = page(() => import('./pages/ListDetail'))
const NewList = page(() => import('./pages/NewList'), { catalogs: true })
const Explore = page(() => import('./pages/Explore'), { catalogs: true })
const MyLists = page(() => import('./pages/MyLists'), { catalogs: true })
const Profile = page(() => import('./pages/Profile'), { catalogs: true })
const ContenderPicker = page(() => import('./pages/ContenderPicker'), { catalogs: true })
const Arrange = page(() => import('./pages/Arrange'))
const DuelSession = page(() => import('./pages/DuelSession'))
const ScorePass = page(() => import('./pages/ScorePass'))
const Credits = page(() => import('./pages/Credits'), { catalogs: true })
const Settings = page(() => import('./pages/Settings'))
const AdminNotes = page(() => import('./pages/AdminNotes'), { catalogs: true })
const AdminImages = page(() => import('./pages/AdminImages'), { catalogs: true })
const AdminReview = page(() => import('./pages/AdminReview'), { catalogs: true })
const Curate = page(() => import('./pages/Curate'))
const NoteAnywhere = page(() => import('./components/NoteAnywhere'), { catalogs: true })

// Once the first page is up, fetch the pages people go to next so opening
// them is instant.
const whenIdle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500))
window.addEventListener('load', () =>
  whenIdle(() => [ListDetail, Domain, Subcategory].forEach((p) => p.preload().catch(() => {}))),
)

// A new page starts at its top. Back and forward keep the browser's own
// scroll restoring, and changes within a page (?view=) don't move it.
function ScrollToTop() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  useLayoutEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0)
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

// The note tool is the owner's, so nobody else downloads it.
function AdminTools() {
  const { isAdmin } = useAuth()
  return isAdmin ? (
    <Suspense fallback={null}>
      <NoteAnywhere />
    </Suspense>
  ) : null
}

const Loading = () => <p className="min-h-screen py-20 font-body text-sm text-on-surface-variant">Loading</p>

// HashRouter keeps GitHub Pages routing dead simple (no 404 fallback tricks),
// and matches the POC's hash URL scheme: #/, #/domain/{id}, #/sub/{d}/{s},
// #/list/{id}, #/session/{id}, #/score/{id}. Phase 8 adds #/pick/{id}, the
// contender selection step between the catalog picker and the duel.

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <HashRouter>
        <Nav />
        <ScrollToTop />
        <AdminTools />
        {/* pt-16 offsets the fixed h-16 nav; 1440px container with 16px/64px
            margins per spec section 5. */}
        <main className="mx-auto max-w-[1440px] px-4 pb-24 pt-16 lg:px-16">
          <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/domain/:domainId" element={<Domain />} />
            <Route path="/sub/:domainId/:subId" element={<Subcategory />} />
            <Route path="/list/:listId" element={<ListDetail />} />
            <Route path="/new/:domainId/:subId" element={<NewList />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/me" element={<MyLists />} />
            <Route path="/u/:handle" element={<Profile />} />
            <Route path="/pick/:listId" element={<ContenderPicker />} />
            <Route path="/arrange/:listId" element={<Arrange />} />
            <Route path="/admin/notes" element={<AdminNotes />} />
            <Route path="/session/:listId" element={<DuelSession />} />
            <Route path="/score/:listId" element={<ScorePass />} />
            <Route path="/credits" element={<Credits />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/admin/images" element={<AdminImages />} />
            <Route path="/admin/review" element={<AdminReview />} />
            <Route path="/admin/curate" element={<Curate />} />
            <Route path="/admin/curate/:catalogId" element={<Curate />} />
          </Routes>
          </Suspense>
        </main>
        <Footer />
      </HashRouter>
    </AuthProvider>
  </React.StrictMode>
)
