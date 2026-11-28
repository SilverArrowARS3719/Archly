import { describe, expect, it } from 'vitest'
import { clampToRoom, copyFloorUp, eyePoint, fitsIn, freeSpot, levelBase, levelsOf, SLAB, stairT, inRoom, newRoom, PRESETS, roomBeside, roomMiddle, roomArea, roomFromCorners, sharedSpans, snapRoomOrigin, turnRoom, wallOpenings, wallPoints, worldCorners } from './model'
import { corridorOutline, hangOnWall, snapCorner, wallAt } from './draw'
import { clearFraction, collide, furnitureBoxes, onStairs, wallSegments } from './walk'
import { parseProject, serialize, writeAutosave } from './persist'
import { defaultProject } from './model'

const close = (a: { x: number; z: number }, b: { x: number; z: number }) => { expect(a.x).toBeCloseTo(b.x, 3); expect(a.z).toBeCloseTo(b.z, 3) }

describe('roomFromCorners', () => {
  it('a drawn 3.3 x 3.5 m bedroom becomes walls of those lengths, at its corners', () => {
    const corners = [{ x: 3.45, z: 3.1 }, { x: 6.75, z: 3.1 }, { x: 6.75, z: 6.6 }, { x: 3.45, z: 6.6 }]
    const r = roomFromCorners(corners, 'Bedroom 2')
    expect(r.walls.map((w) => w.length)).toEqual([3.3, 3.5, 3.3, 3.5])
    expect(wallPoints(r).gap).toBeCloseTo(0, 6)
    worldCorners(r).forEach((p, i) => close(p, corners[i]))
    expect(roomArea(r)).toBeCloseTo(11.55)
  })
  it('keeps the shape when drawn the other way round, and at an angle', () => {
    const corners = [{ x: 0, z: 0 }, { x: 0, z: 2 }, { x: 3, z: 2 }, { x: 3, z: 0 }]
    worldCorners(roomFromCorners(corners)).forEach((p, i) => close(p, corners[i]))
    const tilted = [{ x: 1, z: 1 }, { x: 3, z: 2 }, { x: 2, z: 4 }]
    worldCorners(roomFromCorners(tilted)).forEach((p, i) => close(p, tilted[i]))
  })
  it('an L-shaped living room drawn corner by corner closes', () => {
    const L = [{ x: 0, z: 2.6 }, { x: 3.45, z: 2.6 }, { x: 3.45, z: 6.6 }, { x: 7.75, z: 6.6 }, { x: 7.75, z: 9.6 }, { x: 0, z: 9.6 }]
    const r = roomFromCorners(L)
    expect(wallPoints(r).gap).toBeCloseTo(0, 6)
    expect(inRoom(r, { x: 1, z: 5 })).toBe(true)
    expect(inRoom(r, { x: 5, z: 4 })).toBe(false) // the cut-out corner, where bedroom 2 is
  })
})

describe('moving and turning rooms', () => {
  it('a room dragged near another lines up flush, or one wall apart to share it', () => {
    const a = { ...newRoom('A'), id: 'a' } // 4 x 3 at the origin, walls 12 cm
    const b = { ...newRoom('B'), id: 'b', origin: { x: 4.2, z: 0.05 } }
    const s = snapRoomOrigin([a, b], b, { x: 4.07, z: 0.06 })
    expect(s.origin.x).toBeCloseTo(4.12) // one 12 cm wall to the right of A's edge at x 4
    expect(s.origin.z).toBeCloseTo(0) // tops in one line
  })
  it('turning a room keeps its middle where it was', () => {
    const r = newRoom('R')
    const t = turnRoom(r, 90)
    expect(t.heading).toBe(90)
    const turned = { ...r, ...t }
    const c0 = { x: 2, z: 1.5 }, pts = worldCorners(turned)
    const cx = pts.reduce((s, p) => s + p.x, 0) / 4, cz = pts.reduce((s, p) => s + p.z, 0) / 4
    close({ x: cx, z: cz }, c0)
  })
  it('old files without a facing angle still open', () => {
    const p = defaultProject()
    delete p.rooms[0].heading
    expect(parseProject(serialize(p)).rooms[0].heading).toBeUndefined()
  })
})

