import { describe, expect, it } from 'vitest'
import { appTokens, contrast, derive, PALETTES } from './themes'
import { parts } from './scene/furniture'
import { clampToRoom, DEFAULT_LSHAPE, defaultProject, demoProject, eyePoint, fitLShape, ITEM_GROUPS, ITEM_KINDS, newItem, outwardNormal, PRESETS, wallPieces, wallPoints } from './model'
import { parseProject, serialize } from './persist'
import { keepUnchanged, normAngle } from './store'

describe('wallPoints', () => {
  it('a 4 x 3 m rectangle closes with no gap and keeps its size', () => {
    const { pts, gap } = wallPoints({ walls: PRESETS.Rectangle })
    expect(gap).toBe(0)
    expect(pts.slice(0, 4)).toEqual([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }])
  })

  it('L and U presets close', () => {
    expect(wallPoints({ walls: PRESETS['L-shape'] }).gap).toBe(0)
    expect(wallPoints({ walls: PRESETS['U-shape'] }).gap).toBe(0)
  })

  it('L-shape has the inner corner in the right place', () => {
    const { pts } = wallPoints({ walls: PRESETS['L-shape'] })
    expect(pts.slice(0, 6)).toEqual([
      { x: 0, z: 0 }, { x: 5, z: 0 }, { x: 5, z: 2 }, { x: 3, z: 2 }, { x: 3, z: 4 }, { x: 0, z: 4 },
    ])
  })

  it('reports the gap when a length is typed wrong', () => {
    const walls = structuredClone(PRESETS.Rectangle)
    walls[2].length = 3.8
    expect(wallPoints({ walls }).gap).toBeCloseTo(0.2)
  })

  it('outward normal points away from the room for both turning directions', () => {
    const cw = wallPoints({ walls: PRESETS.Rectangle })
    const a = outwardNormal(cw.pts[0], cw.pts[1], cw.winding)
    expect([a.x + 0, a.z]).toEqual([0, -1])
    const ccw = wallPoints({ walls: PRESETS.Rectangle.map((w) => ({ ...w, turn: -w.turn })) })
    const b = outwardNormal(ccw.pts[0], ccw.pts[1], ccw.winding)
    expect([b.x + 0, b.z]).toEqual([0, 1])
  })
})

describe('clampToRoom', () => {
  const room = { ...defaultProject().rooms[0] } // 4 x 3 m at the origin
  const table = { size: { w: 1.8, d: 0.9, h: 0.75 }, rotY: 0 }
  it('pushing into a wall stops flush against it', () => {
    expect(clampToRoom([room], table, { x: 2, z: 1.5 }, -5, 1.5)).toEqual({ x: 0.9, z: 1.5 })
    expect(clampToRoom([room], table, { x: 2, z: 1.5 }, 2, 9)).toEqual({ x: 2, z: 2.55 })
  })
  it('uses the turned footprint when rotated 90°', () => {
    expect(clampToRoom([room], { ...table, rotY: Math.PI / 2 }, { x: 2, z: 1.5 }, -5, -5)).toEqual({ x: 0.45, z: 0.9 })
  })
  it('things outside every room move freely', () => {
    expect(clampToRoom([room], table, { x: 10, z: 10 }, 12, 12)).toEqual({ x: 12, z: 12 })
  })
})

describe('eyePoint', () => {
  it('never stands inside furniture, and stays inside the room', () => {
    const p = demoProject()
    const e = eyePoint(p.rooms[0], p.items)
    for (const it of p.items.filter((i) => i.size.h > 0.05)) {
      const co = Math.abs(Math.cos(it.rotY)), si = Math.abs(Math.sin(it.rotY))
      const hx = (co * it.size.w + si * it.size.d) / 2, hz = (si * it.size.w + co * it.size.d) / 2
      expect(Math.abs(e.x - it.pos.x) > hx || Math.abs(e.z - it.pos.z) > hz).toBe(true)
    }
    expect(e.x).toBeGreaterThan(0); expect(e.x).toBeLessThan(5.4)
    expect(e.z).toBeGreaterThan(0); expect(e.z).toBeLessThan(4.2)
  })
})

