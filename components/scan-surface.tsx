"use client"

import { useRef, useCallback } from "react"

/** Scan grid size in mm (4" x 4" matching specimen exactly). */
export const SCAN_GRID_MM = 101.6

export interface ScanPositionMm {
  xMm: number
  yMm: number
}

interface ScanSurfaceProps {
  onPositionChange?: (position: ScanPositionMm) => void
  onPointerEnter?: () => void
  onPointerLeave?: () => void
  className?: string
  "aria-label"?: string
}

/**
 * Hit area that turns pointer (mouse / Wacom pen) position into scan coordinates.
 *
 * Maps pixel position to mm over a 4" x 4" (101.6 mm) grid
 * with (0,0) at lower-left, matching the scan engine coordinate system.
 */
export function ScanSurface({
  onPositionChange,
  onPointerEnter,
  onPointerLeave,
  className = "",
  "aria-label": ariaLabel = "Scan area - move probe or pen to report position",
}: ScanSurfaceProps) {
  const elRef = useRef<HTMLDivElement>(null)

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const el = elRef.current
      if (!el || !onPositionChange) return

      const rect = el.getBoundingClientRect()
      const xPx = e.clientX - rect.left
      const yPx = e.clientY - rect.top

      const u = Math.max(0, Math.min(1, xPx / rect.width))
      const v = Math.max(0, Math.min(1, 1 - yPx / rect.height))

      const xMm = u * SCAN_GRID_MM
      const yMm = v * SCAN_GRID_MM

      onPositionChange({ xMm, yMm })
    },
    [onPositionChange],
  )

  return (
    <div
      ref={elRef}
      role="application"
      aria-label={ariaLabel}
      className={`touch-none select-none ${className}`}
      onPointerMove={handlePointerMove}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      style={{ touchAction: "none" }}
    />
  )
}
