import { useState, type ReactNode } from 'react'
import { IcAlignLeft, IcAlignCenterH, IcAlignRight, IcBrush, IcCrop, IcElements, IcSliders, IcText } from '@/components/icons'
import type { DrawingStyleProps, ImageStyleProps, ObjectStyleProps, ShapeStyleProps, TextStyleProps } from '../types'
import { LIBRARY_FONTS } from '../elements/library'
import { IMAGE_PRESETS, matchesPreset } from '../utils/image-filters'
import { PanelSection, Slider, SliderField, Tooltip, ValueInput } from './ui'

const FONTS = [
  'Arial', 'Helvetica', 'Georgia', 'Times New Roman', 'Verdana',
  'Trebuchet MS', 'Courier New', 'Impact', 'Brush Script MT', 'Comic Sans MS',
  ...LIBRARY_FONTS,
]

const SWATCHES = ['#3b342d', '#ffffff', '#23a06b', '#e9b44c', '#8a9f6e', '#5b8db8', '#9a6fb0', '#d0645a']

// ── Small building blocks ──

function Row({ label, children, value, anchor }: { label: string; children: ReactNode; value?: ReactNode; anchor?: string }) {
  return (
    <div data-panel-anchor={anchor} className={anchor ? 'rounded-lg' : undefined}>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-[11px] font-medium text-ink-muted">{label}</label>
        {value !== undefined && <span className="text-[11.5px] font-semibold tabular-nums text-ink">{value}</span>}
      </div>
      {children}
    </div>
  )
}


