"use client"

import type React from "react"
import { useRef, useEffect, useCallback, useState, useMemo } from "react"

// ---------------------------------------------------------------------------
// Color scale definitions
// ---------------------------------------------------------------------------

type ColorScaleType = "rainbow" | "thermal" | "traffic-light"

interface ColorStop {
  pos: number
  r: number
  g: number
  b: number
}

const COLOR_SCALES: Record<ColorScaleType, ColorStop[]> = {
  rainbow: [
    { pos: 0.0, r: 0, g: 0, b: 200 },
    { pos: 0.2, r: 0, g: 100, b: 220 },
    { pos: 0.4, r: 0, g: 200, b: 120 },
    { pos: 0.6, r: 120, g: 220, b: 0 },
    { pos: 0.8, r: 240, g: 180, b: 0 },
    { pos: 1.0, r: 220, g: 30, b: 30 },
  ],
  thermal: [
    { pos: 0.0, r: 0, g: 0, b: 40 },
    { pos: 0.2, r: 20, g: 0, b: 100 },
    { pos: 0.4, r: 140, g: 0, b: 80 },
    { pos: 0.6, r: 220, g: 50, b: 20 },
    { pos: 0.8, r: 240, g: 170, b: 30 },
    { pos: 1.0, r: 255, g: 255, b: 210 },
  ],
  "traffic-light": [
    { pos: 0.0, r: 30, g: 160, b: 50 },
    { pos: 0.35, r: 80, g: 200, b: 60 },
    { pos: 0.5, r: 220, g: 220, b: 40 },
    { pos: 0.65, r: 240, g: 160, b: 30 },
    { pos: 0.85, r: 220, g: 60, b: 30 },
    { pos: 1.0, r: 180, g: 20, b: 20 },
  ],
}

function interpolateColor(scale: ColorStop[], value: number): { r: number; g: number; b: number } {
  const v = Math.max(0, Math.min(1, value))
  for (let i = 0; i < scale.length - 1; i++) {
    if (v >= scale[i].pos && v <= scale[i + 1].pos) {
      const t = (v - scale[i].pos) / (scale[i + 1].pos - scale[i].pos)
      return {
        r: Math.round(scale[i].r + t * (scale[i + 1].r - scale[i].r)),
        g: Math.round(scale[i].g + t * (scale[i + 1].g - scale[i].g)),
        b: Math.round(scale[i].b + t * (scale[i + 1].b - scale[i].b)),
      }
    }
  }
  const last = scale[scale.length - 1]
  return { r: last.r, g: last.g, b: last.b }
}

// ---------------------------------------------------------------------------
// Grid cell for C-scan data accumulation
// ---------------------------------------------------------------------------

interface GridCell {
  /** Running average of thickness readings in this cell */
  thickness: number
  /** Running average of amplitude readings in this cell */
  amplitude: number
  /** Number of data points accumulated */
  count: number
  /** Minimum thickness recorded in this cell */
  minThickness: number
  /** Maximum thickness recorded in this cell */
  maxThickness: number
  /** Maximum amplitude recorded in this cell */
  maxAmplitude: number
  /** Timestamp of most recent reading */
  lastTimestamp: number
}

// ---------------------------------------------------------------------------
// Scan trail point (internal)
// ---------------------------------------------------------------------------

interface TrailEntry {
  x: number  // 0-100 %
  y: number  // 0-100 %
  timestamp: number
}

// ---------------------------------------------------------------------------
// Detected indication (below-threshold region)
// ---------------------------------------------------------------------------

interface DetectedIndication {
  centerX: number      // percentage
  centerY: number      // percentage
  widthPct: number     // percentage
  heightPct: number    // percentage
  minThickness: number // mm
  severity: "info" | "warning" | "critical"
}

// ---------------------------------------------------------------------------
// Cursor readout data
// ---------------------------------------------------------------------------

