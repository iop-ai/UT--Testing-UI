"use client"

import { useRef, useEffect, useMemo, useState, useCallback } from "react"
import type { WaveformPoint, SignalConfig, GateConfig } from "@/lib/ut-signal"

// ── Neumorphic color scheme matching ascan-display ───────────────────────────

const NEU_COLORS = {
  background: "#0d1117",
  plotBackground: "#0a0e14",
  graticule: "rgba(0, 180, 160, 0.18)",
  graticuleMajor: "rgba(0, 180, 160, 0.28)",
  text: "rgba(160, 220, 200, 0.9)",
  textDim: "rgba(120, 170, 155, 0.7)",
  gateA: "#f0a030",
  gateB: "#4488cc",
  cursor: "rgba(255, 100, 100, 0.9)",
  surfaceLine: "rgba(100, 220, 180, 0.75)",
  backwallLine: "rgba(60, 200, 220, 0.75)",
  thicknessLine: "rgba(255, 160, 60, 0.9)",
  frozen: "#e04050",
  statusBadgeBg: "rgba(0, 180, 216, 0.08)",
  statusBadgeBorder: "rgba(0, 180, 216, 0.15)",
  statusBadgeText: "#8ab4c0",
} as const

// ── Types ─────────────────────────────────────────────────────────────────────

export type ColorPalette = "grayscale" | "hot" | "rainbow"

interface CursorReadout {
  depth: number
  amplitude: number
  scanIndex: number
  pixelX: number
  pixelY: number
}

interface BScanDisplayProps {
  waveform: WaveformPoint[]
  signal: SignalConfig
  effectiveVelocity: number
  units: "mm" | "in"
  gateA?: GateConfig
  gateB?: GateConfig
  frozen: boolean
  scanPosition: { x: number; y: number }
  colorPalette?: ColorPalette
  thickness?: number
}

// ── History buffer size ──────────────────────────────────────────────────────

const HISTORY_SIZE = 512

// ── Color palette lookup tables ──────────────────────────────────────────────

function buildColorLUT(palette: ColorPalette): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4)

  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let r = 0, g = 0, b = 0

    switch (palette) {
      case "grayscale":
        r = g = b = i
        break

      case "hot":
        // Black -> Red -> Yellow -> White
        if (t < 0.33) {
          r = Math.round((t / 0.33) * 255)
          g = 0
          b = 0
        } else if (t < 0.66) {
          r = 255
          g = Math.round(((t - 0.33) / 0.33) * 255)
          b = 0
        } else {
          r = 255
          g = 255
          b = Math.round(((t - 0.66) / 0.34) * 255)
        }
        break

      case "rainbow":
        // Full spectrum: black base fading in, then HSV rainbow
        {
          const h = t * 300
          const s = 1
          const v = Math.min(1, t * 3)
          const c = v * s
          const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
          const m = v - c

          let rr = 0, gg = 0, bb = 0
          if (h < 60)       { rr = c; gg = x; bb = 0 }
          else if (h < 120) { rr = x; gg = c; bb = 0 }
          else if (h < 180) { rr = 0; gg = c; bb = x }
          else if (h < 240) { rr = 0; gg = x; bb = c }
          else if (h < 300) { rr = x; gg = 0; bb = c }
          else              { rr = c; gg = 0; bb = x }

          r = Math.round((rr + m) * 255)
          g = Math.round((gg + m) * 255)
          b = Math.round((bb + m) * 255)
        }
        break
    }

    lut[i * 4 + 0] = r
    lut[i * 4 + 1] = g
    lut[i * 4 + 2] = b
    lut[i * 4 + 3] = 255
  }

  return lut
}

const COLOR_LUTS: Record<ColorPalette, Uint8ClampedArray> = {
  grayscale: buildColorLUT("grayscale"),
  hot: buildColorLUT("hot"),
  rainbow: buildColorLUT("rainbow"),
}

// ── Stored A-scan column ─────────────────────────────────────────────────────

interface AScanColumn {
  amplitudes: Uint8Array
  thickness: number
  position: { x: number; y: number }
  timestamp: number
  surfaceTime: number
  backwallTime: number
}

// ── Helper: detect peak time in a waveform region ─────────────────────────────

function findPeakInRange(
  waveform: WaveformPoint[],
  startUs: number,
  endUs: number,
): { time: number; amplitude: number } {
  let maxAmp = 0
  let maxTime = startUs
  for (const p of waveform) {
    if (p.time < startUs || p.time > endUs) continue
    const absAmp = Math.abs(p.amplitude)
    if (absAmp > maxAmp) {
      maxAmp = absAmp
      maxTime = p.time
    }
  }
  return { time: maxTime, amplitude: maxAmp }
}

// ── Component ─────────────────────────────────────────────────────────────────

