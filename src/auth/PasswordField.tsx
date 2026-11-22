import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { rules, strength, STRENGTH_LABEL, suggest } from './password'
import { sound } from './sound'

/** The password box. The real input sits on top with its own letters see-through; under it every
 *  character is drawn twice, as a dot and as the letter, in the same monospace cell, so revealing turns
 *  each dot into its letter in place, one after another. `isNew` adds the meter, the rules and a
 *  suggested password. */
export function PasswordField({ value, onChange, email, isNew, revealed, onReveal, invalid }: {
  value: string; onChange: (v: string) => void; email: string; isNew: boolean
  revealed: boolean; onReveal: (on: boolean) => void; invalid?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const chars = useRef<HTMLSpanElement>(null)
  const [focused, setFocused] = useState(false)
  const [copied, setCopied] = useState(false)
  // The letters exist in the page only while shown (and the half second they take to turn back into dots):
  // hidden, the page holds dots alone, so nothing reading the page finds the password there.
  const [glyphs, setGlyphs] = useState(revealed)
  const [morph, setMorph] = useState(revealed)
  useEffect(() => {
    if (revealed) { setGlyphs(true); const r = requestAnimationFrame(() => requestAnimationFrame(() => setMorph(true))); return () => cancelAnimationFrame(r) }
    setMorph(false)
    const t = setTimeout(() => setGlyphs(false), 520)
    return () => clearTimeout(t)
  }, [revealed])
  const level = isNew ? strength(value, email) : 0
  const list = isNew ? rules(value, email) : []
  const prev = useRef({ len: value.length, level })

  // a tap per key, lower for delete, a chime the moment it turns strong
  useEffect(() => {
    const p = prev.current
    if (value.length > p.len) sound.key()
    else if (value.length < p.len) sound.erase()
    if (isNew && level === 4 && p.level < 4) sound.strong()
    prev.current = { len: value.length, level }
  }, [value, level, isNew])

  // the drawn letters follow the input when a long password scrolls inside it
  const sync = () => { requestAnimationFrame(() => { if (chars.current && input.current) chars.current.style.transform = `translateX(${-input.current.scrollLeft}px)` }) }
  useLayoutEffect(sync, [value, revealed])

  // shown, it hides itself again after half a minute, in case you walk away
  useEffect(() => {
    if (!revealed) return
    const t = setTimeout(() => onReveal(false), 30_000)
    return () => clearTimeout(t)
  }, [revealed, value])

  const useSuggestion = () => {
    const pw = suggest(email)
    onChange(pw)
    onReveal(true) // a password you have never seen is no use: show it
    input.current?.focus()
  }

  const tone = invalid ? 'bad' : isNew && value ? (['', 'bad', 'warn', 'ok', 'great'] as const)[level] : ''
  return (
    <div className={'pw' + (morph ? ' is-shown' : '') + (focused ? ' is-focus' : '') + (tone ? ` tone-${tone}` : '')}>
      <div className="pw__head">
        <label htmlFor="pw">Password</label>
        <button type="button" className="pw__view" aria-pressed={revealed} aria-controls="pw" onClick={() => { onReveal(!revealed); if (!revealed) sound.reveal() }}>
          {revealed ? 'Hide your password' : 'View your password'}
        </button>
      </div>
      <div className="pw__box">
        <span className="pw__chars" ref={chars} aria-hidden="true">
          {[...value].map((c, i) => (
            <span key={i} className="pw__c" style={{ ['--i' as string]: Math.min(i, 24) }}>
              <i className="pw__dot" /><b>{glyphs ? (c === ' ' ? ' ' : c) : ''}</b>
            </span>
          ))}
        </span>
        <input
          id="pw" ref={input} className="pw__input"
          type={revealed ? 'text' : 'password'}
          value={value}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          autoCapitalize="none" autoCorrect="off" spellCheck={false}
          maxLength={128}
          aria-invalid={invalid || undefined}
          aria-describedby={isNew ? 'pw-rules' : undefined}
          onChange={(e) => onChange(e.target.value)}
          onScroll={sync} onKeyUp={sync} onSelect={sync}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        />
      </div>

      {isNew && (
        <>
          <div className="meter" data-level={level} role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={level} aria-valuetext={STRENGTH_LABEL[level] || 'Empty'}>
            <span /><span /><span /><span />
            <em aria-hidden="true">{STRENGTH_LABEL[level]}</em>
          </div>
          <ul className="pw__rules" id="pw-rules" aria-label="Password rules">
            {list.map((r) => (
              <li key={r.id} className={r.ok ? 'ok' : ''}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><path d="m5 8.2 2 2 4-4.4" /></svg>
                {r.label}<span className="sr-only">{r.ok ? ': done' : ': not yet'}</span>
              </li>
            ))}
          </ul>
          <div className="pw__suggest">
            <button type="button" className="chip" onClick={useSuggestion}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 9.5 6 14 8l-4.5 2L8 14.5 6.5 10 2 8l4.5-2z" /></svg>
              Suggest a strong password
            </button>
            {revealed && value && list.every((r) => r.ok) && (
              <button type="button" className="chip chip--quiet" title="Wiped from your clipboard after 45 seconds" onClick={() => {
                navigator.clipboard?.writeText(value).then(() => {
                  setCopied(true); setTimeout(() => setCopied(false), 1600)
                  // a password should not sit on the clipboard for the next paste anywhere; wipe it if it is still ours
                  setTimeout(() => { navigator.clipboard.readText?.().then((t) => { if (t === value) navigator.clipboard.writeText('') }).catch(() => {}) }, 45_000)
                })
              }}>
                {copied ? 'Copied for 45 s' : 'Copy it'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