describe('the pen', () => {
  it('snaps to 15 degrees and whole centimetres from the last corner', () => {
    const s = snapCorner({ x: 3.004, z: 0.07 }, [{ x: 0, z: 0 }], [], 0.1, false)
    close(s.p, { x: 3, z: 0 })
  })
  it('lands on another room’s corner, and closes on the first one', () => {
    expect(snapCorner({ x: 4.03, z: 2.98 }, [{ x: 0, z: 0 }], [{ x: 4, z: 3 }], 0.1, false).p).toEqual({ x: 4, z: 3 })
    const placed = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 2 }]
    expect(snapCorner({ x: 0.04, z: 0.03 }, placed, [], 0.1, false).onFirst).toBe(true)
  })
  it('lines a straight wall up with another corner and says so', () => {
    const s = snapCorner({ x: 2.96, z: 2.01 }, [{ x: 0, z: 2 }], [{ x: 3, z: 0 }], 0.1, false)
    close(s.p, { x: 3, z: 2 })
    expect(s.guides.x).toBe(3)
  })
  it('Shift draws freely', () => {
    expect(snapCorner({ x: 2.961, z: 2.013 }, [{ x: 0, z: 2 }], [{ x: 3, z: 0 }], 0.1, true).p).toEqual({ x: 2.96, z: 2.01 })
  })
})

describe('shared walls', () => {
  it('a door added on one side of a shared wall goes through the neighbour’s wall too', () => {
    const a = { ...newRoom('A'), id: 'a', openings: [{ id: 'd', wallIndex: 1, kind: 'door' as const, offset: 1, width: 0.9, height: 2.1, sill: 0 }] }
    // B sits one 12 cm wall to the right of A; its left wall (wall 3, from bottom to top) backs onto A's wall 1
    const b = { ...newRoom('B'), id: 'b', origin: { x: 4.12, z: 0 } }
    const ops = wallOpenings([a, b], b, 3)
    expect(ops).toHaveLength(1)
    // A's door runs 1.0 to 1.9 m down its right wall; B's left wall runs upward from z 3, so 1.1 to 2.0 along it
    expect(ops[0].offset).toBeCloseTo(1.1)
    expect(ops[0].width).toBeCloseTo(0.9)
    expect(wallOpenings([a, b], b, 1)).toHaveLength(0) // B's far wall is not touched
  })
  it('you can walk through that door from either room', () => {
    const a = { ...newRoom('A'), id: 'a', openings: [{ id: 'd', wallIndex: 1, kind: 'door' as const, offset: 1, width: 0.9, height: 2.1, sill: 0 }] }
    const b = { ...newRoom('B'), id: 'b', origin: { x: 4.12, z: 0 } }
    const segs = wallSegments([a, b])
    const p = collide({ x: 4.06, z: 1.45 }, 0.22, segs, [])
    close(p, { x: 4.06, z: 1.45 })
  })
})

