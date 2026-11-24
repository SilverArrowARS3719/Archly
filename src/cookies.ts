// The cookie notice, on every page until it is acknowledged. Archly stores only what it needs to work (the
// login, the plan, the chosen colours, this notice's answer) and no advertising or tracking, so there is
// nothing to switch off: the notice says so plainly and links to the privacy policy.
import './cookies.css'

const KEY = 'archly:cookies-ok'

function seen() { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

export function cookieNotice() {
  if (seen() || new URLSearchParams(location.search).has('demo') || document.querySelector('.cookies')) return
  const box = document.createElement('div')
  box.className = 'cookies'
  box.setAttribute('role', 'region')
  box.setAttribute('aria-label', 'Cookies')
  box.innerHTML = `
    <p><b>Archly uses only essential storage.</b> It keeps you logged in and saves your plan and colours on this device.
    No ads, no tracking, nothing shared. <a href="privacy.html#storage">Privacy policy</a></p>
    <button type="button">OK</button>`
  box.querySelector('button')!.addEventListener('click', () => {
    try { localStorage.setItem(KEY, '1') } catch { /* private window: it asks again next visit */ }
    box.remove()
  })
  document.body.append(box)
}

cookieNotice()
