"use client"

import type React from "react"
import { useRef, useEffect, useCallback, useState, useMemo } from "react"
import {
  type CorrosionMap,
  type ContourData,
  type ThicknessStatistics,
  type MinThicknessResult,
  type PitData,
  type MAWPResult,
  type FCAResult,
  type CorrosionRate,
  type RemainingLife,
  type SeverityZone,
  findMinimumThickness,
  calculateThicknessStatistics,
  interpolateContour,
  calculateMAWP,
  calculateFCA,
  calculateMapCorrosionRate,
  calculateRemainingLife,
  calculateRemainingLifeGrid,
  calculateAreaAssessment,
  analyzePits,
  classifySeverity,
  getSeverityColor,
  getSeverityLabel,
  extractCrossSectionProfile,
  exportThicknessReport,
  generateDemoCorrosionMap,
} from "@/lib/ut-corrosion"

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
// Component props
// ---------------------------------------------------------------------------

interface CorrosionMapDisplayProps {
  /** The corrosion map data. If not provided, uses built-in demo data. */
  map?: CorrosionMap
  /** Callback when map data changes */
  onMapChange?: (map: CorrosionMap) => void
  /** Color scale to use */
  colorScale?: ColorScaleType
  /** Show contour isolines */
  showContourLines?: boolean
  /** Contour isoline interval (mm) */
  contourInterval?: number
  /** Show the measurement grid overlay with readings */
  showGridOverlay?: boolean
  /** Show CML markers */
  showCMLMarkers?: boolean
  /** Show remaining life overlay instead of thickness */
  showRemainingLife?: boolean
  /** Show component outline */
  showComponentOutline?: boolean
  /** Show statistics panel */
  showStatistics?: boolean
  /** Corrosion rate override (mm/year) -- if not provided, calculated from map data */
  corrosionRate?: number
  /** Inspection interval for FCA (years) */
  inspectionInterval?: number
  /** Width of the canvas in CSS pixels */
  width?: number
  /** Height of the canvas in CSS pixels */
  height?: number
}

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------

