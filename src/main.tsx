import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PeoplePreview } from './scene/PeoplePreview'
import { account, ready } from './auth/account'
import { syncCloud } from './persist'
import './fonts.css'
import './logo.css'
import './styles.css'
import './cookies'

const q = new URLSearchParams(location.search)
const people = q.has('people') // the man and the woman on their own

// The planner needs an account; the demo the home page embeds (?demo) and the people preview do not.
// The app loads only after the login is known and the account's plan is here: the store reads it as it loads.
void ready.then(async () => {
  if (!q.has('demo') && !people && !account.session()) {
    return location.replace('login.html?next=' + encodeURIComponent(location.pathname.replace(/^\//, '') + location.search))
  }
  // the account's copy, if it comes in time: a slow connection opens this browser's copy instead of waiting
  if (!q.has('demo') && !people) await Promise.race([syncCloud(), new Promise((r) => setTimeout(r, 4000))])
  const { App } = await import('./App')
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {people ? <PeoplePreview /> : <App />}
    </StrictMode>,
  )
})
