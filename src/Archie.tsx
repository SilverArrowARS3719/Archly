import './archie.css'

/** Archie, the app's mascot: a rolled-out blueprint with a face, mitten hands and little boots. Drawn in
 *  code (colours set here, motion in CSS through the class names), so he scales to any size, works on any
 *  page and needs no image file. `away`: he turns aside and covers his eyes (used while a password shows). */
export function Archie({ away = false, className = '' }: { away?: boolean; className?: string }) {
  const grid = [] as string[]
  for (let x = 43; x < 106; x += 9) grid.push(`M${x} 22V104`)
  for (let y = 31; y < 104; y += 9) grid.push(`M36 ${y}H104`)
  const INK = '#1f3566', SHEET = '#6f97d6', ROLL = '#a9c3ec', MITT = '#9aa4b6'
  return (
    <svg className={'archie' + (away ? ' is-away' : '') + (className ? ' ' + className : '')} viewBox="0 0 140 132" width="140" height="132" aria-hidden="true">
      <defs>
        <linearGradient id="archie-sheet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#86aae3" /><stop offset="1" stopColor={SHEET} />
        </linearGradient>
      </defs>
      <g className="mascot__body">
        {/* boots */}
        <rect x="50" y="116" width="14" height="12" rx="5" fill="#5f6878" stroke={INK} strokeWidth="2" />
        <rect x="76" y="116" width="14" height="12" rx="5" fill="#5f6878" stroke={INK} strokeWidth="2" />
        {/* the sheet, its faint grid and a floor plan sketched on it */}
        <rect x="34" y="18" width="72" height="90" rx="3" fill="url(#archie-sheet)" stroke={INK} strokeWidth="2.4" />
        <path d={grid.join('')} stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
        <path d="M44 74h52v28H44zM70 74v28M44 88h26M82 102v-9M82 88h14" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M70 88a8 8 0 0 1 8 8" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.2" strokeDasharray="2 2" />
        {/* the rolled ends, top and bottom */}
        <rect x="29" y="9" width="82" height="13" rx="6.5" fill={ROLL} stroke={INK} strokeWidth="2.4" />
        <path d="M36 13.5h68" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
        <rect x="29" y="104" width="82" height="13" rx="6.5" fill={ROLL} stroke={INK} strokeWidth="2.4" />
        {/* arms at his sides; one waves (hidden while he covers his eyes) */}
        <g className="archie__arms">
          <path d="M35 62c-9 2-13 9-12 17" fill="none" stroke={MITT} strokeWidth="6" strokeLinecap="round" />
          <circle cx="23" cy="81" r="6.5" fill={MITT} stroke={INK} strokeWidth="2" />
          <g className="mascot__tape">
            <path d="M105 58c8-3 13-10 14-18" fill="none" stroke={MITT} strokeWidth="6" strokeLinecap="round" />
            <circle cx="119" cy="37" r="6.5" fill={MITT} stroke={INK} strokeWidth="2" />
          </g>
        </g>
        <g className="mascot__face">
          <ellipse cx="55" cy="60" rx="5.5" ry="3.4" fill="#ff8f9a" opacity="0.55" />
          <ellipse cx="85" cy="60" rx="5.5" ry="3.4" fill="#ff8f9a" opacity="0.55" />
          <g className="mascot__look">
            <g className="mascot__eyes">
              <ellipse cx="60" cy="47" rx="5.4" ry="7" fill={INK} />
              <ellipse cx="80" cy="47" rx="5.4" ry="7" fill={INK} />
              <circle cx="62" cy="44" r="2" fill="#fff" />
              <circle cx="82" cy="44" r="2" fill="#fff" />
            </g>
          </g>
          <path className="mascot__mouth" d="M63 59q7 6 14 0" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        {/* the mitts he covers his eyes with: parked out of sight below until needed */}
        <g className="mascot__paws">
          {/* two mittens, overlapping in the middle with a thumb each, so they read as hands, not glasses */}
          <path d="M48 52c-2-8 3-15 11-15 7 0 11 6 10 13-1 6-6 10-12 10-5 0-8-3-9-8z" fill={MITT} stroke={INK} strokeWidth="2.2" />
          <path d="M92 52c2-8-3-15-11-15-7 0-11 6-10 13 1 6 6 10 12 10 5 0 8-3 9-8z" fill={MITT} stroke={INK} strokeWidth="2.2" />
          <path d="M50 56c-4 1-6 4-4 7M90 56c4 1 6 4 4 7" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  )
}
