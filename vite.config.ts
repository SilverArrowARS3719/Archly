import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)).replace(/\\/g, '/')

// Three pages: the home page (index.html, plain HTML on the taste kit), the planner (app.html, React) and
// logging in / signing up (login.html, React).
export default defineConfig({
  plugins: [react()],
  // the check scripts keep a Chrome profile and raw screenshots here; watching Chrome's locked files
  // crashes the server. Only the top-level folders: public/img must stay watched or Vite stops serving it.
  server: { port: 1113, strictPort: true, watch: { ignored: [here('./.taste-skill') + '/**', here('./shots') + '/**', here('./dist') + '/**'] } },
  build: { rollupOptions: { input: { home: 'index.html', app: 'app.html', login: 'login.html', terms: 'terms.html', privacy: 'privacy.html', archie: 'archie.html', credits: 'credits.html' } } },
})