function ToggleChip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean
  onClick: () => void
  title: string
  children: ReactNode
}) {
  return (
    <Tooltip label={title} side="top">
      <button
        onClick={onClick}
        aria-pressed={active}
        aria-label={title}
        className={`flex h-8 min-w-8 items-center justify-center rounded-[10px] px-2 text-[13px] transition-all duration-150 ${
          active ? 'bg-surface text-accent shadow-soft ring-1 ring-accent-line' : 'text-ink-muted hover:bg-surface hover:text-ink'
        }`}
      >
        {children}
      </button>
    </Tooltip>
  )
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {SWATCHES.map((c) => (
        <button
          key={c}
          onClick={() => onChange(c)}
          aria-label={c}
          className={`h-6 w-6 rounded-full border border-black/10 transition-transform hover:scale-110 ${
            value.toLowerCase() === c ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
          }`}
          style={{ background: c }}
        />
      ))}
      <Tooltip label="Custom color" side="top">
        <label className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-line-strong bg-[conic-gradient(#d0645a,#e9b44c,#8a9f6e,#5b8db8,#9a6fb0,#d0645a)]">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </Tooltip>
    </div>
  )
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      className="flex w-full items-center justify-between rounded-[10px] px-1 py-1 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface-2"
    >
      {label}
      <span className={`relative h-[18px] w-8 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line-strong'}`}>
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-soft transition-all ${checked ? 'left-4' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}

const GROUP = 'flex items-center gap-0.5 rounded-xl bg-surface-2 p-0.5'

// ── Curve ──

/** Values this close to 0 snap to straight, so it's easy to land on it while dragging. */
const CURVE_SNAP = 4

const clampCurve = (v: number) => {
  const n = Math.max(-100, Math.min(100, Math.round(v)))
  return Math.abs(n) <= CURVE_SNAP ? 0 : n
}

function CurveEnd({ d, active }: { d: string; active: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className={`h-4 w-4 shrink-0 transition-colors ${active ? 'text-accent' : 'text-ink-subtle'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    >
      <path d={d} />
    </svg>
  )
}

/**
 * One control for one value: a slider from smile (left) through straight (center) to arch
 * (right), plus a number box for exact values. Nothing appears or disappears, so it never jumps.
 * Double-click the slider (or type 0) to straighten.
 */
function CurveControl({ style, onChange }: { style: TextStyleProps; onChange: (patch: Partial<TextStyleProps>) => void }) {
  if (!style.canCurve) {
    return (
      <Row label="Curve">
        <p className="text-[11.5px] text-ink-muted">Curving works on single-line text — remove the line breaks to bend it.</p>
      </Row>
    )
  }
  const set = (v: number) => onChange({ curve: clampCurve(v) })
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor="curve-input" className="text-[11px] font-medium text-ink-muted">
          Curve
        </label>
        <ValueInput id="curve-input" value={style.curve} min={-100} max={100} onChange={set} />
      </div>
      <Tooltip label="Drag left to smile, right to arch" description="Double-click to straighten" side="top" block>
        <div className="flex w-full items-center gap-2" onDoubleClick={() => set(0)}>
          <CurveEnd d="M2.5 5 Q8 13 13.5 5" active={style.curve < 0} />
          <div className="relative min-w-0 flex-1">
            <Slider value={style.curve} min={-100} max={100} centered onChange={set} />
            {/* Center tick = straight */}
            <span className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-subtle/50" />
          </div>
          <CurveEnd d="M2.5 11 Q8 3 13.5 11" active={style.curve > 0} />
        </div>
      </Tooltip>
    </div>
  )
}

// ── Text ──

function TextStyle({ style, onChange }: { style: TextStyleProps; onChange: (patch: Partial<TextStyleProps>) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-[1fr_76px] gap-2">
        <select
          value={style.fontFamily}
          onChange={(e) => onChange({ fontFamily: e.target.value })}
          className="h-8 w-full cursor-pointer rounded-[10px] border border-line bg-surface px-2 text-[13px] text-ink outline-none transition-all focus:border-accent focus:ring-[3px] focus:ring-accent-soft"
          style={{ fontFamily: style.fontFamily }}
        >
          {FONTS.map((f) => (
            <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
          ))}
        </select>
        <div className="flex h-8 items-center overflow-hidden rounded-[10px] border border-line bg-surface focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent-soft">
          <input
            type="number"
            min={6}
            max={400}
            value={style.fontSize}
            onChange={(e) => onChange({ fontSize: Math.max(6, Number(e.target.value) || 6) })}
            className="w-full bg-transparent px-2 text-[13px] tabular-nums text-ink outline-none"
          />
          <span className="px-1.5 text-[11px] text-ink-subtle">px</span>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className={GROUP}>
          <ToggleChip active={style.bold} onClick={() => onChange({ bold: !style.bold })} title="Bold">
            <span className="font-bold">B</span>
          </ToggleChip>
          <ToggleChip active={style.italic} onClick={() => onChange({ italic: !style.italic })} title="Italic">
            <span className="font-serif italic">I</span>
          </ToggleChip>
          <ToggleChip active={style.underline} onClick={() => onChange({ underline: !style.underline })} title="Underline">
            <span className="underline underline-offset-2">U</span>
          </ToggleChip>
        </div>
        <div className={GROUP}>
          <ToggleChip active={style.textAlign === 'left'} onClick={() => onChange({ textAlign: 'left' })} title="Align text left">
            <IcAlignLeft className="h-4 w-4" />
          </ToggleChip>
          <ToggleChip active={style.textAlign === 'center'} onClick={() => onChange({ textAlign: 'center' })} title="Center text">
            <IcAlignCenterH className="h-4 w-4" />
          </ToggleChip>
          <ToggleChip active={style.textAlign === 'right'} onClick={() => onChange({ textAlign: 'right' })} title="Align text right">
            <IcAlignRight className="h-4 w-4" />
          </ToggleChip>
        </div>
      </div>

      <Row label="Color">
        <ColorPicker value={style.fill} onChange={(fill) => onChange({ fill })} />
      </Row>

      <SliderField label="Letter spacing" value={style.charSpacing} min={-100} max={800} step={10} onChange={(charSpacing) => onChange({ charSpacing })} />
      <CurveControl style={style} onChange={onChange} />
      <SliderField label="Line height" value={style.lineHeight} min={0.6} max={3} step={0.05} onChange={(lineHeight) => onChange({ lineHeight })} />

      <SliderField label="Outline" value={style.strokeWidth} min={0} max={12} step={0.5} unit="px" onChange={(strokeWidth) => onChange({ strokeWidth })}>
        {style.strokeWidth > 0 && (
          <div className="mt-2.5">
            <ColorPicker value={style.stroke} onChange={(stroke) => onChange({ stroke })} />
          </div>
        )}
      </SliderField>

      <Switch label="Drop shadow" checked={style.shadow} onChange={(shadow) => onChange({ shadow })} />
    </div>
  )
}

// ── Image ──

function SubHeading({ children }: { children: ReactNode }) {
  return <p className="-mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-subtle">{children}</p>
}

/** Two rows of four; the rest behind "See all" */
const PRESETS_COLLAPSED = 8

function ImageStyle({
  style,
  onChange,
  onCrop,
  previews,
}: {
  style: ImageStyleProps
  onChange: (patch: Partial<ImageStyleProps>) => void
  onCrop: () => void
  previews: string[] | null
}) {
  const [showAllPresets, setShowAllPresets] = useState(false)
  // A look picked from the hidden rows stays visible
  const activeIndex = IMAGE_PRESETS.findIndex((p) => matchesPreset(style, p))
  const showAll = showAllPresets || activeIndex >= PRESETS_COLLAPSED
  return (
    <div className="flex flex-col gap-4">
      <button
        onClick={onCrop}
        data-panel-anchor="crop"
        className="group flex w-full items-center gap-3 rounded-xl border border-accent-line bg-accent-soft/60 p-2.5 text-left transition-all hover:bg-accent-soft active:scale-[0.98]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-white shadow-accent">
          <IcCrop className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-ink group-hover:text-accent">Crop image</span>
          <span className="block text-[11.5px] text-ink-muted">Trim edges or pick a ratio</span>
        </span>
        <kbd className="rounded bg-surface px-1.5 text-[10.5px] font-medium text-ink-subtle ring-1 ring-line">C</kbd>
      </button>

      <Row
        anchor="filters"
        label="Filters"
        value={
          // Can't fold away the rows holding the active look
          IMAGE_PRESETS.length > PRESETS_COLLAPSED && activeIndex < PRESETS_COLLAPSED && (
            <button
              onClick={() => setShowAllPresets((v) => !v)}
              aria-expanded={showAll}
              className="text-[11.5px] font-semibold text-accent hover:underline"
            >
              {showAll ? 'Show less' : `See all (${IMAGE_PRESETS.length})`}
            </button>
          )
        }
      >
        <div className="grid grid-cols-4 gap-1.5">
          {IMAGE_PRESETS.slice(0, showAll ? undefined : PRESETS_COLLAPSED).map((p, i) => {
            const isActive = matchesPreset(style, p)
            return (
              <button
                key={p.label}
                onClick={() => onChange(p.values)}
                aria-pressed={isActive}
                title={p.label}
                className="group flex min-w-0 flex-col items-center gap-1"
              >
                <span
                  className={`block aspect-square w-full overflow-hidden rounded-lg bg-[repeating-conic-gradient(#eef0ee_0%_25%,#fff_0%_50%)] bg-[length:10px_10px] ring-offset-1 ring-offset-surface transition-all ${
                    isActive ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-accent-line'
                  }`}
                >
                  {previews?.[i] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previews[i]} alt="" className="h-full w-full object-cover" />
                  )}
                </span>
                <span className={`w-full truncate text-center text-[10.5px] font-medium ${isActive ? 'text-accent' : 'text-ink-muted'}`}>
                  {p.label}
                </span>
              </button>
            )
          })}
        </div>
      </Row>

      <SubHeading>Light</SubHeading>
      <SliderField label="Brightness" value={style.brightness} min={-100} max={100} centered onChange={(brightness) => onChange({ brightness })} />
      <SliderField label="Contrast" value={style.contrast} min={-100} max={100} centered onChange={(contrast) => onChange({ contrast })} />

      <SubHeading>Color</SubHeading>
      <SliderField label="Saturation" value={style.saturation} min={-100} max={100} centered onChange={(saturation) => onChange({ saturation })} />
      <SliderField label="Vibrance" value={style.vibrance} min={-100} max={100} centered onChange={(vibrance) => onChange({ vibrance })} />
      <SliderField label="Hue" value={style.hue} min={-180} max={180} unit="°" centered onChange={(hue) => onChange({ hue })} />

      <SubHeading>Effects</SubHeading>
      <SliderField label="Sharpen" value={style.sharpen} min={0} max={100} onChange={(sharpen) => onChange({ sharpen })} />
      <SliderField label="Blur" value={style.blur} min={0} max={100} onChange={(blur) => onChange({ blur })} />
      <SliderField label="Grain" value={style.noise} min={0} max={100} onChange={(noise) => onChange({ noise })} />
      <SliderField
        label="Pixelate"
        value={style.pixelate}
        min={0}
        max={40}
        unit="px"
        // 1px blocks look like the original: jump straight from off to 2
        onChange={(v) => onChange({ pixelate: v < 2 ? 0 : v })}
      />

      <div className="flex flex-col gap-0.5">
        <Switch label="Grayscale" checked={style.grayscale} onChange={(grayscale) => onChange({ grayscale })} />
        <Switch label="Sepia" checked={style.sepia} onChange={(sepia) => onChange({ sepia })} />
        <Switch label="Invert" checked={style.invert} onChange={(invert) => onChange({ invert })} />
        <Switch label="Drop shadow" checked={style.shadow} onChange={(shadow) => onChange({ shadow })} />
      </div>
    </div>
  )
}

// ── Drawing ──

function DrawingStyle({ style, onChange }: { style: DrawingStyleProps; onChange: (patch: Partial<DrawingStyleProps>) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Row label="Color">
        <ColorPicker value={style.color} onChange={(color) => onChange({ color })} />
      </Row>
      {style.hasStroke && (
        <SliderField label="Thickness" value={style.strokeWidth} min={1} max={80} step={0.5} unit="px" onChange={(strokeWidth) => onChange({ strokeWidth })} />
      )}
      <Switch label="Drop shadow" checked={style.shadow} onChange={(shadow) => onChange({ shadow })} />
    </div>
  )
}

// ── Shape ──

function ShapeStyle({ style, onChange }: { style: ShapeStyleProps; onChange: (patch: Partial<ShapeStyleProps>) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Row label="Fill">
        <ColorPicker value={style.fill} onChange={(fill) => onChange({ fill })} />
      </Row>
      <Switch label="Drop shadow" checked={style.shadow} onChange={(shadow) => onChange({ shadow })} />
    </div>
  )
}

// ── Panel ──

const TITLES: Record<ObjectStyleProps['kind'], string> = {
  text: 'Text style',
  image: 'Image adjustments',
  shape: 'Shape style',
  drawing: 'Drawing',
}

export default function StylePanel({
  style,
  onTextChange,
  onImageChange,
  onShapeChange,
  onDrawingChange,
  onCrop,
  imagePreviews,
}: {
  style: ObjectStyleProps
  onTextChange: (patch: Partial<TextStyleProps>) => void
  onImageChange: (patch: Partial<ImageStyleProps>) => void
  onShapeChange: (patch: Partial<ShapeStyleProps>) => void
  onDrawingChange: (patch: Partial<DrawingStyleProps>) => void
  onCrop: () => void
  /** Thumbnails of the selected image per filter preset */
  imagePreviews: string[] | null
}) {
  return (
    <PanelSection
      id="style"
      icon={
        style.kind === 'text' ? (
          <IcText className="h-3.5 w-3.5" />
        ) : style.kind === 'shape' ? (
          <IcElements className="h-3.5 w-3.5" />
        ) : style.kind === 'drawing' ? (
          <IcBrush className="h-3.5 w-3.5" />
        ) : (
          <IcSliders className="h-3.5 w-3.5" />
        )
      }
      title={TITLES[style.kind]}
    >
      {style.kind === 'text' ? (
        <TextStyle style={style} onChange={onTextChange} />
      ) : style.kind === 'shape' ? (
        <ShapeStyle style={style} onChange={onShapeChange} />
      ) : style.kind === 'drawing' ? (
        <DrawingStyle style={style} onChange={onDrawingChange} />
      ) : (
        <ImageStyle style={style} onChange={onImageChange} onCrop={onCrop} previews={imagePreviews} />
      )}
    </PanelSection>
  )
}
