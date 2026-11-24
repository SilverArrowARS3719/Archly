// The home page's colour combos: fills the Colours menu, applies the chosen combo to the page and keeps it
// for the planner (same storage key), so both pages wear the same colours.
import './fonts.css'
import './logo.css'
import './cookies'
import { account, ready } from './auth/account'
import { derive, landingTokens, paletteById, PALETTES, savedPaletteId, savePaletteId, THEME_KEY, VARS_KEY } from './themes'

const root = document.documentElement

function apply(id: string) {
  const p = paletteById(id)
  const vars = landingTokens(derive(p))
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  root.dataset.palette = p.id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--p-bg'])
  try { localStorage.setItem(VARS_KEY, JSON.stringify(vars)) } catch { /* the next visit starts on the default */ }
  document.querySelectorAll<HTMLButtonElement>('[data-palette-id]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.paletteId === p.id)))
}

const list = document.querySelector('[data-palettes]')
if (list) {
  list.innerHTML = PALETTES.map((p, i) => `
    <button type="button" class="combo" data-palette-id="${p.id}" aria-pressed="false">
      <span class="combo__n">${i + 1}</span>
      <span class="combo__dots" aria-hidden="true">${p.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span>
      <span class="combo__name">${p.name}</span>
    </button>`).join('')
  list.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-palette-id]')
    if (!b) return
    savePaletteId(b.dataset.paletteId!)
    apply(b.dataset.paletteId!)
  })
}

// The live planner: the poster holds its place until a click loads the real app in its frame.
document.querySelectorAll<HTMLButtonElement>('[data-live-src]').forEach((btn) => btn.addEventListener('click', () => {
  const frame = btn.closest('.live')!
  const iframe = document.createElement('iframe')
  iframe.src = btn.dataset.liveSrc!
  iframe.title = 'The Archly planner with a furnished living room'
  frame.append(iframe)
  frame.classList.add('is-on')
  iframe.focus()
}))

// Logged in: the top right offers the planner and a way out instead of Log in and Sign up.
const actions = document.querySelector<HTMLElement>('[data-auth-actions]')
void ready.then(() => {
  if (!actions || !account.session()) return
  actions.innerHTML = '<button class="btn btn--secondary" type="button" data-logout>Log out</button><a class="btn btn--primary" href="app.html">Open the planner</a>'
  actions.querySelector('[data-logout]')!.addEventListener('click', () => account.signOut().then(() => location.reload()))
})

apply(savedPaletteId())
// a combo picked in the planner (another tab, or the one embedded below) shows here too
window.addEventListener('storage', (e) => { if (e.key === THEME_KEY && e.newValue) apply(e.newValue) })
