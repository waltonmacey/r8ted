import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './lib/auth'
import Nav from './components/Nav'
import Footer from './components/Footer'
import Home from './pages/Home'
import Domain from './pages/Domain'
import Subcategory from './pages/Subcategory'
import ListDetail from './pages/ListDetail'
import NewList from './pages/NewList'
import MyLists from './pages/MyLists'
import ContenderPicker from './pages/ContenderPicker'
import Arrange from './pages/Arrange'
import AdminNotes from './pages/AdminNotes'
import NoteAnywhere from './components/NoteAnywhere'
import DuelSession from './pages/DuelSession'
import ScorePass from './pages/ScorePass'
import Credits from './pages/Credits'
import AdminImages from './pages/AdminImages'
import Curate from './pages/Curate'

// HashRouter keeps GitHub Pages routing dead simple (no 404 fallback tricks),
// and matches the POC's hash URL scheme: #/, #/domain/{id}, #/sub/{d}/{s},
// #/list/{id}, #/session/{id}, #/score/{id}. Phase 8 adds #/pick/{id}, the
// contender selection step between the catalog picker and the duel.

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <HashRouter>
        <Nav />
        <NoteAnywhere />
        {/* pt-16 offsets the fixed h-16 nav; 1440px container with 16px/64px
            margins per spec section 5. */}
        <main className="mx-auto max-w-[1440px] px-4 pb-24 pt-16 lg:px-16">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/domain/:domainId" element={<Domain />} />
            <Route path="/sub/:domainId/:subId" element={<Subcategory />} />
            <Route path="/list/:listId" element={<ListDetail />} />
            <Route path="/new/:domainId/:subId" element={<NewList />} />
            <Route path="/me" element={<MyLists />} />
            <Route path="/pick/:listId" element={<ContenderPicker />} />
            <Route path="/arrange/:listId" element={<Arrange />} />
            <Route path="/admin/notes" element={<AdminNotes />} />
            <Route path="/session/:listId" element={<DuelSession />} />
            <Route path="/score/:listId" element={<ScorePass />} />
            <Route path="/credits" element={<Credits />} />
            <Route path="/admin/images" element={<AdminImages />} />
            <Route path="/admin/curate" element={<Curate />} />
            <Route path="/admin/curate/:catalogId" element={<Curate />} />
          </Routes>
        </main>
        <Footer />
      </HashRouter>
    </AuthProvider>
  </React.StrictMode>
)
