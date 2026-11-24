import { ReactNode, useEffect, useRef, useState } from 'react'

/** Number box. Shows `value * scale` (e.g. meters shown as cm) and only commits valid numbers. */
export function Num({ label, value, onChange, scale = 100, min, max, step = 1, unit = 'cm' }: {
  label: string; value: number; onChange: (v: number) => void
  scale?: number; min?: number; max?: number; step?: number; unit?: string
}) {
  const fmt = (v: number) => String(Math.round(v * scale * 100) / 100)
  const [text, setText] = useState(fmt(value))
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setText(fmt(value)) }, [value, scale])
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <div className="inp">
        <input
          type="number"
          value={text}
          step={step}
          min={min}
          max={max}
          onFocus={(e) => { focused.current = true; e.target.select() }}
          onBlur={() => { focused.current = false; setText(fmt(value)) }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
          onChange={(e) => {
            setText(e.target.value)
            const v = parseFloat(e.target.value)
            if (!isFinite(v)) return
            if ((min !== undefined && v < min) || (max !== undefined && v > max)) return
            onChange(Math.round((v / scale) * 1e6) / 1e6) // 422 cm is 4.22 m, not 4.220000000000001
          }}
        />
        <em>{unit}</em>
      </div>
    </label>
  )
}

export function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <div className="inp"><input type="text" value={value} maxLength={120} onChange={(e) => onChange(e.target.value)} /></div>
    </label>
  )
}

export function Slider({ label, value, onChange, min, max, step = 1, unit = '' }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string
}) {
  return (
    <label className="field">
      <span>{label} <b>{Math.round(value * 10) / 10}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  )
}

/** One-click color chips plus a custom color picker at the end. */
export function Swatches({ label, value, colors, onChange }: { label: string; value: string; colors: string[]; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="swatches">
        {colors.map((c) => (
          <button key={c} className={'swatch' + (c.toLowerCase() === value.toLowerCase() ? ' on' : '')} style={{ background: c }} title={c} aria-label={`Color ${c}`} onClick={() => onChange(c)} />
        ))}
        <label className="swatch custom" title="Pick any color">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
          <span style={{ background: value }} />
        </label>
      </div>
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange, labels }: { value: T; options: readonly T[]; onChange: (v: T) => void; labels?: Partial<Record<T, ReactNode>> }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o} className={o === value ? 'on' : ''} onClick={() => onChange(o)}>{labels?.[o] ?? cap(o)}</button>
      ))}
    </div>
  )
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export const FURNITURE_COLORS = ['#ffffff', '#e8e1d5', '#c9b18f', '#a47551', '#6b4a32', '#2f2f2f', '#8f969c', '#4f6d8f', '#7a9a7e', '#b5655b', '#d9a441']
export const FLOOR_COLORS = ['#e2cfb3', '#c39a72', '#9a6f4b', '#5e4433', '#ecebe7', '#b9b7b1', '#7d7f80']
export const WALL_COLORS = ['#f4f2ee', '#ffffff', '#e9e2d6', '#d8dfe3', '#dfe6da', '#efd9cf', '#8a9ba8']
export const LIGHT_COLORS = ['#fff1dc', '#ffe2b8', '#ffffff', '#dfeaff']
