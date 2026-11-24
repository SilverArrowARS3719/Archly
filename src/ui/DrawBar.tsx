import { useState } from 'react'
import { useStore } from '../store'
import { drawClose, drawUndo, drawWall } from '../scene/DrawTool'

// Plan space: +x is right on screen, +z is down.
const DIRS = [
  { label: 'Up', glyph: '↑', a: -Math.PI / 2 },
  { label: 'Left', glyph: '←', a: Math.PI },
  { label: 'Right', glyph: '→', a: 0 },
  { label: 'Down', glyph: '↓', a: Math.PI / 2 },
]

type Tool = 'room' | 'corridor' | 'door' | 'window'
const TOOLS: { id: Tool; label: string }[] = [
  { id: 'room', label: 'Room' }, { id: 'corridor', label: 'Corridor' }, { id: 'door', label: 'Choose door' }, { id: 'window', label: 'Window' },
]

/** Switch the plan's tool: draw a room or a corridor, or click walls to put doors or windows in. */
export function pickTool(t: Tool) {
  const s = useStore.getState()
  if (s.view.name !== 'plan') s.setView('plan') // walls are picked, and rooms drawn, on the 2D plan
  if (t === 'door' || t === 'window') return s.set({ drawing: null, placing: t })
  s.select(null)
  s.set({ placing: null, drawKind: t, drawing: s.drawKind === t && s.drawing ? s.drawing : [], tab: 'room' })
}

/** The drawing bar: which tool, and for the pen the same moves as the mouse and keys, for fingers too. */
export function DrawBar() {
  const corners = useStore((s) => s.drawing?.length ?? 0)
  const placing = useStore((s) => s.placing)
  const kind = useStore((s) => s.drawKind)
  const snap = useStore((s) => s.snap)
  const width = useStore((s) => s.corridorWidth)
  const set = useStore((s) => s.set)
  const [len, setLen] = useState('300')
  const cm = parseFloat(len)
  const ok = corners > 0 && cm > 0
  const tool: Tool = placing ?? kind
  const corridor = kind === 'corridor'
  const done = () => set({ drawing: null, placing: null })

  return (
    <div className="drawbar" role="toolbar" aria-label="Drawing">
      <div className="drawbar__tools" role="radiogroup" aria-label="Tool">
        {TOOLS.map((t) => <button key={t.id} role="radio" aria-checked={tool === t.id} className={tool === t.id ? 'on' : ''} onClick={() => pickTool(t.id)}>{t.label}</button>)}
      </div>
      {placing ? (
        <>
          <p className="drawbar__say" aria-live="polite">
            Click a wall to put a {placing === 'door' ? '90 cm door' : '120 cm window'} there. On a wall two rooms share, it opens into both.
          </p>
          <div className="drawbar__row"><button onClick={() => pickTool('room')}>Draw another room</button><button onClick={() => pickTool('corridor')}>Draw a corridor</button><span className="drawbar__gap" /><button className="primary" onClick={done}>Done</button></div>
        </>
      ) : (
        <>
          <p className="drawbar__say" aria-live="polite">
            {corners === 0 ? (corridor ? 'Click where the corridor starts, along its middle' : 'Click the plan where the first corner goes')
              : corridor ? `${corners} point${corners > 1 ? 's' : ''} · click each turn, then Finish or Enter`
              : corners < 3 ? `${corners} corner${corners > 1 ? 's' : ''} · click the next corner, or type a length and pick a direction`
              : `${corners} corners · click the first corner, or Finish`}
          </p>
          <div className="drawbar__row">
            <label className="drawbar__len">
              <span>Wall</span>
              <input type="number" inputMode="decimal" min={1} max={20000} step={1} value={len} aria-label="Wall length in cm"
                onChange={(e) => setLen(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') (e.target as HTMLInputElement).blur() }} />
              <em>cm</em>
            </label>
            <div className="drawbar__dirs">
              {DIRS.map((d) => (
                <button key={d.label} disabled={!ok} aria-label={`Wall going ${d.label.toLowerCase()}`} title={`${len} cm ${d.label.toLowerCase()}`} onClick={() => drawWall(cm, d.a)}>{d.glyph}</button>
              ))}
            </div>
            {corridor && (
              <label className="drawbar__len" title="How wide the corridor is">
                <span>Width</span>
                <input type="number" min={60} max={400} step={10} value={Math.round(width * 100)} aria-label="Corridor width in cm"
                  onChange={(e) => { const v = parseFloat(e.target.value); if (v >= 60 && v <= 400) set({ corridorWidth: v / 100 }) }} />
                <em>cm</em>
              </label>
            )}
            <button className={snap ? 'on' : ''} aria-pressed={snap} onClick={() => set({ snap: !snap })} title="Snap to 15° angles, 5 cm lengths and other rooms' corners. Off, or hold Shift, to draw exactly where you click.">
              Snap {snap ? 'on' : 'off'}
            </button>
            <span className="drawbar__gap" />
            <button disabled={corners === 0} onClick={drawUndo} title="Backspace">Undo {corridor ? 'point' : 'corner'}</button>
            <button className="primary" disabled={corners < (corridor ? 2 : 3)} onClick={drawClose}>Finish {corridor ? 'corridor' : 'room'}</button>
            <button onClick={done}>Cancel</button>
          </div>
        </>
      )}
    </div>
  )
}
