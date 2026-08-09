import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `base` matters for GitHub Pages, where the app is served from
// https://<user>.github.io/<repo>/ rather than the domain root. Set BASE_PATH=/
// when hosting somewhere that serves the app from the domain root instead.
export default defineConfig(() => ({
  plugins: [react()],
  base: process.env.BASE_PATH ?? '/KendallGoodWardrobeApp/',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
}))
