import { filters, getFilterBackend, type FabricImage } from 'fabric'
import type { ImageLook, ImageStyleProps } from '../types'

type Filter = FabricImage['filters'][number]
type FilterClass = new (options?: Record<string, unknown>) => Filter

/** Color-matrix looks (Fabric's preset ColorMatrix filters) */
const LOOK_FILTERS: Record<Exclude<ImageLook, 'none'>, FilterClass> = {
  vintage: filters.Vintage as unknown as FilterClass,
  kodachrome: filters.Kodachrome as unknown as FilterClass,
  technicolor: filters.Technicolor as unknown as FilterClass,
  polaroid: filters.Polaroid as unknown as FilterClass,
  brownie: filters.Brownie as unknown as FilterClass,
  blackwhite: filters.BlackWhite as unknown as FilterClass,
}

/** Every adjustment at rest — an image with this style has no filters. */
export const NEUTRAL_IMAGE_STYLE: Omit<ImageStyleProps, 'kind' | 'shadow'> = {
  look: 'none',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  vibrance: 0,
  hue: 0,
  sharpen: 0,
  blur: 0,
  noise: 0,
  pixelate: 0,
  grayscale: false,
  sepia: false,
  invert: false,
}

export type ImageFilterValues = typeof NEUTRAL_IMAGE_STYLE

export interface ImagePreset {
  label: string
  values: ImageFilterValues
}

const preset = (label: string, patch: Partial<ImageFilterValues>): ImagePreset => ({
  label,
  values: { ...NEUTRAL_IMAGE_STYLE, ...patch },
})

/** One-click looks. Each sets every adjustment, so picking one replaces the previous look. */
export const IMAGE_PRESETS: ImagePreset[] = [
  preset('Original', {}),
  preset('Vivid', { brightness: 5, contrast: 20, saturation: 35, vibrance: 25 }),
  preset('Dramatic', { contrast: 40, saturation: -20, sharpen: 35 }),
  preset('Warm', { look: 'brownie', brightness: 6 }),
  preset('Fade', { brightness: 12, contrast: -25, saturation: -30 }),
  preset('Mono', { grayscale: true, contrast: 15 }),
  preset('Noir', { look: 'blackwhite' }),
  preset('Vintage', { look: 'vintage' }),
  preset('Kodachrome', { look: 'kodachrome' }),
  preset('Technicolor', { look: 'technicolor' }),
  preset('Polaroid', { look: 'polaroid' }),
  preset('Pop art', { saturation: 60, contrast: 30, pixelate: 6 }),
]

/** Whether the image's adjustments are exactly those of the preset. */
export function matchesPreset(style: ImageStyleProps, p: ImagePreset) {
  return (Object.keys(p.values) as (keyof ImageFilterValues)[]).every((k) => style[k] === p.values[k])
}

/** 3×3 sharpen kernel; strength 0..1 */
function sharpenMatrix(strength: number) {
  const a = strength
  return [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]
}

/** The Fabric filter chain for a set of adjustments (look first, then tone, then effects). */
export function buildFilters(style: ImageFilterValues): Filter[] {
  const list: Filter[] = []
  if (style.look !== 'none') list.push(new LOOK_FILTERS[style.look]())
  if (style.brightness) list.push(new filters.Brightness({ brightness: style.brightness / 100 }))
  if (style.contrast) list.push(new filters.Contrast({ contrast: style.contrast / 100 }))
  if (style.saturation) list.push(new filters.Saturation({ saturation: style.saturation / 100 }))
  if (style.vibrance) list.push(new filters.Vibrance({ vibrance: style.vibrance / 100 }))
  if (style.hue) list.push(new filters.HueRotation({ rotation: style.hue / 180 }))
  if (style.grayscale) list.push(new filters.Grayscale())
  if (style.sepia) list.push(new filters.Sepia())
  if (style.invert) list.push(new filters.Invert())
  if (style.sharpen) list.push(new filters.Convolute({ matrix: sharpenMatrix(style.sharpen / 100) }))
  if (style.blur) list.push(new filters.Blur({ blur: style.blur / 100 }))
  if (style.noise) list.push(new filters.Noise({ noise: style.noise * 3 }))
  if (style.pixelate >= 2) list.push(new filters.Pixelate({ blocksize: style.pixelate }))
  return list
}

function findFilter<T>(img: FabricImage, ctor: abstract new (...args: never[]) => T): T | undefined {
  return img.filters.find((f) => f instanceof ctor) as T | undefined
}

/** Reads the adjustments back from an image's filter chain (also after undo / redo). */
export function readImageStyle(img: FabricImage): ImageStyleProps {
  const pct = (v: number | undefined) => Math.round((v ?? 0) * 100)
  const look = (Object.keys(LOOK_FILTERS) as Exclude<ImageLook, 'none'>[]).find((k) => findFilter(img, LOOK_FILTERS[k]))
  const sharpen = findFilter(img, filters.Convolute)
  return {
    kind: 'image',
    look: look ?? 'none',
    brightness: pct(findFilter(img, filters.Brightness)?.brightness),
    contrast: pct(findFilter(img, filters.Contrast)?.contrast),
    saturation: pct(findFilter(img, filters.Saturation)?.saturation),
    vibrance: pct(findFilter(img, filters.Vibrance)?.vibrance),
    hue: Math.round((findFilter(img, filters.HueRotation)?.rotation ?? 0) * 180),
    sharpen: sharpen ? Math.round(-sharpen.matrix[1] * 100) : 0,
    blur: pct(findFilter(img, filters.Blur)?.blur),
    noise: Math.round((findFilter(img, filters.Noise)?.noise ?? 0) / 3),
    pixelate: findFilter(img, filters.Pixelate)?.blocksize ?? 0,
    grayscale: !!findFilter(img, filters.Grayscale),
    sepia: !!findFilter(img, filters.Sepia),
    invert: !!findFilter(img, filters.Invert),
    shadow: !!img.shadow,
  }
}

export function applyImageFilters(img: FabricImage, style: ImageFilterValues) {
  img.filters = buildFilters(style)
  img.applyFilters()
}

// ── Preset thumbnails ──

const PREVIEW_SIDE = 96
const previewCache = new WeakMap<FabricImage, { key: string; urls: string[] }>()

/**
 * Small thumbnails of the image (its cropped part, unfiltered source) with each preset applied,
 * cached per image until its crop changes.
 */
export function presetPreviews(img: FabricImage): string[] {
  const key = [img.cropX, img.cropY, img.width, img.height, img.getSrc()?.length].join(',')
  const cached = previewCache.get(img)
  if (cached?.key === key) return cached.urls
  const source = img._originalElement ?? img.getElement()
  const k = Math.min(1, PREVIEW_SIDE / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * k))
  const h = Math.max(1, Math.round(img.height * k))
  const base = document.createElement('canvas')
  base.width = w
  base.height = h
  base.getContext('2d')!.drawImage(source, img.cropX, img.cropY, img.width, img.height, 0, 0, w, h)
  const backend = getFilterBackend()
  const urls = IMAGE_PRESETS.map((p) => {
    const list = buildFilters(p.values)
    if (list.length === 0) return base.toDataURL('image/png')
    const out = document.createElement('canvas')
    out.width = w
    out.height = h
    try {
      backend.applyFilters(list, base, w, h, out)
      return out.toDataURL('image/png')
    } catch {
      return ''
    }
  })
  previewCache.set(img, { key, urls })
  return urls
}
