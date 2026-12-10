import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import curate from './scripts/curate-plugin.mjs'

// base must equal the GitHub repo name for Pages.
// If you rename the repo, change this string to match.
export default defineConfig({
  base: '/r8ted/',
  // curate() only runs under `npm run dev`; it backs the #/admin/curate studio.
  plugins: [react(), curate()],
})