describe('L-shaped table', () => {
  it('keeps both arms inside the footprint and at least 20 cm', () => {
    expect(fitLShape({ w: 1.2, d: 1.0, h: 0.75 }, { deskDepth: 2, returnWidth: 0.05, returnLeft: true }))
      .toEqual({ deskDepth: 0.8, returnWidth: 0.2, returnLeft: true })
  })
  it('its two tops cover the L exactly, without overlapping', () => {
    const it = { ...newItem('ltable'), size: { w: 1.6, d: 1.4, h: 0.75 }, shape: { deskDepth: 0.6, returnWidth: 0.5, returnLeft: false } }
    const tops = parts(it).slice(0, 2)
    const area = tops.reduce((s, t) => s + t.s[0] * t.s[2], 0)
    expect(area).toBeCloseTo(1.6 * 0.6 + 0.5 * 0.8)
    // the return sits on the right (+x) side, in front of the main top
    expect(tops[1].p[0]).toBeCloseTo(0.8 - 0.25)
    expect(tops[1].p[2] - tops[1].s[2] / 2).toBeCloseTo(-0.7 + 0.6)
  })
  it('old files without arm sizes open with the default arms', () => {
    const p = defaultProject()
    p.items.push({ ...newItem('ltable') })
    delete p.items[1].shape
    expect(parseProject(serialize(p)).items[1].shape).toEqual(DEFAULT_LSHAPE)
  })
})

