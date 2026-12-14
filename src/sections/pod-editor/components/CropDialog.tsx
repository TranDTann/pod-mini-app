'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IcCrop, IcReset } from '@/components/icons'
import { Tooltip } from './ui'
import type { CropRect } from '../types'

export interface CropTarget {
  /** Unfiltered image source */
  src: string
  /** Source size in px — the space crop values are in */
  width: number
  height: number
  crop: CropRect
  /** Shown mirrored like on the canvas */
  flipX: boolean
  flipY: boolean
}

type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

const MIN_CROP = 16
const VIEW_MAX_W = 640
const VIEW_MAX_H = 440

/** Fixed dialog size: switching ratio (or the px readout changing) never resizes / re-centers it */
const DIALOG_W = 720
/** Frame glide when a ratio is picked (not while dragging) */
const FRAME_MOTION = 'left 180ms ease-out, top 180ms ease-out, width 180ms ease-out, height 180ms ease-out'

type RatioValue = number | 'original' | null

const RATIOS: { label: string; value: RatioValue; hint: string }[] = [
  { label: 'Freeform', value: null, hint: 'Any shape — drag the edges freely' },
  { label: 'Original', value: 'original', hint: '' },
  { label: 'Square', value: 1, hint: '1:1' },
  { label: '4:5', value: 4 / 5, hint: 'Portrait' },
  { label: '3:4', value: 3 / 4, hint: 'Portrait' },
  { label: '4:3', value: 4 / 3, hint: 'Landscape' },
  { label: '16:9', value: 16 / 9, hint: 'Widescreen' },
]

/** "8:5" style label for a w × h image */
function ratioLabel(w: number, h: number) {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const g = gcd(Math.round(w), Math.round(h)) || 1
  const a = Math.round(w) / g
  const b = Math.round(h) / g
  return a <= 32 && b <= 32 ? `${a}:${b}` : `${(w / h).toFixed(2)}:1`
}

/** Small outline of the ratio's shape; dashed corners for freeform */
function RatioGlyph({ ratio }: { ratio: number | null }) {
  if (ratio === null) {
    return (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
        <path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3" />
      </svg>
    )
  }
  const w = ratio >= 1 ? 12 : 12 * ratio
  const h = ratio >= 1 ? 12 / ratio : 12
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <rect x={8 - w / 2} y={8 - h / 2} width={w} height={h} rx="1.2" />
    </svg>
  )
}

