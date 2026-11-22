// Behind the login card: the planner's own world. A fine plan grid like the 2D view, a measuring tape
// running across, and floor plans on paper tiles floating at different depths, each one a room you might
// plan: a living room, a bedroom, a kitchen, an L-shaped flat, a bathroom. All SVG and CSS.

type Tile = { x: number; y: number; w: number; turn: number; depth: number; d: number; plan: keyof typeof PLANS }

// each plan: walls (thick), furniture and details (thin), drawn in a 100 × 80 box
const PLANS = {
  living: { walls: 'M8 8h84v64H8z', thin: 'M8 50h10M30 72v-8M60 8v6M14 14h34v14H14zM14 14v14M48 14v14M26 36h22v12H26zM62 50h24v16H62z', arc: 'M18 50a12 12 0 0 1 12 12' },
  bedroom: { walls: 'M8 8h84v64H8z', thin: 'M30 14h40v38H30zM30 22h40M34 16h12v5H34zM54 16h12v5H54zM12 56h16v12H12zM74 56h14v12H74z', arc: 'M92 40a12 12 0 0 0-12 12' },
  kitchen: { walls: 'M8 8h84v64H8z', thin: 'M8 20h84M8 8h12v64H8zM28 12h10v6H28zM40 36h30v18H40zM44 34v-4M54 34v-4M64 34v-4M44 56v4M54 56v4M64 56v4', arc: 'M50 72a12 12 0 0 1 12-12' },
  flat: { walls: 'M8 8h54v26h30v38H8z', thin: 'M40 8v34M8 42h32M62 34v38M14 14h20v12H14zM68 42h18v20H68zM14 50h20v14H14z', arc: 'M40 42a10 10 0 0 1 10 10' },
  bath: { walls: 'M8 8h84v64H8z', thin: 'M12 12h40v18H12zM16 15h32v12H16zM70 12h18v16H70zM79 16a3 3 0 1 0 .1 0zM66 56h16v12H66zM12 52h20v16H12zM12 52l20 16', arc: 'M50 72a14 14 0 0 1 14-14' },
} as const

const TILES: Tile[] = [
  { x: 6, y: 10, w: 230, turn: -8, depth: 1, d: 19, plan: 'living' },
  { x: 74, y: 8, w: 200, turn: 7, depth: 0.85, d: 23, plan: 'bedroom' },
  { x: 80, y: 60, w: 250, turn: -5, depth: 1, d: 21, plan: 'flat' },
  { x: 2, y: 62, w: 190, turn: 9, depth: 0.8, d: 25, plan: 'kitchen' },
  { x: 40, y: 82, w: 150, turn: -12, depth: 0.6, d: 27, plan: 'bath' },
  { x: 44, y: -4, w: 140, turn: 14, depth: 0.55, d: 29, plan: 'kitchen' },
]

export function Backdrop({ leaving }: { leaving: boolean }) {
  return (
    <div className={'backdrop' + (leaving ? ' is-leaving' : '')} aria-hidden="true">
      <div className="backdrop__grid" />
      <svg className="tape" viewBox="0 0 1200 40" preserveAspectRatio="none">
        <rect x="0" y="6" width="1200" height="28" rx="4" className="tape__band" />
        {Array.from({ length: 121 }, (_, i) => (
          <path key={i} d={`M${i * 10} 6v${i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 6}`} className="tape__tick" />
        ))}
        {Array.from({ length: 12 }, (_, i) => <text key={i} x={i * 100 + 4} y="30" className="tape__num">{(i + 1) * 100}</text>)}
      </svg>
      {TILES.map((t, i) => {
        const p = PLANS[t.plan]
        return (
          <div key={i} className="tile" style={{ ['--x' as string]: `${t.x}vw`, ['--y' as string]: `${t.y}vh`, ['--w' as string]: `${t.w}px`, ['--turn' as string]: `${t.turn}deg`, ['--depth' as string]: t.depth, ['--d' as string]: `${t.d}s`, ['--o' as string]: `${-i * 3.7}s` }}>
            <svg viewBox="0 0 100 80">
              <path d={p.thin} className="tile__thin" />
              <path d={p.arc} className="tile__arc" />
              <path d={p.walls} className="tile__walls" />
            </svg>
          </div>
        )
      })}
    </div>
  )
}