describe('floors', () => {
  const ground = { ...newRoom('G'), id: 'g', height: 2.7 }
  const upper = { ...newRoom('U'), id: 'u', level: 1, height: 2.5 }
  it('each floor sits on the tallest ceiling below it plus a slab', () => {
    expect(levelBase([ground, upper], 0)).toBe(0)
    expect(levelBase([ground, upper], 1)).toBeCloseTo(2.7 + SLAB)
    expect(levelBase([ground, upper], 2)).toBeCloseTo(2.7 + SLAB + 2.5 + SLAB)
    expect(levelsOf([ground, upper])).toEqual([0, 1])
  })
  it('a room upstairs never shares walls or doors with the room under it', () => {
    const below = { ...ground, openings: [{ id: 'd', wallIndex: 1, kind: 'door' as const, offset: 1, width: 0.9, height: 2.1, sill: 0 }] }
    const next = { ...newRoom('N'), id: 'n', level: 1, origin: { x: 4.12, z: 0 } } // beside the ground room's right wall, but a floor up
    expect(sharedSpans([below, next], below, 1)).toHaveLength(0)
    expect(wallOpenings([below, next], next, 3)).toHaveLength(0)
    expect(wallSegments([ground, upper], 1).length).toBeGreaterThan(0)
    expect(wallSegments([ground, upper], 1).length).toBe(wallSegments([upper], 1).length) // only floor 1's walls
  })
  it('copying a floor up keeps the walls and windows, not the doors', () => {
    const g = { ...ground, openings: [{ id: 'd', wallIndex: 0, kind: 'door' as const, offset: 1, width: 0.9, height: 2.1, sill: 0 }, { id: 'w', wallIndex: 1, kind: 'window' as const, offset: 1, width: 1.2, height: 1.2, sill: 0.9 }] }
    const [u] = copyFloorUp([g], 0)
    expect(u.level).toBe(1)
    expect(u.walls).toEqual(g.walls)
    expect(u.openings.map((o) => o.kind)).toEqual(['window'])
    expect(u.id).not.toBe(g.id)
  })
  it('on the stairs, the higher up the flight the higher you stand', () => {
    const stairs = { kind: 'stairs' as const, pos: { x: 1, z: 2 }, size: { w: 1, d: 3, h: 3 }, rotY: 0 }
    expect(onStairs([stairs], 0, { x: 1, z: 3.5 })!.t).toBeCloseTo(0) // the foot, at the +z end
    expect(onStairs([stairs], 0, { x: 1, z: 2 })!.t).toBeCloseTo(0.5)
    expect(onStairs([stairs], 0, { x: 1, z: 0.5 })!.t).toBeCloseTo(1) // the top
    expect(onStairs([stairs], 0, { x: 2.5, z: 2 })).toBeNull() // beside it
    expect(onStairs([stairs], 1, { x: 1, z: 2 })).toBeNull() // a floor up, there is no flight here
    expect(furnitureBoxes([{ ...stairs, kind: 'stairs' }])).toHaveLength(0) // walked up, not round
  })
  it('L-shaped stairs: up the right side, a landing in the back corner, then along the back', () => {
    const size = { w: 2.4, d: 2.6, h: 3 }, f = (2.6 - 1) / (2.6 - 1 + 2.4 - 1)
    expect(stairT('stairsL', size, 0.7, 1.3)).toBeCloseTo(0) // foot, front right
    expect(stairT('stairsL', size, 0.7, -0.8)).toBeCloseTo(f) // the corner landing
    expect(stairT('stairsL', size, -1.2, -0.8)).toBeCloseTo(1) // top, back left
    expect(stairT('stairsL', size, -0.5, 0.8)).toBeNull() // the space inside the L is floor
  })
  it('U-shaped stairs: up the right half, across the back, up the left half to the front', () => {
    const size = { w: 2, d: 2.8, h: 3 }
    expect(stairT('stairsU', size, 0.5, 1.4)).toBeCloseTo(0)
    expect(stairT('stairsU', size, 0, -1.2)).toBeCloseTo(0.5)
    expect(stairT('stairsU', size, -0.5, 1.4)).toBeCloseTo(1)
  })
  it('spiral stairs: round the pole, an open wedge between the top and the foot', () => {
    const size = { w: 1.7, d: 1.7, h: 3 }, at = (deg: number, r = 0.5) => stairT('spiral', size, Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r)
    expect(at(1)).toBeCloseTo(1 / 315, 2)
    expect(at(157.5)).toBeCloseTo(0.5, 2)
    expect(at(314)).toBeGreaterThan(0.99)
    expect(at(335)).toBeNull() // the gap: step off at the top, on at the foot
    expect(at(90, 0.05)).toBeNull() // the pole
  })
  it('every kind of staircase is walked up, not round', () => {
    for (const kind of ['stairs', 'stairsL', 'stairsU', 'spiral']) expect(furnitureBoxes([{ kind, pos: { x: 0, z: 0 }, size: { w: 2, d: 2, h: 3 }, rotY: 0 }]), kind).toHaveLength(0)
  })
  it('a save file keeps every floor', () => {
    const p = { ...defaultProject(), rooms: [ground, upper], items: [{ ...defaultProject().items[0], level: 1 }], lights: [{ id: 'l', kind: 'ceiling' as const, pos: { x: 1, y: 2.4, z: 1 }, color: '#ffffff', intensity: 5, level: 1 }] }
    const back = parseProject(serialize(p))
    expect(back.rooms[1].level).toBe(1)
    expect(back.items[0].level).toBe(1)
    expect(back.lights[0].level).toBe(1)
  })
})

describe('a room beside a wall', () => {
  it('lands one wall away on the outside, as long as that wall, and shares it', () => {
    const a = { ...newRoom('A'), id: 'a' } // 4 × 3, origin 0,0
    const b = { ...roomBeside(a, 1, 2.5, 'B'), id: 'b' } // beside the right-hand wall (x = 4)
    const c = worldCorners(b), xs = c.map((p) => p.x), zs = c.map((p) => p.z)
    expect(Math.min(...xs)).toBeCloseTo(4 + a.wallThickness)
    expect(Math.max(...xs)).toBeCloseTo(4 + a.wallThickness + 2.5)
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(3)
    expect(sharedSpans([a, b], a, 1)).toHaveLength(1) // drawn as one wall
  })
})

