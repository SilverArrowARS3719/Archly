// Small sounds made in code (no audio files): a soft key tap while typing a password, a lower one for
// delete, a tick for each year on the age wheel, a two-note chime when the password turns strong.
// Quiet by design, and off with one click (remembered).

const MUTE = 'roomtape:mute'
let ctx: AudioContext | null = null
let muted = (() => { try { return localStorage.getItem(MUTE) === '1' } catch { return false } })()

export const isMuted = () => muted
export function setMuted(m: boolean) { muted = m; try { localStorage.setItem(MUTE, m ? '1' : '0') } catch { /* stays for this visit */ } }

function audio() {
  if (muted) return null
  ctx ??= new AudioContext() // browsers only let it start after a key or click, which is when we play
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function blip(freq: number, dur: number, vol: number, type: OscillatorType = 'triangle', at = 0) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + at
  const o = a.createOscillator(), g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + dur)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(a.destination)
  o.start(t); o.stop(t + dur + 0.02)
}

export const sound = {
  key: () => blip(1500 + Math.random() * 500, 0.045, 0.05), // each tap a little different, like real keys
  erase: () => blip(700 + Math.random() * 120, 0.05, 0.045),
  tick: () => blip(2400, 0.025, 0.03, 'square'),
  strong: () => { blip(880, 0.18, 0.06, 'sine'); blip(1320, 0.26, 0.05, 'sine', 0.09) },
  reveal: () => { blip(520, 0.16, 0.04, 'sine'); blip(780, 0.2, 0.035, 'sine', 0.06) },
  error: () => { blip(240, 0.12, 0.06, 'sine'); blip(200, 0.16, 0.05, 'sine', 0.08) },
  whoosh: () => { blip(300, 0.5, 0.05, 'sawtooth'); blip(1200, 0.45, 0.02, 'sine', 0.05) },
}
