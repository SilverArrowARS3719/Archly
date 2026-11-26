// Accounts, through Supabase Auth. Every screen talks to `account` only.
// The password rules run here first; Supabase checks the password again and rate-limits tries on its server.

import { createClient, type AuthError as SbError, type User } from '@supabase/supabase-js'
import { passes } from './password'

// The project URL and its publishable key are meant to be public: the database's row level security,
// not this key, keeps each plan to its owner. Never put the secret (service role) key in this app.
const URL = import.meta.env?.VITE_SUPABASE_URL ?? 'https://mbsibjuwtyoyrftpcwki.supabase.co'
const KEY = import.meta.env?.VITE_SUPABASE_KEY ?? 'sb_publishable_hoXXPF0ztZQO0k0dQklSJg_PjHcmKoQ'
export const supabase = createClient(URL, KEY)

export type Session = { id: string; email: string; age: number }
export class AuthError extends Error {}

export const MIN_AGE = 13, MAX_AGE = 100
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim())
const norm = (e: string) => e.trim().toLowerCase()

/** A Supabase user as the planner knows it, or null if it is not a confirmed account of age. */
export function toSession(u: User | null | undefined): Session | null {
  const age = Number(u?.user_metadata?.age)
  if (!u?.email || !Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) return null
  return { id: u.id, email: u.email, age }
}

/** Supabase's errors in the planner's words, never saying which emails have accounts. */
function plain(e: SbError): AuthError {
  if (e.status === 429 || /rate limit/i.test(e.message)) return new AuthError('Too many tries. Wait a minute and try again.')
  if (/not confirmed/i.test(e.message)) return new AuthError('Confirm your email first: the link is in your inbox.')
  if (/invalid login/i.test(e.message)) return new AuthError('That email and password don’t match an account.')
  if (/password/i.test(e.message)) return new AuthError('That password doesn’t meet every rule yet.')
  return new AuthError('Something went wrong. Check your connection and try again.')
}

let current: Session | null = null
// true only after opening the link in a password-reset email: setting a new password needs that, not just a login
// The flag lives 15 minutes in this tab's session storage, because the reset link may land on any page (Supabase
// sends it to the site's address when the exact page isn't on its allow list): that page hands over to the login card.
const RECOVERY = 'archly:recovery', RECOVERY_MS = 15 * 60_000
const recoveryAt = () => { try { return Number(sessionStorage.getItem(RECOVERY) ?? 0) } catch { return 0 } }
let recovering = typeof sessionStorage !== 'undefined' && Date.now() - recoveryAt() < RECOVERY_MS
const onRecover = new Set<() => void>()
const onLoginPage = () => typeof location !== 'undefined' && location.pathname.endsWith('login.html')
supabase.auth.onAuthStateChange((e, s) => {
  current = toSession(s?.user)
  if (e !== 'PASSWORD_RECOVERY') return
  recovering = true
  try { sessionStorage.setItem(RECOVERY, String(Date.now())) } catch { /* the step still shows on this page */ }
  if (!onLoginPage()) location.replace('login.html?reset=1') // landed on the home page or the planner: on to the new-password step
  onRecover.forEach((f) => f())
})
const endRecovery = () => { recovering = false; try { sessionStorage.removeItem(RECOVERY) } catch { /* nothing kept */ } }
/** Resolves once the saved login (if any) has been read and refreshed. Await it before `session()`. */
export const ready: Promise<void> = supabase.auth.getSession().then(({ data }) => { current = toSession(data.session?.user) }, () => {})

const back = (q: string) => `${location.origin}/login.html${q}`

export const account = {
  /** Makes the account. Returns null when Supabase first wants the email confirmed (the usual case). */
  async signUp(email: string, password: string, age: number): Promise<Session | null> {
    const e = norm(email)
    if (!validEmail(e)) throw new AuthError('That email doesn’t look right.')
    if (!passes(password, e)) throw new AuthError('That password doesn’t meet every rule yet.')
    if (!Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) throw new AuthError(`You need to be ${MIN_AGE} or older to make an account.`)
    const { data, error } = await supabase.auth.signUp({ email: e, password, options: { data: { age }, emailRedirectTo: back('') } })
    if (error) throw plain(error)
    return (current = toSession(data.session?.user))
  },
  async signIn(email: string, password: string): Promise<Session> {
    const { data, error } = await supabase.auth.signInWithPassword({ email: norm(email), password })
    if (error) throw plain(error)
    const s = toSession(data.user)
    if (!s) { await supabase.auth.signOut(); throw new AuthError('That email and password don’t match an account.') }
    return (current = s)
  },
  async sendReset(email: string) {
    if (!validEmail(email)) throw new AuthError('That email doesn’t look right.')
    const { error } = await supabase.auth.resetPasswordForEmail(norm(email), { redirectTo: back('?reset=1') })
    if (error) throw plain(error)
  },
  /** Sets a new password while logged in from a reset link. */
  async setPassword(password: string) {
    if (!current || !recovering) throw new AuthError('Open the link in your reset email first.')
    if (!passes(password, current.email)) throw new AuthError('That password doesn’t meet every rule yet.')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw plain(error)
    endRecovery()
  },
  session: (): Session | null => current,
  /** Back from a reset email, logged in by its link: the one time the new-password step shows. */
  isRecovery: () => recovering,
  /** Calls back when a reset link logs you in (it can arrive just after the page has read the login). */
  onRecovery: (f: () => void) => { onRecover.add(f); return () => { onRecover.delete(f) } },
  async signOut() { await supabase.auth.signOut(); current = null; endRecovery() },
}

/** Where to go after logging in: only a page of this site, never an address someone put in the link. */
export function safeNext(next: string | null): string {
  if (!next || !/^\/?[a-z0-9-]+\.html(\?[\w=&%-]*)?$/i.test(next) || next.includes('//')) return 'app.html'
  return next.replace(/^\//, '')
}