describe('dragging in an L-shaped room', () => {
  const r = { ...newRoom('L'), walls: structuredClone(PRESETS['L-shape']) }
  const box = worldCorners(r)
  const xs = box.map((p) => p.x), zs = box.map((p) => p.z)
  const item = { size: { w: 1, d: 1, h: 0.5 }, rotY: 0 }
  // somewhere the piece fits, and a target out in the cut-out: the corner of the bounding box off the floor
  const home = roomMiddle(r)
  const corner = [[Math.min(...xs), Math.min(...zs)], [Math.max(...xs), Math.min(...zs)], [Math.max(...xs), Math.max(...zs)], [Math.min(...xs), Math.max(...zs)]]
    .map(([x, z]) => ({ x: x + Math.sign(home.x - x) * 0.5, z: z + Math.sign(home.z - z) * 0.5 }))
    .find((p) => !inRoom(r, p))!
  it('the cut-out corner really is outside the room', () => {
    expect(inRoom(r, corner) && fitsIn(r, item, corner)).toBe(false)
  })
  it('a piece pushed toward the cut-out stops at the inner walls, still on the floor', () => {
    const p = clampToRoom([r], { ...item, pos: home }, home, corner.x, corner.z)
    expect(fitsIn(r, item, p)).toBe(true)
    expect(Math.hypot(p.x - home.x, p.z - home.z)).toBeGreaterThan(0.05) // it moved as far as it could
  })
  it('a piece that fits goes exactly where it is dragged', () => {
    const p = clampToRoom([r], { ...item, pos: home }, home, home.x + 0.1, home.z)
    expect(p.x).toBeCloseTo(home.x + 0.1)
  })
})

describe('where new furniture lands', () => {
  it('in an L or U room it is on the floor, not in the cut-out corner', () => {
    for (const k of ['L-shape', 'U-shape']) {
      const r = { ...newRoom('R'), walls: structuredClone(PRESETS[k]) }
      const m = roomMiddle(r)
      expect(inRoom(r, m), k).toBe(true)
    }
  })
  it('in a rectangle it is the middle', () => {
    const m = roomMiddle(newRoom('R'))
    expect(m.x).toBeCloseTo(2, 1)
    expect(m.z).toBeCloseTo(1.5, 1)
  })
})

describe('adding a door or window', () => {
  it('goes in the middle of the longest clear stretch, never on another opening', () => {
    const r = { ...newRoom('R'), walls: [{ length: 4, turn: 90 }, { length: 3, turn: 90 }, { length: 4, turn: 90 }, { length: 3, turn: 90 }],
      openings: [{ id: 'w', wallIndex: 0, kind: 'window' as const, offset: 0.5, width: 3, height: 1.2, sill: 0.9 }] }
    const at = freeSpot(r, 0.9)!
    expect(at.wallIndex).toBe(2) // wall 0 is taken by the window; wall 2 is the next 4 m wall
    expect(at.offset).toBeCloseTo((4 - 0.9) / 2)
  })
  it('on a chosen wall that is full, says so', () => {
    const r = { ...newRoom('R'), openings: [{ id: 'w', wallIndex: 0, kind: 'window' as const, offset: 0.1, width: 3.8, height: 1.2, sill: 0.9 }] }
    expect(freeSpot(r, 0.9, 0)).toBeNull()
    expect(freeSpot(r, 0.9, 1)).not.toBeNull()
  })
})

describe('shared walls are drawn once', () => {
  it('back-to-back walls report the stretch they share and the gap between them', () => {
    const a = { ...newRoom('A'), id: 'a' }
    const b = { ...newRoom('B'), id: 'b', origin: { x: 4.12, z: 0 } }
    const s = sharedSpans([a, b], a, 1)
    expect(s).toHaveLength(1)
    expect(s[0].from).toBeCloseTo(0)
    expect(s[0].to).toBeCloseTo(3)
    expect(s[0].gap).toBeCloseTo(0.12)
    expect(sharedSpans([a, b], a, 3)).toHaveLength(0) // A's outside wall faces nobody
  })
  it('rooms further apart than their two walls share nothing', () => {
    const a = { ...newRoom('A'), id: 'a' }
    const b = { ...newRoom('B'), id: 'b', origin: { x: 5, z: 0 } }
    expect(sharedSpans([a, b], a, 1)).toHaveLength(0)
  })
  it('a neighbour only part way along shares only that part', () => {
    const a = { ...newRoom('A'), id: 'a' }
    const b = { ...newRoom('B'), id: 'b', origin: { x: 4.12, z: 2 } }
    const s = sharedSpans([a, b], a, 1)
    expect(s[0].from).toBeCloseTo(2)
    expect(s[0].to).toBeCloseTo(3)
  })
})

