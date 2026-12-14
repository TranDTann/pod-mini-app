import { CircleBrush, Group, Path, PencilBrush, SprayBrush, type BaseBrush, type Canvas, type FabricObject } from 'fabric'
import type { BrushKind, BrushSettings, DrawingStyleProps } from '../types'

/** Marks an object drawn with the brush tool; the value is the brush it was drawn with. */
export const DRAWING_KEY = '_drawing'
/** Markers draw see-through strokes */
export const MARKER_OPACITY = 0.5

export const BRUSH_KINDS: { kind: BrushKind; label: string }[] = [
  { kind: 'pen', label: 'Pen' },
  { kind: 'marker', label: 'Marker' },
  { kind: 'spray', label: 'Spray' },
  { kind: 'dots', label: 'Dots' },
]

export const DEFAULT_BRUSH: BrushSettings = { kind: 'pen', color: '#3b342d', size: 8 }
export const BRUSH_MIN_SIZE = 1
export const BRUSH_MAX_SIZE = 80

type DrawingObject = FabricObject & { [DRAWING_KEY]?: BrushKind }

export function getDrawingKind(obj: FabricObject): BrushKind | undefined {
  return (obj as DrawingObject)[DRAWING_KEY]
}

export function isDrawing(obj: FabricObject) {
  return !!getDrawingKind(obj)
}

function hexToRgba(hex: string, alpha: number) {
  const n = parseInt(hex.replace('#', ''), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/** Builds the Fabric brush for the settings and makes it the canvas's drawing brush. */
export function applyBrush(canvas: Canvas, settings: BrushSettings) {
  const { kind, color, size } = settings
  let brush: BaseBrush
  if (kind === 'spray') {
    const spray = new SprayBrush(canvas)
    spray.width = size * 2.5
    spray.density = Math.round(15 + size)
    spray.dotWidth = Math.max(1, size / 8)
    spray.dotWidthVariance = Math.max(1, size / 10)
    brush = spray
  } else if (kind === 'dots') {
    brush = new CircleBrush(canvas)
    brush.width = size
  } else {
    const pencil = new PencilBrush(canvas)
    pencil.decimate = 1.5
    pencil.width = kind === 'marker' ? size * 2 : size
    pencil.strokeLineCap = kind === 'marker' ? 'square' : 'round'
    brush = pencil
  }
  // The stroke preview matches the marker's final see-through look
  brush.color = kind === 'marker' ? hexToRgba(color, MARKER_OPACITY) : color
  canvas.freeDrawingBrush = brush
  canvas.freeDrawingCursor = 'crosshair'
}

/** Turns a just-drawn path / dot group into an editor element. */
export function finishDrawing(obj: FabricObject, settings: BrushSettings) {
  ;(obj as DrawingObject)[DRAWING_KEY] = settings.kind
  obj.set({ padding: 0 })
  if (settings.kind === 'marker') {
    // Solid stroke + object opacity: the color stays editable, the stroke stays see-through
    obj.set({ stroke: settings.color, opacity: MARKER_OPACITY })
  }
  ;(obj as FabricObject & { _name?: string })._name =
    settings.kind === 'spray' ? 'Spray' : settings.kind === 'dots' ? 'Dots' : settings.kind === 'marker' ? 'Marker' : 'Drawing'
}

export function readDrawingStyle(obj: FabricObject): DrawingStyleProps {
  if (obj instanceof Group) {
    const first = obj.getObjects()[0]
    return {
      kind: 'drawing',
      color: typeof first?.fill === 'string' ? toHex(first.fill) : '#3b342d',
      strokeWidth: 0,
      hasStroke: false,
      shadow: !!obj.shadow,
    }
  }
  return {
    kind: 'drawing',
    color: typeof obj.stroke === 'string' ? toHex(obj.stroke) : '#3b342d',
    strokeWidth: Math.round((obj.strokeWidth || 1) * 10) / 10,
    hasStroke: true,
    shadow: !!obj.shadow,
  }
}

/** Recolors / re-strokes a drawing, keeping it anchored on its center. */
export function applyDrawingStyle(obj: FabricObject, patch: Partial<Omit<DrawingStyleProps, 'kind' | 'hasStroke' | 'shadow'>>) {
  if (obj instanceof Group) {
    if (patch.color) {
      obj.getObjects().forEach((child) => child.set('fill', patch.color))
      obj.dirty = true
    }
    return
  }
  if (!(obj instanceof Path)) return
  const center = obj.getCenterPoint()
  if (patch.color) obj.set('stroke', patch.color)
  if (patch.strokeWidth !== undefined) obj.set('strokeWidth', patch.strokeWidth)
  obj.setPositionByOrigin(center, 'center', 'center')
}

/** Normalizes rgb()/rgba() brush colors to #rrggbb for the color picker. */
function toHex(color: string) {
  if (color.startsWith('#')) return color.length === 4 ? `#${[...color.slice(1)].map((c) => c + c).join('')}` : color.slice(0, 7)
  const m = color.match(/\d+(\.\d+)?/g)
  if (!m || m.length < 3) return '#3b342d'
  return `#${m.slice(0, 3).map((v) => Math.round(Number(v)).toString(16).padStart(2, '0')).join('')}`
}