describe('themes', () => {
  it('every combo gives readable text, muted text and button labels', () => {
    for (const p of PALETTES) {
      const t = derive(p)
      expect(contrast(t.ink, t.bg), p.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.muted, t.bg), p.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.invInk, t.inv), p.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.actionInk, t.action), p.id).toBeGreaterThanOrEqual(3)
      const a = appTokens(t)
      expect(contrast(a['--text'], a['--panel']), p.id).toBeGreaterThanOrEqual(7)
      expect(contrast(a['--muted'], a['--panel']), p.id).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('picking several pieces', () => {
  it('Shift-click adds and removes; delete and copy take the whole group', async () => {
    const { useStore, toggleInGroup, pickedItems, actions } = await import('./store')
    const p = demoProject()
    useStore.setState({ project: p, selected: { kind: 'item', id: p.items[0].id }, group: [] })
    toggleInGroup(p.items[1].id); toggleInGroup(p.items[2].id)
    expect(pickedItems(useStore.getState())).toEqual([p.items[0].id, p.items[1].id, p.items[2].id])
    toggleInGroup(p.items[1].id)
    expect(pickedItems(useStore.getState())).toHaveLength(2)
    actions.duplicate()
    expect(useStore.getState().project.items).toHaveLength(p.items.length + 2)
    actions.remove()
    expect(useStore.getState().project.items).toHaveLength(p.items.length)
  })
})

describe('an edit only replaces what it changed', () => {
  it('keeps the very same objects for untouched rooms, items and lights', () => {
    const p = demoProject()
    const n = structuredClone(p)
    n.items[0].pos.x += 0.5
    const k = keepUnchanged(p, n)
    expect(k.items[0]).not.toBe(p.items[0])
    expect(k.items[1]).toBe(p.items[1])
    expect(k.rooms).toBe(p.rooms)
    expect(k.lights).toBe(p.lights)
    expect(keepUnchanged(p, structuredClone(p))).toBe(p) // no change at all: no new project
  })
})

describe('normAngle', () => {
  it('keeps turns between -180° and 180°', () => {
    expect(normAngle((270 * Math.PI) / 180)).toBeCloseTo(-Math.PI / 2)
    expect(normAngle((-200 * Math.PI) / 180)).toBeCloseTo((160 * Math.PI) / 180)
    expect(normAngle(0)).toBeCloseTo(0)
  })
})

describe('wallPieces', () => {
  it('cuts a window into before / below / above / after', () => {
    const pieces = wallPieces(4, 2.7, 0.1, [{ id: 'w', wallIndex: 0, kind: 'window', offset: 1, width: 1.5, height: 1.2, sill: 0.9 }])
    expect(pieces).toEqual([
      { from: -0.1, to: 1, bottom: 0, top: 2.7 },
      { from: 1, to: 2.5, bottom: 0, top: 0.9 },
      { from: 1, to: 2.5, bottom: 2.1, top: 2.7 },
      { from: 2.5, to: 4.1, bottom: 0, top: 2.7 },
    ])
  })

  it('a door has no piece below it', () => {
    const pieces = wallPieces(3, 2.7, 0, [{ id: 'd', wallIndex: 0, kind: 'door', offset: 0, width: 0.9, height: 2.1, sill: 0 }])
    expect(pieces.some((p) => p.from === 0 && p.bottom === 0 && p.top === 0)).toBe(false)
    expect(pieces).toContainEqual({ from: 0, to: 0.9, bottom: 2.1, top: 2.7 })
  })
})

describe('kitchen, bathroom and living pieces', () => {
  it('every kind builds, stays inside its own footprint and stands on the floor', () => {
    for (const k of ITEM_KINDS) {
      const it = newItem(k, { x: 0, z: 0 })
      const { w, d, h } = it.size
      const ps = parts(it)
      expect(ps.length, k).toBeGreaterThan(0)
      for (const p of ps) {
        expect(p.s.every((v) => isFinite(v) && v > 0), k).toBe(true)
        expect(Math.abs(p.p[0]), k).toBeLessThanOrEqual(w / 2 + 0.05)
        expect(Math.abs(p.p[2]), k).toBeLessThanOrEqual(d / 2 + 0.06)
        expect(p.p[1], k).toBeGreaterThanOrEqual(0)
        expect(p.p[1], k).toBeLessThanOrEqual(h + 1.0) // a basin's mirror hangs above it; a handrail rides above the top step
      }
    }
  })
  it('every kind is in exactly one furniture group', () => {
    const grouped = ITEM_GROUPS.flatMap((g) => g.kinds)
    expect([...grouped].sort()).toEqual([...ITEM_KINDS].sort())
  })
})

describe('save / load', () => {
  it('round-trips a project exactly', () => {
    const p = defaultProject()
    expect(parseProject(serialize(p))).toEqual(p)
  })

  it('opens older files that have no floor style', () => {
    const old = JSON.parse(serialize(defaultProject()))
    delete old.project.rooms[0].floorStyle
    expect(parseProject(JSON.stringify(old)).rooms[0].floorStyle).toBe('wood')
  })

  it('keeps a door’s hinge side and turns away a made-up one', () => {
    const p = defaultProject()
    p.rooms[0].openings[0].hinge = 'none'
    expect(parseProject(serialize(p)).rooms[0].openings[0].hinge).toBe('none')
    const bad = JSON.parse(serialize(p))
    bad.project.rooms[0].openings[0].hinge = 'upside-down'
    expect(() => parseProject(JSON.stringify(bad))).toThrow(/damaged/)
  })

  it('rejects files that are not ours, broken or too new, with a message', () => {
    expect(() => parseProject('not json')).toThrow(/not an Archly project/)
    expect(() => parseProject('{"hello":1}')).toThrow(/not an Archly project/)
    expect(() => parseProject(JSON.stringify({ app: 'room-planner', version: 99, project: {} }))).toThrow(/newer version/)
    const broken = JSON.parse(serialize(defaultProject()))
    broken.project.items[0].size.w = 'big'
    expect(() => parseProject(JSON.stringify(broken))).toThrow(/damaged/)
  })

  it('turns away booby-trapped files: outside requests, absurd sizes, broken references, padding', () => {
    const tamper = (fn: (p: any) => void) => { const f = JSON.parse(serialize(demoProject())); fn(f.project); return () => parseProject(JSON.stringify(f)) }
    expect(tamper((p) => { p.items[0].color = 'url(https://evil.example/x)' })).toThrow(/damaged/) // the browser would fetch it
    expect(tamper((p) => { p.rooms[0].floorColor = 'red;background:url(x)' })).toThrow(/damaged/)
    expect(tamper((p) => { p.rooms[0].walls[0].length = 1e300 })).toThrow(/damaged/) // blanks the view
    expect(tamper((p) => { p.rooms[0].wallThickness = -5 })).toThrow(/damaged/)
    expect(tamper((p) => { p.items[0].pos.x = 1e9 })).toThrow(/damaged/)
    expect(tamper((p) => { p.rooms[0].walls = Array.from({ length: 10000 }, () => ({ length: 0.1, turn: 0.036 })) })).toThrow(/damaged/) // freezes the tab
    expect(tamper((p) => { p.rooms[0].openings[0].wallIndex = 999 })).toThrow(/damaged/)
    expect(tamper((p) => { p.items[0].name = 'x'.repeat(5000) })).toThrow(/damaged/)
    expect(() => parseProject('x'.repeat(6 * 1024 * 1024))).toThrow(/too big/)
    const extra = JSON.parse(serialize(demoProject())); extra.project.junk = 'smuggled'; extra.project.rooms[0].evil = 1
    const clean = parseProject(JSON.stringify(extra)) as any
    expect(clean.junk).toBeUndefined() // unknown fields are dropped, not carried into every save
    expect(clean.rooms[0].evil).toBeUndefined()
  })
})