export function BScanDisplay({
  waveform,
  signal,
  effectiveVelocity,
  units,
  gateA,
  gateB,
  frozen,
  scanPosition,
  colorPalette = "grayscale",
  thickness = 0,
}: BScanDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 400 })
  const [cursor, setCursor] = useState<CursorReadout | null>(null)
  const [scrollFrozenLocal, setScrollFrozenLocal] = useState(false)
  const [scrollOffset, setScrollOffset] = useState(0)
  const historyRef = useRef<AScanColumn[]>([])
  const lastPositionRef = useRef<{ x: number; y: number }>({ x: -Infinity, y: -Infinity })

  // When parent frozen prop changes, synchronize local scroll state
  const scrollFrozen = frozen || scrollFrozenLocal

  // Layout constants
  const padding = useMemo(() => ({
    top: 28,
    right: 52,
    bottom: 48,
    left: 64,
  }), [])

  // ── Depth range ────────────────────────────────────────────────────────────
  const depthRange = useMemo(() => {
    const maxTime = (signal.range * 2000) / effectiveVelocity + signal.delay
    const maxDepth = (effectiveVelocity * (maxTime - signal.delay)) / 2000
    return {
      startDepth: 0,
      endDepth: maxDepth,
      totalDepth: maxDepth,
      startTime: signal.delay,
      endTime: maxTime,
    }
  }, [signal.range, signal.delay, effectiveVelocity])

  // Color LUT
  const colorLUT = COLOR_LUTS[colorPalette]

  // ── Responsive canvas ──────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect
        if (width > 0 && height > 0) {
          setDimensions({ width: Math.floor(width), height: Math.floor(height) })
        }
      }
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // ── Resample current waveform into a column ────────────────────────────────
  const resampleToColumn = useCallback(
    (plotHeight: number): AScanColumn | null => {
      if (waveform.length === 0 || plotHeight <= 0) return null

      const amplitudes = new Uint8Array(plotHeight)
      const { startTime, endTime } = depthRange
      const timeSpan = endTime - startTime
      if (timeSpan <= 0) return null

      for (let y = 0; y < plotHeight; y++) {
        const t = startTime + (y / plotHeight) * timeSpan

        // Binary search for nearest sample
        let lo = 0
        let hi = waveform.length - 1
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (waveform[mid].time < t) lo = mid + 1
          else hi = mid
        }

        let amp = 0
        if (lo < waveform.length) {
          amp = Math.abs(waveform[lo].amplitude)
          if (lo > 0) {
            const dt1 = Math.abs(waveform[lo].time - t)
            const dt0 = Math.abs(waveform[lo - 1].time - t)
            if (dt0 < dt1) {
              amp = Math.abs(waveform[lo - 1].amplitude)
            }
          }
        }

        amplitudes[y] = Math.min(255, Math.round(amp * 255))
      }

      // Detect surface echo (first significant peak in initial ~3 us)
      const surfacePeak = findPeakInRange(waveform, signal.delay, signal.delay + 3)

      // Detect backwall echo
      const expectedBackwallTime = thickness > 0
        ? signal.delay + (thickness * 2000) / effectiveVelocity
        : signal.delay + (depthRange.totalDepth * 2000) / effectiveVelocity
      const searchWindow = 2
      const backwallPeak = findPeakInRange(
        waveform,
        Math.max(signal.delay + 1, expectedBackwallTime - searchWindow),
        expectedBackwallTime + searchWindow,
      )

      return {
        amplitudes,
        thickness,
        position: { ...scanPosition },
        timestamp: Date.now(),
        surfaceTime: surfacePeak.time,
        backwallTime: backwallPeak.amplitude > 0.05 ? backwallPeak.time : expectedBackwallTime,
      }
    },
    [waveform, depthRange, signal.delay, thickness, effectiveVelocity, scanPosition],
  )

  // ── Append new column to history ───────────────────────────────────────────
  useEffect(() => {
    if (frozen) return

    const pos = scanPosition
    const lastPos = lastPositionRef.current
    const moved = Math.abs(pos.x - lastPos.x) > 0.001 || Math.abs(pos.y - lastPos.y) > 0.001
    if (!moved && historyRef.current.length > 0) return
    lastPositionRef.current = { ...pos }

    const plotHeight = dimensions.height - padding.top - padding.bottom
    if (plotHeight <= 0) return

    const column = resampleToColumn(plotHeight)
    if (!column) return

    historyRef.current.push(column)
    if (historyRef.current.length > HISTORY_SIZE) {
      historyRef.current = historyRef.current.slice(-HISTORY_SIZE)
    }
  }, [waveform, frozen, scanPosition, dimensions, padding, resampleToColumn])

  // ── Depth <-> pixel converters ─────────────────────────────────────────────
  const depthToY = useCallback(
    (depthMm: number): number => {
      const plotHeight = dimensions.height - padding.top - padding.bottom
      const fraction = (depthMm - depthRange.startDepth) / (depthRange.endDepth - depthRange.startDepth)
      return padding.top + fraction * plotHeight
    },
    [dimensions, padding, depthRange],
  )

  const timeToY = useCallback(
    (timeUs: number): number => {
      const depthMm = (effectiveVelocity * (timeUs - signal.delay)) / 2000
      return depthToY(depthMm)
    },
    [effectiveVelocity, signal.delay, depthToY],
  )

  const yToDepth = useCallback(
    (y: number): number => {
      const plotHeight = dimensions.height - padding.top - padding.bottom
      const fraction = (y - padding.top) / plotHeight
      return depthRange.startDepth + fraction * (depthRange.endDepth - depthRange.startDepth)
    },
    [dimensions, padding, depthRange],
  )

  // ── Cursor click handler ──────────────────────────────────────────────────
  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const pixelX = (e.clientX - rect.left) * scaleX
      const pixelY = (e.clientY - rect.top) * scaleY

      const plotWidth = dimensions.width - padding.left - padding.right
      const plotHeight = dimensions.height - padding.top - padding.bottom

      if (
        pixelX < padding.left ||
        pixelX > padding.left + plotWidth ||
        pixelY < padding.top ||
        pixelY > padding.top + plotHeight
      ) {
        setCursor(null)
        return
      }

      const history = historyRef.current
      const visibleCount = Math.min(history.length, plotWidth)
      const startIdx = scrollFrozen
        ? Math.max(0, history.length - visibleCount - scrollOffset)
        : Math.max(0, history.length - visibleCount)

      const relX = pixelX - padding.left
      const colIdx = startIdx + Math.floor((relX / plotWidth) * visibleCount)
      const clampedIdx = Math.max(0, Math.min(history.length - 1, colIdx))

      const depthMm = yToDepth(pixelY)
      const displayDepth = units === "in" ? depthMm / 25.4 : depthMm

      let amplitude = 0
      if (clampedIdx < history.length) {
        const col = history[clampedIdx]
        const rowIdx = Math.floor(((pixelY - padding.top) / plotHeight) * col.amplitudes.length)
        if (rowIdx >= 0 && rowIdx < col.amplitudes.length) {
          amplitude = col.amplitudes[rowIdx] / 255
        }
      }

      setCursor({
        depth: displayDepth,
        amplitude,
        scanIndex: clampedIdx,
        pixelX,
        pixelY,
      })
    },
    [dimensions, padding, scrollFrozen, scrollOffset, yToDepth, units],
  )

  // ── Mouse wheel: scroll through history when frozen ────────────────────────
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      if (!scrollFrozen) return
      e.preventDefault()

      const plotWidth = dimensions.width - padding.left - padding.right
      const history = historyRef.current
      const maxOffset = Math.max(0, history.length - plotWidth)

      setScrollOffset((prev) => {
        const delta = e.deltaY > 0 ? 10 : -10
        return Math.max(0, Math.min(maxOffset, prev + delta))
      })
    },
    [scrollFrozen, dimensions, padding],
  )

  // ── Main render effect ─────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { width, height } = dimensions
    canvas.width = width
    canvas.height = height

    const plotWidth = width - padding.left - padding.right
    const plotHeight = height - padding.top - padding.bottom

    if (plotWidth <= 0 || plotHeight <= 0) return

    // ── Background ──────────────────────────────────────────────────────
    ctx.fillStyle = NEU_COLORS.background
    ctx.fillRect(0, 0, width, height)

    // Plot background
    ctx.fillStyle = NEU_COLORS.plotBackground
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // Inner vignette (CRT-like recess)
    const vignetteGrad = ctx.createRadialGradient(
      padding.left + plotWidth / 2,
      padding.top + plotHeight / 2,
      Math.min(plotWidth, plotHeight) * 0.25,
      padding.left + plotWidth / 2,
      padding.top + plotHeight / 2,
      Math.max(plotWidth, plotHeight) * 0.7,
    )
    vignetteGrad.addColorStop(0, "rgba(0, 0, 0, 0)")
    vignetteGrad.addColorStop(0.7, "rgba(0, 0, 0, 0.05)")
    vignetteGrad.addColorStop(1, "rgba(0, 0, 0, 0.2)")
    ctx.fillStyle = vignetteGrad
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Render B-scan image data (waterfall) ────────────────────────────
    const history = historyRef.current
    if (history.length > 0) {
      const visibleCount = Math.min(history.length, plotWidth)
      const startIdx = scrollFrozen
        ? Math.max(0, history.length - visibleCount - scrollOffset)
        : Math.max(0, history.length - visibleCount)
      const endIdx = Math.min(history.length, startIdx + visibleCount)
      const actualVisible = endIdx - startIdx

      if (actualVisible > 0) {
        const imageData = ctx.createImageData(plotWidth, plotHeight)
        const pixels = imageData.data

        // Compute column width: columns fill from the right side
        // If we have fewer columns than pixels, each column gets multiple pixels
        const colPixelWidth = actualVisible < plotWidth ? plotWidth / actualVisible : 1

        for (let px = 0; px < plotWidth; px++) {
          let colIdx: number
          if (actualVisible < plotWidth) {
            // Fewer columns than pixels -- align columns to right
            const offsetPx = plotWidth - actualVisible * colPixelWidth
            if (px < offsetPx) continue // empty space on left
            colIdx = startIdx + Math.floor((px - offsetPx) / colPixelWidth)
          } else {
            colIdx = startIdx + Math.floor((px / plotWidth) * actualVisible)
          }
          const clamped = Math.min(endIdx - 1, Math.max(startIdx, colIdx))
          const column = history[clamped]
          if (!column || column.amplitudes.length === 0) continue

          for (let py = 0; py < plotHeight; py++) {
            const rowIdx = Math.floor((py / plotHeight) * column.amplitudes.length)
            const ampByte = column.amplitudes[Math.min(rowIdx, column.amplitudes.length - 1)]

            const lutOffset = ampByte * 4
            const pixelOffset = (py * plotWidth + px) * 4
            pixels[pixelOffset + 0] = colorLUT[lutOffset + 0]
            pixels[pixelOffset + 1] = colorLUT[lutOffset + 1]
            pixels[pixelOffset + 2] = colorLUT[lutOffset + 2]
            pixels[pixelOffset + 3] = 255
          }
        }

        ctx.putImageData(imageData, padding.left, padding.top)
      }
    }

    // ── Depth grid overlay ──────────────────────────────────────────────
    const depthSpan = depthRange.endDepth - depthRange.startDepth
    let gridInterval = 1
    if (depthSpan > 200) gridInterval = 50
    else if (depthSpan > 100) gridInterval = 20
    else if (depthSpan > 50) gridInterval = 10
    else if (depthSpan > 20) gridInterval = 5
    else if (depthSpan > 10) gridInterval = 2

    const gridStartDepth = Math.ceil(depthRange.startDepth / gridInterval) * gridInterval

    // Minor grid lines
    ctx.strokeStyle = NEU_COLORS.graticule
    ctx.lineWidth = 0.5
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.font = "9px monospace"
    ctx.textAlign = "right"

    for (let d = gridStartDepth; d <= depthRange.endDepth; d += gridInterval) {
      const y = depthToY(d)
      if (y < padding.top || y > padding.top + plotHeight) continue

      ctx.beginPath()
      ctx.moveTo(padding.left, y)
      ctx.lineTo(padding.left + plotWidth, y)
      ctx.stroke()

      const displayVal = units === "in" ? d / 25.4 : d
      const labelText = units === "in" ? displayVal.toFixed(3) : displayVal.toFixed(1)
      ctx.fillText(labelText, padding.left - 4, y + 3)
    }

    // Major grid lines at 5x intervals
    const majorInterval = gridInterval * 5
    const majorStart = Math.ceil(depthRange.startDepth / majorInterval) * majorInterval
    ctx.strokeStyle = NEU_COLORS.graticuleMajor
    ctx.lineWidth = 1

    for (let d = majorStart; d <= depthRange.endDepth; d += majorInterval) {
      const y = depthToY(d)
      if (y < padding.top || y > padding.top + plotHeight) continue
      ctx.beginPath()
      ctx.moveTo(padding.left, y)
      ctx.lineTo(padding.left + plotWidth, y)
      ctx.stroke()
    }

    // ── Gate overlays (horizontal colored lines) ────────────────────────
    const drawGateOverlay = (gate: GateConfig, color: string, label: string) => {
      if (!gate.enabled) return

      const gateStartDepth = (effectiveVelocity * (gate.start - signal.delay)) / 2000
      const gateEndDepth = (effectiveVelocity * (gate.start + gate.width - signal.delay)) / 2000
      const y1 = depthToY(gateStartDepth)
      const y2 = depthToY(gateEndDepth)

      const clampY1 = Math.max(padding.top, Math.min(padding.top + plotHeight, y1))
      const clampY2 = Math.max(padding.top, Math.min(padding.top + plotHeight, y2))

      // Tinted region fill
      const fillAlpha = 0.08
      ctx.fillStyle = color === NEU_COLORS.gateA
        ? `rgba(240, 160, 48, ${fillAlpha})`
        : `rgba(68, 136, 204, ${fillAlpha})`
      ctx.fillRect(padding.left, clampY1, plotWidth, clampY2 - clampY1)

      // Start line
      ctx.strokeStyle = color
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 3])
      ctx.beginPath()
      ctx.moveTo(padding.left, clampY1)
      ctx.lineTo(padding.left + plotWidth, clampY1)
      ctx.stroke()

      // End line
      ctx.beginPath()
      ctx.moveTo(padding.left, clampY2)
      ctx.lineTo(padding.left + plotWidth, clampY2)
      ctx.stroke()
      ctx.setLineDash([])

      // Gate label badge (neumorphic)
      ctx.font = "bold 10px monospace"
      const labelWidth = ctx.measureText(label).width + 10
      const badgeX = padding.left + plotWidth - labelWidth - 4
      const badgeY = clampY1 + 3
      const badgeH = 16
      const badgeR = 3

      ctx.fillStyle = "rgba(13, 17, 23, 0.85)"
      ctx.beginPath()
      ctx.roundRect(badgeX, badgeY, labelWidth, badgeH, badgeR)
      ctx.fill()

      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(badgeX, badgeY, labelWidth, badgeH, badgeR)
      ctx.stroke()

      ctx.fillStyle = color
      ctx.textAlign = "left"
      ctx.fillText(label, badgeX + 5, badgeY + 12)
    }

    if (gateA) drawGateOverlay(gateA, NEU_COLORS.gateA, "Gate A")
    if (gateB) drawGateOverlay(gateB, NEU_COLORS.gateB, "Gate B")

    // ── Tracking lines (surface, backwall, thickness) ───────────────────
    if (history.length > 1) {
      const visibleCount = Math.min(history.length, plotWidth)
      const startIdx = scrollFrozen
        ? Math.max(0, history.length - visibleCount - scrollOffset)
        : Math.max(0, history.length - visibleCount)
      const endIdx = Math.min(history.length, startIdx + visibleCount)
      const actualVisible = endIdx - startIdx

      if (actualVisible > 1) {
        const colPixelWidth = actualVisible < plotWidth ? plotWidth / actualVisible : 1
        const offsetPx = actualVisible < plotWidth ? plotWidth - actualVisible * colPixelWidth : 0

        // Helper to map pixel column to history column index
        const pxToColIdx = (px: number): number => {
          if (actualVisible < plotWidth) {
            if (px < offsetPx) return -1
            return startIdx + Math.floor((px - offsetPx) / colPixelWidth)
          }
          return startIdx + Math.floor((px / plotWidth) * actualVisible)
        }

        // Surface echo tracking line
        ctx.strokeStyle = NEU_COLORS.surfaceLine
        ctx.lineWidth = 1.5
        ctx.beginPath()
        let surfaceStarted = false
        for (let px = 0; px < plotWidth; px++) {
          const colIdx = pxToColIdx(px)
          if (colIdx < 0) continue
          const clamped = Math.min(endIdx - 1, Math.max(startIdx, colIdx))
          const col = history[clamped]
          if (!col) continue
          const y = timeToY(col.surfaceTime)
          if (y < padding.top || y > padding.top + plotHeight) continue
          if (!surfaceStarted) {
            ctx.moveTo(padding.left + px, y)
            surfaceStarted = true
          } else {
            ctx.lineTo(padding.left + px, y)
          }
        }
        ctx.stroke()

        // Backwall echo tracking line
        ctx.strokeStyle = NEU_COLORS.backwallLine
        ctx.lineWidth = 1.5
        ctx.beginPath()
        let bwStarted = false
        for (let px = 0; px < plotWidth; px++) {
          const colIdx = pxToColIdx(px)
          if (colIdx < 0) continue
          const clamped = Math.min(endIdx - 1, Math.max(startIdx, colIdx))
          const col = history[clamped]
          if (!col) continue
          const y = timeToY(col.backwallTime)
          if (y < padding.top || y > padding.top + plotHeight) continue
          if (!bwStarted) {
            ctx.moveTo(padding.left + px, y)
            bwStarted = true
          } else {
            ctx.lineTo(padding.left + px, y)
          }
        }
        ctx.stroke()

        // Thickness trace (orange overlay)
        ctx.strokeStyle = NEU_COLORS.thicknessLine
        ctx.lineWidth = 2
        ctx.beginPath()
        let thkStarted = false
        for (let px = 0; px < plotWidth; px++) {
          const colIdx = pxToColIdx(px)
          if (colIdx < 0) continue
          const clamped = Math.min(endIdx - 1, Math.max(startIdx, colIdx))
          const col = history[clamped]
          if (!col || col.thickness <= 0) continue
          const y = depthToY(col.thickness)
          if (y < padding.top || y > padding.top + plotHeight) continue
          if (!thkStarted) {
            ctx.moveTo(padding.left + px, y)
            thkStarted = true
          } else {
            ctx.lineTo(padding.left + px, y)
          }
        }
        ctx.stroke()
      }
    }

    // ── Cursor crosshair ────────────────────────────────────────────────
    if (cursor) {
      const { pixelX: cx, pixelY: cy } = cursor

      // Vertical line
      ctx.strokeStyle = NEU_COLORS.cursor
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(cx, padding.top)
      ctx.lineTo(cx, padding.top + plotHeight)
      ctx.stroke()

      // Horizontal line
      ctx.beginPath()
      ctx.moveTo(padding.left, cy)
      ctx.lineTo(padding.left + plotWidth, cy)
      ctx.stroke()
      ctx.setLineDash([])

      // Crosshair ring
      ctx.strokeStyle = NEU_COLORS.cursor
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, 6, 0, Math.PI * 2)
      ctx.stroke()

      // Readout box
      const unitsLabel = units === "in" ? "in" : "mm"
      const depthText = `D: ${cursor.depth.toFixed(units === "in" ? 3 : 1)} ${unitsLabel}`
      const ampText = `A: ${(cursor.amplitude * 100).toFixed(1)}% FSH`
      const scanText = `Scan: ${cursor.scanIndex}`

      const boxWidth = 160
      const boxHeight = 46
      const boxX = cx + 12 > padding.left + plotWidth - boxWidth ? cx - boxWidth - 12 : cx + 12
      const boxY = cy - boxHeight - 4 < padding.top ? cy + 12 : cy - boxHeight - 4

      // Box background
      ctx.fillStyle = "rgba(13, 17, 23, 0.92)"
      ctx.beginPath()
      ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 4)
      ctx.fill()

      ctx.strokeStyle = "rgba(255, 100, 100, 0.5)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 4)
      ctx.stroke()

      ctx.fillStyle = "rgba(255, 200, 160, 0.95)"
      ctx.font = "10px monospace"
      ctx.textAlign = "left"
      ctx.fillText(depthText, boxX + 6, boxY + 14)
      ctx.fillText(ampText, boxX + 6, boxY + 27)
      ctx.fillStyle = "rgba(200, 200, 200, 0.65)"
      ctx.fillText(scanText, boxX + 6, boxY + 40)
    }

    // ── Y-axis title (Depth) ────────────────────────────────────────────
    ctx.save()
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.font = "11px monospace"
    ctx.textAlign = "center"
    ctx.translate(14, padding.top + plotHeight / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText(`Depth (${units})`, 0, 0)
    ctx.restore()

    // ── X-axis title and labels ─────────────────────────────────────────
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.font = "11px monospace"
    ctx.textAlign = "center"
    ctx.fillText("Scan Position", padding.left + plotWidth / 2, height - 4)

    // X-axis position labels
    if (history.length > 0) {
      const visibleCount = Math.min(history.length, plotWidth)
      const startIdx = scrollFrozen
        ? Math.max(0, history.length - visibleCount - scrollOffset)
        : Math.max(0, history.length - visibleCount)
      const endIdx = Math.min(history.length, startIdx + visibleCount)
      const actualVisible = endIdx - startIdx
      const markerCount = Math.min(10, actualVisible)

      ctx.fillStyle = NEU_COLORS.textDim
      ctx.font = "9px monospace"
      ctx.textAlign = "center"

      if (markerCount > 0) {
        for (let i = 0; i <= markerCount; i++) {
          const fraction = i / markerCount
          const x = padding.left + fraction * plotWidth
          const idx = startIdx + Math.floor(fraction * Math.max(0, actualVisible - 1))
          const col = history[Math.min(idx, history.length - 1)]

          if (col) {
            const posVal = units === "in" ? col.position.x / 25.4 : col.position.x
            ctx.fillText(posVal.toFixed(1), x, height - 18)
          } else {
            ctx.fillText(`${idx}`, x, height - 18)
          }

          // Tick mark
          ctx.strokeStyle = NEU_COLORS.graticule
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(x, padding.top + plotHeight)
          ctx.lineTo(x, padding.top + plotHeight + 4)
          ctx.stroke()
        }
      }
    }

    // ── Plot border ─────────────────────────────────────────────────────
    ctx.strokeStyle = NEU_COLORS.graticule
    ctx.lineWidth = 1.5
    ctx.strokeRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Color scale legend (vertical bar on right side) ─────────────────
    const legendWidth = 10
    const legendHeight = plotHeight
    const legendX = padding.left + plotWidth + 4
    const legendY = padding.top

    for (let i = 0; i < legendHeight; i++) {
      const ampByte = Math.round((1 - i / legendHeight) * 255)
      const lutOff = ampByte * 4
      const r = colorLUT[lutOff + 0]
      const g = colorLUT[lutOff + 1]
      const b = colorLUT[lutOff + 2]
      ctx.fillStyle = `rgb(${r},${g},${b})`
      ctx.fillRect(legendX, legendY + i, legendWidth, 1)
    }

    ctx.strokeStyle = NEU_COLORS.graticule
    ctx.lineWidth = 1
    ctx.strokeRect(legendX, legendY, legendWidth, legendHeight)

    // Legend labels
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.font = "8px monospace"
    ctx.textAlign = "left"
    const legendLabelX = legendX + legendWidth + 2
    if (width - legendLabelX > 18) {
      ctx.fillText("100%", legendLabelX, legendY + 8)
      ctx.fillText("50%", legendLabelX, legendY + legendHeight / 2 + 3)
      ctx.fillText("0%", legendLabelX, legendY + legendHeight)
    }

    // ── Tracking line legend (top-left corner) ──────────────────────────
    const legX = padding.left + 6
    const legY = padding.top + 8

    // Surface
    ctx.fillStyle = NEU_COLORS.surfaceLine
    ctx.fillRect(legX, legY, 14, 2)
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.font = "8px monospace"
    ctx.textAlign = "left"
    ctx.fillText("Surface", legX + 18, legY + 4)

    // Backwall
    ctx.fillStyle = NEU_COLORS.backwallLine
    ctx.fillRect(legX, legY + 12, 14, 2)
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.fillText("Backwall", legX + 18, legY + 16)

    // Thickness trace
    ctx.fillStyle = NEU_COLORS.thicknessLine
    ctx.fillRect(legX, legY + 24, 14, 2)
    ctx.fillStyle = NEU_COLORS.textDim
    ctx.fillText("Thickness", legX + 18, legY + 28)

    // ── Frozen overlay ──────────────────────────────────────────────────
    if (frozen || scrollFrozenLocal) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.15)"
      ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)
    }

  }, [
    dimensions,
    padding,
    depthRange,
    colorLUT,
    colorPalette,
    cursor,
    frozen,
    scrollFrozenLocal,
    scrollFrozen,
    scrollOffset,
    effectiveVelocity,
    signal.delay,
    units,
    gateA,
    gateB,
    depthToY,
    timeToY,
    waveform,
    thickness,
  ])

  // ── Freeze/scroll toggle ──────────────────────────────────────────────────
  const toggleScrollFreeze = useCallback(() => {
    if (scrollFrozenLocal) {
      setScrollFrozenLocal(false)
      setScrollOffset(0)
    } else {
      setScrollFrozenLocal(true)
    }
  }, [scrollFrozenLocal])

  // ── Status bar values ─────────────────────────────────────────────────────
  const scanCount = historyRef.current.length
  const depthRangeDisplay = useMemo(() => {
    const start = units === "in" ? depthRange.startDepth / 25.4 : depthRange.startDepth
    const end = units === "in" ? depthRange.endDepth / 25.4 : depthRange.endDepth
    return { start, end }
  }, [depthRange, units])

  const paletteLabel: string = colorPalette === "grayscale"
    ? "Gray"
    : colorPalette === "hot"
      ? "Hot"
      : "Rainbow"

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Neumorphic recessed display bezel */}
      <div
        className="flex-1 min-h-0 relative rounded-lg"
        style={{
          background: "#161a26",
          border: "1px solid #1e2232",
          borderRadius: "10px",
          padding: "6px",
          boxShadow: [
            "inset 0 2px 6px rgba(0, 0, 0, 0.7)",
            "inset 0 4px 16px rgba(0, 0, 0, 0.4)",
            "inset 0 1px 1px rgba(0, 0, 0, 0.5)",
            "0 1px 0 rgba(255, 255, 255, 0.03)",
          ].join(", "),
        }}
      >
        {/* Inner screen well */}
        <div
          ref={containerRef}
          className="relative w-full h-full overflow-hidden"
          style={{
            background: NEU_COLORS.background,
            borderRadius: "6px",
            boxShadow: [
              "inset 0 2px 10px rgba(0, 0, 0, 0.8)",
              "inset 0 0 30px rgba(0, 0, 0, 0.3)",
              "inset 0 0 2px rgba(0, 0, 0, 0.6)",
            ].join(", "),
          }}
        >
          <canvas
            ref={canvasRef}
            width={dimensions.width}
            height={dimensions.height}
            className="absolute inset-0 w-full h-full"
            style={{
              imageRendering: "crisp-edges",
              cursor: "crosshair",
            }}
            onClick={handleCanvasClick}
            onWheel={handleWheel}
          />

          {/* Inner vignette overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              borderRadius: "6px",
              boxShadow: "inset 0 0 40px rgba(0, 0, 0, 0.35), inset 0 0 80px rgba(0, 0, 0, 0.15)",
            }}
          />

          {/* FROZEN badge */}
          {(frozen || scrollFrozenLocal) && (
            <div
              className="absolute top-3 right-3 z-10 pointer-events-none select-none"
              style={{
                background: "linear-gradient(180deg, #2a2030 0%, #1e1828 100%)",
                color: NEU_COLORS.frozen,
                fontFamily: "var(--font-mono, monospace)",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.12em",
                textTransform: "uppercase" as const,
                padding: "4px 12px",
                borderRadius: "5px",
                border: "1px solid rgba(224, 64, 80, 0.25)",
                boxShadow: [
                  "0 2px 6px rgba(0, 0, 0, 0.5)",
                  "0 0 12px rgba(224, 64, 80, 0.15)",
                  "inset 0 1px 0 rgba(255, 255, 255, 0.04)",
                ].join(", "),
              }}
            >
              {scrollFrozenLocal && !frozen ? "SCROLL" : "FROZEN"}
            </div>
          )}

          {/* B-SCAN label */}
          <div
            className="absolute top-3 left-3 z-10 pointer-events-none select-none"
            style={{
              color: NEU_COLORS.textDim,
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "10px",
              fontWeight: 600,
              letterSpacing: "0.1em",
              opacity: 0.6,
            }}
          >
            B-SCAN
          </div>
        </div>
      </div>

      {/* Status bar (neumorphic appearance matching A-scan) */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-3 py-2 text-xs"
        style={{
          fontFamily: "var(--font-mono, monospace)",
          fontVariantNumeric: "tabular-nums",
          color: "#7a8099",
          background: "linear-gradient(180deg, #1c2133 0%, #161a26 100%)",
          borderTop: "1px solid #2a3050",
          borderBottomLeftRadius: "8px",
          borderBottomRightRadius: "8px",
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.02)",
        }}
      >
        <div className="flex items-center gap-2">
          {/* Depth range badge */}
          <span
            style={{
              background: NEU_COLORS.statusBadgeBg,
              border: `1px solid ${NEU_COLORS.statusBadgeBorder}`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: NEU_COLORS.statusBadgeText,
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Depth: {depthRangeDisplay.start.toFixed(units === "in" ? 3 : 1)} - {depthRangeDisplay.end.toFixed(units === "in" ? 3 : 1)} {units}
          </span>
          {/* Velocity badge */}
          <span
            style={{
              background: NEU_COLORS.statusBadgeBg,
              border: `1px solid ${NEU_COLORS.statusBadgeBorder}`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: NEU_COLORS.statusBadgeText,
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Vel: {effectiveVelocity.toFixed(0)} m/s
          </span>
          {/* Scan count badge */}
          <span
            style={{
              background: NEU_COLORS.statusBadgeBg,
              border: `1px solid ${NEU_COLORS.statusBadgeBorder}`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: NEU_COLORS.statusBadgeText,
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Lines: {scanCount} / {HISTORY_SIZE}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Palette badge */}
          <span
            style={{
              background: colorPalette === "grayscale"
                ? "rgba(160, 160, 160, 0.08)"
                : colorPalette === "hot"
                  ? "rgba(230, 57, 70, 0.10)"
                  : "rgba(180, 80, 200, 0.10)",
              border: `1px solid ${
                colorPalette === "grayscale"
                  ? "rgba(160, 160, 160, 0.15)"
                  : colorPalette === "hot"
                    ? "rgba(230, 57, 70, 0.2)"
                    : "rgba(180, 80, 200, 0.2)"
              }`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              fontWeight: 600,
              color: colorPalette === "grayscale"
                ? "#b0b0b0"
                : colorPalette === "hot"
                  ? "#e04050"
                  : "#c060e0",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            {paletteLabel}
          </span>
          {/* Freeze/scroll button */}
          <button
            onClick={toggleScrollFreeze}
            style={{
              background: scrollFrozenLocal
                ? "rgba(0, 180, 216, 0.12)"
                : "rgba(0, 180, 216, 0.06)",
              border: `1px solid ${scrollFrozenLocal ? "rgba(0, 180, 216, 0.3)" : "rgba(0, 180, 216, 0.12)"}`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              fontWeight: 600,
              color: scrollFrozenLocal ? "#00B4D8" : "#6a8a98",
              cursor: "pointer",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            {scrollFrozenLocal ? "Resume" : "Freeze"}
          </button>
          {/* Cursor readout */}
          {cursor && (
            <span
              style={{
                background: "rgba(255, 100, 100, 0.06)",
                border: "1px solid rgba(255, 100, 100, 0.12)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.65rem",
                color: "rgba(255, 180, 140, 0.9)",
                boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
              }}
            >
              {cursor.depth.toFixed(units === "in" ? 3 : 1)} {units} | {(cursor.amplitude * 100).toFixed(0)}%
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
