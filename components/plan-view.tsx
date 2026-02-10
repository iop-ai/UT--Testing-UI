"use client"

import type React from "react"

import { useRef, useEffect, useCallback, useState, useMemo } from "react"
import type { ScanPosition, TrailPoint, IndicationZone } from "./training-platform"

// ── Color scale for C-scan thickness mapping ──────────────────────────────────

type ColorScaleType = "rainbow" | "thermal" | "blue-red"

interface ColorStop {
  pos: number // 0-1
  r: number
  g: number
  b: number
}

const COLOR_SCALES: Record<ColorScaleType, ColorStop[]> = {
  rainbow: [
    { pos: 0.0, r: 0, g: 0, b: 180 },
    { pos: 0.25, r: 0, g: 180, b: 220 },
    { pos: 0.5, r: 0, g: 200, b: 60 },
    { pos: 0.75, r: 220, g: 200, b: 0 },
    { pos: 1.0, r: 220, g: 40, b: 40 },
  ],
  thermal: [
    { pos: 0.0, r: 0, g: 0, b: 40 },
    { pos: 0.25, r: 80, g: 0, b: 120 },
    { pos: 0.5, r: 200, g: 40, b: 40 },
    { pos: 0.75, r: 240, g: 160, b: 20 },
    { pos: 1.0, r: 255, g: 255, b: 200 },
  ],
  "blue-red": [
    { pos: 0.0, r: 20, g: 60, b: 200 },
    { pos: 0.25, r: 60, g: 140, b: 220 },
    { pos: 0.5, r: 200, g: 200, b: 200 },
    { pos: 0.75, r: 220, g: 120, b: 60 },
    { pos: 1.0, r: 200, g: 30, b: 30 },
  ],
}