describe('walking', () => {
  const room = { ...newRoom('R'), openings: [{ id: 'd', wallIndex: 0, kind: 'door' as const, offset: 1, width: 0.9, height: 2.1, sill: 0 }] }
  const segs = wallSegments([room])
  it('a wall stops you', () => {
    const p = collide({ x: 3.95, z: 1.5 }, 0.22, segs, [])
    expect(p.x).toBeLessThanOrEqual(4 - 0.22 + 1e-6)
  })
  it('a door lets you through', () => {
    const p = collide({ x: 1.45, z: 0.0 }, 0.22, segs, [])
    close(p, { x: 1.45, z: 0 })
  })
  it('an open door leaf stops you; an open doorway with no door does not', () => {
    const leaf = wallSegments([room]).find((s) => s.half === 0.02)!
    expect(leaf).toBeDefined()
    const mid = { x: (leaf.a.x + leaf.b.x) / 2, z: (leaf.a.z + leaf.b.z) / 2 }
    expect(mid.z).toBeGreaterThan(0.3) // it stands inside the room
    const p = collide(mid, 0.22, [leaf], [])
    expect(Math.hypot(p.x - mid.x, p.z - mid.z)).toBeGreaterThan(0.2)
    const arch = { ...room, openings: [{ ...room.openings[0], hinge: 'none' as const }] }
    expect(wallSegments([arch]).some((s) => s.half === 0.02)).toBe(false)
  })
  it('a 70 cm door with its leaf open still lets you through; so do double and sliding doors', () => {
    for (const hinge of ['left', 'right', 'double', 'sliding'] as const) {
      const r = { ...newRoom('R'), openings: [{ id: 'd', wallIndex: 0, kind: 'door' as const, offset: 1, width: 0.7, height: 2.1, sill: 0, hinge }] }
      const s = wallSegments([r])
      // walk from outside, through the middle of the doorway, a metre into the room
      let q = { x: 1.35, z: -0.6 }
      for (let k = 1; k <= 40; k++) q = collide({ x: 1.35, z: -0.6 + (1.6 * k) / 40 }, 0.22, s, [])
      expect(q.z, hinge).toBeGreaterThan(0.9)
    }
  })
  it('a wall cabinet is walked under; a cupboard is not', () => {
    const b = furnitureBoxes([{ pos: { x: 1, z: 1 }, size: { w: 1, d: 0.35, h: 0.7 }, rotY: 0, elevation: 1.45 }, { pos: { x: 2, z: 1 }, size: { w: 1, d: 0.6, h: 2 }, rotY: 0 }])
    expect(b).toHaveLength(1)
  })
  it('eye level in a crammed room stands on the floor, never inside a piece', () => {
    const r = newRoom('R') // 4 × 3
    const items = [ // a bed and wardrobes filling every spot by the walls
      { pos: { x: 2, z: 1.0 }, size: { w: 1.6, d: 2.0, h: 1 }, rotY: 0 }, { pos: { x: 0.4, z: 1.5 }, size: { w: 0.6, d: 3, h: 2 }, rotY: 0 },
      { pos: { x: 3.6, z: 1.5 }, size: { w: 0.6, d: 3, h: 2 }, rotY: 0 }, { pos: { x: 2, z: 2.8 }, size: { w: 2, d: 0.4, h: 0.8 }, rotY: 0 },
    ]
    const e = eyePoint(r, items)
    expect(furnitureBoxes(items).every((b) => Math.abs(e.x - b.c.x) > b.hx || Math.abs(e.z - b.c.z) > b.hz)).toBe(true)
  })
  it('furniture stops you, a rug does not', () => {
    const boxes = furnitureBoxes([
      { pos: { x: 2, z: 1.5 }, size: { w: 1, d: 1, h: 0.75 }, rotY: 0 },
      { pos: { x: 1, z: 1 }, size: { w: 2, d: 2, h: 0.01 }, rotY: 0 },
    ])
    expect(boxes).toHaveLength(1)
    const p = collide({ x: 2, z: 1.2 }, 0.22, [], boxes)
    expect(Math.abs(p.z - 1.5)).toBeGreaterThanOrEqual(0.5 + 0.22 - 1e-6)
  })
  it('the camera stops short of a wall behind the walker', () => {
    expect(clearFraction({ x: 2, z: 1.5 }, { x: 6, z: 1.5 }, segs)).toBeLessThan(0.6)
    expect(clearFraction({ x: 2, z: 1.5 }, { x: 3, z: 1.5 }, segs)).toBe(1)
  })
})

