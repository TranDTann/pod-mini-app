'use client'

import { IcBrush, IcCheck } from '@/components/icons'
import type { BrushKind, BrushSettings } from '../types'
import { BRUSH_KINDS, BRUSH_MAX_SIZE, BRUSH_MIN_SIZE } from '../utils/drawing'
import { Slider, Tooltip, ValueInput } from './ui'

const SWATCHES = ['#3b342d', '#ffffff', '#d0645a', '#e9b44c', '#23a06b', '#5b8db8', '#9a6fb0']

/** Tiny stroke sample per brush */
function BrushGlyph({ kind }: { kind: BrushKind }) {
  if (kind === 'spray' || kind === 'dots') {
    const dots = kind === 'spray'
      ? [[5, 10], [7, 7], [9, 11], [11, 8], [13, 10], [8, 13], [12, 12], [10, 6], [14, 7], [6, 12]]
      : [[4, 12], [8, 9], [12, 10], [16, 7]]
    return (
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
        {dots.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={kind === 'spray' ? 0.9 : 1.8} />
        ))}
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" aria-hidden
      strokeWidth={kind === 'marker' ? 4 : 1.8} strokeOpacity={kind === 'marker' ? 0.55 : 1}
      strokeLinecap={kind === 'marker' ? 'square' : 'round'}>
      <path d="M3 14c3-6 5-6 7-3s4 3 7-3" />
    </svg>
  )
}

/** Brush options, floating over the stage while the brush tool is on. */
export default function BrushBar({
  settings,
  onChange,
  onDone,
}: {
  settings: BrushSettings
  onChange: (patch: Partial<BrushSettings>) => void
  onDone: () => void
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface/95 px-2.5 py-1.5 shadow-float backdrop-blur animate-[fade-in_120ms_ease-out]">
      <span className="flex items-center gap-1.5 pl-1 text-[12px] font-semibold text-ink">
        <IcBrush className="h-4 w-4 text-accent" />
        Draw
      </span>

      <div className="flex items-center gap-0.5 rounded-xl bg-surface-2 p-0.5">
        {BRUSH_KINDS.map((b) => (
          <Tooltip key={b.kind} label={b.label} side="bottom">
            <button
              onClick={() => onChange({ kind: b.kind })}
              aria-pressed={settings.kind === b.kind}
              aria-label={b.label}
              className={`flex h-7 w-8 items-center justify-center rounded-[9px] transition-all ${
                settings.kind === b.kind ? 'bg-surface text-accent shadow-soft ring-1 ring-accent-line' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BrushGlyph kind={b.kind} />
            </button>
          </Tooltip>
        ))}
      </div>

      <div className="flex items-center gap-1">
        {SWATCHES.map((c) => (
          <button
            key={c}
            onClick={() => onChange({ color: c })}
            aria-label={c}
            className={`h-5 w-5 rounded-full border border-black/10 transition-transform hover:scale-110 ${
              settings.color.toLowerCase() === c ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
            }`}
            style={{ background: c }}
          />
        ))}
        <Tooltip label="Custom color" side="bottom">
          <label className="relative ml-0.5 flex h-5 w-5 cursor-pointer overflow-hidden rounded-full border border-line-strong bg-[conic-gradient(#d0645a,#e9b44c,#8a9f6e,#5b8db8,#9a6fb0,#d0645a)]">
            <input
              type="color"
              value={settings.color}
              onChange={(e) => onChange({ color: e.target.value })}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </Tooltip>
      </div>

      <div className="flex w-[150px] items-center gap-2">
        <span className="text-[11px] font-medium text-ink-muted">Size</span>
        <Slider value={settings.size} min={BRUSH_MIN_SIZE} max={BRUSH_MAX_SIZE} onChange={(size) => onChange({ size })} />
      </div>
      <ValueInput value={settings.size} min={BRUSH_MIN_SIZE} max={BRUSH_MAX_SIZE} unit="px" onChange={(size) => onChange({ size })} />

      <Tooltip label="Stop drawing" shortcut="Esc" side="bottom">
        <button
          onClick={onDone}
          className="flex h-7 items-center gap-1 rounded-[9px] bg-accent px-2.5 text-[12px] font-semibold text-white shadow-accent transition-all hover:bg-accent-hover active:scale-95"
        >
          <IcCheck className="h-3.5 w-3.5" />
          Done
        </button>
      </Tooltip>
    </div>
  )
}
