"use client"

import { useRef, useEffect, useState, useMemo, useCallback } from "react"
import {
  type DGSConfig,
  type DGSCurve,
  type DGSPoint,
  type EvaluationLevels,
  type ERSResult,
  type DGSReportData,
  generateDGSCurves,
  generateEvaluationLevels,
  calculateERS,
  calculateNearFieldLength,
  generateDGSReport,
  STANDARD_SDH_SIZES,
} from "@/lib/ut-dgs"
import { linearToDb, calculateBeamSpread } from "@/lib/ut-signal"

// ---------------------------------------------------------------------------
// Theme colors matching the dark UT instrument style
// ---------------------------------------------------------------------------

const COLORS = {
  background: "#0a0e0d",
  plotBackground: "#060a09",
  graticule: "rgba(60, 140, 120, 0.30)",
  graticuleMajor: "rgba(60, 140, 120, 0.45)",
  graticuleMinor: "rgba(60, 140, 120, 0.10)",
  text: "rgba(140, 200, 170, 0.9)",
  textDim: "rgba(120, 160, 140, 0.7)",
  textBright: "rgba(200, 240, 220, 1.0)",
  cursor: "rgba(255, 100, 100, 0.9)",
  cursorCrosshair: "rgba(255, 100, 100, 0.5)",
  measurementPoint: "rgba(255, 220, 60, 1)",
  measurementPointGlow: "rgba(255, 220, 60, 0.4)",
  nearFieldLine: "rgba(100, 200, 255, 0.4)",
  // Evaluation zones
  acceptZone: "rgba(60, 200, 120, 0.06)",
  recordZone: "rgba(80, 180, 255, 0.08)",
  evaluateZone: "rgba(255, 200, 60, 0.08)",
  rejectZone: "rgba(255, 60, 60, 0.10)",
  // Borders
  border: "rgba(60, 140, 120, 0.35)",
}

// ---------------------------------------------------------------------------
// Component props
// ---------------------------------------------------------------------------