const HANDLES: { id: Handle; className: string }[] = [
  { id: 'nw', className: '-left-1.5 -top-1.5 cursor-nwse-resize' },
  { id: 'ne', className: '-right-1.5 -top-1.5 cursor-nesw-resize' },
  { id: 'sw', className: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
  { id: 'se', className: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
  { id: 'n', className: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize' },
  { id: 's', className: 'left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize' },
  { id: 'w', className: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
  { id: 'e', className: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
]

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

/** Largest box of `ratio` that fits the image, centered on `around`'s center. */
function boxForRatio(around: CropRect, ratio: number, W: number, H: number): CropRect {
  const w = Math.min(W, H * ratio)
  const h = w / ratio
  const cx = around.x + around.w / 2
  const cy = around.y + around.h / 2
  return { x: clamp(cx - w / 2, 0, W - w), y: clamp(cy - h / 2, 0, H - h), w, h }
}

/** Crop after dragging `handle` by (dx, dy) source px from `start`. */
function dragCrop(start: CropRect, handle: Handle, dx: number, dy: number, ratio: number | null, W: number, H: number): CropRect {
  if (handle === 'move') {
    return { ...start, x: clamp(start.x + dx, 0, W - start.w), y: clamp(start.y + dy, 0, H - start.h) }
  }
  let left = start.x
  let top = start.y
  let right = start.x + start.w
  let bottom = start.y + start.h
  if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_CROP)
  if (handle.includes('e')) right = clamp(right + dx, left + MIN_CROP, W)
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_CROP)
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_CROP, H)
  if (!ratio) return { x: left, y: top, w: right - left, h: bottom - top }

  // Locked ratio: the dragged edge(s) set the size, the opposite edge (or the middle) stays put
  const horizontal = handle.includes('e') || handle.includes('w')
  const vertical = handle.includes('n') || handle.includes('s')
  let w = right - left
  let h = bottom - top
  if (horizontal && vertical) {
    if (w / ratio > h) h = w / ratio
    else w = h * ratio
  } else if (horizontal) h = w / ratio
  else w = h * ratio

  const ax = handle.includes('w') ? start.x + start.w : handle.includes('e') ? start.x : start.x + start.w / 2
  const ay = handle.includes('n') ? start.y + start.h : handle.includes('s') ? start.y : start.y + start.h / 2
  const maxW = handle.includes('w') ? ax : handle.includes('e') ? W - ax : 2 * Math.min(ax, W - ax)
  const maxH = handle.includes('n') ? ay : handle.includes('s') ? H - ay : 2 * Math.min(ay, H - ay)
  const k = Math.min(1, maxW / w, maxH / h)
  w *= k
  h *= k
  const x = handle.includes('w') ? ax - w : handle.includes('e') ? ax : ax - w / 2
  const y = handle.includes('n') ? ay - h : handle.includes('s') ? ay : ay - h / 2
  return { x, y, w, h }
}

/**
 * Crop an image: drag the frame or its handles over the full picture, optionally locked
 * to an aspect ratio. Crop values are in the image's source pixels.
 */
export default function CropDialog({
  target,
  onApply,
  onClose,
}: {
  target: CropTarget
  onApply: (crop: CropRect) => void
  onClose: () => void
}) {
  const { width: W, height: H, flipX, flipY } = target
  const [crop, setCrop] = useState<CropRect>(target.crop)
  const [ratioIndex, setRatioIndex] = useState(0)
  const drag = useRef<{ handle: Handle; x: number; y: number; start: CropRect } | null>(null)
  const [dragging, setDragging] = useState(false)
  const applyRef = useRef<HTMLButtonElement>(null)

  const scale = Math.min(VIEW_MAX_W / W, VIEW_MAX_H / H, 1)
  const viewW = W * scale
  const viewH = H * scale
  const ratioValue = RATIOS[ratioIndex].value
  const ratio = ratioValue === 'original' ? W / H : ratioValue

  const apply = () => {
    const rounded = { x: Math.round(crop.x), y: Math.round(crop.y), w: Math.round(crop.w), h: Math.round(crop.h) }
    onClose()
    onApply(rounded)
  }
  const applyLatest = useRef(apply)
  useLayoutEffect(() => {
    applyLatest.current = apply
  })

  // Capture phase: editor shortcuts must not fire behind the dialog
  useEffect(() => {
    applyRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Enter') {
        e.preventDefault()
        applyLatest.current()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const selectRatio = (index: number) => {
    setRatioIndex(index)
    const v = RATIOS[index].value
    if (v !== null) setCrop((c) => boxForRatio(c, v === 'original' ? W / H : v, W, H))
  }

  /** Pointer down on the frame or a handle (which one: its data-handle) */
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const handle = (e.currentTarget.dataset.handle ?? 'move') as Handle
    drag.current = { handle, x: e.clientX, y: e.clientY, start: crop }
    setDragging(true)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    // The picture is shown mirrored like on the canvas: screen deltas map back flipped
    const dx = ((e.clientX - d.x) / scale) * (flipX ? -1 : 1)
    const dy = ((e.clientY - d.y) / scale) * (flipY ? -1 : 1)
    setCrop(dragCrop(d.start, d.handle, dx, dy, ratio, W, H))
  }
  const onPointerUp = () => {
    drag.current = null
    setDragging(false)
  }

  const frameStyle = {
    left: crop.x * scale,
    top: crop.y * scale,
    width: crop.w * scale,
    height: crop.h * scale,
    transition: dragging ? 'none' : FRAME_MOTION,
  }
  const isFull = crop.x <= 0.5 && crop.y <= 0.5 && Math.abs(crop.w - W) < 1 && Math.abs(crop.h - H) < 1

  return createPortal(
    <div
      className="fixed inset-0 z-[900] flex items-center justify-center bg-ink/25 p-4 backdrop-blur-[2px] animate-[fade-in_150ms_ease-out]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-title"
        className="flex max-w-full flex-col rounded-3xl border border-line bg-surface p-5 shadow-float animate-[dialog-in_180ms_cubic-bezier(0.2,0.9,0.3,1.2)]"
        style={{ width: DIALOG_W }}
      >
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <IcCrop className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="crop-title" className="text-[15px] font-semibold text-ink">
              Crop image
            </h2>
            <p className="text-[12px] text-ink-muted">Drag the frame or its handles · Enter to apply</p>
          </div>
          <span className="min-w-[112px] rounded-full bg-surface-2 px-2.5 py-1 text-center text-[11.5px] font-semibold tabular-nums text-ink-muted">
            {Math.round(crop.w)} × {Math.round(crop.h)} px
          </span>
        </div>

        {/* Picture + crop frame (mirrored together, so the frame stays in source space) */}
        <div
          className="flex items-center justify-center rounded-2xl bg-[repeating-conic-gradient(#eef0ee_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] p-3"
          // Same box for portrait and landscape pictures
          style={{ height: VIEW_MAX_H + 24 }}
        >
          <div
            className="relative touch-none select-none"
            style={{ width: viewW, height: viewH, transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={target.src} alt="" draggable={false} className="pointer-events-none block h-full w-full" />
            {/* Dimmed outside of the crop — clipped to the picture */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute shadow-[0_0_0_9999px_rgba(20,28,24,0.55)]" style={frameStyle} />
            </div>
            {/* Frame + handles — not clipped, so handles on the picture's edge stay grabbable */}
            <div
              className="absolute cursor-move outline outline-2 outline-white"
              style={frameStyle}
              data-handle="move"
              onPointerDown={onPointerDown}
            >
              {/* Rule of thirds */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="border-[0.5px] border-white/40" />
                ))}
              </div>
              {HANDLES.map((h) => (
                <span
                  key={h.id}
                  data-handle={h.id}
                  onPointerDown={onPointerDown}
                  className={`absolute h-3 w-3 rounded-[3px] border border-accent bg-white shadow-soft ${h.className}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1.5" role="radiogroup" aria-label="Aspect ratio">
          {RATIOS.map((r, i) => {
            const value = r.value === 'original' ? W / H : r.value
            const hint = r.value === 'original' ? `Keep the image's own proportions (${ratioLabel(W, H)})` : r.hint
            return (
              <div key={r.label} className="flex items-center gap-1.5">
                {/* Freeform | Original | fixed ratios */}
                {i === 2 && <span className="mx-0.5 h-5 w-px bg-line-strong" />}
                <Tooltip label={hint} side="top">
                  <button
                    onClick={() => selectRatio(i)}
                    role="radio"
                    aria-checked={ratioIndex === i}
                    className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors ${
                      ratioIndex === i
                        ? 'border-accent bg-accent text-white'
                        : 'border-line bg-surface text-ink-muted hover:border-accent-line hover:bg-accent-soft hover:text-accent'
                    }`}
                  >
                    <RatioGlyph ratio={value} />
                    {r.label}
                  </button>
                </Tooltip>
              </div>
            )
          })}
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
          <button
            onClick={() => {
              setRatioIndex(0)
              setCrop({ x: 0, y: 0, w: W, h: H })
            }}
            disabled={isFull}
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-ink-muted transition-colors enabled:hover:bg-surface-2 enabled:hover:text-ink disabled:opacity-40"
          >
            <IcReset className="h-4 w-4" />
            Show whole image
          </button>
          <div className="ml-auto" />
          <button
            onClick={onClose}
            className="rounded-xl border border-line bg-surface px-4 py-2 text-[13px] font-semibold text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            Cancel
          </button>
          <button
            ref={applyRef}
            onClick={apply}
            className="rounded-xl bg-accent px-4 py-2 text-[13px] font-semibold text-white shadow-accent outline-none transition-all hover:-translate-y-px hover:bg-accent-hover focus-visible:ring-[3px] focus-visible:ring-accent-soft active:scale-95"
          >
            Apply crop
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