const LEGEND_WIDTH = 60
const AXIS_MARGIN_LEFT = 44
const AXIS_MARGIN_TOP = 12
const AXIS_MARGIN_BOTTOM = 36
const AXIS_MARGIN_RIGHT = 8
const STATS_PANEL_WIDTH = 280

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CorrosionMapDisplay({
  map: externalMap,
  onMapChange,
  colorScale = "traffic-light",
  showContourLines = true,
  contourInterval = 0.5,
  showGridOverlay = true,
  showCMLMarkers = true,
  showRemainingLife = false,
  showComponentOutline = true,
  showStatistics = true,
  corrosionRate: externalCorrosionRate,
  inspectionInterval = 3,
  width = 900,
  height = 620,
}: CorrosionMapDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Internal demo map if none provided
  const [internalMap] = useState<CorrosionMap>(() => generateDemoCorrosionMap())
  const map = externalMap ?? internalMap

  // View state
  const [zoom, setZoom] = useState(1)
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [panStart, setPanStart] = useState({ x: 0, y: 0 })
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null)
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null)

  // Cross-section profile mode
  const [profileMode, setProfileMode] = useState(false)
  const [profileStart, setProfileStart] = useState<{ row: number; col: number } | null>(null)
  const [profileEnd, setProfileEnd] = useState<{ row: number; col: number } | null>(null)
  const [profileData, setProfileData] = useState<
    { distance: number; thickness: number; row: number; col: number }[] | null
  >(null)

  // Display options state
  const [activeColorScale, setActiveColorScale] = useState<ColorScaleType>(colorScale)
  const [contourEnabled, setContourEnabled] = useState(showContourLines)
  const [gridEnabled, setGridEnabled] = useState(showGridOverlay)
  const [cmlEnabled, setCmlEnabled] = useState(showCMLMarkers)
  const [lifeEnabled, setLifeEnabled] = useState(showRemainingLife)
  const [outlineEnabled, setOutlineEnabled] = useState(showComponentOutline)
  const [statsEnabled, setStatsEnabled] = useState(showStatistics)

  // ---------------------------------------------------------------------------
  // Computed data
  // ---------------------------------------------------------------------------

  const stats = useMemo<ThicknessStatistics | null>(
    () => calculateThicknessStatistics(map),
    [map],
  )

  const minResult = useMemo<MinThicknessResult | null>(
    () => findMinimumThickness(map),
    [map],
  )

  const contourData = useMemo<ContourData>(() => {
    const resolution = Math.max(map.rows, map.cols) * 4
    const intervals: number[] = []
    if (stats) {
      let v = Math.floor(stats.min / contourInterval) * contourInterval
      while (v <= stats.max + contourInterval) {
        intervals.push(v)
        v += contourInterval
      }
    }
    return interpolateContour(map, resolution, intervals)
  }, [map, contourInterval, stats])

  const rateData = useMemo<CorrosionRate | null>(
    () => calculateMapCorrosionRate(map),
    [map],
  )

  const effectiveRate = externalCorrosionRate ?? rateData?.shortTermRate ?? 0.3

  const mawpResult = useMemo<MAWPResult>(
    () => calculateMAWP(map),
    [map],
  )

  const fcaResult = useMemo<FCAResult>(
    () => calculateFCA(map, effectiveRate, inspectionInterval),
    [map, effectiveRate, inspectionInterval],
  )

  const lifeResult = useMemo<RemainingLife | null>(() => {
    if (!minResult) return null
    return calculateRemainingLife(
      minResult.thickness,
      map.retirementThickness,
      effectiveRate,
      map.inspectionDate,
    )
  }, [minResult, map, effectiveRate])

  const remainingLifeGrid = useMemo(
    () => calculateRemainingLifeGrid(map, effectiveRate),
    [map, effectiveRate],
  )

  const pits = useMemo<PitData[]>(
    () => analyzePits(map, 0.5),
    [map],
  )

  const areaAssessment = useMemo(
    () => calculateAreaAssessment(map),
    [map],
  )

  // ---------------------------------------------------------------------------
  // Canvas geometry helpers
  // ---------------------------------------------------------------------------

  const canvasWidth = width + (statsEnabled ? STATS_PANEL_WIDTH : 0)
  const canvasHeight = height

  const mapAreaLeft = AXIS_MARGIN_LEFT
  const mapAreaTop = AXIS_MARGIN_TOP
  const mapAreaWidth = width - AXIS_MARGIN_LEFT - LEGEND_WIDTH - AXIS_MARGIN_RIGHT
  const mapAreaHeight = height - AXIS_MARGIN_TOP - AXIS_MARGIN_BOTTOM

  /** Convert grid (row,col) to canvas pixel coordinates */
  const gridToCanvas = useCallback(
    (row: number, col: number): { x: number; y: number } => {
      const x = mapAreaLeft + (col / map.cols) * mapAreaWidth
      const y = mapAreaTop + (row / map.rows) * mapAreaHeight
      return {
        x: (x + panOffset.x) * zoom,
        y: (y + panOffset.y) * zoom,
      }
    },
    [map.rows, map.cols, mapAreaWidth, mapAreaHeight, zoom, panOffset],
  )

  /** Convert canvas pixel to grid (row,col) */
  const canvasToGrid = useCallback(
    (cx: number, cy: number): { row: number; col: number } => {
      const x = cx / zoom - panOffset.x
      const y = cy / zoom - panOffset.y
      const col = Math.floor(((x - mapAreaLeft) / mapAreaWidth) * map.cols)
      const row = Math.floor(((y - mapAreaTop) / mapAreaHeight) * map.rows)
      return { row, col }
    },
    [map.rows, map.cols, mapAreaWidth, mapAreaHeight, zoom, panOffset],
  )

  // ---------------------------------------------------------------------------
  // Mouse handlers
  // ---------------------------------------------------------------------------

  const getCanvasCoords = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>): { x: number; y: number } => {
      const canvas = canvasRef.current
      if (!canvas) return { x: 0, y: 0 }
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
      const coords = getCanvasCoords(e)
      setMousePos(coords)

      if (isPanning) {
        const dx = (e.movementX) / zoom
        const dy = (e.movementY) / zoom
        setPanOffset((prev) => ({ x: prev.x + dx, y: prev.y + dy }))
      }
    },
    [getCanvasCoords, isPanning, zoom],
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        // Middle click or Alt+click: start panning
        setIsPanning(true)
        setPanStart(getCanvasCoords(e))
        e.preventDefault()
        return
      }

      if (e.button === 0) {
        const coords = getCanvasCoords(e)
        const grid = canvasToGrid(coords.x, coords.y)

        if (profileMode) {
          if (!profileStart) {
            setProfileStart(grid)
          } else {
            setProfileEnd(grid)
            const profile = extractCrossSectionProfile(
              map,
              profileStart.row,
              profileStart.col,
              grid.row,
              grid.col,
            )
            setProfileData(profile)
            setProfileStart(null)
          }
        } else {
          if (grid.row >= 0 && grid.row < map.rows && grid.col >= 0 && grid.col < map.cols) {
            setSelectedCell(grid)
          }
        }
      }
    },
    [getCanvasCoords, canvasToGrid, profileMode, profileStart, map],
  )

  const handleMouseUp = useCallback(() => {
    setIsPanning(false)
  }, [])

  const handleMouseLeave = useCallback(() => {
    setMousePos(null)
    setIsPanning(false)
  }, [])

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault()
      const delta = e.deltaY > 0 ? 0.9 : 1.1
      setZoom((prev) => Math.max(0.5, Math.min(5, prev * delta)))
    },
    [],
  )

  // ---------------------------------------------------------------------------
  // Export handler
  // ---------------------------------------------------------------------------

  const handleExport = useCallback(() => {
    const report = exportThicknessReport(map)
    const blob = new Blob([report], { type: "text/plain" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `thickness-report-${map.id}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }, [map])

  // ---------------------------------------------------------------------------
  // Canvas rendering
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const colorStops = COLOR_SCALES[activeColorScale]
    const thicknessMin = contourData.minThickness
    const thicknessMax = contourData.maxThickness
    const thicknessRange = thicknessMax - thicknessMin || 1

    // ---- Clear ----
    ctx.fillStyle = "#12141a"
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)

    ctx.save()
    ctx.scale(zoom, zoom)
    ctx.translate(panOffset.x, panOffset.y)

    // ---- Map area background ----
    ctx.fillStyle = "#1e2028"
    ctx.fillRect(mapAreaLeft, mapAreaTop, mapAreaWidth, mapAreaHeight)

    // ---- 2D contour map (interpolated) ----
    const contourCellW = mapAreaWidth / contourData.cols
    const contourCellH = mapAreaHeight / contourData.rows

    if (!lifeEnabled) {
      // Thickness color map
      for (let r = 0; r < contourData.rows; r++) {
        for (let c = 0; c < contourData.cols; c++) {
          const val = contourData.grid[r][c]
          // Normalize: thick (nominal) = 0 (cool/safe), thin = 1 (hot/danger)
          const norm = 1 - (val - thicknessMin) / thicknessRange
          const color = interpolateColor(colorStops, norm)
          ctx.fillStyle = `rgb(${color.r},${color.g},${color.b})`
          ctx.fillRect(
            mapAreaLeft + c * contourCellW,
            mapAreaTop + r * contourCellH,
            contourCellW + 0.5,
            contourCellH + 0.5,
          )
        }
      }
    } else {
      // Remaining life color map
      const gridCellW = mapAreaWidth / map.cols
      const gridCellH = mapAreaHeight / map.rows

      for (let r = 0; r < map.rows; r++) {
        for (let c = 0; c < map.cols; c++) {
          const life = remainingLifeGrid[r][c]
          if (life === null) continue

          // Color: 0 years = red, 5 years = yellow, 10+ years = green
          let norm: number
          if (life <= 0) norm = 1
          else if (life >= 10) norm = 0
          else norm = 1 - life / 10

          const color = interpolateColor(COLOR_SCALES["traffic-light"], norm)
          ctx.fillStyle = `rgb(${color.r},${color.g},${color.b})`
          ctx.fillRect(
            mapAreaLeft + c * gridCellW,
            mapAreaTop + r * gridCellH,
            gridCellW + 0.5,
            gridCellH + 0.5,
          )
        }
      }
    }

    // ---- Component outline ----
    if (outlineEnabled) {
      ctx.strokeStyle = "rgba(200, 210, 220, 0.4)"
      ctx.lineWidth = 2
      ctx.setLineDash([6, 4])

      if (map.componentType === "pipe") {
        // Draw pipe circumference arc indicators
        ctx.beginPath()
        ctx.moveTo(mapAreaLeft, mapAreaTop)
        ctx.lineTo(mapAreaLeft + mapAreaWidth, mapAreaTop)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(mapAreaLeft, mapAreaTop + mapAreaHeight)
        ctx.lineTo(mapAreaLeft + mapAreaWidth, mapAreaTop + mapAreaHeight)
        ctx.stroke()

        // Arc ends
        const arcR = mapAreaHeight * 0.08
        ctx.beginPath()
        ctx.arc(mapAreaLeft, mapAreaTop + mapAreaHeight / 2, arcR, -Math.PI / 2, Math.PI / 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(mapAreaLeft + mapAreaWidth, mapAreaTop + mapAreaHeight / 2, arcR, Math.PI / 2, -Math.PI / 2)
        ctx.stroke()
      } else if (map.componentType === "vessel-head") {
        // Elliptical head
        ctx.beginPath()
        ctx.ellipse(
          mapAreaLeft + mapAreaWidth / 2,
          mapAreaTop + mapAreaHeight / 2,
          mapAreaWidth / 2,
          mapAreaHeight / 2,
          0, 0, Math.PI * 2,
        )
        ctx.stroke()
      } else {
        // Rectangular plate outline
        ctx.strokeRect(mapAreaLeft, mapAreaTop, mapAreaWidth, mapAreaHeight)
      }

      ctx.setLineDash([])
    }

    // ---- Contour lines (isolines) ----
    if (contourEnabled && !lifeEnabled) {
      ctx.lineWidth = 0.8

      for (const isoline of contourData.isolines) {
        // Color based on thickness: thin = more visible red, thick = subtle green
        const norm = 1 - (isoline.value - thicknessMin) / thicknessRange
        const alpha = 0.4 + norm * 0.3

        if (norm > 0.6) {
          ctx.strokeStyle = `rgba(255, 100, 80, ${alpha})`
        } else if (norm > 0.3) {
          ctx.strokeStyle = `rgba(220, 200, 60, ${alpha})`
        } else {
          ctx.strokeStyle = `rgba(100, 200, 140, ${alpha})`
        }

        for (const segment of isoline.segments) {
          if (segment.length < 2) continue
          ctx.beginPath()
          const p0x = mapAreaLeft + (segment[0][1] / contourData.cols) * mapAreaWidth
          const p0y = mapAreaTop + (segment[0][0] / contourData.rows) * mapAreaHeight
          ctx.moveTo(p0x, p0y)

          for (let i = 1; i < segment.length; i++) {
            const px = mapAreaLeft + (segment[i][1] / contourData.cols) * mapAreaWidth
            const py = mapAreaTop + (segment[i][0] / contourData.rows) * mapAreaHeight
            ctx.lineTo(px, py)
          }
          ctx.stroke()
        }
      }
    }

    // ---- Grid overlay with readings ----
    if (gridEnabled) {
      const gridCellW = mapAreaWidth / map.cols
      const gridCellH = mapAreaHeight / map.rows

      // Grid lines
      ctx.strokeStyle = "rgba(255, 255, 255, 0.06)"
      ctx.lineWidth = 0.5

      for (let r = 0; r <= map.rows; r++) {
        const y = mapAreaTop + r * gridCellH
        ctx.beginPath()
        ctx.moveTo(mapAreaLeft, y)
        ctx.lineTo(mapAreaLeft + mapAreaWidth, y)
        ctx.stroke()
      }
      for (let c = 0; c <= map.cols; c++) {
        const x = mapAreaLeft + c * gridCellW
        ctx.beginPath()
        ctx.moveTo(x, mapAreaTop)
        ctx.lineTo(x, mapAreaTop + mapAreaHeight)
        ctx.stroke()
      }

      // Thickness readings at grid points (only when zoomed in enough)
      if (zoom >= 0.8 && gridCellW * zoom > 28) {
        ctx.font = `${Math.max(7, Math.min(10, gridCellW * 0.4))}px monospace`
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"

        for (let r = 0; r < map.rows; r++) {
          for (let c = 0; c < map.cols; c++) {
            const cell = map.grid[r][c]
            if (!cell.hasData) continue

            const cx = mapAreaLeft + (c + 0.5) * gridCellW
            const cy = mapAreaTop + (r + 0.5) * gridCellH

            // Text color based on severity
            const severity = classifySeverity(cell.thickness, map.nominalThickness, map.severityThresholds)
            const sevColor = getSeverityColor(severity)

            ctx.fillStyle = sevColor
            ctx.globalAlpha = 0.9

            if (lifeEnabled) {
              const life = remainingLifeGrid[r][c]
              if (life !== null) {
                ctx.fillText(life.toFixed(1), cx, cy)
              }
            } else {
              ctx.fillText(cell.thickness.toFixed(1), cx, cy)
            }

            ctx.globalAlpha = 1
          }
        }
      }
    }

    // ---- Minimum thickness marker (crosshair) ----
    if (minResult) {
      const gridCellW = mapAreaWidth / map.cols
      const gridCellH = mapAreaHeight / map.rows
      const mx = mapAreaLeft + (minResult.col + 0.5) * gridCellW
      const my = mapAreaTop + (minResult.row + 0.5) * gridCellH
      const crossSize = Math.min(gridCellW, gridCellH) * 1.5

      // Pulsing glow
      ctx.strokeStyle = "rgba(255, 50, 50, 0.8)"
      ctx.lineWidth = 2

      // Crosshair
      ctx.beginPath()
      ctx.moveTo(mx - crossSize, my)
      ctx.lineTo(mx - crossSize * 0.3, my)
      ctx.moveTo(mx + crossSize * 0.3, my)
      ctx.lineTo(mx + crossSize, my)
      ctx.moveTo(mx, my - crossSize)
      ctx.lineTo(mx, my - crossSize * 0.3)
      ctx.moveTo(mx, my + crossSize * 0.3)
      ctx.lineTo(mx, my + crossSize)
      ctx.stroke()

      // Circle
      ctx.beginPath()
      ctx.arc(mx, my, crossSize * 0.5, 0, Math.PI * 2)
      ctx.stroke()

      // Label
      ctx.fillStyle = "rgba(255, 50, 50, 0.95)"
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.textBaseline = "bottom"
      ctx.fillText(
        `MIN: ${minResult.thickness.toFixed(2)} mm`,
        mx + crossSize + 4,
        my - 2,
      )
      ctx.font = "9px monospace"
      ctx.fillStyle = "rgba(255, 120, 100, 0.8)"
      ctx.textBaseline = "top"
      ctx.fillText(
        `${minResult.wallLossPercent.toFixed(1)}% loss`,
        mx + crossSize + 4,
        my + 2,
      )
    }

    // ---- CML markers ----
    if (cmlEnabled) {
      const gridCellW = mapAreaWidth / map.cols
      const gridCellH = mapAreaHeight / map.rows

      for (const cml of map.cmlPoints) {
        const cx = mapAreaLeft + (cml.col + 0.5) * gridCellW
        const cy = mapAreaTop + (cml.row + 0.5) * gridCellH
        const markerR = 6

        // Marker circle
        const sevColor = getSeverityColor(cml.severity)
        ctx.fillStyle = sevColor
        ctx.strokeStyle = "rgba(255, 255, 255, 0.8)"
        ctx.lineWidth = 1.5

        ctx.beginPath()
        ctx.arc(cx, cy, markerR, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()

        // Trend arrow
        if (cml.corrosionRate !== null && cml.corrosionRate > 0) {
          const arrowLen = Math.min(20, cml.corrosionRate * 30)
          ctx.strokeStyle = sevColor
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(cx + markerR + 3, cy)
          ctx.lineTo(cx + markerR + 3 + arrowLen, cy + arrowLen * 0.5)
          ctx.stroke()
          // Arrowhead
          ctx.beginPath()
          ctx.moveTo(cx + markerR + 3 + arrowLen, cy + arrowLen * 0.5)
          ctx.lineTo(cx + markerR + arrowLen - 2, cy + arrowLen * 0.5 - 4)
          ctx.moveTo(cx + markerR + 3 + arrowLen, cy + arrowLen * 0.5)
          ctx.lineTo(cx + markerR + arrowLen - 2, cy + arrowLen * 0.5 + 3)
          ctx.stroke()
        }

        // Label
        ctx.fillStyle = "rgba(220, 230, 240, 0.9)"
        ctx.font = "bold 8px monospace"
        ctx.textAlign = "center"
        ctx.textBaseline = "bottom"
        ctx.fillText(cml.label, cx, cy - markerR - 3)

        // Rate annotation if available
        if (cml.corrosionRate !== null) {
          ctx.fillStyle = "rgba(180, 190, 200, 0.7)"
          ctx.font = "7px monospace"
          ctx.textBaseline = "top"
          ctx.fillText(`${cml.corrosionRate.toFixed(2)} mm/yr`, cx, cy + markerR + 3)
        }
      }
    }

    // ---- Selected cell highlight ----
    if (selectedCell) {
      const gridCellW = mapAreaWidth / map.cols
      const gridCellH = mapAreaHeight / map.rows
      const sx = mapAreaLeft + selectedCell.col * gridCellW
      const sy = mapAreaTop + selectedCell.row * gridCellH

      ctx.strokeStyle = "rgba(100, 200, 255, 0.9)"
      ctx.lineWidth = 2
      ctx.strokeRect(sx + 1, sy + 1, gridCellW - 2, gridCellH - 2)

      // Info tooltip
      const cell = map.grid[selectedCell.row]?.[selectedCell.col]
      if (cell?.hasData) {
        const cellW = map.physicalWidth / map.cols
        const cellH = map.physicalHeight / map.rows
        const physX = (selectedCell.col + 0.5) * cellW
        const physY = (selectedCell.row + 0.5) * cellH

        const ttx = sx + gridCellW + 8
        const tty = sy
        const ttw = 160
        const tth = 80

        ctx.fillStyle = "rgba(20, 24, 32, 0.92)"
        ctx.strokeStyle = "rgba(100, 200, 255, 0.5)"
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.roundRect(ttx, tty, ttw, tth, 4)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = "rgba(220, 230, 240, 0.95)"
        ctx.font = "10px monospace"
        ctx.textAlign = "left"
        ctx.textBaseline = "top"

        const severity = classifySeverity(cell.thickness, map.nominalThickness, map.severityThresholds)
        const wallLoss = ((map.nominalThickness - cell.thickness) / map.nominalThickness * 100)

        ctx.fillText(`Thickness: ${cell.thickness.toFixed(2)} mm`, ttx + 6, tty + 6)
        ctx.fillText(`Wall Loss: ${wallLoss.toFixed(1)}%`, ttx + 6, tty + 20)
        ctx.fillText(`Position:  (${physX.toFixed(0)}, ${physY.toFixed(0)}) mm`, ttx + 6, tty + 34)
        ctx.fillStyle = getSeverityColor(severity)
        ctx.fillText(`Severity:  ${getSeverityLabel(severity)}`, ttx + 6, tty + 48)
        const life = remainingLifeGrid[selectedCell.row]?.[selectedCell.col]
        ctx.fillStyle = "rgba(220, 230, 240, 0.95)"
        ctx.fillText(`Rem. Life: ${life !== null ? life.toFixed(1) + " yr" : "N/A"}`, ttx + 6, tty + 62)
      }
    }

    // ---- Cross-section profile line ----
    if (profileStart && mousePos) {
      const startGridCellW = mapAreaWidth / map.cols
      const startGridCellH = mapAreaHeight / map.rows
      const sx = mapAreaLeft + (profileStart.col + 0.5) * startGridCellW
      const sy = mapAreaTop + (profileStart.row + 0.5) * startGridCellH
      const endCoords = canvasToGrid(mousePos.x / zoom - panOffset.x, mousePos.y / zoom - panOffset.y)
      const ex = mapAreaLeft + (endCoords.col + 0.5) * startGridCellW
      const ey = mapAreaTop + (endCoords.row + 0.5) * startGridCellH

      ctx.strokeStyle = "rgba(100, 200, 255, 0.7)"
      ctx.lineWidth = 2
      ctx.setLineDash([5, 3])
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(ex, ey)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // ---- Hover cursor with coordinates ----
    if (mousePos && !isPanning) {
      const raw = { x: mousePos.x / zoom - panOffset.x, y: mousePos.y / zoom - panOffset.y }
      const hGrid = canvasToGrid(mousePos.x, mousePos.y)

      if (
        hGrid.row >= 0 && hGrid.row < map.rows &&
        hGrid.col >= 0 && hGrid.col < map.cols
      ) {
        const gridCellW = mapAreaWidth / map.cols
        const gridCellH = mapAreaHeight / map.rows

        // Crosshair lines
        const hx = mapAreaLeft + (hGrid.col + 0.5) * gridCellW
        const hy = mapAreaTop + (hGrid.row + 0.5) * gridCellH

        ctx.strokeStyle = "rgba(160, 180, 200, 0.3)"
        ctx.lineWidth = 0.5
        ctx.setLineDash([3, 3])

        ctx.beginPath()
        ctx.moveTo(mapAreaLeft, hy)
        ctx.lineTo(mapAreaLeft + mapAreaWidth, hy)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(hx, mapAreaTop)
        ctx.lineTo(hx, mapAreaTop + mapAreaHeight)
        ctx.stroke()

        ctx.setLineDash([])
      }
    }

    // ---- Axis labels ----
    ctx.fillStyle = "rgba(160, 170, 180, 0.7)"
    ctx.strokeStyle = "rgba(160, 170, 180, 0.2)"
    ctx.lineWidth = 0.5

    // X-axis (bottom)
    const xSteps = Math.min(map.cols, 12)
    ctx.font = "9px monospace"
    ctx.textAlign = "center"
    ctx.textBaseline = "top"
    for (let i = 0; i <= xSteps; i++) {
      const x = mapAreaLeft + (i / xSteps) * mapAreaWidth
      const phys = (i / xSteps) * map.physicalWidth
      ctx.fillText(phys.toFixed(0), x, mapAreaTop + mapAreaHeight + 6)

      // Tick
      ctx.beginPath()
      ctx.moveTo(x, mapAreaTop + mapAreaHeight)
      ctx.lineTo(x, mapAreaTop + mapAreaHeight + 4)
      ctx.stroke()
    }
    ctx.font = "10px monospace"
    ctx.fillText("X (mm)", mapAreaLeft + mapAreaWidth / 2, mapAreaTop + mapAreaHeight + 20)

    // Y-axis (left)
    const ySteps = Math.min(map.rows, 10)
    ctx.textAlign = "right"
    ctx.textBaseline = "middle"
    ctx.font = "9px monospace"
    for (let i = 0; i <= ySteps; i++) {
      const y = mapAreaTop + (i / ySteps) * mapAreaHeight
      const phys = (i / ySteps) * map.physicalHeight
      ctx.fillText(phys.toFixed(0), mapAreaLeft - 6, y)

      ctx.beginPath()
      ctx.moveTo(mapAreaLeft - 3, y)
      ctx.lineTo(mapAreaLeft, y)
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(12, mapAreaTop + mapAreaHeight / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.font = "10px monospace"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("Y (mm)", 0, 0)
    ctx.restore()

    // ---- Color scale legend (right of map) ----
    const legendX = mapAreaLeft + mapAreaWidth + 14
    const legendY = mapAreaTop + 10
    const legendH = mapAreaHeight - 20
    const legendW = 18

    for (let i = 0; i < legendH; i++) {
      const norm = i / legendH
      if (lifeEnabled) {
        const color = interpolateColor(COLOR_SCALES["traffic-light"], norm)
        ctx.fillStyle = `rgb(${color.r},${color.g},${color.b})`
      } else {
        const color = interpolateColor(colorStops, norm)
        ctx.fillStyle = `rgb(${color.r},${color.g},${color.b})`
      }
      ctx.fillRect(legendX, legendY + i, legendW, 1.5)
    }

    ctx.strokeStyle = "rgba(200, 210, 220, 0.25)"
    ctx.lineWidth = 1
    ctx.strokeRect(legendX, legendY, legendW, legendH)

    // Legend labels
    ctx.fillStyle = "rgba(180, 190, 200, 0.85)"
    ctx.font = "8px monospace"
    ctx.textAlign = "left"
    const legendSteps = 6

    if (lifeEnabled) {
      for (let i = 0; i <= legendSteps; i++) {
        const y = legendY + (i / legendSteps) * legendH
        const val = 10 * (1 - i / legendSteps)
        ctx.fillText(`${val.toFixed(0)} yr`, legendX + legendW + 4, y + 3)
      }
    } else {
      for (let i = 0; i <= legendSteps; i++) {
        const y = legendY + (i / legendSteps) * legendH
        const val = thicknessMax - (i / legendSteps) * thicknessRange
        ctx.fillText(`${val.toFixed(1)}`, legendX + legendW + 4, y + 3)
      }
    }

    // Legend title
    ctx.save()
    ctx.translate(legendX + legendW + 46, legendY + legendH / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.font = "9px monospace"
    ctx.textAlign = "center"
    ctx.fillText(lifeEnabled ? "Life (years)" : "Thickness (mm)", 0, 0)
    ctx.restore()

    // ---- Map area border ----
    ctx.strokeStyle = "rgba(200, 210, 220, 0.2)"
    ctx.lineWidth = 1
    ctx.strokeRect(mapAreaLeft, mapAreaTop, mapAreaWidth, mapAreaHeight)

    ctx.restore() // End zoom/pan transform

    // ---- Statistics panel (right side, not affected by zoom/pan) ----
    if (statsEnabled) {
      drawStatisticsPanel(ctx, map, stats, minResult, mawpResult, fcaResult, lifeResult, rateData, effectiveRate, pits, areaAssessment, width, canvasHeight)
    }

    // ---- Cross-section profile overlay (bottom) ----
    if (profileData && profileData.length > 2) {
      drawProfileOverlay(ctx, profileData, map.nominalThickness, map.retirementThickness, canvasWidth, canvasHeight)
    }
  }, [
    map, contourData, stats, minResult, mawpResult, fcaResult, lifeResult, rateData, pits,
    areaAssessment, remainingLifeGrid, effectiveRate,
    activeColorScale, contourEnabled, gridEnabled, cmlEnabled, lifeEnabled, outlineEnabled, statsEnabled,
    zoom, panOffset, mousePos, selectedCell, profileStart, profileData, isPanning,
    canvasWidth, canvasHeight, mapAreaLeft, mapAreaTop, mapAreaWidth, mapAreaHeight,
    canvasToGrid, width,
  ])

  // ---------------------------------------------------------------------------
  // Profile overlay draw helper
  // ---------------------------------------------------------------------------

  function drawProfileOverlay(
    ctx: CanvasRenderingContext2D,
    profile: { distance: number; thickness: number }[],
    nominal: number,
    retirement: number,
    cw: number,
    ch: number,
  ) {
    const panelH = 120
    const panelY = ch - panelH - 8
    const panelX = 60
    const panelW = cw - 120

    // Background
    ctx.fillStyle = "rgba(16, 18, 24, 0.92)"
    ctx.strokeStyle = "rgba(100, 200, 255, 0.3)"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(panelX, panelY, panelW, panelH, 6)
    ctx.fill()
    ctx.stroke()

    // Title
    ctx.fillStyle = "rgba(200, 210, 220, 0.9)"
    ctx.font = "bold 10px monospace"
    ctx.textAlign = "left"
    ctx.textBaseline = "top"
    ctx.fillText("Cross-Section Profile", panelX + 8, panelY + 6)

    // Plot area
    const plotX = panelX + 50
    const plotY = panelY + 22
    const plotW = panelW - 70
    const plotH = panelH - 36

    const maxDist = profile[profile.length - 1].distance
    const thkMin = Math.min(...profile.map((p) => p.thickness)) - 0.5
    const thkMax = Math.max(nominal + 0.5, Math.max(...profile.map((p) => p.thickness)) + 0.5)
    const thkRange = thkMax - thkMin || 1

    // Nominal line
    const nomY = plotY + plotH - ((nominal - thkMin) / thkRange) * plotH
    ctx.strokeStyle = "rgba(100, 200, 100, 0.4)"
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(plotX, nomY)
    ctx.lineTo(plotX + plotW, nomY)
    ctx.stroke()

    // Retirement line
    const retY = plotY + plotH - ((retirement - thkMin) / thkRange) * plotH
    ctx.strokeStyle = "rgba(255, 80, 60, 0.4)"
    ctx.beginPath()
    ctx.moveTo(plotX, retY)
    ctx.lineTo(plotX + plotW, retY)
    ctx.stroke()
    ctx.setLineDash([])

    // Profile curve
    ctx.strokeStyle = "rgba(100, 200, 255, 0.9)"
    ctx.lineWidth = 1.5
    ctx.beginPath()

    for (let i = 0; i < profile.length; i++) {
      const x = plotX + (profile[i].distance / maxDist) * plotW
      const y = plotY + plotH - ((profile[i].thickness - thkMin) / thkRange) * plotH
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()

    // Fill below curve
    ctx.lineTo(plotX + plotW, plotY + plotH)
    ctx.lineTo(plotX, plotY + plotH)
    ctx.closePath()
    ctx.fillStyle = "rgba(100, 200, 255, 0.08)"
    ctx.fill()

    // Axis labels
    ctx.fillStyle = "rgba(160, 170, 180, 0.7)"
    ctx.font = "8px monospace"
    ctx.textAlign = "center"
    ctx.textBaseline = "top"
    ctx.fillText("0", plotX, plotY + plotH + 3)
    ctx.fillText(`${maxDist.toFixed(0)} mm`, plotX + plotW, plotY + plotH + 3)

    ctx.textAlign = "right"
    ctx.textBaseline = "middle"
    ctx.fillText(`${thkMax.toFixed(1)}`, plotX - 4, plotY)
    ctx.fillText(`${thkMin.toFixed(1)}`, plotX - 4, plotY + plotH)

    // Close button
    ctx.fillStyle = "rgba(200, 100, 100, 0.7)"
    ctx.font = "bold 10px monospace"
    ctx.textAlign = "right"
    ctx.textBaseline = "top"
    ctx.fillText("[X] Close", panelX + panelW - 8, panelY + 6)
  }

  // ---------------------------------------------------------------------------
  // Statistics panel draw helper
  // ---------------------------------------------------------------------------

  function drawStatisticsPanel(
    ctx: CanvasRenderingContext2D,
    map: CorrosionMap,
    stats: ThicknessStatistics | null,
    minResult: MinThicknessResult | null,
    mawp: MAWPResult,
    fca: FCAResult,
    life: RemainingLife | null,
    rate: CorrosionRate | null,
    effectiveRate: number,
    pits: PitData[],
    area: ReturnType<typeof calculateAreaAssessment>,
    baseWidth: number,
    ch: number,
  ) {
    const px = baseWidth + 4
    const py = 0
    const pw = STATS_PANEL_WIDTH - 8

    // Panel background
    ctx.fillStyle = "#14161e"
    ctx.fillRect(px, py, pw, ch)
    ctx.strokeStyle = "rgba(200, 210, 220, 0.1)"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px, py + ch)
    ctx.stroke()

    let y = py + 10
    const lineH = 14
    const sectionGap = 8

    const drawSectionHeader = (title: string) => {
      ctx.fillStyle = "rgba(100, 180, 240, 0.9)"
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.textBaseline = "top"
      ctx.fillText(title, px + 8, y)
      y += lineH + 2
      ctx.strokeStyle = "rgba(100, 180, 240, 0.2)"
      ctx.lineWidth = 0.5
      ctx.beginPath()
      ctx.moveTo(px + 8, y - 4)
      ctx.lineTo(px + pw - 8, y - 4)
      ctx.stroke()
    }

    const drawRow = (label: string, value: string, color?: string) => {
      ctx.fillStyle = "rgba(140, 150, 160, 0.8)"
      ctx.font = "9px monospace"
      ctx.textAlign = "left"
      ctx.textBaseline = "top"
      ctx.fillText(label, px + 12, y)
      ctx.fillStyle = color ?? "rgba(220, 230, 240, 0.9)"
      ctx.textAlign = "right"
      ctx.fillText(value, px + pw - 12, y)
      y += lineH
    }

    // Title
    ctx.fillStyle = "rgba(220, 230, 240, 0.95)"
    ctx.font = "bold 11px monospace"
    ctx.textAlign = "left"
    ctx.textBaseline = "top"
    ctx.fillText("CORROSION ANALYSIS", px + 8, y)
    y += lineH + 4

    ctx.fillStyle = "rgba(140, 150, 160, 0.6)"
    ctx.font = "8px monospace"
    ctx.fillText(map.label, px + 8, y)
    y += lineH + sectionGap

    // Statistics section
    if (stats) {
      drawSectionHeader("THICKNESS STATISTICS")
      drawRow("Readings:", `${stats.count}`)
      drawRow("Min:", `${stats.min.toFixed(2)} mm`, getSeverityColor(classifySeverity(stats.min, map.nominalThickness, map.severityThresholds)))
      drawRow("Max:", `${stats.max.toFixed(2)} mm`)
      drawRow("Mean:", `${stats.mean.toFixed(2)} mm`)
      drawRow("Std Dev:", `${stats.stdDev.toFixed(3)} mm`)
      drawRow("Nominal:", `${map.nominalThickness.toFixed(2)} mm`)
      y += sectionGap / 2

      // Mini histogram
      if (stats.histogram.length > 0) {
        const histH = 32
        const histW = pw - 24
        const histX = px + 12
        const histY = y

        const maxCount = Math.max(...stats.histogram.map((b) => b.count))

        for (let i = 0; i < stats.histogram.length; i++) {
          const bin = stats.histogram[i]
          const barH = maxCount > 0 ? (bin.count / maxCount) * histH : 0
          const barW = histW / stats.histogram.length
          const barX = histX + i * barW

          // Color based on thickness
          const midThk = (bin.binStart + bin.binEnd) / 2
          const norm = 1 - (midThk - stats.min) / (stats.max - stats.min || 1)
          const color = interpolateColor(COLOR_SCALES[activeColorScale], norm)
          ctx.fillStyle = `rgba(${color.r},${color.g},${color.b}, 0.7)`
          ctx.fillRect(barX, histY + histH - barH, barW - 1, barH)
        }

        // Histogram border
        ctx.strokeStyle = "rgba(200, 210, 220, 0.15)"
        ctx.lineWidth = 0.5
        ctx.strokeRect(histX, histY, histW, histH)

        y += histH + 6
      }
      y += sectionGap
    }

    // Minimum location
    if (minResult) {
      drawSectionHeader("MINIMUM LOCATION")
      drawRow("Thickness:", `${minResult.thickness.toFixed(2)} mm`, "#ef4444")
      drawRow("Position:", `(${minResult.physicalX.toFixed(0)}, ${minResult.physicalY.toFixed(0)}) mm`)
      drawRow("Wall Loss:", `${minResult.wallLossPercent.toFixed(1)}%`,
        minResult.wallLossPercent > 50 ? "#ef4444" : minResult.wallLossPercent > 30 ? "#f97316" : "#eab308")
      y += sectionGap
    }

    // Corrosion rate
    drawSectionHeader("CORROSION RATE")
    if (rate) {
      drawRow("Short-term:", `${rate.shortTermRate.toFixed(3)} mm/yr`)
      drawRow("Long-term:", `${rate.longTermRate.toFixed(3)} mm/yr`)
      drawRow("Max Rate:", `${rate.maxRate.toFixed(3)} mm/yr`)
      drawRow("Data Span:", `${rate.timeSpanYears.toFixed(1)} years`)
    } else {
      drawRow("Rate (est.):", `${effectiveRate.toFixed(3)} mm/yr`)
      drawRow("Data:", "Insufficient", "rgba(200, 150, 80, 0.8)")
    }
    y += sectionGap

    // Remaining life
    if (life) {
      drawSectionHeader("REMAINING LIFE")
      drawRow("Years:", `${life.years.toFixed(1)}`,
        life.years < 2 ? "#ef4444" : life.years < 5 ? "#f97316" : "#22c55e")
      drawRow("Retire Thk:", `${life.retirementThickness.toFixed(2)} mm`)
      drawRow("Confidence:", life.confidence)
      const nextDate = new Date(life.nextInspectionDate)
      drawRow("Next Insp:", nextDate.toISOString().slice(0, 10))
      y += sectionGap
    }

    // MAWP
    drawSectionHeader("MAWP")
    drawRow("Method:", mawp.method)
    drawRow("MAWP:", `${mawp.mawp.toFixed(2)} MPa`)
    drawRow("MAWP (psi):", `${mawp.mawpPsi.toFixed(0)}`)
    drawRow("Design P:", `${map.designPressure.toFixed(2)} MPa`)
    drawRow("Safety:", `${mawp.safetyMargin.toFixed(2)}x`,
      mawp.fitForService ? "#22c55e" : "#ef4444")
    drawRow("FFS:", mawp.fitForService ? "YES" : "NO",
      mawp.fitForService ? "#22c55e" : "#ef4444")
    y += sectionGap

    // FCA
    drawSectionHeader("FCA PROJECTION")
    drawRow("Interval:", `${fca.inspectionInterval} years`)
    drawRow("Projected:", `${fca.projectedThickness.toFixed(2)} mm`,
      fca.acceptable ? "#22c55e" : "#ef4444")
    drawRow("Acceptable:", fca.acceptable ? "YES" : "NO",
      fca.acceptable ? "#22c55e" : "#ef4444")
    y += sectionGap

    // Pits summary
    if (pits.length > 0) {
      drawSectionHeader(`PITS (${pits.length})`)
      const topPits = pits.slice(0, 3)
      for (const pit of topPits) {
        drawRow(
          pit.id,
          `d=${pit.depth.toFixed(1)} dia=${pit.diameter.toFixed(0)} PF=${pit.pitFactor.toFixed(1)}`,
          pit.remainingWall < map.retirementThickness ? "#ef4444" : undefined,
        )
      }
      if (pits.length > 3) {
        ctx.fillStyle = "rgba(140, 150, 160, 0.5)"
        ctx.font = "8px monospace"
        ctx.textAlign = "left"
        ctx.fillText(`  +${pits.length - 3} more...`, px + 12, y)
        y += lineH
      }
      y += sectionGap
    }

    // Area assessment
    drawSectionHeader("AREA ASSESSMENT")
    drawRow("Corroded:", `${area.corrodedPercent.toFixed(1)}%`)
    for (const t of area.thresholdResults.slice(0, 4)) {
      drawRow(`>=${t.depthThresholdMm.toFixed(1)} mm loss:`, `${t.areaPercent.toFixed(1)}%`,
        t.areaPercent > 20 ? "#ef4444" : t.areaPercent > 5 ? "#f97316" : undefined)
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="flex flex-col gap-2">
      {/* Header toolbar */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Corrosion Map</span>
          <span className="text-xs text-muted-foreground font-mono">
            {map.physicalWidth.toFixed(0)} x {map.physicalHeight.toFixed(0)} mm
          </span>
          <span className="text-xs text-muted-foreground font-mono">
            ({map.rows}x{map.cols} grid)
          </span>
        </div>

        <div className="flex items-center gap-1">
          {/* Color scale selector */}
          <div className="flex gap-0.5 bg-secondary rounded p-0.5">
            {(["rainbow", "thermal", "traffic-light"] as ColorScaleType[]).map((scale) => (
              <button
                key={scale}
                onClick={() => setActiveColorScale(scale)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                  activeColorScale === scale
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {scale}
              </button>
            ))}
          </div>

          <div className="h-3 w-px bg-border mx-1" />

          {/* Toggle buttons */}
          <button
            onClick={() => setContourEnabled(!contourEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              contourEnabled
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle contour lines"
          >
            Contour
          </button>
          <button
            onClick={() => setGridEnabled(!gridEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              gridEnabled
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle grid overlay"
          >
            Grid
          </button>
          <button
            onClick={() => setCmlEnabled(!cmlEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              cmlEnabled
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle CML markers"
          >
            CML
          </button>
          <button
            onClick={() => setLifeEnabled(!lifeEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              lifeEnabled
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle remaining life view"
          >
            Life
          </button>
          <button
            onClick={() => setOutlineEnabled(!outlineEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              outlineEnabled
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle component outline"
          >
            Outline
          </button>
          <button
            onClick={() => setStatsEnabled(!statsEnabled)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              statsEnabled
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Toggle statistics panel"
          >
            Stats
          </button>

          <div className="h-3 w-px bg-border mx-1" />

          {/* Profile mode */}
          <button
            onClick={() => {
              setProfileMode(!profileMode)
              setProfileStart(null)
              setProfileEnd(null)
              setProfileData(null)
            }}
            className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
              profileMode
                ? "bg-blue-600/30 text-blue-400"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title="Cross-section profile mode -- click two points"
          >
            Profile
          </button>

          {/* Zoom controls */}
          <button
            onClick={() => setZoom((z) => Math.min(5, z * 1.2))}
            className="px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-foreground hover:text-foreground"
            title="Zoom in"
          >
            +
          </button>
          <span className="text-[10px] font-mono text-muted-foreground w-8 text-center">
            {(zoom * 100).toFixed(0)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.max(0.5, z / 1.2))}
            className="px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-foreground hover:text-foreground"
            title="Zoom out"
          >
            -
          </button>
          <button
            onClick={() => {
              setZoom(1)
              setPanOffset({ x: 0, y: 0 })
            }}
            className="px-2 py-0.5 rounded text-[10px] font-mono text-muted-foreground hover:text-foreground"
            title="Reset zoom and pan"
          >
            Reset
          </button>

          <div className="h-3 w-px bg-border mx-1" />

          {/* Export */}
          <button
            onClick={handleExport}
            className="px-2 py-0.5 rounded text-[10px] font-mono text-muted-foreground hover:text-foreground bg-secondary"
            title="Export thickness report"
          >
            Export
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="relative rounded-lg overflow-hidden border border-border"
        style={{ width: canvasWidth, height: canvasHeight }}
      >
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          className={`${profileMode ? "cursor-crosshair" : isPanning ? "cursor-grabbing" : "cursor-default"}`}
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>

      {/* Bottom info bar */}
      <div className="flex items-center justify-between text-xs font-mono text-muted-foreground px-1">
        <div className="flex items-center gap-4">
          {/* Mouse position readout */}
          {mousePos && (() => {
            const grid = canvasToGrid(mousePos.x, mousePos.y)
            if (grid.row >= 0 && grid.row < map.rows && grid.col >= 0 && grid.col < map.cols) {
              const cell = map.grid[grid.row]?.[grid.col]
              const cellW = map.physicalWidth / map.cols
              const cellH = map.physicalHeight / map.rows
              return (
                <>
                  <span>
                    Pos: ({((grid.col + 0.5) * cellW).toFixed(1)}, {((grid.row + 0.5) * cellH).toFixed(1)}) mm
                  </span>
                  <span>
                    Grid: [{grid.row},{grid.col}]
                  </span>
                  {cell?.hasData && (
                    <span className={
                      classifySeverity(cell.thickness, map.nominalThickness, map.severityThresholds) === "critical"
                        ? "text-red-400"
                        : classifySeverity(cell.thickness, map.nominalThickness, map.severityThresholds) === "action"
                          ? "text-orange-400"
                          : classifySeverity(cell.thickness, map.nominalThickness, map.severityThresholds) === "alert"
                            ? "text-yellow-400"
                            : "text-green-400"
                    }>
                      Thk: {cell.thickness.toFixed(2)} mm
                    </span>
                  )}
                </>
              )
            }
            return null
          })()}

          {profileMode && (
            <span className="text-blue-400">
              {profileStart ? "Click end point for profile" : "Click start point for profile"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4">
          {/* Severity legend */}
          <div className="flex items-center gap-2">
            {(["safe", "monitor", "alert", "action", "critical"] as SeverityZone[]).map((sev) => (
              <div key={sev} className="flex items-center gap-1">
                <div
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: getSeverityColor(sev) }}
                />
                <span className="text-[10px]">{getSeverityLabel(sev)}</span>
              </div>
            ))}
          </div>

          <span className="text-muted-foreground">
            Zoom: {(zoom * 100).toFixed(0)}% | Alt+drag to pan | Scroll to zoom
          </span>
        </div>
      </div>
    </div>
  )
}