interface CursorReadout {
  gridRow: number
  gridCol: number
  xMm: number
  yMm: number
  thickness: number | null
  amplitude: number | null
  scanned: boolean
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface CScanDisplayProps {
  /** Current probe position as normalized 0-100% coordinates */
  position: { x: number; y: number }
  /** Callback when the user moves the probe via mouse interaction */
  onPositionChange: (pos: { x: number; y: number }) => void
  /** Current measured thickness in mm */
  thickness: number
  /** Current gate amplitude 0-100 */
  amplitude: number
  /** Expected nominal wall thickness in mm */
  nominalThickness: number
  /** Measurement units */
  units: "mm" | "in"
  /** Physical surface width in mm (default 101.6 = 4") */
  surfaceWidth?: number
  /** Physical surface height in mm (default 101.6 = 4") */
  surfaceHeight?: number
  /** Freeze display (no updates, no interaction) */
  frozen: boolean
  /** Whether the instrument is actively scanning */
  isScanning: boolean
  /** Color mapping mode */
  colorMode?: "thickness" | "amplitude"
  /** Color scale palette */
  colorScale?: "rainbow" | "thermal" | "traffic-light"
}

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------

const CANVAS_SIZE = 400
const LEGEND_WIDTH = 52
const AXIS_LABEL_SIZE = 32
const TOTAL_WIDTH = CANVAS_SIZE + LEGEND_WIDTH + AXIS_LABEL_SIZE
const TOTAL_HEIGHT = CANVAS_SIZE + AXIS_LABEL_SIZE
const GRID_RESOLUTION = 48
const TRAIL_MAX_LENGTH = 600
const TRAIL_FADE_MS = 10000

// ---------------------------------------------------------------------------
// Utility: create empty grid
// ---------------------------------------------------------------------------

function createEmptyGrid(): GridCell[][] {
  const grid: GridCell[][] = []
  for (let row = 0; row < GRID_RESOLUTION; row++) {
    grid[row] = []
    for (let col = 0; col < GRID_RESOLUTION; col++) {
      grid[row][col] = {
        thickness: 0,
        amplitude: 0,
        count: 0,
        minThickness: Infinity,
        maxThickness: 0,
        maxAmplitude: 0,
        lastTimestamp: 0,
      }
    }
  }
  return grid
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CScanDisplay({
  position,
  onPositionChange,
  thickness,
  amplitude,
  nominalThickness,
  units = "mm",
  surfaceWidth = 101.6,
  surfaceHeight = 101.6,
  frozen,
  isScanning,
  colorMode = "thickness",
  colorScale = "rainbow",
}: CScanDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // ── State ────────────────────────────────────────────────────────────────
  const [cscanGrid, setCscanGrid] = useState<GridCell[][]>(createEmptyGrid)
  const [trail, setTrail] = useState<TrailEntry[]>([])
  const [cursorReadout, setCursorReadout] = useState<CursorReadout | null>(null)
  const [isHovering, setIsHovering] = useState(false)

  // Zoom / pan state
  const [zoom, setZoom] = useState(1)
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const panStartRef = useRef({ x: 0, y: 0 })
  const panOffsetStartRef = useRef({ x: 0, y: 0 })

  // Previous position ref for detecting movement
  const prevPosRef = useRef<{ x: number; y: number }>({ x: -1, y: -1 })

  // ── Display dimensions ───────────────────────────────────────────────────
  const displayWidth = units === "in" ? surfaceWidth / 25.4 : surfaceWidth
  const displayHeight = units === "in" ? surfaceHeight / 25.4 : surfaceHeight
  const unitLabel = units === "in" ? '"' : " mm"

  // ── Color range ──────────────────────────────────────────────────────────
  const colorRange = useMemo(() => {
    if (colorMode === "amplitude") {
      return { min: 0, max: 100 }
    }
    // Thickness mode: center on nominal, +/- 40%
    return {
      min: nominalThickness * 0.5,
      max: nominalThickness * 1.3,
    }
  }, [colorMode, nominalThickness])

  // ── Accumulate data into grid when scanning ──────────────────────────────
  useEffect(() => {
    if (frozen || !isScanning) return

    const px = position.x
    const py = position.y

    // Detect actual movement (avoid flooding the grid with duplicate stationary data)
    const prev = prevPosRef.current
    const moved = Math.abs(px - prev.x) > 0.05 || Math.abs(py - prev.y) > 0.05
    if (!moved) return

    prevPosRef.current = { x: px, y: py }

    const col = Math.min(GRID_RESOLUTION - 1, Math.max(0, Math.floor((px / 100) * GRID_RESOLUTION)))
    const row = Math.min(GRID_RESOLUTION - 1, Math.max(0, Math.floor((py / 100) * GRID_RESOLUTION)))
    const now = Date.now()

    setCscanGrid((prev) => {
      // Shallow clone only the affected row for performance
      const newGrid = prev.map((r, ri) => (ri === row ? r.map((c) => ({ ...c })) : r))
      const cell = newGrid[row][col]
      cell.count++
      cell.thickness = (cell.thickness * (cell.count - 1) + thickness) / cell.count
      cell.amplitude = (cell.amplitude * (cell.count - 1) + amplitude) / cell.count
      cell.minThickness = Math.min(cell.minThickness, thickness)
      cell.maxThickness = Math.max(cell.maxThickness, thickness)
      cell.maxAmplitude = Math.max(cell.maxAmplitude, amplitude)
      cell.lastTimestamp = now
      return newGrid
    })

    // Append trail point
    setTrail((prev) => {
      const next = [...prev, { x: px, y: py, timestamp: now }]
      if (next.length > TRAIL_MAX_LENGTH) {
        return next.slice(next.length - TRAIL_MAX_LENGTH)
      }
      return next
    })
  }, [position, thickness, amplitude, frozen, isScanning])

  // ── Computed statistics ──────────────────────────────────────────────────
  const stats = useMemo(() => {
    let scannedCells = 0
    let minThk = Infinity
    let minThkRow = -1
    let minThkCol = -1
    let maxThk = -Infinity
    let sumThk = 0
    let countThk = 0

    for (let row = 0; row < GRID_RESOLUTION; row++) {
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        const cell = cscanGrid[row][col]
        if (cell.count > 0) {
          scannedCells++
          sumThk += cell.thickness
          countThk++
          if (cell.minThickness < minThk) {
            minThk = cell.minThickness
            minThkRow = row
            minThkCol = col
          }
          if (cell.maxThickness > maxThk) {
            maxThk = cell.maxThickness
          }
        }
      }
    }

    const totalCells = GRID_RESOLUTION * GRID_RESOLUTION
    return {
      coveragePct: (scannedCells / totalCells) * 100,
      scannedCells,
      totalCells,
      minThickness: minThk === Infinity ? 0 : minThk,
      maxThickness: maxThk === -Infinity ? 0 : maxThk,
      avgThickness: countThk > 0 ? sumThk / countThk : 0,
      minRow: minThkRow,
      minCol: minThkCol,
    }
  }, [cscanGrid])

  // ── Detect indications (thin regions below threshold) ────────────────────
  const detectedIndications = useMemo((): DetectedIndication[] => {
    const threshold = nominalThickness * 0.85  // 15% loss triggers indication
    const indications: DetectedIndication[] = []
    const visited = new Set<string>()

    for (let row = 0; row < GRID_RESOLUTION; row++) {
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        const cell = cscanGrid[row][col]
        const key = `${row},${col}`
        if (cell.count === 0 || visited.has(key)) continue
        if (cell.thickness >= threshold) continue

        // Flood fill to find connected below-threshold region
        const region: { row: number; col: number }[] = []
        const queue: { row: number; col: number }[] = [{ row, col }]

        while (queue.length > 0) {
          const cur = queue.shift()!
          const ck = `${cur.row},${cur.col}`
          if (visited.has(ck)) continue
          visited.add(ck)

          const c = cscanGrid[cur.row]?.[cur.col]
          if (!c || c.count === 0 || c.thickness >= threshold) continue

          region.push(cur)

          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as [number, number][]) {
            const nr = cur.row + dr
            const nc = cur.col + dc
            if (nr >= 0 && nr < GRID_RESOLUTION && nc >= 0 && nc < GRID_RESOLUTION) {
              queue.push({ row: nr, col: nc })
            }
          }
        }

        if (region.length < 2) continue

        let minRow = Infinity, maxRow = 0, minCol = Infinity, maxCol = 0
        let regionMinThk = Infinity
        for (const r of region) {
          minRow = Math.min(minRow, r.row)
          maxRow = Math.max(maxRow, r.row)
          minCol = Math.min(minCol, r.col)
          maxCol = Math.max(maxCol, r.col)
          regionMinThk = Math.min(regionMinThk, cscanGrid[r.row][r.col].thickness)
        }

        const centerX = ((minCol + maxCol) / 2 / GRID_RESOLUTION) * 100
        const centerY = ((minRow + maxRow) / 2 / GRID_RESOLUTION) * 100
        const wPct = ((maxCol - minCol + 1) / GRID_RESOLUTION) * 100
        const hPct = ((maxRow - minRow + 1) / GRID_RESOLUTION) * 100
        const lossRatio = (nominalThickness - regionMinThk) / nominalThickness

        let severity: "info" | "warning" | "critical" = "info"
        if (lossRatio > 0.3) severity = "critical"
        else if (lossRatio > 0.2) severity = "warning"

        indications.push({
          centerX,
          centerY,
          widthPct: wPct,
          heightPct: hPct,
          minThickness: regionMinThk,
          severity,
        })
      }
    }

    return indications
  }, [cscanGrid, nominalThickness])

  // ── Coordinate helpers ───────────────────────────────────────────────────

  /** Convert 0-100% position to canvas pixel coordinates (accounting for zoom/pan) */
  const toCanvasXY = useCallback(
    (pctX: number, pctY: number) => {
      const baseX = AXIS_LABEL_SIZE + (pctX / 100) * CANVAS_SIZE
      const baseY = (pctY / 100) * CANVAS_SIZE
      return {
        x: (baseX - AXIS_LABEL_SIZE) * zoom + AXIS_LABEL_SIZE + panOffset.x,
        y: baseY * zoom + panOffset.y,
      }
    },
    [zoom, panOffset],
  )

  /** Convert canvas pixel coordinates back to 0-100% position */
  const fromCanvasXY = useCallback(
    (cx: number, cy: number): { x: number; y: number } => {
      const baseX = (cx - AXIS_LABEL_SIZE - panOffset.x) / zoom
      const baseY = (cy - panOffset.y) / zoom
      return {
        x: Math.max(0, Math.min(100, (baseX / CANVAS_SIZE) * 100)),
        y: Math.max(0, Math.min(100, (baseY / CANVAS_SIZE) * 100)),
      }
    },
    [zoom, panOffset],
  )

  // ── Mouse interaction ────────────────────────────────────────────────────

  const getCanvasMousePos = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return null
      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      }
    },
    [],
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const pos = getCanvasMousePos(e)
      if (!pos) return

      // Handle panning
      if (isPanning) {
        const dx = e.clientX - panStartRef.current.x
        const dy = e.clientY - panStartRef.current.y
        setPanOffset({
          x: panOffsetStartRef.current.x + dx,
          y: panOffsetStartRef.current.y + dy,
        })
        return
      }

      // Convert to percentage coordinates
      const pct = fromCanvasXY(pos.x, pos.y)

      // Update cursor readout
      const col = Math.min(GRID_RESOLUTION - 1, Math.max(0, Math.floor((pct.x / 100) * GRID_RESOLUTION)))
      const row = Math.min(GRID_RESOLUTION - 1, Math.max(0, Math.floor((pct.y / 100) * GRID_RESOLUTION)))
      const cell = cscanGrid[row]?.[col]
      setCursorReadout({
        gridRow: row,
        gridCol: col,
        xMm: (pct.x / 100) * surfaceWidth,
        yMm: (pct.y / 100) * surfaceHeight,
        thickness: cell && cell.count > 0 ? cell.thickness : null,
        amplitude: cell && cell.count > 0 ? cell.amplitude : null,
        scanned: cell ? cell.count > 0 : false,
      })

      // Move probe position (only when not panning and not frozen)
      if (!frozen && pct.x >= 0 && pct.x <= 100 && pct.y >= 0 && pct.y <= 100) {
        onPositionChange({ x: pct.x, y: pct.y })
      }
    },
    [frozen, isPanning, onPositionChange, fromCanvasXY, getCanvasMousePos, cscanGrid, surfaceWidth, surfaceHeight],
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (zoom > 1 && e.button === 0) {
        setIsPanning(true)
        panStartRef.current = { x: e.clientX, y: e.clientY }
        panOffsetStartRef.current = { ...panOffset }
        e.preventDefault()
      }
    },
    [zoom, panOffset],
  )

  const handleMouseUp = useCallback(() => {
    setIsPanning(false)
  }, [])

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault()
      const delta = e.deltaY > 0 ? -0.15 : 0.15
      setZoom((prev) => {
        const next = Math.max(1, Math.min(8, prev + delta * prev))
        // Reset pan when zooming back to 1x
        if (next <= 1) {
          setPanOffset({ x: 0, y: 0 })
          return 1
        }
        return next
      })
    },
    [],
  )

  // ── Main canvas render ───────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const colorStops = COLOR_SCALES[colorScale]
    const scanX = AXIS_LABEL_SIZE
    const scanY = 0
    const scanW = CANVAS_SIZE
    const scanH = CANVAS_SIZE

    // ── Background ─────────────────────────────────────────────────────
    ctx.fillStyle = "#1a1d25"
    ctx.fillRect(0, 0, TOTAL_WIDTH, TOTAL_HEIGHT)

    // Scan area background
    ctx.fillStyle = "#22252e"
    ctx.fillRect(scanX, scanY, scanW, scanH)

    // ── Save context and apply zoom/pan clipping ───────────────────────
    ctx.save()
    ctx.beginPath()
    ctx.rect(scanX, scanY, scanW, scanH)
    ctx.clip()

    // Apply zoom and pan transform within the scan area
    ctx.translate(scanX + panOffset.x, scanY + panOffset.y)
    ctx.scale(zoom, zoom)
    ctx.translate(-scanX, -scanY)

    // ── Draw C-scan color map ──────────────────────────────────────────
    const cellW = scanW / GRID_RESOLUTION
    const cellH = scanH / GRID_RESOLUTION

    for (let row = 0; row < GRID_RESOLUTION; row++) {
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        const cell = cscanGrid[row][col]
        const cx = scanX + col * cellW
        const cy = scanY + row * cellH

        if (cell.count === 0) {
          // Unscanned: subtle diagonal hatch pattern
          if ((row + col) % 2 === 0) {
            ctx.fillStyle = "rgba(50, 55, 65, 0.4)"
            ctx.fillRect(cx, cy, cellW + 0.5, cellH + 0.5)
          } else {
            ctx.fillStyle = "rgba(35, 40, 50, 0.3)"
            ctx.fillRect(cx, cy, cellW + 0.5, cellH + 0.5)
          }
          // Small dot pattern for unscanned
          ctx.fillStyle = "rgba(70, 75, 85, 0.3)"
          ctx.fillRect(cx + cellW * 0.4, cy + cellH * 0.4, cellW * 0.2, cellH * 0.2)
          continue
        }

        // Map value to 0-1 for color lookup
        let normalized: number
        if (colorMode === "amplitude") {
          normalized = (cell.amplitude - colorRange.min) / (colorRange.max - colorRange.min)
        } else {
          // Thickness mode: invert so thin=hot (red end), thick=cool (blue end)
          normalized = 1 - (cell.thickness - colorRange.min) / (colorRange.max - colorRange.min)
        }
        normalized = Math.max(0, Math.min(1, normalized))

        const color = interpolateColor(colorStops, normalized)
        ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`
        ctx.fillRect(cx, cy, cellW + 0.5, cellH + 0.5)
      }
    }

    // ── Grid overlay ───────────────────────────────────────────────────
    const gridDivisions = 8
    const majorSpacing = scanW / gridDivisions
    const minorSpacing = majorSpacing / 2

    // Minor grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)"
    ctx.lineWidth = 0.5 / zoom
    for (let i = 0; i < gridDivisions * 2; i++) {
      if (i % 2 === 0) continue
      const gx = scanX + i * minorSpacing
      ctx.beginPath()
      ctx.moveTo(gx, scanY)
      ctx.lineTo(gx, scanY + scanH)
      ctx.stroke()

      const gy = scanY + i * minorSpacing
      ctx.beginPath()
      ctx.moveTo(scanX, gy)
      ctx.lineTo(scanX + scanW, gy)
      ctx.stroke()
    }

    // Major grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)"
    ctx.lineWidth = 0.8 / zoom
    for (let i = 0; i <= gridDivisions; i++) {
      const gx = scanX + i * majorSpacing
      ctx.beginPath()
      ctx.moveTo(gx, scanY)
      ctx.lineTo(gx, scanY + scanH)
      ctx.stroke()

      const gy = scanY + i * majorSpacing
      ctx.beginPath()
      ctx.moveTo(scanX, gy)
      ctx.lineTo(scanX + scanW, gy)
      ctx.stroke()
    }

    // ── Indication markers (below-threshold dashed outlines) ───────────
    if (detectedIndications.length > 0) {
      for (let idx = 0; idx < detectedIndications.length; idx++) {
        const ind = detectedIndications[idx]
        const ix = scanX + ((ind.centerX - ind.widthPct / 2) / 100) * scanW
        const iy = scanY + ((ind.centerY - ind.heightPct / 2) / 100) * scanH
        const iw = (ind.widthPct / 100) * scanW
        const ih = (ind.heightPct / 100) * scanH

        const borderColor =
          ind.severity === "critical"
            ? "rgba(255, 50, 50, 0.85)"
            : ind.severity === "warning"
              ? "rgba(255, 170, 30, 0.75)"
              : "rgba(90, 170, 255, 0.6)"

        ctx.strokeStyle = borderColor
        ctx.lineWidth = 1.5 / zoom
        ctx.setLineDash([5 / zoom, 3 / zoom])
        ctx.strokeRect(ix, iy, iw, ih)
        ctx.setLineDash([])

        // Small crosshair at center
        const icx = ix + iw / 2
        const icy = iy + ih / 2
        ctx.strokeStyle = borderColor
        ctx.lineWidth = 1 / zoom
        ctx.beginPath()
        ctx.moveTo(icx - 5 / zoom, icy)
        ctx.lineTo(icx + 5 / zoom, icy)
        ctx.moveTo(icx, icy - 5 / zoom)
        ctx.lineTo(icx, icy + 5 / zoom)
        ctx.stroke()

        // Label
        ctx.fillStyle = borderColor
        ctx.font = `${Math.max(8, 9 / zoom)}px monospace`
        ctx.textAlign = "left"
        const thkStr = units === "in"
          ? (ind.minThickness / 25.4).toFixed(3) + '"'
          : ind.minThickness.toFixed(2) + " mm"
        ctx.fillText(
          `#${idx + 1} min:${thkStr}`,
          ix + iw + 3 / zoom,
          iy + 10 / zoom,
        )
      }
    }

    // ── Minimum thickness marker (crosshair) ──────────────────────────
    if (stats.minRow >= 0 && stats.minCol >= 0 && stats.scannedCells > 0) {
      const mCx = scanX + (stats.minCol + 0.5) * cellW
      const mCy = scanY + (stats.minRow + 0.5) * cellH
      const mSize = 10 / zoom

      ctx.strokeStyle = "rgba(255, 60, 60, 0.9)"
      ctx.lineWidth = 1.5 / zoom

      // Crosshair lines
      ctx.beginPath()
      ctx.moveTo(mCx - mSize, mCy)
      ctx.lineTo(mCx + mSize, mCy)
      ctx.moveTo(mCx, mCy - mSize)
      ctx.lineTo(mCx, mCy + mSize)
      ctx.stroke()

      // Circle around crosshair
      ctx.beginPath()
      ctx.arc(mCx, mCy, mSize * 0.75, 0, Math.PI * 2)
      ctx.stroke()

      // Label
      ctx.fillStyle = "rgba(255, 60, 60, 0.9)"
      ctx.font = `bold ${Math.max(8, 9 / zoom)}px monospace`
      ctx.textAlign = "left"
      const minStr = units === "in"
        ? (stats.minThickness / 25.4).toFixed(3) + '"'
        : stats.minThickness.toFixed(2) + " mm"
      ctx.fillText(`MIN ${minStr}`, mCx + mSize + 2 / zoom, mCy - 3 / zoom)
    }

    // ── Scan trail (fading path) ───────────────────────────────────────
    if (trail.length > 1) {
      const now = Date.now()
      for (let i = 1; i < trail.length; i++) {
        const p0 = trail[i - 1]
        const p1 = trail[i]
        const age = now - p1.timestamp
        const opacity = Math.max(0, 1 - age / TRAIL_FADE_MS) * 0.5

        if (opacity <= 0) continue

        const x0 = scanX + (p0.x / 100) * scanW
        const y0 = scanY + (p0.y / 100) * scanH
        const x1 = scanX + (p1.x / 100) * scanW
        const y1 = scanY + (p1.y / 100) * scanH

        ctx.strokeStyle = `rgba(140, 230, 200, ${opacity})`
        ctx.lineWidth = 2 / zoom
        ctx.lineCap = "round"
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
    }

    // ── Probe position (circle + crosshair) ────────────────────────────
    const probeX = scanX + (position.x / 100) * scanW
    const probeY = scanY + (position.y / 100) * scanH
    const probeRadius = 10 / zoom

    // Scanning glow
    if (isScanning && !frozen) {
      const grad = ctx.createRadialGradient(probeX, probeY, 0, probeX, probeY, probeRadius * 2.5)
      grad.addColorStop(0, "rgba(100, 210, 180, 0.35)")
      grad.addColorStop(1, "rgba(100, 210, 180, 0)")
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(probeX, probeY, probeRadius * 2.5, 0, Math.PI * 2)
      ctx.fill()
    }

    // Probe body
    ctx.fillStyle = frozen ? "rgba(80, 85, 95, 0.8)" : "rgba(60, 150, 130, 0.85)"
    ctx.beginPath()
    ctx.arc(probeX, probeY, probeRadius, 0, Math.PI * 2)
    ctx.fill()

    // Probe border
    ctx.strokeStyle = frozen ? "rgba(100, 105, 115, 0.8)" : "rgba(80, 190, 160, 0.9)"
    ctx.lineWidth = 1.5 / zoom
    ctx.stroke()

    // Probe crosshair
    ctx.strokeStyle = frozen ? "rgba(120, 125, 135, 0.7)" : "rgba(110, 220, 190, 0.8)"
    ctx.lineWidth = 1 / zoom
    const chLen = probeRadius * 1.6
    ctx.beginPath()
    ctx.moveTo(probeX - chLen, probeY)
    ctx.lineTo(probeX + chLen, probeY)
    ctx.moveTo(probeX, probeY - chLen)
    ctx.lineTo(probeX, probeY + chLen)
    ctx.stroke()

    // Probe center dot
    ctx.fillStyle = frozen ? "rgba(140, 145, 155, 0.8)" : "rgba(130, 240, 210, 0.9)"
    ctx.beginPath()
    ctx.arc(probeX, probeY, 2 / zoom, 0, Math.PI * 2)
    ctx.fill()

    // ── Restore from zoom/pan clipping ─────────────────────────────────
    ctx.restore()

    // ── Axis labels (drawn outside zoom/pan) ───────────────────────────
    ctx.fillStyle = "rgba(170, 180, 190, 0.7)"
    ctx.font = "9px monospace"

    // X-axis tick labels (bottom)
    for (let i = 0; i <= gridDivisions; i++) {
      const lx = scanX + i * majorSpacing
      const dimVal = (i / gridDivisions) * displayWidth
      ctx.textAlign = "center"
      ctx.fillText(dimVal.toFixed(units === "in" ? 2 : 1), lx, CANVAS_SIZE + 14)
    }

    // X-axis title
    ctx.font = "10px monospace"
    ctx.textAlign = "center"
    ctx.fillText(
      units === "in" ? "X (inches)" : "X (mm)",
      scanX + scanW / 2,
      CANVAS_SIZE + 27,
    )

    // Y-axis tick labels (left)
    ctx.font = "9px monospace"
    for (let i = 0; i <= gridDivisions; i++) {
      const ly = scanY + i * majorSpacing
      const dimVal = (i / gridDivisions) * displayHeight
      ctx.textAlign = "right"
      ctx.fillText(dimVal.toFixed(units === "in" ? 2 : 1), scanX - 3, ly + 3)
    }

    // Y-axis title
    ctx.save()
    ctx.translate(10, CANVAS_SIZE / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.font = "10px monospace"
    ctx.textAlign = "center"
    ctx.fillStyle = "rgba(170, 180, 190, 0.7)"
    ctx.fillText(units === "in" ? "Y (inches)" : "Y (mm)", 0, 0)
    ctx.restore()

    // ── Scan area border ───────────────────────────────────────────────
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)"
    ctx.lineWidth = 1
    ctx.strokeRect(scanX + 0.5, scanY + 0.5, scanW - 1, scanH - 1)

    // ── Color scale legend (vertical bar on the right) ─────────────────
    const legX = scanX + scanW + 10
    const legY = 20
    const legH = scanH - 40
    const legW = 16

    // Draw gradient bar
    for (let i = 0; i < legH; i++) {
      const t = i / legH
      const color = interpolateColor(colorStops, t)
      ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`
      ctx.fillRect(legX, legY + i, legW, 1.5)
    }

    // Legend border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)"
    ctx.lineWidth = 1
    ctx.strokeRect(legX, legY, legW, legH)

    // Legend labels
    ctx.fillStyle = "rgba(170, 180, 190, 0.8)"
    ctx.font = "8px monospace"
    ctx.textAlign = "left"

    const legendSteps = 6
    for (let i = 0; i <= legendSteps; i++) {
      const ly = legY + (i / legendSteps) * legH
      let val: number
      if (colorMode === "amplitude") {
        val = colorRange.max - (i / legendSteps) * (colorRange.max - colorRange.min)
      } else {
        // Inverted: top = thick (blue), bottom = thin (red)
        val = colorRange.max - (i / legendSteps) * (colorRange.max - colorRange.min)
      }

      let displayVal: string
      if (colorMode === "amplitude") {
        displayVal = val.toFixed(0) + "%"
      } else {
        displayVal = units === "in"
          ? (val / 25.4).toFixed(3)
          : val.toFixed(2)
      }
      ctx.fillText(displayVal, legX + legW + 3, ly + 3)

      // Tick mark
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(legX + legW, ly)
      ctx.lineTo(legX + legW + 2, ly)
      ctx.stroke()
    }

    // Legend title
    ctx.save()
    ctx.translate(legX + legW + 42, legY + legH / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.font = "9px monospace"
    ctx.textAlign = "center"
    ctx.fillStyle = "rgba(170, 180, 190, 0.7)"
    if (colorMode === "amplitude") {
      ctx.fillText("Amplitude (%)", 0, 0)
    } else {
      ctx.fillText(`Thickness (${units})`, 0, 0)
    }
    ctx.restore()

    // ── Cursor readout overlay (value under cursor) ────────────────────
    if (cursorReadout && isHovering) {
      // Convert readout grid cell back to canvas coordinates for the label
      const rPctX = ((cursorReadout.gridCol + 0.5) / GRID_RESOLUTION) * 100
      const rPctY = ((cursorReadout.gridRow + 0.5) / GRID_RESOLUTION) * 100
      const rCanvasPos = toCanvasXY(rPctX, rPctY)

      // Position readout box near cursor but inside bounds
      let boxX = rCanvasPos.x + 14
      let boxY = rCanvasPos.y - 30
      const boxW = 110
      const boxH = 42

      // Keep in bounds
      if (boxX + boxW > TOTAL_WIDTH - 5) boxX = rCanvasPos.x - boxW - 14
      if (boxY < 2) boxY = 2
      if (boxY + boxH > CANVAS_SIZE) boxY = CANVAS_SIZE - boxH - 2

      ctx.fillStyle = "rgba(20, 22, 30, 0.88)"
      ctx.strokeStyle = "rgba(100, 110, 120, 0.5)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(boxX, boxY, boxW, boxH, 4)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = "rgba(200, 210, 220, 0.9)"
      ctx.font = "9px monospace"
      ctx.textAlign = "left"

      const xStr = units === "in"
        ? (cursorReadout.xMm / 25.4).toFixed(3) + '"'
        : cursorReadout.xMm.toFixed(1) + " mm"
      const yStr = units === "in"
        ? (cursorReadout.yMm / 25.4).toFixed(3) + '"'
        : cursorReadout.yMm.toFixed(1) + " mm"

      ctx.fillText(`X:${xStr}  Y:${yStr}`, boxX + 5, boxY + 13)

      if (cursorReadout.scanned) {
        const thkStr = cursorReadout.thickness !== null
          ? (units === "in"
              ? (cursorReadout.thickness / 25.4).toFixed(3) + '"'
              : cursorReadout.thickness.toFixed(2) + " mm")
          : "--"
        const ampStr = cursorReadout.amplitude !== null
          ? cursorReadout.amplitude.toFixed(1) + "%"
          : "--"
        ctx.fillText(`Thk:${thkStr}  Amp:${ampStr}`, boxX + 5, boxY + 27)

        // Color indicator bar
        if (cursorReadout.thickness !== null) {
          let norm: number
          if (colorMode === "amplitude" && cursorReadout.amplitude !== null) {
            norm = (cursorReadout.amplitude - colorRange.min) / (colorRange.max - colorRange.min)
          } else {
            norm = 1 - (cursorReadout.thickness - colorRange.min) / (colorRange.max - colorRange.min)
          }
          norm = Math.max(0, Math.min(1, norm))
          const c = interpolateColor(colorStops, norm)
          ctx.fillStyle = `rgb(${c.r}, ${c.g}, ${c.b})`
          ctx.fillRect(boxX + 5, boxY + 33, 100 * norm, 4)
          ctx.strokeStyle = "rgba(255,255,255,0.2)"
          ctx.lineWidth = 0.5
          ctx.strokeRect(boxX + 5, boxY + 33, 100, 4)
        }
      } else {
        ctx.fillStyle = "rgba(130, 140, 150, 0.6)"
        ctx.fillText("Not scanned", boxX + 5, boxY + 27)
      }
    }

    // ── Zoom indicator ─────────────────────────────────────────────────
    if (zoom > 1) {
      ctx.fillStyle = "rgba(20, 22, 30, 0.7)"
      ctx.beginPath()
      ctx.roundRect(scanX + 4, scanY + 4, 52, 18, 3)
      ctx.fill()
      ctx.fillStyle = "rgba(140, 230, 200, 0.8)"
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.fillText(`${zoom.toFixed(1)}x`, scanX + 9, scanY + 16)
    }
  }, [
    position,
    trail,
    cscanGrid,
    colorMode,
    colorScale,
    colorRange,
    nominalThickness,
    units,
    displayWidth,
    displayHeight,
    surfaceWidth,
    surfaceHeight,
    isScanning,
    frozen,
    zoom,
    panOffset,
    stats,
    detectedIndications,
    cursorReadout,
    isHovering,
    toCanvasXY,
  ])

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          C-Scan Display
        </span>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground font-mono">
            {colorMode === "amplitude" ? "AMP" : "THK"} | {colorScale}
          </span>
          <span className="text-xs text-muted-foreground font-mono">
            {displayWidth.toFixed(1)}{unitLabel} x {displayHeight.toFixed(1)}{unitLabel}
          </span>
        </div>
      </div>

      {/* Canvas container */}
      <div
        ref={containerRef}
        className={`relative rounded-lg overflow-hidden border ${
          frozen ? "border-muted" : "border-border"
        } ${frozen ? "opacity-70" : ""}`}
        style={{
          width: TOTAL_WIDTH,
          height: TOTAL_HEIGHT,
          cursor: isPanning ? "grabbing" : zoom > 1 ? "grab" : "crosshair",
        }}
      >
        <canvas
          ref={canvasRef}
          width={TOTAL_WIDTH}
          height={TOTAL_HEIGHT}
          className="scan-surface"
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => {
            setIsHovering(false)
            setCursorReadout(null)
          }}
          onWheel={handleWheel}
        />

        {/* Frozen overlay */}
        {frozen && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/40 backdrop-blur-[1px]">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
              Frozen
            </span>
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="grid grid-cols-4 gap-x-3 gap-y-1 text-xs font-mono text-muted-foreground">
        <span
          className={
            stats.coveragePct > 80
              ? "text-green-400"
              : stats.coveragePct > 50
                ? "text-yellow-400"
                : "text-red-400"
          }
        >
          Cov: {stats.coveragePct.toFixed(0)}%
        </span>
        <span>
          Min:{" "}
          {stats.scannedCells > 0
            ? units === "in"
              ? (stats.minThickness / 25.4).toFixed(3) + '"'
              : stats.minThickness.toFixed(2) + " mm"
            : "--"}
        </span>
        <span>
          Avg:{" "}
          {stats.scannedCells > 0
            ? units === "in"
              ? (stats.avgThickness / 25.4).toFixed(3) + '"'
              : stats.avgThickness.toFixed(2) + " mm"
            : "--"}
        </span>
        <span>
          {GRID_RESOLUTION}x{GRID_RESOLUTION} grid
        </span>
      </div>

      {/* Indication summary */}
      {detectedIndications.length > 0 && (
        <div className="rounded border border-border bg-secondary/30 px-2 py-1.5">
          <div className="text-xs font-medium text-muted-foreground mb-1">
            Indications: {detectedIndications.length}
          </div>
          <div className="flex flex-col gap-0.5">
            {detectedIndications.slice(0, 4).map((ind, idx) => {
              const thkStr = units === "in"
                ? (ind.minThickness / 25.4).toFixed(3) + '"'
                : ind.minThickness.toFixed(2) + " mm"
              const sizeW = units === "in"
                ? ((ind.widthPct / 100) * surfaceWidth / 25.4).toFixed(2) + '"'
                : ((ind.widthPct / 100) * surfaceWidth).toFixed(1) + " mm"
              const sizeH = units === "in"
                ? ((ind.heightPct / 100) * surfaceHeight / 25.4).toFixed(2) + '"'
                : ((ind.heightPct / 100) * surfaceHeight).toFixed(1) + " mm"
              return (
                <div
                  key={idx}
                  className={`text-xs font-mono ${
                    ind.severity === "critical"
                      ? "text-red-400"
                      : ind.severity === "warning"
                        ? "text-yellow-400"
                        : "text-blue-400"
                  }`}
                >
                  #{idx + 1}: min {thkStr} | {sizeW} x {sizeH} ({ind.severity})
                </div>
              )
            })}
            {detectedIndications.length > 4 && (
              <div className="text-xs text-muted-foreground">
                +{detectedIndications.length - 4} more
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