interface DGSDiagramProps {
  /** Transducer frequency in MHz */
  frequency: number
  /** Element diameter in mm */
  elementDiameter: number
  /** Sound velocity in m/s */
  velocity: number
  /** Material attenuation in dB/mm */
  attenuation: number
  /** Material thickness in mm */
  materialThickness: number
  /** Element shape */
  elementShape?: "circular" | "square"
  /** Transfer correction in dB */
  transferCorrection?: number
  /** Current measurement: sound path in mm */
  measurementDistance?: number
  /** Current measurement: amplitude as fraction 0-1 */
  measurementAmplitude?: number
  /** Evaluation standard */
  standard?: "EN_1712" | "ASME_V" | "CUSTOM"
  /** EN 1712 acceptance level (1, 2, 3) */
  evaluationLevel?: number
  /** Show SDH curves in addition to FBH */
  showSDH?: boolean
  /** FBH sizes to display (mm) */
  fbhSizes?: number[]
  /** SDH sizes to display (mm) */
  sdhSizes?: number[]
  /** Show evaluation zones */
  showEvaluationZones?: boolean
  /** Callback when ERS is calculated from cursor click */
  onERSCalculated?: (ers: ERSResult) => void
  /** Callback for report export */
  onExportReport?: (report: DGSReportData) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DGSDiagram({
  frequency,
  elementDiameter,
  velocity,
  attenuation,
  materialThickness,
  elementShape = "circular",
  transferCorrection: transferCorrectionProp = 0,
  measurementDistance,
  measurementAmplitude,
  standard: standardProp = "EN_1712",
  evaluationLevel: evaluationLevelProp = 2,
  showSDH = false,
  fbhSizes,
  sdhSizes,
  showEvaluationZones = true,
  onERSCalculated,
  onExportReport,
}: DGSDiagramProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 })
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null)
  const [cursorData, setCursorData] = useState<{
    distance: number
    amplitudeDb: number
    ers: ERSResult | null
  } | null>(null)

  // Local state for interactive controls
  const [transferCorrection, setTransferCorrection] = useState(transferCorrectionProp)
  const [standard, setStandard] = useState(standardProp)
  const [evalLevel, setEvalLevel] = useState(evaluationLevelProp)

  // Sync props to state
  useEffect(() => { setTransferCorrection(transferCorrectionProp) }, [transferCorrectionProp])
  useEffect(() => { setStandard(standardProp) }, [standardProp])
  useEffect(() => { setEvalLevel(evaluationLevelProp) }, [evaluationLevelProp])

  // ── Build DGS configuration ─────────────────────────────────────────────
  const dgsConfig: DGSConfig = useMemo(() => ({
    frequency,
    elementDiameter,
    velocity,
    attenuation,
    elementShape,
    transferCorrection,
    materialThickness,
    standard,
  }), [frequency, elementDiameter, velocity, attenuation, elementShape,
       transferCorrection, materialThickness, standard])

  const nearFieldLength = useMemo(
    () => calculateNearFieldLength(dgsConfig),
    [dgsConfig],
  )

  const beamSpread = useMemo(
    () => calculateBeamSpread(elementDiameter, frequency, velocity),
    [elementDiameter, frequency, velocity],
  )

  // ── Generate DGS curves ─────────────────────────────────────────────────
  const dgsCurves = useMemo(
    () => generateDGSCurves(dgsConfig, {
      fbhSizes: fbhSizes ?? [1, 2, 3, 4, 6],
      sdhSizes: sdhSizes ?? STANDARD_SDH_SIZES,
      includeBW: true,
      includeSDH: showSDH,
    }),
    [dgsConfig, fbhSizes, sdhSizes, showSDH],
  )

  // ── Generate evaluation levels ──────────────────────────────────────────
  const evaluationLevels = useMemo(
    () => generateEvaluationLevels(dgsConfig, evalLevel),
    [dgsConfig, evalLevel],
  )

  // ── Measurement point in DGS coordinates ────────────────────────────────
  const measurementPoint = useMemo(() => {
    if (measurementDistance === undefined || measurementAmplitude === undefined) return null
    if (measurementDistance <= 0 || measurementAmplitude <= 0) return null

    const ampDb = linearToDb(measurementAmplitude)
    return {
      distance: measurementDistance,
      amplitudeDb: ampDb,
      normalizedDistance: measurementDistance / nearFieldLength,
    }
  }, [measurementDistance, measurementAmplitude, nearFieldLength])

  // ── ERS for current measurement ─────────────────────────────────────────
  const measurementERS = useMemo(() => {
    if (!measurementPoint) return null
    return calculateERS(measurementPoint.distance, measurementPoint.amplitudeDb, dgsConfig)
  }, [measurementPoint, dgsConfig])

  // ── Responsive canvas ───────────────────────────────────────────────────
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

  // ── Axis range calculation ──────────────────────────────────────────────
  const axisRange = useMemo(() => {
    // X axis: distance in mm (log scale)
    // Show from 0.1*N to 10*N approximately
    const xMin = Math.max(1, nearFieldLength * 0.1)
    const xMax = Math.max(nearFieldLength * 10, materialThickness * 3, 500)

    // Y axis: amplitude in dB (linear scale on the diagram)
    // Typical range: +6 dB to -60 dB
    const yMin = -60 // dB
    const yMax = 6   // dB

    return { xMin, xMax, yMin, yMax }
  }, [nearFieldLength, materialThickness])

  // ── Padding for plot area ───────────────────────────────────────────────
  const padding = useMemo(() => ({
    top: 32,
    right: 48,
    bottom: 44,
    left: 64,
  }), [])

  // ── Coordinate transforms ──────────────────────────────────────────────
  const plotWidth = dimensions.width - padding.left - padding.right
  const plotHeight = dimensions.height - padding.top - padding.bottom

  const distToX = useCallback((d: number): number => {
    if (d <= 0) return padding.left
    const logMin = Math.log10(axisRange.xMin)
    const logMax = Math.log10(axisRange.xMax)
    const logD = Math.log10(d)
    const frac = (logD - logMin) / (logMax - logMin)
    return padding.left + frac * plotWidth
  }, [axisRange, padding, plotWidth])

  const dbToY = useCallback((db: number): number => {
    const frac = (db - axisRange.yMax) / (axisRange.yMin - axisRange.yMax)
    return padding.top + frac * plotHeight
  }, [axisRange, padding, plotHeight])

  const xToDist = useCallback((x: number): number => {
    const logMin = Math.log10(axisRange.xMin)
    const logMax = Math.log10(axisRange.xMax)
    const frac = (x - padding.left) / plotWidth
    const logD = logMin + frac * (logMax - logMin)
    return Math.pow(10, logD)
  }, [axisRange, padding, plotWidth])

  const yToDb = useCallback((y: number): number => {
    const frac = (y - padding.top) / plotHeight
    return axisRange.yMax + frac * (axisRange.yMin - axisRange.yMax)
  }, [axisRange, padding, plotHeight])

  // ── Canvas mouse handlers ───────────────────────────────────────────────
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const pixelX = (e.clientX - rect.left) * scaleX
    const pixelY = (e.clientY - rect.top) * scaleY

    // Only track cursor within plot area
    if (
      pixelX >= padding.left && pixelX <= padding.left + plotWidth &&
      pixelY >= padding.top && pixelY <= padding.top + plotHeight
    ) {
      setCursorPos({ x: pixelX, y: pixelY })

      const distance = xToDist(pixelX)
      const amplitudeDb = yToDb(pixelY)

      try {
        const ers = calculateERS(distance, amplitudeDb, dgsConfig)
        setCursorData({ distance, amplitudeDb, ers })
      } catch {
        setCursorData({ distance, amplitudeDb, ers: null })
      }
    } else {
      setCursorPos(null)
      setCursorData(null)
    }
  }, [padding, plotWidth, plotHeight, xToDist, yToDb, dgsConfig])

  const handleMouseLeave = useCallback(() => {
    setCursorPos(null)
    setCursorData(null)
  }, [])

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const pixelX = (e.clientX - rect.left) * scaleX
    const pixelY = (e.clientY - rect.top) * scaleY

    if (
      pixelX >= padding.left && pixelX <= padding.left + plotWidth &&
      pixelY >= padding.top && pixelY <= padding.top + plotHeight
    ) {
      const distance = xToDist(pixelX)
      const amplitudeDb = yToDb(pixelY)

      try {
        const ers = calculateERS(distance, amplitudeDb, dgsConfig)
        onERSCalculated?.(ers)
      } catch {
        // Ignore calculation errors at extreme positions
      }
    }
  }, [padding, plotWidth, plotHeight, xToDist, yToDb, dgsConfig, onERSCalculated])

  // ── Export handler ──────────────────────────────────────────────────────
  const handleExport = useCallback(() => {
    const measurement = measurementPoint
      ? {
          distance: measurementPoint.distance,
          amplitudeDb: measurementPoint.amplitudeDb,
          amplitudePercent: measurementAmplitude! * 100,
        }
      : undefined

    const report = generateDGSReport(dgsConfig, measurement, evaluationLevels)
    onExportReport?.(report)
  }, [dgsConfig, measurementPoint, measurementAmplitude, evaluationLevels, onExportReport])

  // ── Main drawing effect ─────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { width, height } = dimensions
    canvas.width = width
    canvas.height = height

    if (plotWidth <= 0 || plotHeight <= 0) return

    // ── Background ──────────────────────────────────────────────────────
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = COLORS.plotBackground
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Evaluation zone fills ───────────────────────────────────────────
    if (showEvaluationZones && evaluationLevels) {
      drawEvaluationZones(ctx, evaluationLevels)
    }

    // ── Grid lines (log X, linear Y) ────────────────────────────────────
    drawGrid(ctx)

    // ── Near-field line ─────────────────────────────────────────────────
    const nfX = distToX(nearFieldLength)
    if (nfX > padding.left && nfX < padding.left + plotWidth) {
      ctx.strokeStyle = COLORS.nearFieldLine
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(nfX, padding.top)
      ctx.lineTo(nfX, padding.top + plotHeight)
      ctx.stroke()
      ctx.setLineDash([])

      // Label
      ctx.fillStyle = COLORS.nearFieldLine
      ctx.font = "9px monospace"
      ctx.textAlign = "center"
      ctx.fillText("N", nfX, padding.top - 4)
    }

    // ── Evaluation level curves ─────────────────────────────────────────
    if (evaluationLevels) {
      drawEvaluationCurve(ctx, evaluationLevels.recordingLevel)
      drawEvaluationCurve(ctx, evaluationLevels.evaluationLevel)
      drawEvaluationCurve(ctx, evaluationLevels.rejectionLevel)
    }

    // ── DGS curves ──────────────────────────────────────────────────────
    for (const curve of dgsCurves) {
      drawDGSCurve(ctx, curve)
    }

    // ── Measurement point ───────────────────────────────────────────────
    if (measurementPoint) {
      drawMeasurementPoint(ctx, measurementPoint)
    }

    // ── Interactive cursor ──────────────────────────────────────────────
    if (cursorPos && cursorData) {
      drawCursor(ctx, cursorPos, cursorData)
    }

    // ── Axis labels ─────────────────────────────────────────────────────
    drawAxes(ctx)

    // ── Probe info box ──────────────────────────────────────────────────
    drawProbeInfo(ctx)

    // ── Plot border ─────────────────────────────────────────────────────
    ctx.strokeStyle = COLORS.border
    ctx.lineWidth = 1.5
    ctx.strokeRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Title ───────────────────────────────────────────────────────────
    ctx.fillStyle = COLORS.textBright
    ctx.font = "bold 12px monospace"
    ctx.textAlign = "center"
    ctx.fillText("DGS / AVG Diagram", width / 2, 14)

    // === Drawing helper functions (closures over ctx, dimensions, etc.) ===

    function drawGrid(ctx: CanvasRenderingContext2D) {
      const logMin = Math.log10(axisRange.xMin)
      const logMax = Math.log10(axisRange.xMax)

      // ── X axis: logarithmic grid lines ────────────────────────────────
      // Minor grid: at 2,3,4,5,6,7,8,9 of each decade
      ctx.strokeStyle = COLORS.graticuleMinor
      ctx.lineWidth = 0.5
      ctx.beginPath()

      const decadeMin = Math.floor(logMin)
      const decadeMax = Math.ceil(logMax)

      for (let decade = decadeMin; decade <= decadeMax; decade++) {
        for (let minor = 2; minor <= 9; minor++) {
          const val = Math.pow(10, decade) * minor
          const logVal = Math.log10(val)
          if (logVal < logMin || logVal > logMax) continue
          const x = distToX(val)
          ctx.moveTo(x, padding.top)
          ctx.lineTo(x, padding.top + plotHeight)
        }
      }
      ctx.stroke()

      // Major grid: at powers of 10
      ctx.strokeStyle = COLORS.graticule
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let decade = decadeMin; decade <= decadeMax; decade++) {
        const val = Math.pow(10, decade)
        const logVal = Math.log10(val)
        if (logVal < logMin || logVal > logMax) continue
        const x = distToX(val)
        ctx.moveTo(x, padding.top)
        ctx.lineTo(x, padding.top + plotHeight)
      }
      ctx.stroke()

      // ── Y axis: linear dB grid lines ──────────────────────────────────
      // Minor grid: every 6 dB
      ctx.strokeStyle = COLORS.graticuleMinor
      ctx.lineWidth = 0.5
      ctx.beginPath()
      for (let db = axisRange.yMax; db >= axisRange.yMin; db -= 6) {
        const y = dbToY(db)
        ctx.moveTo(padding.left, y)
        ctx.lineTo(padding.left + plotWidth, y)
      }
      ctx.stroke()

      // Major grid: every 12 dB
      ctx.strokeStyle = COLORS.graticule
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let db = 0; db >= axisRange.yMin; db -= 12) {
        const y = dbToY(db)
        ctx.moveTo(padding.left, y)
        ctx.lineTo(padding.left + plotWidth, y)
      }
      // Also the 0 dB line
      const zeroY = dbToY(0)
      ctx.moveTo(padding.left, zeroY)
      ctx.lineTo(padding.left + plotWidth, zeroY)
      ctx.stroke()

      // Emphasize 0 dB reference line
      ctx.strokeStyle = COLORS.graticuleMajor
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(padding.left, zeroY)
      ctx.lineTo(padding.left + plotWidth, zeroY)
      ctx.stroke()
    }

    function drawDGSCurve(ctx: CanvasRenderingContext2D, curve: DGSCurve) {
      if (curve.points.length === 0) return

      ctx.strokeStyle = curve.color
      ctx.lineWidth = curve.type === "BW" ? 2 : 1.5
      ctx.beginPath()

      let started = false
      for (const point of curve.points) {
        const x = distToX(point.distance)
        const y = dbToY(point.amplitudeDb)

        // Clip to plot area
        if (x < padding.left || x > padding.left + plotWidth) continue
        if (y < padding.top - 2 || y > padding.top + plotHeight + 2) continue

        if (!started) {
          ctx.moveTo(x, y)
          started = true
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.stroke()

      // Label at the right end of each curve
      const lastVisiblePoint = findLastVisiblePoint(curve.points)
      if (lastVisiblePoint) {
        const lx = distToX(lastVisiblePoint.distance)
        const ly = dbToY(lastVisiblePoint.amplitudeDb)

        if (lx >= padding.left && lx <= padding.left + plotWidth + 40 &&
            ly >= padding.top && ly <= padding.top + plotHeight) {
          ctx.fillStyle = curve.color
          ctx.font = curve.type === "BW" ? "bold 9px monospace" : "8px monospace"
          ctx.textAlign = "left"
          const labelX = Math.min(lx + 3, padding.left + plotWidth - 30)
          ctx.fillText(curve.label, labelX, ly - 3)
        }
      }
    }

    function findLastVisiblePoint(points: DGSPoint[]): DGSPoint | null {
      for (let i = points.length - 1; i >= 0; i--) {
        const p = points[i]
        const x = distToX(p.distance)
        const y = dbToY(p.amplitudeDb)
        if (x >= padding.left && x <= padding.left + plotWidth &&
            y >= padding.top && y <= padding.top + plotHeight) {
          return p
        }
      }
      return null
    }

    function drawEvaluationCurve(
      ctx: CanvasRenderingContext2D,
      evalCurve: { label: string; points: DGSPoint[]; color: string; dashPattern: number[] },
    ) {
      if (evalCurve.points.length === 0) return

      ctx.strokeStyle = evalCurve.color
      ctx.lineWidth = 1.5
      if (evalCurve.dashPattern.length > 0) {
        ctx.setLineDash(evalCurve.dashPattern)
      }

      ctx.beginPath()
      let started = false

      for (const point of evalCurve.points) {
        const x = distToX(point.distance)
        const y = dbToY(point.amplitudeDb)
        if (x < padding.left || x > padding.left + plotWidth) continue
        if (y < padding.top - 2 || y > padding.top + plotHeight + 2) continue

        if (!started) {
          ctx.moveTo(x, y)
          started = true
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.stroke()
      ctx.setLineDash([])
    }

    function drawEvaluationZones(
      ctx: CanvasRenderingContext2D,
      levels: EvaluationLevels,
    ) {
      // Fill zones between evaluation curves
      // We'll fill the area above each curve with the corresponding color

      // Reject zone: above rejection level
      fillZoneAboveCurve(ctx, levels.rejectionLevel.points, COLORS.rejectZone)

      // Evaluate zone: between evaluation and rejection
      fillZoneBetweenCurves(
        ctx,
        levels.evaluationLevel.points,
        levels.rejectionLevel.points,
        COLORS.evaluateZone,
      )

      // Record zone: between recording and evaluation
      fillZoneBetweenCurves(
        ctx,
        levels.recordingLevel.points,
        levels.evaluationLevel.points,
        COLORS.recordZone,
      )
    }

    function fillZoneAboveCurve(
      ctx: CanvasRenderingContext2D,
      curvePoints: DGSPoint[],
      color: string,
    ) {
      if (curvePoints.length === 0) return
      ctx.fillStyle = color
      ctx.beginPath()

      // Start at top-left of plot
      ctx.moveTo(padding.left, padding.top)

      // Top edge
      ctx.lineTo(padding.left + plotWidth, padding.top)

      // Down the right side to the curve
      let lastY = padding.top
      for (let i = curvePoints.length - 1; i >= 0; i--) {
        const p = curvePoints[i]
        const x = distToX(p.distance)
        const y = dbToY(p.amplitudeDb)
        if (x >= padding.left && x <= padding.left + plotWidth) {
          if (y >= padding.top && y <= padding.top + plotHeight) {
            lastY = y
            break
          }
        }
      }
      ctx.lineTo(padding.left + plotWidth, lastY)

      // Follow curve back to left
      for (let i = curvePoints.length - 1; i >= 0; i--) {
        const p = curvePoints[i]
        const x = distToX(p.distance)
        const y = dbToY(p.amplitudeDb)
        if (x < padding.left || x > padding.left + plotWidth) continue
        const clampedY = Math.max(padding.top, Math.min(padding.top + plotHeight, y))
        ctx.lineTo(x, clampedY)
      }

      ctx.closePath()
      ctx.fill()
    }

    function fillZoneBetweenCurves(
      ctx: CanvasRenderingContext2D,
      upperPoints: DGSPoint[],
      lowerPoints: DGSPoint[],
      color: string,
    ) {
      if (upperPoints.length === 0 || lowerPoints.length === 0) return
      ctx.fillStyle = color
      ctx.beginPath()

      // Follow upper curve left to right
      let started = false
      for (const p of upperPoints) {
        const x = distToX(p.distance)
        const y = dbToY(p.amplitudeDb)
        if (x < padding.left || x > padding.left + plotWidth) continue
        const clampedY = Math.max(padding.top, Math.min(padding.top + plotHeight, y))
        if (!started) {
          ctx.moveTo(x, clampedY)
          started = true
        } else {
          ctx.lineTo(x, clampedY)
        }
      }

      // Follow lower curve right to left
      for (let i = lowerPoints.length - 1; i >= 0; i--) {
        const p = lowerPoints[i]
        const x = distToX(p.distance)
        const y = dbToY(p.amplitudeDb)
        if (x < padding.left || x > padding.left + plotWidth) continue
        const clampedY = Math.max(padding.top, Math.min(padding.top + plotHeight, y))
        ctx.lineTo(x, clampedY)
      }

      ctx.closePath()
      ctx.fill()
    }

    function drawMeasurementPoint(
      ctx: CanvasRenderingContext2D,
      point: { distance: number; amplitudeDb: number },
    ) {
      const x = distToX(point.distance)
      const y = dbToY(point.amplitudeDb)

      if (x < padding.left || x > padding.left + plotWidth) return
      if (y < padding.top || y > padding.top + plotHeight) return

      // Glow
      ctx.shadowColor = COLORS.measurementPointGlow
      ctx.shadowBlur = 12

      // Outer ring
      ctx.strokeStyle = COLORS.measurementPoint
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, Math.PI * 2)
      ctx.stroke()

      // Inner fill
      ctx.fillStyle = COLORS.measurementPoint
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()

      ctx.shadowBlur = 0

      // Crosshair lines from point to axes
      ctx.strokeStyle = COLORS.measurementPointGlow
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, padding.top + plotHeight)
      ctx.moveTo(x, y)
      ctx.lineTo(padding.left, y)
      ctx.stroke()
      ctx.setLineDash([])

      // ERS label
      if (measurementERS) {
        const labelX = x + 12
        const labelY = y - 12
        const fbhText = `ERS: FBH ${measurementERS.fbhDiameter.toFixed(1)}mm`
        const sdhText = showSDH ? ` / SDH ${measurementERS.sdhDiameter.toFixed(1)}mm` : ""
        const fullText = fbhText + sdhText

        // Background box
        ctx.font = "bold 9px monospace"
        const textWidth = ctx.measureText(fullText).width
        ctx.fillStyle = "rgba(0, 0, 0, 0.85)"
        ctx.fillRect(labelX - 3, labelY - 11, textWidth + 6, 14)
        ctx.strokeStyle = COLORS.measurementPoint
        ctx.lineWidth = 1
        ctx.strokeRect(labelX - 3, labelY - 11, textWidth + 6, 14)

        ctx.fillStyle = COLORS.measurementPoint
        ctx.textAlign = "left"
        ctx.fillText(fullText, labelX, labelY)
      }
    }

    function drawCursor(
      ctx: CanvasRenderingContext2D,
      pos: { x: number; y: number },
      data: { distance: number; amplitudeDb: number; ers: ERSResult | null },
    ) {
      // Crosshair
      ctx.strokeStyle = COLORS.cursorCrosshair
      ctx.lineWidth = 0.5
      ctx.setLineDash([2, 3])
      ctx.beginPath()
      ctx.moveTo(pos.x, padding.top)
      ctx.lineTo(pos.x, padding.top + plotHeight)
      ctx.moveTo(padding.left, pos.y)
      ctx.lineTo(padding.left + plotWidth, pos.y)
      ctx.stroke()
      ctx.setLineDash([])

      // Cursor dot
      ctx.fillStyle = COLORS.cursor
      ctx.beginPath()
      ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2)
      ctx.fill()

      // Info tooltip
      const tooltipX = pos.x + 15
      const tooltipY = Math.max(padding.top + 20, Math.min(pos.y - 10, padding.top + plotHeight - 50))

      const lines: string[] = [
        `d: ${data.distance.toFixed(1)}mm (${(data.distance / nearFieldLength).toFixed(2)}N)`,
        `A: ${data.amplitudeDb.toFixed(1)}dB`,
      ]
      if (data.ers) {
        lines.push(`FBH: ${data.ers.fbhDiameter.toFixed(1)}mm`)
        if (showSDH) {
          lines.push(`SDH: ${data.ers.sdhDiameter.toFixed(1)}mm`)
        }
      }

      const lineHeight = 13
      const tooltipWidth = 170
      const tooltipHeight = lines.length * lineHeight + 6

      // Flip tooltip to left side if too close to right edge
      const actualTooltipX = (tooltipX + tooltipWidth > padding.left + plotWidth)
        ? pos.x - tooltipWidth - 15
        : tooltipX

      ctx.fillStyle = "rgba(0, 0, 0, 0.88)"
      ctx.fillRect(actualTooltipX, tooltipY, tooltipWidth, tooltipHeight)
      ctx.strokeStyle = COLORS.cursor
      ctx.lineWidth = 0.5
      ctx.strokeRect(actualTooltipX, tooltipY, tooltipWidth, tooltipHeight)

      ctx.fillStyle = COLORS.text
      ctx.font = "9px monospace"
      ctx.textAlign = "left"
      lines.forEach((line, i) => {
        ctx.fillText(line, actualTooltipX + 5, tooltipY + 12 + i * lineHeight)
      })
    }

    function drawAxes(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = COLORS.text
      ctx.font = "9px monospace"

      // ── X axis labels (logarithmic) ────────────────────────────────────
      const logMin = Math.log10(axisRange.xMin)
      const logMax = Math.log10(axisRange.xMax)
      const decadeMin = Math.floor(logMin)
      const decadeMax = Math.ceil(logMax)

      ctx.textAlign = "center"

      // Major labels at powers of 10
      for (let decade = decadeMin; decade <= decadeMax; decade++) {
        const val = Math.pow(10, decade)
        if (Math.log10(val) < logMin || Math.log10(val) > logMax) continue
        const x = distToX(val)
        ctx.fillText(formatDistance(val), x, height - 8)

        // Tick mark
        ctx.strokeStyle = COLORS.text
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, padding.top + plotHeight)
        ctx.lineTo(x, padding.top + plotHeight + 4)
        ctx.stroke()
      }

      // Minor labels at 2 and 5 of each decade
      ctx.fillStyle = COLORS.textDim
      ctx.font = "8px monospace"
      for (let decade = decadeMin; decade <= decadeMax; decade++) {
        for (const minor of [2, 5]) {
          const val = Math.pow(10, decade) * minor
          if (Math.log10(val) < logMin || Math.log10(val) > logMax) continue
          const x = distToX(val)
          ctx.fillText(formatDistance(val), x, height - 8)
        }
      }

      // ── Y axis labels (dB) ─────────────────────────────────────────────
      ctx.fillStyle = COLORS.text
      ctx.font = "9px monospace"
      ctx.textAlign = "right"

      for (let db = 0; db >= axisRange.yMin; db -= 12) {
        const y = dbToY(db)
        ctx.fillText(`${db}`, padding.left - 6, y + 3)
      }
      // 6 dB above
      if (axisRange.yMax >= 6) {
        const y6 = dbToY(6)
        ctx.fillText("6", padding.left - 6, y6 + 3)
      }
      // Intermediate labels at -6 dB steps
      ctx.fillStyle = COLORS.textDim
      ctx.font = "8px monospace"
      for (let db = -6; db >= axisRange.yMin; db -= 12) {
        const y = dbToY(db)
        ctx.fillText(`${db}`, padding.left - 6, y + 3)
      }

      // ── Axis titles ───────────────────────────────────────────────────
      ctx.fillStyle = COLORS.textDim
      ctx.font = "10px monospace"
      ctx.textAlign = "center"
      ctx.fillText("Sound Path (mm)", width / 2, height - 1)

      ctx.save()
      ctx.translate(11, height / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText("Amplitude (dB)", 0, 0)
      ctx.restore()
    }

    function drawProbeInfo(ctx: CanvasRenderingContext2D) {
      const infoX = padding.left + plotWidth - 4
      const infoY = padding.top + 12

      ctx.fillStyle = COLORS.textDim
      ctx.font = "8px monospace"
      ctx.textAlign = "right"

      const lines = [
        `f=${frequency}MHz  D=${elementDiameter}mm`,
        `N=${nearFieldLength.toFixed(1)}mm  v=${velocity}m/s`,
        `att=${attenuation}dB/mm  TC=${transferCorrection.toFixed(1)}dB`,
        `${standard === "EN_1712" ? `EN 1712 Lv.${evalLevel}` : standard === "ASME_V" ? "ASME V" : "Custom"}`,
      ]

      lines.forEach((line, i) => {
        ctx.fillText(line, infoX, infoY + i * 11)
      })
    }

    function formatDistance(d: number): string {
      if (d >= 1000) return `${(d / 1000).toFixed(0)}k`
      if (d >= 100) return `${d.toFixed(0)}`
      if (d >= 10) return `${d.toFixed(0)}`
      if (d >= 1) return `${d.toFixed(1)}`
      return `${d.toFixed(2)}`
    }
  }, [
    dimensions, dgsCurves, evaluationLevels, measurementPoint, measurementERS,
    cursorPos, cursorData, axisRange, padding, plotWidth, plotHeight,
    distToX, dbToY, nearFieldLength, showEvaluationZones, showSDH,
    frequency, elementDiameter, velocity, attenuation, transferCorrection,
    standard, evalLevel,
  ])

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col rounded-lg border border-border bg-card overflow-hidden">
      {/* Canvas area */}
      <div ref={containerRef} className="flex-1 min-h-0 relative">
        <canvas
          ref={canvasRef}
          width={dimensions.width}
          height={dimensions.height}
          className="w-full h-full"
          style={{ imageRendering: "crisp-edges", cursor: "crosshair" }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
        />
      </div>

      {/* Status bar with controls */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-2 border-t border-border bg-secondary/30 text-xs font-mono text-muted-foreground">
        {/* Left: probe + measurement info */}
        <div className="flex items-center gap-4">
          <span>N: {nearFieldLength.toFixed(1)}mm</span>
          <span>Spread: {beamSpread.toFixed(1)}deg</span>
          {measurementPoint && (
            <span className="text-yellow-400">
              d={measurementPoint.distance.toFixed(1)}mm
              ({measurementPoint.normalizedDistance.toFixed(2)}N)
              A={measurementPoint.amplitudeDb.toFixed(1)}dB
            </span>
          )}
          {measurementERS && (
            <span className="px-1.5 py-0.5 rounded bg-yellow-900/30 text-yellow-300">
              ERS: FBH {measurementERS.fbhDiameter.toFixed(1)}mm
            </span>
          )}
        </div>

        {/* Right: controls */}
        <div className="flex items-center gap-3">
          {/* Transfer correction */}
          <div className="flex items-center gap-1.5">
            <label className="text-muted-foreground">TC:</label>
            <input
              type="number"
              value={transferCorrection}
              onChange={(e) => setTransferCorrection(parseFloat(e.target.value) || 0)}
              step={0.5}
              min={-20}
              max={20}
              className="w-14 px-1 py-0.5 rounded bg-background border border-border text-foreground text-xs font-mono text-center"
            />
            <span className="text-muted-foreground">dB</span>
          </div>

          {/* Standard selector */}
          <select
            value={standard}
            onChange={(e) => setStandard(e.target.value as DGSConfig["standard"])}
            className="px-1.5 py-0.5 rounded bg-background border border-border text-foreground text-xs font-mono"
          >
            <option value="EN_1712">EN 1712</option>
            <option value="ASME_V">ASME V</option>
            <option value="CUSTOM">Custom</option>
          </select>

          {/* Evaluation level (EN 1712 only) */}
          {standard === "EN_1712" && (
            <select
              value={evalLevel}
              onChange={(e) => setEvalLevel(parseInt(e.target.value))}
              className="px-1.5 py-0.5 rounded bg-background border border-border text-foreground text-xs font-mono"
            >
              <option value={1}>Lv.1</option>
              <option value={2}>Lv.2</option>
              <option value={3}>Lv.3</option>
            </select>
          )}

          {/* Export button */}
          {onExportReport && (
            <button
              onClick={handleExport}
              className="px-2 py-0.5 rounded bg-primary/20 text-primary text-xs font-mono hover:bg-primary/30 transition-colors"
            >
              Export
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
