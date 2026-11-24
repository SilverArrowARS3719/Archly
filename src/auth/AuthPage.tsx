import { useEffect, useRef, useState } from 'react'
import { account, AuthError, MAX_AGE, MIN_AGE, ready, safeNext, validEmail } from './account'
import { passes } from './password'
import { isMuted, setMuted, sound } from './sound'
import { PasswordField } from './PasswordField'
import { AgeWheel } from './AgeWheel'
import { Mascot } from './Mascot'
import { Backdrop } from './Backdrop'

type Step = 'form' | 'age' | 'reset' | 'newpw'
const params = new URLSearchParams(location.search)
const NEXT = safeNext(params.get('next'))
const RESET = params.has('reset') // back from a reset-password email
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Logging in and signing up: one card over floating floor plans, one title, one main button. Signing up
 *  asks your age on a wheel before the account is made. Either way, success folds the card into a paper
 *  plane that flies off to the planner. */
export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'login')
  const [step, setStep] = useState<Step>('form')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [age, setAge] = useState(21)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [toast, setToast] = useState('')
  const [note, setNote] = useState('')
  const [flying, setFlying] = useState(false)
  const [muted, setMute] = useState(isMuted())
  const cta = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const isNew = mode === 'signup'

  // already in: straight on, unless the reset link brought you here to choose a new password
  useEffect(() => {
    const stop = account.onRecovery(() => setStep('newpw'))
    void ready.then(() => { if (account.isRecovery()) setStep('newpw'); else if (account.session() && !RESET) location.replace(NEXT) })
    return stop
  }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])
  useEffect(() => { setError(''); setRevealed(false) }, [mode, step])

  const shake = () => {
    sound.error()
    if (!reduced()) card.current?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
  }
  const fail = (e: unknown) => { setError(e instanceof AuthError ? e.message : 'Something went wrong. Try again.'); shake() }

  const fly = () => {
    setFlying(true)
    sound.whoosh()
    setTimeout(() => location.assign(NEXT), reduced() ? 250 : 1700)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || flying) return
    setError('')
    if (step === 'newpw') {
      if (!passes(password, account.session()?.email)) return fail(new AuthError('Your password needs to meet every rule below.'))
      setBusy(true)
      try { await account.setPassword(password); fly() } catch (err) { fail(err) } finally { setBusy(false) }
      return
    }
    if (step === 'reset') {
      setBusy(true)
      try { await account.sendReset(email); setSent(true) } catch (err) { fail(err) } finally { setBusy(false) }
      return
    }
    if (!validEmail(email)) return fail(new AuthError('Type the email you use, like name@example.com.'))
    if (step === 'form' && isNew) {
      if (!passes(password, email)) return fail(new AuthError('Your password needs to meet every rule below.'))
      setRevealed(false)
      return setStep('age') // the account is made only once the age is chosen
    }
    if (!password) return fail(new AuthError('Type your password.'))
    setBusy(true)
    try {
      if (isNew) {
        if (await account.signUp(email, password, age)) return fly()
        // Supabase wants the email confirmed first; the link in it brings you back here, logged in
        setNote(`Almost there: we sent a link to ${email.trim()}. Open it to confirm your email, then you're in.`)
        setMode('login'); setStep('form'); setPassword('')
        return
      }
      await account.signIn(email, password)
      fly()
    } catch (err) { fail(err) } finally { setBusy(false) }
  }

  const title = step === 'newpw' ? 'Choose a new password' : step === 'reset' ? 'Reset your password' : step === 'age' ? 'How old are you?' : isNew ? 'Make your Archly account' : 'Log in to Archly'
  const label = step === 'newpw' ? 'Save password' : step === 'reset' ? (sent ? 'Send it again' : 'Send reset link') : step === 'age' ? 'Create account' : isNew ? 'Continue' : 'Log in'

  return (
    <div className={'auth' + (flying ? ' is-flying' : '')}>
      <Backdrop leaving={flying} />
      <button className="mute" type="button" aria-pressed={!muted} onClick={() => { setMuted(!muted); setMute(!muted) }} title={muted ? 'Sounds off' : 'Sounds on'}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h3l4-3v10l-4-3H3z" />{muted ? <path d="m13 8 4 4m0-4-4 4" /> : <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5.5a6 6 0 0 1 0 9" />}</svg>
        <span className="sr-only">Typing sounds</span>
      </button>

      <main className="auth__stage">
        <div className={'card' + (revealed ? ' is-private' : '')} ref={card}>
          <Mascot away={revealed} />
          <a className="badge" href="./" aria-label="Archly home"><span className="logo-mark" aria-hidden="true" /></a>

          <form className="card__body" onSubmit={submit} noValidate key={step + mode}>
            {step !== 'form' && step !== 'newpw' && (
              <button type="button" className="back" onClick={() => { setStep('form'); setSent(false) }}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg> Back
              </button>
            )}
            <h1>{title}</h1>

            {step === 'age' ? (
              <div className="age">
                <p className="age__value" aria-hidden="true"><b key={age}>{age}</b><span>years old</span></p>
                <AgeWheel value={age} onChange={setAge} min={MIN_AGE} max={MAX_AGE} />
                <p className="hint">Drag, flick or tap a year. You need to be {MIN_AGE} or older.</p>
              </div>
            ) : (
              <>
                {step !== 'newpw' && <div className="field">
                  <label htmlFor="email">Email</label>
                  <input id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                    value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoFocus aria-invalid={!!error && !validEmail(email) || undefined} />
                </div>}
                {(step === 'form' || step === 'newpw') && (
                  <PasswordField value={password} onChange={setPassword} email={step === 'newpw' ? account.session()?.email ?? '' : email} isNew={isNew || step === 'newpw'} revealed={revealed} onReveal={setRevealed} invalid={!!error && !isNew} />
                )}
                {step === 'reset' && sent && <p className="note" role="status">If there’s an account for {email.trim()}, a reset link is on its way.</p>}
                {step === 'form' && note && <p className="note" role="status">{note}</p>}
              </>
            )}

            <p className="error" role="alert">{error}</p>
            <button ref={cta} className={'cta' + (busy ? ' is-busy' : '')} type="submit" disabled={busy || flying}>
              <span>{label}</span>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4 12.5 8l-4 4" /></svg>
            </button>

            {step === 'form' && !isNew && (
              <button type="button" className="link forgot" onClick={() => setStep('reset')}>Forgot password?</button>
            )}
            {step === 'form' && (
              <>
                <div className="or"><span>or</span></div>
                <div className="providers">
                  <button type="button" onClick={() => setToast('Google sign-in is under progress.')}>
                    <svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z" /><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 5.9-2.2l-2.9-2.2c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H1v2.3A9 9 0 0 0 9 18z" /><path fill="#FBBC05" d="M4 10.8a5.4 5.4 0 0 1 0-3.5V5H1a9 9 0 0 0 0 8.1z" /><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 1 5l3 2.3c.7-2.1 2.7-3.7 5-3.7z" /></svg>
                    Google
                  </button>
                  <button type="button" onClick={() => setToast('Microsoft sign-in is under progress.')}>
                    <svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#F25022" d="M1 1h7.5v7.5H1z" /><path fill="#7FBA00" d="M9.5 1H17v7.5H9.5z" /><path fill="#00A4EF" d="M1 9.5h7.5V17H1z" /><path fill="#FFB900" d="M9.5 9.5H17V17H9.5z" /></svg>
                    Microsoft
                  </button>
                </div>
                {isNew && <p className="legalnote">By making an account you agree to the <a href="terms.html">Terms</a> and the <a href="privacy.html">Privacy policy</a>.</p>}
                <p className="swap">
                  {isNew ? 'Already have an account?' : 'New to Archly?'}{' '}
                  <button type="button" className="link" onClick={() => { setMode(isNew ? 'login' : 'signup'); setPassword('') }}>{isNew ? 'Log in' : 'Make an account'}</button>
                </p>
              </>
            )}
          </form>
          {/* privacy glass: while the password shows, everything else on the card goes behind ribbed glass */}
          <div className="glass" aria-hidden="true" />
        </div>
      </main>

      {flying && <Plane from={cta.current?.getBoundingClientRect() ?? null} />}
      <div className={'toast' + (toast ? ' is-on' : '')} role="status" aria-live="polite">{toast}</div>
    </div>
  )
}

