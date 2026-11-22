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

/** The drawing bar: the same pen as the mouse and keys, for fingers too. Put the first corner down on
 *  the plan, then type each wall's length and tap the way it goes. */
export function DrawBar() {
  const corners = useStore((s) => s.drawing?.length ?? 0)
  const [len, setLen] = useState('300')
  const cm = parseFloat(len)
  const ok = corners > 0 && cm > 0

  return (
    <div className="drawbar" role="toolbar" aria-label="Drawing a room">
      <p className="drawbar__say" aria-live="polite">
        {corners === 0 ? 'Tap the plan where the first corner goes'
          : corners < 3 ? `${corners} corner${corners > 1 ? 's' : ''} · type a length, then a direction`
          : `${corners} corners · tap Finish, or the first corner`}
      </p>
      <div className="drawbar__row">
        <label className="drawbar__len">
          <span>Wall</span>
          <input
            type="number" inputMode="decimal" min={1} step={1} value={len} aria-label="Wall length in cm"
            onChange={(e) => setLen(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') (e.target as HTMLInputElement).blur() }}
          />
          <em>cm</em>
        </label>
        <div className="drawbar__dirs">
          {DIRS.map((d) => (
            <button key={d.label} disabled={!ok} aria-label={`Wall going ${d.label.toLowerCase()}`} title={`${len} cm ${d.label.toLowerCase()}`} onClick={() => drawWall(cm, d.a)}>{d.glyph}</button>
          ))}
        </div>
        <span className="drawbar__gap" />
        <button disabled={corners === 0} onClick={drawUndo}>Undo corner</button>
        <button className="primary" disabled={corners < 3} onClick={drawClose}>Finish room</button>
        <button onClick={() => useStore.getState().set({ drawing: null })}>Cancel</button>
      </div>
    </div>
  )
}
