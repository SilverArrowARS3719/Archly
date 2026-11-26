import { useEffect, useState } from 'react'
import { saveNow, writeAutosave } from './persist'
import { actions, DEMO, useStore } from './store'
import { appTokens, derive, paletteById, THEME_KEY } from './themes'
import { Scene } from './scene/Scene'
import { Panel } from './ui/Panel'
import { Toolbar } from './ui/Toolbar'
import { Segmented } from './ui/fields'
import { walkKey } from './scene/Walk'
import { DrawBar } from './ui/DrawBar'
import { Overlays, toast } from './ui/Dialog'
import { EmptyFloor, Guide, Review, Tips } from './ui/Welcome'
import { Tour } from './ui/Tour'

/** Walk mode's own bar: who walks, which view, the keys, and the way out. */
function WalkBar() {
  const walker = useStore((s) => s.walker)
  const set = useStore((s) => s.set)
  const pad = (k: 'w' | 'a' | 's' | 'd', label: string, cls: string, glyph: string) => (
    <button className={cls} aria-label={label}
      onPointerDown={(e) => { walkKey(k, true); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* no live pointer to hold */ } }}
      onPointerUp={() => walkKey(k, false)} onPointerCancel={() => walkKey(k, false)} onLostPointerCapture={() => walkKey(k, false)}>{glyph}</button>
  )
  return (
    <>
    <div className="walkpad" aria-label="Walk with the arrows">
      {pad('w', 'Walk forward', 'up', '▲')}{pad('a', 'Step left', 'left', '◀')}{pad('s', 'Walk back', 'down', '▼')}{pad('d', 'Step right', 'right', '▶')}
    </div>
    <div className="walkbar" role="toolbar" aria-label="Walk">
      <Segmented value={walker.person} options={['woman', 'man'] as const} labels={{ woman: 'Woman', man: 'Man' }} onChange={(v) => set({ walker: { ...walker, person: v } })} />
      <Segmented value={walker.camera} options={['first', 'third'] as const} labels={{ first: 'Their eyes', third: 'Behind them' }} onChange={(v) => set({ walker: { ...walker, camera: v } })} />
      <button onClick={() => useStore.getState().setView('corner')}>Stop walking <kbd>Esc</kbd></button>
    </div>
    {/* the keys go where every view keeps its help: the line at the foot, so the bar stays one row */}
    <div className="hintbar walkkeys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk · <kbd>Shift</kbd> run · drag to look · drag furniture or lights to move them · <kbd>V</kbd> switch view</div>
    </>
  )
}

export function App() {
  const [saved, setSaved] = useState(true)
  const plan = useStore((s) => s.view.name === 'plan')
  const hasSel = useStore((s) => !!s.selected)
  const selKind = useStore((s) => s.selected?.kind)
  const view = useStore((s) => s.view.name)
  const drawing = useStore((s) => !!s.drawing || !!s.placing)
  const palette = useStore((s) => s.palette)

  useEffect(() => {
    const vars = appTokens(derive(paletteById(palette)))
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v)
  }, [palette])

  // The home page and other tabs can change the colours too: follow them.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === THEME_KEY && e.newValue) useStore.setState({ palette: e.newValue }) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Autosave 500 ms after the last change (never in the demo the home page embeds).
  useEffect(() => {
    if (DEMO) return
    let timer: ReturnType<typeof setTimeout>
    const unsub = useStore.subscribe((s, prev) => {
      if (s.project === prev.project) return
      clearTimeout(timer)
      timer = setTimeout(() => { const ok = writeAutosave(s.project); setSaved(ok); if (!ok) toast('That last change could not be saved. Undo it, or download a copy of your plan.') }, 500)
    })
    const flush = () => writeAutosave(useStore.getState().project)
    window.addEventListener('beforeunload', flush)
    return () => { unsub(); clearTimeout(timer); window.removeEventListener('beforeunload', flush) }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return
      const s = useStore.getState()
      const key = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey
      if ((s.drawing || s.placing) && !ctrl) return // the pen has the keys while drawing (DrawTool)
      if (s.view.name === 'walk' && !ctrl) {
        // WASD walks (Walk.tsx); V swaps first and third person; Escape leaves the walk
        if (key === 'v') s.set({ walker: { ...s.walker, camera: s.walker.camera === 'first' ? 'third' : 'first' } })
        else if (key === 'escape') s.selected ? s.select(null) : s.setView('corner')
        else if (s.selected && (key === 'delete' || key === 'backspace')) actions.remove()
        else if (s.selected && (key === 'q' || key === 'r')) actions.rotate(key === 'q' ? 15 : -90) // E and D walk
        return
      }
      if (ctrl && key === 'z') { e.preventDefault(); e.shiftKey ? s.redo() : s.undo() }
      else if (ctrl && key === 'y') { e.preventDefault(); s.redo() }
      else if (ctrl && key === 'd') { e.preventDefault(); actions.duplicate() }
      else if (ctrl && key === 's') { e.preventDefault(); if (!DEMO) void saveNow(s.project).then((ok) => toast(ok ? 'Saved to your account' : 'Saved on this device. Your account will get it once you are back online.')) }
      else if (key === 'escape') s.select(null)
      else if (!s.selected) return
      else if (key === 'delete' || key === 'backspace') actions.remove()
      else if (key === 'q') actions.rotate(15)
      else if (key === 'e') actions.rotate(-15)
      else if (key === 'r') actions.rotate(-90)
      else if (key.startsWith('arrow')) {
        e.preventDefault()
        const step = e.shiftKey ? 0.1 : 0.01 // 1 cm, or 10 cm with Shift
        actions.nudge(key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0, key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <Toolbar saved={saved} />
      <main>
        <div className="viewport">
          <Scene />
          <EmptyFloor />
          <Tips />
          <Guide />
          <Review />
          {view !== 'walk' && (
            <div className="zoombar" role="group" aria-label="Zoom">
              <button aria-label="Zoom in" title="Zoom in" onClick={() => useStore.getState().set({ zoom: { dir: 1, n: Date.now() } })}>+</button>
              <button aria-label="Zoom out" title="Zoom out" onClick={() => useStore.getState().set({ zoom: { dir: -1, n: Date.now() } })}>−</button>
              <button aria-label="Fit everything in view" title="Fit everything in view" onClick={() => useStore.getState().setView(useStore.getState().view.name)}>Fit</button>
            </div>
          )}
          {view === 'walk' ? <WalkBar /> : drawing ? <DrawBar /> : (
            <div className="hintbar">
              {selKind === 'room'
                  ? plan ? 'Drag the room to move it (Alt: no snapping) · R turns it 90° · Arrow keys nudge it · Del deletes it' : 'Open the 2D plan to drag rooms into place · R turns it 90° · Arrow keys nudge it'
                  : hasSel
                    ? 'Drag it to move · Shift-click to pick more · Q / E to turn · Arrow keys nudge 1 cm (Shift = 10 cm) · Del to delete'
                    : plan
                      ? 'Click a room to select it · Drag furniture to move it · Drag empty space to slide the plan · Scroll to zoom'
                      : 'Drag furniture to move it · Drag empty space to look around · Right-drag to slide · Scroll to zoom'}
            </div>
          )}
        </div>
        <Panel />
      </main>
      <Tour />
      <Overlays />
    </div>
  )
}