/** The paper plane: it lifts off from the button, loops once and flies off over the plans. */
function Plane({ from }: { from: DOMRect | null }) {
  const el = useRef<HTMLDivElement>(null)
  const puffs = useRef<(HTMLSpanElement | null)[]>([])
  useEffect(() => {
    if (!el.current || reduced()) return
    const x0 = from ? from.left + from.width / 2 : innerWidth / 2, y0 = from ? from.top + from.height / 2 : innerHeight / 2
    const W = innerWidth, H = innerHeight
    const path: [number, number, number, number, number?][] = [ // x, y, turn, size, when
      [x0, y0, -10, 0.4, 0], [x0 + 40, y0 - 50, -30, 1, 0.14], [x0 + 190, y0 - 190, -60, 1.1, 0.34],
      [x0 + 100, y0 - 350, -200, 1.15, 0.52], // over the top of the loop
      [x0 - 30, y0 - 210, -300, 1.1, 0.66], [x0 + 150, y0 - 250, -380, 1.2, 0.78], [W + 140, -H * 0.15, -395, 1.7, 1],
    ]
    const timing = { duration: 1650, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' as const }
    el.current.animate(path.map(([x, y, r, s, o], i) => ({ transform: `translate(${x - 32}px, ${y - 32}px) rotate(${r}deg) scale(${s})`, opacity: i ? 1 : 0, offset: o })), timing)
    // a trail of little clouds, each a beat behind the plane, fading as it goes
    puffs.current.forEach((p, k) => p?.animate(path.map(([x, y, , s, o], i) => ({ transform: `translate(${x - 8}px, ${y - 8}px) scale(${s * (1 - k * 0.12)})`, opacity: i === 0 ? 0 : 0.75 - k * 0.12, offset: o })), { ...timing, delay: 55 * (k + 1) }))
  }, [])
  return (
    <>
      {[0, 1, 2, 3, 4].map((k) => <span key={k} className="puff" ref={(e) => { puffs.current[k] = e }} aria-hidden="true" />)}
      <div className="plane" ref={el} aria-hidden="true">
      <svg viewBox="0 0 48 48" width="64" height="64">
        <path d="M4 24 44 6 32 42 22 28z" className="plane__top" />
        <path d="M22 28 44 6 18 33z" className="plane__fold" />
        <path d="M22 28 18 33l-1-9z" className="plane__under" />
      </svg>
      </div>
    </>
  )
}