function interpolateColor(scale: ColorStop[], value: number): { r: number; g: number; b: number } {
  const v = Math.max(0, Math.min(1, value))
  // Find the two stops surrounding value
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

// ── Grid cell for C-scan data accumulation ────────────────────────────────────

interface GridCell {
  thickness: number
  count: number
  minThickness: number
  maxThickness: number
  lastTimestamp: number
}

// ── Detected indication ───────────────────────────────────────────────────────

interface DetectedIndication {
  centerX: number // percentage
  centerY: number // percentage
  estimatedWidth: number // percentage
  estimatedHeight: number // percentage
  minThickness: number // mm
  severity: "info" | "warning" | "critical"
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface PlanViewProps {
  position: ScanPosition
  onPositionChange: (pos: ScanPosition) => void
  onScanEnd: () => void
  trail: TrailPoint[]
  indicationZones: IndicationZone[]
  nominalThickness: number
  isScanning: boolean
  frozen: boolean
  // New optional props (backward compatible)
  units?: "mm" | "in"
  surfaceWidth?: number // mm (physical dimension)
  surfaceHeight?: number // mm (physical dimension)
  scanStepSize?: number // mm
  colorScale?: ColorScaleType
  showCoverageMap?: boolean
  showIndications?: boolean
  thicknessRange?: { min: number; max: number }
}

// Canvas dimensions
const CANVAS_SIZE = 384
const LEGEND_WIDTH = 48
const AXIS_LABEL_SIZE = 28
const TOTAL_WIDTH = CANVAS_SIZE + LEGEND_WIDTH + AXIS_LABEL_SIZE
const TOTAL_HEIGHT = CANVAS_SIZE + AXIS_LABEL_SIZE
const TRANSDUCER_SIZE = 24

// C-scan resolution grid
const GRID_RESOLUTION = 48 // 48x48 grid cells

export function PlanView({
  position,
  onPositionChange,
  onScanEnd,
  trail,
  indicationZones,
  nominalThickness,
  isScanning,
  frozen,
  units = "mm",
  surfaceWidth = 101.6, // 4 inches in mm
  surfaceHeight = 101.6,
  scanStepSize = 1.0,
  colorScale = "rainbow",
  showCoverageMap = true,
  showIndications = true,
  thicknessRange,
}: PlanViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cscanCanvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isHovering, setIsHovering] = useState(false)
  const [cscanGrid, setCscanGrid] = useState<GridCell[][]>(() => {
    const grid: GridCell[][] = []
    for (let row = 0; row < GRID_RESOLUTION; row++) {
      grid[row] = []
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        grid[row][col] = { thickness: 0, count: 0, minThickness: Infinity, maxThickness: 0, lastTimestamp: 0 }
      }
    }
    return grid
  })

  // Display dimensions in chosen units
  const displayWidth = units === "in" ? surfaceWidth / 25.4 : surfaceWidth
  const displayHeight = units === "in" ? surfaceHeight / 25.4 : surfaceHeight
  const unitLabel = units === "in" ? '"' : " mm"
  const stepDisplay = units === "in" ? scanStepSize / 25.4 : scanStepSize

  // Thickness display range
  const effectiveRange = useMemo(() => {
    if (thicknessRange) return thicknessRange
    return {
      min: nominalThickness * 0.5,
      max: nominalThickness * 1.2,
    }
  }, [thicknessRange, nominalThickness])

  // ── Accumulate trail data into C-scan grid ──────────────────────────────────
  useEffect(() => {
    if (trail.length === 0) return

    setCscanGrid((prev) => {
      const grid = prev.map((row) => row.map((cell) => ({ ...cell })))
      for (const point of trail) {
        const col = Math.floor((point.x / 100) * GRID_RESOLUTION)
        const row = Math.floor((point.y / 100) * GRID_RESOLUTION)
        if (row >= 0 && row < GRID_RESOLUTION && col >= 0 && col < GRID_RESOLUTION) {
          const cell = grid[row][col]
          cell.count++
          cell.thickness = (cell.thickness * (cell.count - 1) + point.thickness) / cell.count
          cell.minThickness = Math.min(cell.minThickness, point.thickness)
          cell.maxThickness = Math.max(cell.maxThickness, point.thickness)
          cell.lastTimestamp = point.timestamp
        }
      }
      return grid
    })
  }, [trail])

  // ── Detect indications from the C-scan grid ─────────────────────────────────
  const detectedIndications = useMemo((): DetectedIndication[] => {
    if (!showIndications) return []

    const indications: DetectedIndication[] = []
    const visited = new Set<string>()

    for (let row = 0; row < GRID_RESOLUTION; row++) {
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        const cell = cscanGrid[row][col]
        if (cell.count === 0 || visited.has(`${row},${col}`)) continue

        const deviation = Math.abs(cell.thickness - nominalThickness) / nominalThickness
        if (deviation < 0.15) continue // Not significant

        // Flood fill to find connected region of similar deviation
        const region: { row: number; col: number }[] = []
        const queue: { row: number; col: number }[] = [{ row, col }]

        while (queue.length > 0) {
          const current = queue.shift()!
          const key = `${current.row},${current.col}`
          if (visited.has(key)) continue
          visited.add(key)

          const c = cscanGrid[current.row]?.[current.col]
          if (!c || c.count === 0) continue

          const d = Math.abs(c.thickness - nominalThickness) / nominalThickness
          if (d < 0.1) continue

          region.push(current)

          // Check neighbors
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = current.row + dr
            const nc = current.col + dc
            if (nr >= 0 && nr < GRID_RESOLUTION && nc >= 0 && nc < GRID_RESOLUTION) {
              queue.push({ row: nr, col: nc })
            }
          }
        }

        if (region.length < 2) continue // Too small to be significant

        // Calculate bounding box
        let minRow = Infinity, maxRow = 0, minCol = Infinity, maxCol = 0
        let minThk = Infinity
        for (const r of region) {
          minRow = Math.min(minRow, r.row)
          maxRow = Math.max(maxRow, r.row)
          minCol = Math.min(minCol, r.col)
          maxCol = Math.max(maxCol, r.col)
          minThk = Math.min(minThk, cscanGrid[r.row][r.col].thickness)
        }

        const centerX = ((minCol + maxCol) / 2 / GRID_RESOLUTION) * 100
        const centerY = ((minRow + maxRow) / 2 / GRID_RESOLUTION) * 100
        const estWidth = ((maxCol - minCol + 1) / GRID_RESOLUTION) * 100
        const estHeight = ((maxRow - minRow + 1) / GRID_RESOLUTION) * 100
        const maxDeviation = Math.abs(minThk - nominalThickness) / nominalThickness

        let severity: "info" | "warning" | "critical" = "info"
        if (maxDeviation > 0.3) severity = "critical"
        else if (maxDeviation > 0.2) severity = "warning"

        indications.push({
          centerX,
          centerY,
          estimatedWidth: estWidth,
          estimatedHeight: estHeight,
          minThickness: minThk,
          severity,
        })
      }
    }

    return indications
  }, [cscanGrid, nominalThickness, showIndications])

  // ── Coverage statistics ─────────────────────────────────────────────────────
  const coverageStats = useMemo(() => {
    let scannedCells = 0
    let totalCells = GRID_RESOLUTION * GRID_RESOLUTION
    let wellScanned = 0 // cells with enough data points

    for (let row = 0; row < GRID_RESOLUTION; row++) {
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        if (cscanGrid[row][col].count > 0) {
          scannedCells++
          if (cscanGrid[row][col].count >= 3) wellScanned++
        }
      }
    }

    return {
      percentage: (scannedCells / totalCells) * 100,
      wellScanned: (wellScanned / totalCells) * 100,
      scannedCells,
      totalCells,
    }
  }, [cscanGrid])

  // ── Coordinate conversions ──────────────────────────────────────────────────
  const toCanvasCoords = useCallback((pos: ScanPosition) => {
    return {
      x: AXIS_LABEL_SIZE + (pos.x / 100) * CANVAS_SIZE,
      y: (pos.y / 100) * CANVAS_SIZE,
    }
  }, [])

  const toPercentCoords = useCallback((x: number, y: number): ScanPosition => {
    return {
      x: Math.max(0, Math.min(100, ((x - AXIS_LABEL_SIZE) / CANVAS_SIZE) * 100)),
      y: Math.max(0, Math.min(100, (y / CANVAS_SIZE) * 100)),
    }
  }, [])

  // ── Mouse interaction ───────────────────────────────────────────────────────
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (frozen) return
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const x = (e.clientX - rect.left) * scaleX
      const y = (e.clientY - rect.top) * scaleY
      onPositionChange(toPercentCoords(x, y))
    },
    [frozen, onPositionChange, toPercentCoords],
  )

  // ── Draw the plan view ──────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const colorStops = COLOR_SCALES[colorScale]
    const scanAreaX = AXIS_LABEL_SIZE
    const scanAreaY = 0
    const scanAreaW = CANVAS_SIZE
    const scanAreaH = CANVAS_SIZE

    // ── Background ────────────────────────────────────────────────────────
    ctx.fillStyle = "#1a1d25"
    ctx.fillRect(0, 0, TOTAL_WIDTH, TOTAL_HEIGHT)

    // Scan area background
    ctx.fillStyle = "#2a2d35"
    ctx.fillRect(scanAreaX, scanAreaY, scanAreaW, scanAreaH)

    // ── C-scan color-mapped thickness image ───────────────────────────────
    const cellW = scanAreaW / GRID_RESOLUTION
    const cellH = scanAreaH / GRID_RESOLUTION

    for (let row = 0; row < GRID_RESOLUTION; row++) {
      for (let col = 0; col < GRID_RESOLUTION; col++) {
        const cell = cscanGrid[row][col]
        if (cell.count === 0) continue

        // Map thickness to 0-1 within range
        const normalized =
          (cell.thickness - effectiveRange.min) / (effectiveRange.max - effectiveRange.min)
        const color = interpolateColor(colorStops, 1 - normalized) // Inverted: thin = hot color

        const x = scanAreaX + col * cellW
        const y = scanAreaY + row * cellH

        ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, 0.85)`
        ctx.fillRect(x, y, cellW + 0.5, cellH + 0.5) // +0.5 to avoid gaps
      }
    }

    // ── Coverage quality overlay ──────────────────────────────────────────
    if (showCoverageMap) {
      for (let row = 0; row < GRID_RESOLUTION; row++) {
        for (let col = 0; col < GRID_RESOLUTION; col++) {
          const cell = cscanGrid[row][col]
          if (cell.count > 0) continue // Already scanned

          // Unscanned cells get a subtle pattern to show gaps
          const x = scanAreaX + col * cellW
          const y = scanAreaY + row * cellH

          // Checkerboard pattern for unscanned
          if ((row + col) % 2 === 0) {
            ctx.fillStyle = "rgba(60, 40, 40, 0.2)"
            ctx.fillRect(x, y, cellW, cellH)
          }
        }
      }
    }

    // ── Measurement grid with units ───────────────────────────────────────
    const gridDivisions = 8
    const majorGridSpacing = scanAreaW / gridDivisions

    // Major grid lines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)"
    ctx.lineWidth = 1
    for (let i = 0; i <= gridDivisions; i++) {
      const x = scanAreaX + i * majorGridSpacing
      ctx.beginPath()
      ctx.moveTo(x, scanAreaY)
      ctx.lineTo(x, scanAreaY + scanAreaH)
      ctx.stroke()

      const y = scanAreaY + i * majorGridSpacing
      ctx.beginPath()
      ctx.moveTo(scanAreaX, y)
      ctx.lineTo(scanAreaX + scanAreaW, y)
      ctx.stroke()
    }

    // Minor grid lines (half-divisions)
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)"
    const minorSpacing = majorGridSpacing / 2
    for (let i = 0; i < gridDivisions * 2; i++) {
      if (i % 2 === 0) continue
      const x = scanAreaX + i * minorSpacing
      ctx.beginPath()
      ctx.moveTo(x, scanAreaY)
      ctx.lineTo(x, scanAreaY + scanAreaH)
      ctx.stroke()

      const y = scanAreaY + i * minorSpacing
      ctx.beginPath()
      ctx.moveTo(scanAreaX, y)
      ctx.lineTo(scanAreaX + scanAreaW, y)
      ctx.stroke()
    }

    // ── Axis labels with measurement units ────────────────────────────────
    ctx.fillStyle = "rgba(180, 190, 200, 0.7)"
    ctx.font = "9px monospace"

    // X-axis (bottom)
    for (let i = 0; i <= gridDivisions; i++) {
      const x = scanAreaX + i * majorGridSpacing
      const dimValue = (i / gridDivisions) * displayWidth
      ctx.textAlign = "center"
      ctx.fillText(dimValue.toFixed(1), x, CANVAS_SIZE + 14)
    }
    // X-axis title
    ctx.font = "10px monospace"
    ctx.textAlign = "center"
    ctx.fillText(
      units === "in" ? "X (inches)" : "X (mm)",
      scanAreaX + scanAreaW / 2,
      CANVAS_SIZE + 25,
    )

    // Y-axis (left side)
    ctx.font = "9px monospace"
    for (let i = 0; i <= gridDivisions; i++) {
      const y = scanAreaY + i * majorGridSpacing
      const dimValue = (i / gridDivisions) * displayHeight
      ctx.textAlign = "right"
      ctx.fillText(dimValue.toFixed(1), scanAreaX - 3, y + 3)
    }
    // Y-axis title
    ctx.save()
    ctx.translate(10, CANVAS_SIZE / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.font = "10px monospace"
    ctx.textAlign = "center"
    ctx.fillText(units === "in" ? "Y (inches)" : "Y (mm)", 0, 0)
    ctx.restore()

    // ── Indication zones (hidden flaw regions -- very subtle hints) ──────
    indicationZones.forEach((zone) => {
      const x = scanAreaX + (zone.x / 100) * scanAreaW
      const y = scanAreaY + (zone.y / 100) * scanAreaH
      const w = (zone.width / 100) * scanAreaW
      const h = (zone.height / 100) * scanAreaH

      // Extremely subtle surface texture hint
      ctx.fillStyle = "rgba(255, 255, 255, 0.015)"
      ctx.fillRect(x, y, w, h)
    })

    // ── Detected indication markers ───────────────────────────────────────
    if (showIndications && detectedIndications.length > 0) {
      detectedIndications.forEach((ind, idx) => {
        const cx = scanAreaX + (ind.centerX / 100) * scanAreaW
        const cy = scanAreaY + (ind.centerY / 100) * scanAreaH
        const w = (ind.estimatedWidth / 100) * scanAreaW
        const h = (ind.estimatedHeight / 100) * scanAreaH

        // Bounding box
        const boxColor =
          ind.severity === "critical"
            ? "rgba(255, 60, 60, 0.8)"
            : ind.severity === "warning"
              ? "rgba(255, 180, 40, 0.7)"
              : "rgba(100, 180, 255, 0.6)"

        ctx.strokeStyle = boxColor
        ctx.lineWidth = 1.5
        ctx.setLineDash([4, 3])
        ctx.strokeRect(cx - w / 2, cy - h / 2, w, h)
        ctx.setLineDash([])

        // Crosshair at center
        ctx.strokeStyle = boxColor
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(cx - 6, cy)
        ctx.lineTo(cx + 6, cy)
        ctx.moveTo(cx, cy - 6)
        ctx.lineTo(cx, cy + 6)
        ctx.stroke()

        // Label
        ctx.fillStyle = boxColor
        ctx.font = "bold 9px monospace"
        ctx.textAlign = "left"

        const sizeW = units === "in"
          ? ((ind.estimatedWidth / 100) * surfaceWidth / 25.4).toFixed(2) + '"'
          : ((ind.estimatedWidth / 100) * surfaceWidth).toFixed(1) + "mm"
        const sizeH = units === "in"
          ? ((ind.estimatedHeight / 100) * surfaceHeight / 25.4).toFixed(2) + '"'
          : ((ind.estimatedHeight / 100) * surfaceHeight).toFixed(1) + "mm"

        const thkDisplay = units === "in"
          ? (ind.minThickness / 25.4).toFixed(3) + '"'
          : ind.minThickness.toFixed(2) + "mm"

        ctx.fillText(
          `#${idx + 1} ${sizeW}x${sizeH}`,
          cx + w / 2 + 3,
          cy - h / 2 + 4,
        )
        ctx.fillText(
          `min: ${thkDisplay}`,
          cx + w / 2 + 3,
          cy - h / 2 + 14,
        )

        // Severity icon
        if (ind.severity === "critical") {
          // Warning triangle
          ctx.fillStyle = "rgba(255, 60, 60, 0.9)"
          ctx.beginPath()
          ctx.moveTo(cx - w / 2 - 2, cy - h / 2 + 10)
          ctx.lineTo(cx - w / 2 - 8, cy - h / 2 + 0)
          ctx.lineTo(cx - w / 2 - 14, cy - h / 2 + 10)
          ctx.closePath()
          ctx.fill()
          ctx.fillStyle = "#1a1d25"
          ctx.font = "bold 7px monospace"
          ctx.textAlign = "center"
          ctx.fillText("!", cx - w / 2 - 8, cy - h / 2 + 9)
        }
      })
    }

    // ── Scan trail (recent positions as connected path) ───────────────────
    if (trail.length > 1) {
      const now = Date.now()

      for (let i = 1; i < trail.length; i++) {
        const prev = trail[i - 1]
        const curr = trail[i]
        const age = now - curr.timestamp
        const opacity = Math.max(0, 1 - age / 8000) * 0.6

        if (opacity <= 0) continue

        // Color based on thickness deviation from nominal
        const deviation = Math.abs(curr.thickness - nominalThickness)
        const deviationPercent = deviation / nominalThickness

        let color: string
        if (deviationPercent < 0.1) {
          color = `rgba(100, 220, 180, ${opacity})`
        } else if (deviationPercent < 0.2) {
          color = `rgba(220, 200, 60, ${opacity})`
        } else if (deviationPercent < 0.3) {
          color = `rgba(240, 140, 40, ${opacity})`
        } else {
          color = `rgba(240, 60, 60, ${opacity})`
        }

        ctx.strokeStyle = color
        ctx.lineWidth = 2.5
        ctx.lineCap = "round"
        ctx.beginPath()
        const prevCoords = toCanvasCoords(prev)
        const currCoords = toCanvasCoords(curr)
        ctx.moveTo(prevCoords.x, prevCoords.y)
        ctx.lineTo(currCoords.x, currCoords.y)
        ctx.stroke()
      }
    }

    // ── Transducer position ───────────────────────────────────────────────
    const transducerPos = toCanvasCoords(position)

    // Transducer scanning glow
    if (isScanning && !frozen) {
      const gradient = ctx.createRadialGradient(
        transducerPos.x,
        transducerPos.y,
        0,
        transducerPos.x,
        transducerPos.y,
        TRANSDUCER_SIZE,
      )
      gradient.addColorStop(0, "rgba(100, 200, 180, 0.4)")
      gradient.addColorStop(1, "rgba(100, 200, 180, 0)")
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(transducerPos.x, transducerPos.y, TRANSDUCER_SIZE, 0, Math.PI * 2)
      ctx.fill()
    }

    // Transducer body
    ctx.fillStyle = frozen ? "#4a4d55" : "#3a8f7d"
    ctx.beginPath()
    ctx.arc(transducerPos.x, transducerPos.y, TRANSDUCER_SIZE / 2, 0, Math.PI * 2)
    ctx.fill()

    // Transducer border
    ctx.strokeStyle = frozen ? "#5a5d65" : "#4db89d"
    ctx.lineWidth = 2
    ctx.stroke()

    // Center dot
    ctx.fillStyle = frozen ? "#6a6d75" : "#6dd8b5"
    ctx.beginPath()
    ctx.arc(transducerPos.x, transducerPos.y, 3, 0, Math.PI * 2)
    ctx.fill()

    // ── Color scale legend (right side) ───────────────────────────────────
    const legendX = scanAreaX + scanAreaW + 8
    const legendY = scanAreaY + 20
    const legendH = scanAreaH - 40
    const legendW = 16

    // Draw gradient bar
    for (let i = 0; i < legendH; i++) {
      const normalized = i / legendH
      const color = interpolateColor(colorStops, normalized)
      ctx.fillStyle = `rgb(${color.r}, ${color.g}, ${color.b})`
      ctx.fillRect(legendX, legendY + i, legendW, 1.5)
    }

    // Legend border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)"
    ctx.lineWidth = 1
    ctx.strokeRect(legendX, legendY, legendW, legendH)

    // Legend labels
    ctx.fillStyle = "rgba(180, 190, 200, 0.8)"
    ctx.font = "8px monospace"
    ctx.textAlign = "left"

    const legendSteps = 5
    for (let i = 0; i <= legendSteps; i++) {
      const y = legendY + (i / legendSteps) * legendH
      const thkVal = effectiveRange.max - (i / legendSteps) * (effectiveRange.max - effectiveRange.min)
      const displayVal = units === "in" ? thkVal / 25.4 : thkVal
      ctx.fillText(displayVal.toFixed(units === "in" ? 3 : 1), legendX + legendW + 3, y + 3)
    }

    // Legend title
    ctx.save()
    ctx.translate(legendX + legendW + 38, legendY + legendH / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.font = "9px monospace"
    ctx.textAlign = "center"
    ctx.fillText(`Thickness (${units})`, 0, 0)
    ctx.restore()

    // ── Scan area border ──────────────────────────────────────────────────
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)"
    ctx.lineWidth = 1
    ctx.strokeRect(scanAreaX + 0.5, scanAreaY + 0.5, scanAreaW - 1, scanAreaH - 1)
  }, [
    position,
    trail,
    indicationZones,
    nominalThickness,
    isScanning,
    frozen,
    toCanvasCoords,
    cscanGrid,
    colorScale,
    effectiveRange,
    showCoverageMap,
    showIndications,
    detectedIndications,
    units,
    displayWidth,
    displayHeight,
    surfaceWidth,
    surfaceHeight,
  ])

  return (
    <div className="flex flex-col gap-2">
      {/* Header with info */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">C-Scan Plan View</span>
        <span className="text-xs text-muted-foreground font-mono">
          {displayWidth.toFixed(1)}{unitLabel} x {displayHeight.toFixed(1)}{unitLabel}
        </span>
      </div>

      <div
        ref={containerRef}
        className={`relative rounded-lg overflow-hidden border ${
          frozen ? "border-muted" : "border-border"
        } ${frozen ? "opacity-70" : ""}`}
        style={{ width: TOTAL_WIDTH, height: TOTAL_HEIGHT }}
      >
        <canvas
          ref={canvasRef}
          width={TOTAL_WIDTH}
          height={TOTAL_HEIGHT}
          className="scan-surface"
          onMouseMove={handleMouseMove}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => {
            setIsHovering(false)
            onScanEnd()
          }}
        />

        {/* Custom cursor overlay */}
        {isHovering && !frozen && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${AXIS_LABEL_SIZE + (position.x / 100) * CANVAS_SIZE}px`,
              top: `${(position.y / 100) * CANVAS_SIZE}px`,
              transform: "translate(-50%, -50%)",
            }}
          >
            <div className="w-8 h-8 rounded-full border-2 border-primary/50 animate-pulse" />
          </div>
        )}

        {frozen && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/40 backdrop-blur-[1px]">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Frozen</span>
          </div>
        )}
      </div>

      {/* Position and scan info readout */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono text-muted-foreground">
        <span>
          X: {((position.x / 100) * displayWidth).toFixed(2)}{unitLabel}
        </span>
        <span>
          Y: {((position.y / 100) * displayHeight).toFixed(2)}{unitLabel}
        </span>
        <span>
          Step: {stepDisplay.toFixed(units === "in" ? 3 : 1)}{unitLabel}
        </span>
        <span
          className={
            coverageStats.percentage > 80
              ? "text-green-400"
              : coverageStats.percentage > 50
                ? "text-yellow-400"
                : "text-red-400"
          }
        >
          Coverage: {coverageStats.percentage.toFixed(0)}%
        </span>
      </div>

      {/* Indication summary */}
      {showIndications && detectedIndications.length > 0 && (
        <div className="rounded border border-border bg-secondary/30 px-2 py-1.5">
          <div className="text-xs font-medium text-muted-foreground mb-1">
            Indications: {detectedIndications.length}
          </div>
          <div className="flex flex-col gap-0.5">
            {detectedIndications.slice(0, 4).map((ind, idx) => {
              const thkDisplay = units === "in"
                ? (ind.minThickness / 25.4).toFixed(3) + '"'
                : ind.minThickness.toFixed(2) + " mm"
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
                  #{idx + 1}: min {thkDisplay} ({ind.severity})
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
