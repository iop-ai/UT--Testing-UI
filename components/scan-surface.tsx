"use client"

import { useRef, useCallback, useMemo, useState, useEffect } from "react"

/** Scan grid size in mm (4" x 4" matching specimen exactly). */
export const SCAN_GRID_MM = 101.6

/** Border radius of the outer scan container in px. */
const BORDER_RADIUS = 24

/** Overhang strip width — half the border radius. */
const OVERHANG_PX = BORDER_RADIUS / 2

/** Grid divisions per side (4 in / 0.25 in = 16). */
const GRID_DIVISIONS = 16

export type PointerSource = "pen" | "mouse"

export interface ScanPositionMm {
  xMm: number
  yMm: number
  /** True when the pointer is in the overhang zone outside the corrosion map. */
  inOverhang?: boolean
  /** "pen" for Wacom stylus, "mouse" for trackpad/mouse. */
  source?: PointerSource
}

interface ScanSurfaceProps {
  onPositionChange?: (position: ScanPositionMm) => void
  onPointerEnter?: () => void
  onPointerLeave?: () => void
  /** Fires only when a pen (Wacom) leaves EMR detection range over the surface. */
  onPenLeave?: () => void
  /** Fires only when a pen (Wacom) enters EMR detection range over the surface. */
  onPenEnter?: () => void
  className?: string
  "aria-label"?: string
}

/**
 * Rounded scan surface with a 16x16 quarter-inch grid.
 * The inner square is the corrosion map; overhang strips between
 * the rounded border and the square edge are rendered in a
 * slightly different grey. Positions in the overhang zone are
 * flagged via `inOverhang` on the emitted position.
 */
export function ScanSurface({
  onPositionChange,
  onPointerEnter,
  onPointerLeave,
  onPenLeave,
  onPenEnter,
  className = "",
  "aria-label": ariaLabel = "Scan area - move probe or pen to report position",
}: ScanSurfaceProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const [squareSize, setSquareSize] = useState(0)

  // Compute the largest square that fits inside the container
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSquareSize(Math.min(width, height))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const grid = gridRef.current
      if (!grid || !onPositionChange) return

      const rect = grid.getBoundingClientRect()
      const xPx = e.clientX - rect.left
      const yPx = e.clientY - rect.top

      // Normalize relative to the inner grid (corrosion map)
      const u = xPx / rect.width
      const v = 1 - yPx / rect.height

      // Position outside [0,1] means pointer is in the overhang zone
      const inOverhang = u < 0 || u > 1 || v < 0 || v > 1

      // Clamp mm values to the grid bounds
      const xMm = Math.max(0, Math.min(SCAN_GRID_MM, u * SCAN_GRID_MM))
      const yMm = Math.max(0, Math.min(SCAN_GRID_MM, v * SCAN_GRID_MM))

      const source: PointerSource = e.pointerType === "pen" ? "pen" : "mouse"
      onPositionChange({ xMm, yMm, inOverhang, source })
    },
    [onPositionChange],
  )

  // SVG grid lines for 16x16 quarter-inch divisions
  const gridLines = useMemo(() => {
    const elements: React.ReactElement[] = []
    for (let i = 0; i <= GRID_DIVISIONS; i++) {
      const pct = `${(i / GRID_DIVISIONS) * 100}%`
      const isEdge = i === 0 || i === GRID_DIVISIONS
      const strokeW = isEdge ? 1.0 : 0.5
      const opacity = isEdge ? 0.5 : 1
      elements.push(
        <line key={`v${i}`} x1={pct} y1="0%" x2={pct} y2="100%"
          stroke="var(--scan-grid-line)" strokeWidth={strokeW} opacity={opacity} />,
        <line key={`h${i}`} x1="0%" y1={pct} x2="100%" y2={pct}
          stroke="var(--scan-grid-line)" strokeWidth={strokeW} opacity={opacity} />,
      )
    }
    return elements
  }, [])

  return (
    <div
      ref={containerRef}
      className={`w-full h-full flex items-center justify-center ${className}`}
    >
      {squareSize > 0 && (
        <div
          className="touch-none select-none"
          style={{
            width: squareSize,
            height: squareSize,
            borderRadius: BORDER_RADIUS,
            padding: OVERHANG_PX,
            backgroundColor: "var(--scan-overhang-bg)",
            boxShadow: "0 2px 8px rgba(0,0,0,.25)",
            touchAction: "none",
          }}
          onPointerMove={handlePointerMove}
          onPointerEnter={(e) => {
            onPointerEnter?.()
            if (e.pointerType === "pen") onPenEnter?.()
          }}
          onPointerLeave={(e) => {
            onPointerLeave?.()
            if (e.pointerType === "pen") onPenLeave?.()
          }}
          role="application"
          aria-label={ariaLabel}
        >
          {/* Inner square — the actual corrosion map grid */}
          <div
            ref={gridRef}
            className="w-full h-full relative"
            style={{ backgroundColor: "var(--scan-grid-bg)" }}
          >
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {gridLines}
            </svg>
          </div>
        </div>
      )}
    </div>
  )
}