describe('furniture between rooms, corridors and the door tool', () => {
  const a = roomFromCorners([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }], 'A')
  const b = roomFromCorners([{ x: 4.12, z: 0 }, { x: 8, z: 0 }, { x: 8, z: 3 }, { x: 4.12, z: 3 }], 'B')
  const chair = { size: { w: 0.5, d: 0.5, h: 0.9 }, rotY: 0 }
  it('a piece dragged into the next room lands in that room, inside its walls', () => {
    const p = clampToRoom([a, b], chair, { x: 2, z: 1.5 }, 6, 1.5)
    expect(inRoom(b, p)).toBe(true)
    expect(p).toEqual({ x: 6, z: 1.5 })
    // pushed against the far wall of the new room it stops flush, like in its own room
    expect(clampToRoom([a, b], chair, { x: 2, z: 1.5 }, 7.99, 1.5).x).toBe(7.75)
    // dragged out of every room it stays in the room it came from
    expect(clampToRoom([a, b], chair, { x: 2, z: 1.5 }, 2, 9).z).toBe(2.75)
  })
  it('a corridor is a band its width wide around the clicked line, mitred at the turn', () => {
    const band = corridorOutline([{ x: 0, z: 0 }, { x: 5, z: 0 }, { x: 5, z: 4 }], 1.2)
    expect(band).toHaveLength(6)
    const room = roomFromCorners(band, 'Corridor')
    expect(inRoom(room, { x: 2.5, z: 0.5 })).toBe(true)
    expect(inRoom(room, { x: 2.5, z: 0.7 })).toBe(false) // 60 cm each side of the middle
    expect(inRoom(room, { x: 5.5, z: 2 })).toBe(true) // the second leg
    expect(corridorOutline([{ x: 0, z: 0 }], 1)).toEqual([])
  })
  it('the door tool finds the wall clicked and how far along it', () => {
    const w = wallAt([a, b], 0, { x: 1.5, z: -0.05 }, 0.1)!
    expect(w.room.name).toBe('A')
    expect(w.t).toBeCloseTo(1.5)
    expect(wallAt([a, b], 0, { x: 2, z: 1.5 }, 0.1)).toBeNull() // the middle of a floor is no wall
    expect(wallAt([a, b], 1, { x: 1.5, z: -0.05 }, 0.1)).toBeNull() // another floor
  })
})
describe('saving never keeps a plan it could not open again', () => {
  it('refuses a name too long to load, and keeps the last good save', () => {
    const mem = new Map<string, string>()
    ;(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) }
    const good = defaultProject()
    expect(writeAutosave(good)).toBe(true)
    const saved = [...mem.values()][0]
    expect(writeAutosave({ ...good, name: 'x'.repeat(121) })).toBe(false)
    expect([...mem.values()][0]).toBe(saved)
    expect(() => parseProject(saved)).not.toThrow()
  })
})
describe('pieces hung on a wall', () => {
  const room = roomFromCorners([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }], 'R')
  it('snap flush to the nearest wall, facing into the room, never past its ends', () => {
    const cab = { pos: { x: 2, z: 0.3 }, size: { w: 1.2, d: 0.35 } }
    const h = hangOnWall([room], cab)!
    expect(h.pos).toEqual({ x: 2, z: 0.175 }) // back on the wall at z = 0
    expect(Math.round(Math.cos(h.rotY))).toBe(1) // facing +z, into the room
    const end = hangOnWall([room], { ...cab, pos: { x: 3.7, z: 0.1 } })!
    expect(end.pos.x).toBe(3.4) // stops 60 cm (half its width) from the corner
    expect(hangOnWall([room], { ...cab, pos: { x: 2, z: 1.5 } })).toBeNull() // the middle of the room: no wall near
  })
})