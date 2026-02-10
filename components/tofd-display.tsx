"use client"

import { useRef, useEffect, useState, useCallback, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Crosshair,
  Ruler,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Layers,
  Eye,
  Palette,
} from "lucide-react"
import {
  type TOFDConfig,
  type TOFDScanLine,
  type TOFDScanData,
  type TOFDMeasurement,
  type TOFDDefect,
  type HyperbolicCursor,
  calculateDepthFromTOF,
  calculateLateralWaveTime,
  calculateBackwallTime,
  calculateTimeFromDepth,
  generateTOFDScanLine,
  generateTOFDBScan,
  generateHyperbolicCursor,
  measureCrackFromCursors,
  detectSignalPhase,
  isPhaseReversed,
  extractDScan,
  applySAFT,
  createDefaultTOFDConfig,
  createSampleDefects,
  generateLinearizedDepthScale,
} from "@/lib/ut-tofd"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ColorMode = "grayscale" | "phase-color" | "rectified"

interface TOFDDisplayProps {
  /** TOFD configuration -- if undefined, uses internal defaults */
  tofdConfig?: TOFDConfig
  /** Current scan position in mm (for live scrolling mode) */
  scanPosition?: number
  /** Whether display is frozen */
  frozen?: boolean
  /** Display units */
  units?: "mm" | "in"
  /** Color display mode */
  colorMode?: ColorMode
}

interface CursorState {
  /** Whether measurement mode is active */
  active: boolean
  /** Upper cursor time position (us) */
  upperTime: number | null
  /** Lower cursor time position (us) */
  lowerTime: number | null
  /** Which cursor is being placed: "upper" or "lower" */
  placing: "upper" | "lower" | null
}

interface DscanState {
  /** Whether D-scan is visible */
  visible: boolean
  /** Depth of the D-scan slice (mm) */
  depth: number
}

// ---------------------------------------------------------------------------
// Color mapping utilities
// ---------------------------------------------------------------------------

/**
 * Map RF amplitude to grayscale value.
 * TOFD convention: positive = white, negative = black, zero = mid-gray (128).
 */
function rfToGrayscale(amplitude: number): number {
  // amplitude in range [-1, 1]
  // Map to [0, 255]: -1 -> 0 (black), 0 -> 128 (gray), +1 -> 255 (white)
  return Math.round(Math.max(0, Math.min(255, (amplitude + 1) * 127.5)))
}

/**
 * Map RF amplitude to phase-colored RGB.
 * Positive phase -> shades of red/yellow
 * Negative phase -> shades of blue/cyan
 * Zero crossing -> dark/gray
 */
function rfToPhaseColor(amplitude: number): [number, number, number] {
  const absAmp = Math.abs(amplitude)
  const intensity = Math.min(255, Math.round(absAmp * 255))

  if (amplitude > 0.02) {
    // Positive: red to yellow
    return [intensity, Math.round(intensity * 0.6), 0]
  } else if (amplitude < -0.02) {
    // Negative: blue to cyan
    return [0, Math.round(intensity * 0.6), intensity]
  } else {
    // Near zero: dark gray
    const gray = Math.round(absAmp * 40)
    return [gray, gray, gray]
  }
}

/**
 * Map RF amplitude to rectified grayscale (absolute value).
 * Similar to conventional B-scan display.
 */
function rfToRectifiedGrayscale(amplitude: number): number {
  const absAmp = Math.abs(amplitude)
  return Math.round(Math.min(255, absAmp * 255))
}

// ---------------------------------------------------------------------------
// Main TOFD Display Component
// ---------------------------------------------------------------------------

export function TOFDDisplay({
  tofdConfig: externalConfig,
  scanPosition: externalScanPosition,
  frozen = false,
  units = "mm",
  colorMode: externalColorMode,
}: TOFDDisplayProps) {
  // Canvas refs
  const bscanCanvasRef = useRef<HTMLCanvasElement>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null)
  const dscanCanvasRef = useRef<HTMLCanvasElement>(null)

  // Internal TOFD state
  const [internalConfig, setInternalConfig] = useState<TOFDConfig>(() =>
    createDefaultTOFDConfig(25, "steel"),
  )
  const config = externalConfig ?? internalConfig

  // Scan data state
  const [scanData, setScanData] = useState<TOFDScanData | null>(null)
  const [liveBuffer, setLiveBuffer] = useState<TOFDScanLine[]>([])
  const [defects, setDefects] = useState<TOFDDefect[]>(() =>
    createSampleDefects(config.material.thickness, 200),
  )

  // Display state
  const [colorMode, setColorMode] = useState<ColorMode>(externalColorMode ?? "grayscale")
  const [showLinearized, setShowLinearized] = useState(true)
  const [showLateralLine, setShowLateralLine] = useState(true)
  const [showBackwallLine, setShowBackwallLine] = useState(true)
  const [showPhaseMarkers, setShowPhaseMarkers] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 })
  const [saftEnabled, setSaftEnabled] = useState(false)

  // Cursor / measurement state
  const [cursor, setCursor] = useState<CursorState>({
    active: false,
    upperTime: null,
    lowerTime: null,
    placing: null,
  })
  const [measurement, setMeasurement] = useState<TOFDMeasurement | null>(null)
  const [hyperbolicCursor, setHyperbolicCursor] = useState<HyperbolicCursor | null>(null)

  // D-scan state
  const [dscan, setDscan] = useState<DscanState>({
    visible: false,
    depth: config.material.thickness / 2,
  })

  // Hover info
  const [hoverInfo, setHoverInfo] = useState<{
    x: number
    y: number
    time: number
    depth: number
    amplitude: number
    scanPos: number
  } | null>(null)

  // Canvas dimensions
  const [canvasWidth, setCanvasWidth] = useState(700)
  const [canvasHeight, setCanvasHeight] = useState(400)
  const dscanHeight = 80
  const maxScanLines = 300 // Max lines in the scrolling buffer

  // Sync external color mode
  useEffect(() => {
    if (externalColorMode) setColorMode(externalColorMode)
  }, [externalColorMode])

  // Update defects when config changes
  useEffect(() => {
    setDefects(createSampleDefects(config.material.thickness, 200))
  }, [config.material.thickness])

  // ---------------------------------------------------------------------------
  // Generate initial B-scan data
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const data = generateTOFDBScan(config, defects, 0, 200, 1)
    const processed = saftEnabled ? applySAFT(data, config.saftAperture) : data
    setScanData(processed)
    setLiveBuffer(processed.scanLines.slice(-maxScanLines))
  }, [config, defects, saftEnabled])

  // ---------------------------------------------------------------------------
  // Scrolling live data (simulate probe movement)
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (frozen || !scanData) return

    const interval = setInterval(() => {
      setLiveBuffer((prev) => {
        if (prev.length === 0) return prev
        // Shift buffer left by 1, add slightly modified last line to simulate movement
        const lastLine = prev[prev.length - 1]
        const newPosition = lastLine.position + 1
        const newLine = generateTOFDScanLine(
          config, newPosition, defects, Math.floor(Math.random() * 1e8),
        )
        const next = [...prev, newLine]
        if (next.length > maxScanLines) {
          return next.slice(next.length - maxScanLines)
        }
        return next
      })
    }, 100)

    return () => clearInterval(interval)
  }, [frozen, config, defects, scanData])

  // ---------------------------------------------------------------------------
  // Unit conversion helper
  // ---------------------------------------------------------------------------

  const convertValue = useCallback(
    (mm: number): number => (units === "in" ? mm / 25.4 : mm),
    [units],
  )
  const unitLabel = units === "in" ? "in" : "mm"

  // ---------------------------------------------------------------------------
  // Linearized depth scale
  // ---------------------------------------------------------------------------

  const depthScale = useMemo(() => {
    return generateLinearizedDepthScale(
      config.timeStart,
      config.timeEnd,
      config.samplesPerScan,
      config.material.velocity,
      config.pcs,
    )
  }, [config])

  // ---------------------------------------------------------------------------
  // Lateral wave and backwall times
  // ---------------------------------------------------------------------------

  const lateralWaveTime = useMemo(
    () => calculateLateralWaveTime(config.pcs, config.material.velocity),
    [config.pcs, config.material.velocity],
  )

  const backwallTime = useMemo(
    () => calculateBackwallTime(config.pcs, config.material.thickness, config.material.velocity),
    [config.pcs, config.material.thickness, config.material.velocity],
  )

  // ---------------------------------------------------------------------------
  // Map time to Y pixel position
  // ---------------------------------------------------------------------------

  const timeToY = useCallback(
    (time: number): number => {
      const { timeStart, timeEnd } = config
      const fraction = (time - timeStart) / (timeEnd - timeStart)
      return fraction * canvasHeight * zoom + panOffset.y
    },
    [config, canvasHeight, zoom, panOffset.y],
  )

  const yToTime = useCallback(
    (y: number): number => {
      const { timeStart, timeEnd } = config
      const fraction = (y - panOffset.y) / (canvasHeight * zoom)
      return timeStart + fraction * (timeEnd - timeStart)
    },
    [config, canvasHeight, zoom, panOffset.y],
  )

  // ---------------------------------------------------------------------------
  // Render B-scan canvas
  // ---------------------------------------------------------------------------

  const renderBScan = useCallback(() => {
    const canvas = bscanCanvasRef.current
    if (!canvas || liveBuffer.length === 0) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height

    // Clear
    ctx.fillStyle = "#1a1a1a"
    ctx.fillRect(0, 0, width, height)

    const numLines = liveBuffer.length
    const numSamples = config.samplesPerScan
    const lineWidth = Math.max(1, Math.ceil(width / numLines))

    // Create image data for efficient pixel manipulation
    const imageData = ctx.createImageData(width, height)
    const pixels = imageData.data

    for (let lineIdx = 0; lineIdx < numLines; lineIdx++) {
      const scanLine = liveBuffer[lineIdx]
      const xStart = Math.floor((lineIdx / numLines) * width)
      const xEnd = Math.min(width, Math.floor(((lineIdx + 1) / numLines) * width))

      for (let sampleIdx = 0; sampleIdx < numSamples; sampleIdx++) {
        const amplitude = scanLine.rfData[sampleIdx]

        // Map sample index to Y pixel
        const yFraction = sampleIdx / (numSamples - 1)
        const yStart = Math.floor(yFraction * height)
        const yEnd = Math.min(height, Math.floor(((sampleIdx + 1) / (numSamples - 1)) * height))

        let r: number, g: number, b: number

        switch (colorMode) {
          case "grayscale": {
            const gray = rfToGrayscale(amplitude)
            r = gray
            g = gray
            b = gray
            break
          }
          case "phase-color": {
            const color = rfToPhaseColor(amplitude)
            r = color[0]
            g = color[1]
            b = color[2]
            break
          }
          case "rectified": {
            const gray = rfToRectifiedGrayscale(amplitude)
            r = gray
            g = gray
            b = gray
            break
          }
        }

        // Fill pixel block
        for (let py = yStart; py < yEnd; py++) {
          for (let px = xStart; px < xEnd; px++) {
            const idx = (py * width + px) * 4
            pixels[idx] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = 255
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0)
  }, [liveBuffer, config.samplesPerScan, colorMode])

  // ---------------------------------------------------------------------------
  // Render overlay (cursors, lateral/backwall lines, hyperbolic cursor, etc.)
  // ---------------------------------------------------------------------------

  const renderOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current
    if (!canvas || liveBuffer.length === 0) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height

    ctx.clearRect(0, 0, width, height)

    const { timeStart, timeEnd } = config
    const timeRange = timeEnd - timeStart

    // Helper: time to Y
    const tToY = (t: number): number => {
      return ((t - timeStart) / timeRange) * height
    }

    // --- Lateral wave line ---
    if (showLateralLine) {
      const lateralY = tToY(lateralWaveTime)
      ctx.strokeStyle = "rgba(0, 200, 255, 0.7)"
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(0, lateralY)
      ctx.lineTo(width, lateralY)
      ctx.stroke()
      ctx.setLineDash([])

      // Label
      ctx.fillStyle = "rgba(0, 200, 255, 0.9)"
      ctx.font = "10px monospace"
      ctx.fillText("LATERAL", 4, lateralY - 4)
    }

    // --- Backwall line ---
    if (showBackwallLine) {
      const backwallY = tToY(backwallTime)
      ctx.strokeStyle = "rgba(255, 160, 0, 0.7)"
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(0, backwallY)
      ctx.lineTo(width, backwallY)
      ctx.stroke()
      ctx.setLineDash([])

      // Label
      ctx.fillStyle = "rgba(255, 160, 0, 0.9)"
      ctx.font = "10px monospace"
      ctx.fillText("BACKWALL", 4, backwallY - 4)
    }

    // --- Phase markers on detected diffraction signals ---
    if (showPhaseMarkers && scanData) {
      const numLines = liveBuffer.length
      for (let lineIdx = 0; lineIdx < numLines; lineIdx += 3) {
        const scanLine = liveBuffer[lineIdx]
        const x = (lineIdx / numLines) * width

        for (const sig of scanLine.diffractionSignals) {
          const y = tToY(sig.time)
          const size = 4

          if (sig.phase === "reversed") {
            // Phase-reversed (upper tip): hollow circle
            ctx.strokeStyle = "rgba(255, 80, 80, 0.8)"
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.arc(x, y, size, 0, Math.PI * 2)
            ctx.stroke()
          } else {
            // Same phase (lower tip): filled circle
            ctx.fillStyle = "rgba(80, 255, 80, 0.8)"
            ctx.beginPath()
            ctx.arc(x, y, size, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }
    }

    // --- Measurement cursors ---
    if (cursor.active) {
      if (cursor.upperTime !== null) {
        const y = tToY(cursor.upperTime)
        ctx.strokeStyle = "rgba(255, 60, 60, 0.9)"
        ctx.lineWidth = 2
        ctx.setLineDash([4, 2])
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
        ctx.setLineDash([])

        // Depth label
        const upperDepth = calculateDepthFromTOF(
          cursor.upperTime, config.material.velocity, config.pcs,
        )
        ctx.fillStyle = "rgba(255, 60, 60, 0.95)"
        ctx.font = "bold 11px monospace"
        ctx.fillText(
          `Upper: ${convertValue(upperDepth).toFixed(1)} ${unitLabel}`,
          width - 140,
          y - 5,
        )
      }

      if (cursor.lowerTime !== null) {
        const y = tToY(cursor.lowerTime)
        ctx.strokeStyle = "rgba(60, 120, 255, 0.9)"
        ctx.lineWidth = 2
        ctx.setLineDash([4, 2])
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
        ctx.setLineDash([])

        // Depth label
        const lowerDepth = calculateDepthFromTOF(
          cursor.lowerTime, config.material.velocity, config.pcs,
        )
        ctx.fillStyle = "rgba(60, 120, 255, 0.95)"
        ctx.font = "bold 11px monospace"
        ctx.fillText(
          `Lower: ${convertValue(lowerDepth).toFixed(1)} ${unitLabel}`,
          width - 140,
          y + 14,
        )
      }

      // Measurement result between cursors
      if (measurement) {
        const midY = (
          tToY(cursor.upperTime ?? 0) + tToY(cursor.lowerTime ?? 0)
        ) / 2

        ctx.fillStyle = "rgba(255, 255, 100, 0.9)"
        ctx.font = "bold 12px monospace"
        ctx.fillText(
          `H: ${convertValue(measurement.crackHeight).toFixed(1)} ${unitLabel}`,
          width - 140,
          midY + 2,
        )
      }
    }

    // --- Hyperbolic cursor ---
    if (hyperbolicCursor && liveBuffer.length > 0) {
      const numLines = liveBuffer.length
      const positions = liveBuffer.map((l) => l.position)
      const hyperPoints = generateHyperbolicCursor(hyperbolicCursor, positions)

      ctx.strokeStyle = "rgba(255, 200, 0, 0.7)"
      ctx.lineWidth = 1.5
      ctx.setLineDash([3, 3])
      ctx.beginPath()

      let started = false
      for (let i = 0; i < hyperPoints.length; i++) {
        const x = (i / numLines) * width
        const y = tToY(hyperPoints[i].time)

        if (y >= 0 && y <= height) {
          if (!started) {
            ctx.moveTo(x, y)
            started = true
          } else {
            ctx.lineTo(x, y)
          }
        }
      }
      ctx.stroke()
      ctx.setLineDash([])

      // Depth label
      ctx.fillStyle = "rgba(255, 200, 0, 0.9)"
      ctx.font = "10px monospace"
      ctx.fillText(
        `Hyp: d=${convertValue(hyperbolicCursor.depth).toFixed(1)} ${unitLabel}`,
        4,
        height - 6,
      )
    }

    // --- Linearized depth scale (right side) ---
    if (showLinearized) {
      const scaleWidth = 50
      const scaleX = width - scaleWidth

      // Semi-transparent background
      ctx.fillStyle = "rgba(0, 0, 0, 0.6)"
      ctx.fillRect(scaleX, 0, scaleWidth, height)

      // Depth ticks
      ctx.fillStyle = "rgba(200, 200, 200, 0.8)"
      ctx.strokeStyle = "rgba(200, 200, 200, 0.3)"
      ctx.font = "9px monospace"
      ctx.lineWidth = 0.5

      const maxDepth = config.material.thickness
      const depthStep = maxDepth <= 20 ? 2 : maxDepth <= 50 ? 5 : 10

      for (let d = 0; d <= maxDepth; d += depthStep) {
        const t = calculateTimeFromDepth(d, config.material.velocity, config.pcs)
        const y = tToY(t)

        if (y >= 0 && y <= height) {
          ctx.beginPath()
          ctx.moveTo(scaleX, y)
          ctx.lineTo(scaleX + 6, y)
          ctx.stroke()

          ctx.fillText(`${convertValue(d).toFixed(0)}`, scaleX + 8, y + 3)
        }
      }

      // Label
      ctx.save()
      ctx.translate(width - 8, height / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.fillStyle = "rgba(200, 200, 200, 0.6)"
      ctx.font = "9px monospace"
      ctx.textAlign = "center"
      ctx.fillText(`Depth (${unitLabel})`, 0, 0)
      ctx.restore()
    }

    // --- Scan position X-axis labels ---
    if (liveBuffer.length > 1) {
      const firstPos = liveBuffer[0].position
      const lastPos = liveBuffer[liveBuffer.length - 1].position
      const posRange = lastPos - firstPos

      ctx.fillStyle = "rgba(200, 200, 200, 0.5)"
      ctx.font = "9px monospace"

      const numTicks = 6
      for (let i = 0; i <= numTicks; i++) {
        const fraction = i / numTicks
        const x = fraction * width
        const pos = firstPos + fraction * posRange

        ctx.fillText(`${convertValue(pos).toFixed(0)}`, x + 2, height - 2)
        ctx.strokeStyle = "rgba(200, 200, 200, 0.15)"
        ctx.lineWidth = 0.5
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
        ctx.stroke()
      }
    }

    // --- D-scan depth line ---
    if (dscan.visible) {
      const t = calculateTimeFromDepth(dscan.depth, config.material.velocity, config.pcs)
      const y = tToY(t)

      ctx.strokeStyle = "rgba(0, 255, 128, 0.6)"
      ctx.lineWidth = 1
      ctx.setLineDash([2, 4])
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
      ctx.setLineDash([])

      ctx.fillStyle = "rgba(0, 255, 128, 0.8)"
      ctx.font = "9px monospace"
      ctx.fillText(
        `D-scan: ${convertValue(dscan.depth).toFixed(1)} ${unitLabel}`,
        4,
        y - 4,
      )
    }

    // --- Hover crosshair ---
    if (hoverInfo) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)"
      ctx.lineWidth = 0.5
      ctx.setLineDash([2, 2])

      // Vertical
      ctx.beginPath()
      ctx.moveTo(hoverInfo.x, 0)
      ctx.lineTo(hoverInfo.x, height)
      ctx.stroke()

      // Horizontal
      ctx.beginPath()
      ctx.moveTo(0, hoverInfo.y)
      ctx.lineTo(width, hoverInfo.y)
      ctx.stroke()
      ctx.setLineDash([])

      // Info tooltip
      const tooltipX = Math.min(hoverInfo.x + 10, width - 160)
      const tooltipY = Math.max(hoverInfo.y - 50, 10)

      ctx.fillStyle = "rgba(0, 0, 0, 0.85)"
      ctx.fillRect(tooltipX, tooltipY, 150, 42)
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)"
      ctx.lineWidth = 1
      ctx.strokeRect(tooltipX, tooltipY, 150, 42)

      ctx.fillStyle = "rgba(255, 255, 255, 0.9)"
      ctx.font = "10px monospace"
      ctx.fillText(
        `Depth: ${convertValue(hoverInfo.depth).toFixed(1)} ${unitLabel}`,
        tooltipX + 5,
        tooltipY + 13,
      )
      ctx.fillText(
        `Time: ${hoverInfo.time.toFixed(2)} us`,
        tooltipX + 5,
        tooltipY + 25,
      )
      ctx.fillText(
        `Amp: ${(hoverInfo.amplitude * 100).toFixed(0)}%`,
        tooltipX + 5,
        tooltipY + 37,
      )
    }
  }, [
    liveBuffer,
    config,
    lateralWaveTime,
    backwallTime,
    showLateralLine,
    showBackwallLine,
    showPhaseMarkers,
    showLinearized,
    cursor,
    measurement,
    hyperbolicCursor,
    dscan,
    hoverInfo,
    scanData,
    convertValue,
    unitLabel,
  ])

  // ---------------------------------------------------------------------------
  // Render D-scan
  // ---------------------------------------------------------------------------

  const renderDScan = useCallback(() => {
    const canvas = dscanCanvasRef.current
    if (!canvas || !scanData || !dscan.visible) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = canvas.width
    const height = dscanHeight

    ctx.fillStyle = "#111"
    ctx.fillRect(0, 0, width, height)

    // Extract D-scan data
    const dscanData = extractDScan(scanData, dscan.depth)
    if (dscanData.length === 0) return

    // Draw the amplitude trace
    const numPoints = dscanData.length
    const midY = height / 2

    // Background grid
    ctx.strokeStyle = "rgba(100, 100, 100, 0.2)"
    ctx.lineWidth = 0.5
    ctx.beginPath()
    ctx.moveTo(0, midY)
    ctx.lineTo(width, midY)
    ctx.stroke()

    // RF waveform
    ctx.strokeStyle = "rgba(0, 255, 128, 0.8)"
    ctx.lineWidth = 1
    ctx.beginPath()

    for (let i = 0; i < numPoints; i++) {
      const x = (i / numPoints) * width
      const y = midY - dscanData[i].amplitude * midY * 0.9

      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()

    // Labels
    ctx.fillStyle = "rgba(0, 255, 128, 0.8)"
    ctx.font = "10px monospace"
    ctx.fillText(
      `D-scan at ${convertValue(dscan.depth).toFixed(1)} ${unitLabel}`,
      4,
      12,
    )
    ctx.fillStyle = "rgba(200, 200, 200, 0.5)"
    ctx.font = "9px monospace"
    ctx.fillText("Scan Position", width / 2 - 35, height - 3)
  }, [scanData, dscan, convertValue, unitLabel])

  // ---------------------------------------------------------------------------
  // Trigger canvas renders
  // ---------------------------------------------------------------------------

  useEffect(() => {
    renderBScan()
  }, [renderBScan])

  useEffect(() => {
    renderOverlay()
  }, [renderOverlay])

  useEffect(() => {
    renderDScan()
  }, [renderDScan])

  // ---------------------------------------------------------------------------
  // Mouse interaction handlers
  // ---------------------------------------------------------------------------

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = bscanCanvasRef.current
      if (!canvas || liveBuffer.length === 0) return

      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top

      const { timeStart, timeEnd, samplesPerScan } = config
      const timeRange = timeEnd - timeStart
      const timeFraction = y / canvas.height
      const time = timeStart + timeFraction * timeRange

      const depth = calculateDepthFromTOF(time, config.material.velocity, config.pcs)

      // Find scan line and sample
      const lineIdx = Math.floor((x / canvas.width) * liveBuffer.length)
      const sampleIdx = Math.floor(timeFraction * samplesPerScan)

      let amplitude = 0
      if (lineIdx >= 0 && lineIdx < liveBuffer.length &&
          sampleIdx >= 0 && sampleIdx < samplesPerScan) {
        amplitude = liveBuffer[lineIdx].rfData[sampleIdx]
      }

      const scanPos = lineIdx >= 0 && lineIdx < liveBuffer.length
        ? liveBuffer[lineIdx].position
        : 0

      setHoverInfo({ x, y, time, depth, amplitude, scanPos })
    },
    [liveBuffer, config],
  )

  const handleCanvasMouseLeave = useCallback(() => {
    setHoverInfo(null)
  }, [])

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!cursor.active || !cursor.placing) return

      const canvas = bscanCanvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const y = e.clientY - rect.top
      const { timeStart, timeEnd } = config
      const timeRange = timeEnd - timeStart
      const time = timeStart + (y / canvas.height) * timeRange

      if (cursor.placing === "upper") {
        setCursor((prev) => ({ ...prev, upperTime: time, placing: "lower" }))
      } else if (cursor.placing === "lower") {
        setCursor((prev) => {
          const newCursor = { ...prev, lowerTime: time, placing: null as CursorState["placing"] }

          // Calculate measurement
          if (newCursor.upperTime !== null && newCursor.lowerTime !== null) {
            // Get the scan position from the click X position
            const x = e.clientX - rect.left
            const lineIdx = Math.floor((x / canvas.width) * liveBuffer.length)
            const scanPos = lineIdx >= 0 && lineIdx < liveBuffer.length
              ? liveBuffer[lineIdx].position
              : 0

            const meas = measureCrackFromCursors(
              newCursor.upperTime,
              newCursor.lowerTime,
              config,
              scanPos,
            )
            setMeasurement(meas)

            // Set hyperbolic cursor at the upper tip depth
            setHyperbolicCursor({
              centerPosition: scanPos,
              depth: meas.upperTipDepth,
              velocity: config.material.velocity,
              pcs: config.pcs,
            })
          }

          return newCursor
        })
      }
    },
    [cursor, config, liveBuffer],
  )

  // ---------------------------------------------------------------------------
  // Measurement mode controls
  // ---------------------------------------------------------------------------

  const startMeasurement = useCallback(() => {
    setCursor({
      active: true,
      upperTime: null,
      lowerTime: null,
      placing: "upper",
    })
    setMeasurement(null)
    setHyperbolicCursor(null)
  }, [])

  const clearMeasurement = useCallback(() => {
    setCursor({
      active: false,
      upperTime: null,
      lowerTime: null,
      placing: null,
    })
    setMeasurement(null)
    setHyperbolicCursor(null)
  }, [])

  // ---------------------------------------------------------------------------
  // Zoom controls
  // ---------------------------------------------------------------------------

  const zoomIn = useCallback(() => setZoom((z) => Math.min(4, z * 1.25)), [])
  const zoomOut = useCallback(() => setZoom((z) => Math.max(0.5, z / 1.25)), [])
  const resetView = useCallback(() => {
    setZoom(1)
    setPanOffset({ x: 0, y: 0 })
  }, [])

  // ---------------------------------------------------------------------------
  // Thickness/config helpers
  // ---------------------------------------------------------------------------

  const handleThicknessChange = useCallback(
    (value: number[]) => {
      const thickness = value[0]
      const newConfig = createDefaultTOFDConfig(thickness, config.materialKey)
      setInternalConfig(newConfig)
    },
    [config.materialKey],
  )

  const handleGainChange = useCallback(
    (value: number[]) => {
      setInternalConfig((prev) => ({ ...prev, gain: value[0] }))
    },
    [],
  )

  const handlePCSChange = useCallback(
    (value: number[]) => {
      setInternalConfig((prev) => ({ ...prev, pcs: value[0] }))
    },
    [],
  )

  // ---------------------------------------------------------------------------
  // Container resize observer
  // ---------------------------------------------------------------------------

  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width } = entry.contentRect
        setCanvasWidth(Math.floor(width))
      }
    })

    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="flex flex-col h-full bg-card rounded-lg border border-border overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-foreground tracking-tight">
            TOFD B-scan
          </h3>
          <Badge variant="outline" className="h-5 text-[10px] font-mono">
            PCS: {convertValue(config.pcs).toFixed(1)} {unitLabel}
          </Badge>
          <Badge variant="outline" className="h-5 text-[10px] font-mono">
            {config.material.thickness} mm wall
          </Badge>
          <Badge variant="outline" className="h-5 text-[10px] font-mono">
            {config.txProbe.frequency} MHz
          </Badge>
          {frozen && (
            <Badge variant="secondary" className="h-5 text-[10px] bg-amber-600/20 text-amber-500">
              FROZEN
            </Badge>
          )}
          {saftEnabled && (
            <Badge variant="secondary" className="h-5 text-[10px] bg-green-600/20 text-green-500">
              SAFT
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Color mode */}
          <Select value={colorMode} onValueChange={(v) => setColorMode(v as ColorMode)}>
            <SelectTrigger className="h-7 w-28 text-xs">
              <Palette className="h-3 w-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="grayscale" className="text-xs">Grayscale</SelectItem>
              <SelectItem value="phase-color" className="text-xs">Phase Color</SelectItem>
              <SelectItem value="rectified" className="text-xs">Rectified</SelectItem>
            </SelectContent>
          </Select>

          {/* Zoom */}
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={zoomIn} title="Zoom in">
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={zoomOut} title="Zoom out">
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={resetView} title="Reset view">
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden">
        {/* B-scan canvas area */}
        <div
          className="flex-1 relative overflow-hidden"
          ref={containerRef}
        >
          {/* B-scan image canvas */}
          <canvas
            ref={bscanCanvasRef}
            width={canvasWidth}
            height={canvasHeight}
            className="absolute inset-0 w-full h-full"
            style={{ imageRendering: "pixelated" }}
          />

          {/* Overlay canvas (cursors, lines, labels) */}
          <canvas
            ref={overlayCanvasRef}
            width={canvasWidth}
            height={canvasHeight}
            className="absolute inset-0 w-full h-full"
            style={{ cursor: cursor.active ? "crosshair" : "default" }}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={handleCanvasMouseLeave}
            onClick={handleCanvasClick}
          />

          {/* Cursor placement indicator */}
          {cursor.active && cursor.placing && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-black/80 text-white text-xs px-3 py-1 rounded font-mono">
              Click to place {cursor.placing} tip cursor
            </div>
          )}

          {/* D-scan below B-scan */}
          {dscan.visible && (
            <div className="absolute bottom-0 left-0 right-0 border-t border-border/50">
              <canvas
                ref={dscanCanvasRef}
                width={canvasWidth}
                height={dscanHeight}
                className="w-full"
                style={{ height: `${dscanHeight}px` }}
              />
            </div>
          )}
        </div>

        {/* Right controls panel */}
        <div className="w-52 border-l border-border bg-card/50 overflow-y-auto p-2.5 space-y-3">
          {/* Measurement tools */}
          <div className="space-y-2">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Measurement
            </span>

            <div className="flex gap-1">
              <Button
                variant={cursor.active ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs flex-1 gap-1"
                onClick={cursor.active ? clearMeasurement : startMeasurement}
              >
                <Ruler className="h-3 w-3" />
                {cursor.active ? "Clear" : "Measure"}
              </Button>
            </div>

            {measurement && (
              <div className="bg-secondary/50 rounded p-2 space-y-1 text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Upper tip:</span>
                  <span className="text-foreground">
                    {convertValue(measurement.upperTipDepth).toFixed(1)} {unitLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Lower tip:</span>
                  <span className="text-foreground">
                    {convertValue(measurement.lowerTipDepth).toFixed(1)} {unitLabel}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border/50 pt-1">
                  <span className="text-muted-foreground">Height:</span>
                  <span className="font-bold text-foreground">
                    {convertValue(measurement.crackHeight).toFixed(1)} {unitLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ligament:</span>
                  <span className="text-foreground">
                    {convertValue(measurement.ligament).toFixed(1)} {unitLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Confidence:</span>
                  <span className={measurement.confidence > 0.7 ? "text-green-500" : "text-amber-500"}>
                    {(measurement.confidence * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Display options */}
          <div className="space-y-2">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Display
            </span>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Lateral line</Label>
                <Switch
                  checked={showLateralLine}
                  onCheckedChange={setShowLateralLine}
                  className="scale-75"
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Backwall line</Label>
                <Switch
                  checked={showBackwallLine}
                  onCheckedChange={setShowBackwallLine}
                  className="scale-75"
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Depth scale</Label>
                <Switch
                  checked={showLinearized}
                  onCheckedChange={setShowLinearized}
                  className="scale-75"
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Phase markers</Label>
                <Switch
                  checked={showPhaseMarkers}
                  onCheckedChange={setShowPhaseMarkers}
                  className="scale-75"
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">SAFT</Label>
                <Switch
                  checked={saftEnabled}
                  onCheckedChange={setSaftEnabled}
                  className="scale-75"
                />
              </div>
            </div>
          </div>

          {/* D-scan controls */}
          <div className="space-y-2">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              D-scan
            </span>

            <div className="flex items-center justify-between">
              <Label className="text-xs">Show D-scan</Label>
              <Switch
                checked={dscan.visible}
                onCheckedChange={(v) => setDscan((prev) => ({ ...prev, visible: v }))}
                className="scale-75"
              />
            </div>

            {dscan.visible && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Depth:</span>
                  <span className="font-mono">
                    {convertValue(dscan.depth).toFixed(1)} {unitLabel}
                  </span>
                </div>
                <Slider
                  value={[dscan.depth]}
                  min={0}
                  max={config.material.thickness}
                  step={0.5}
                  onValueChange={(v) => setDscan((prev) => ({ ...prev, depth: v[0] }))}
                  className="w-full"
                />
              </div>
            )}
          </div>

          {/* Setup controls (only when using internal config) */}
          {!externalConfig && (
            <div className="space-y-2">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Setup
              </span>

              <div className="space-y-1.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Thickness:</span>
                    <span className="font-mono">
                      {config.material.thickness} mm
                    </span>
                  </div>
                  <Slider
                    value={[config.material.thickness]}
                    min={6}
                    max={100}
                    step={1}
                    onValueChange={handleThicknessChange}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">PCS:</span>
                    <span className="font-mono">
                      {config.pcs.toFixed(1)} mm
                    </span>
                  </div>
                  <Slider
                    value={[config.pcs]}
                    min={20}
                    max={200}
                    step={1}
                    onValueChange={handlePCSChange}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Gain:</span>
                    <span className="font-mono">{config.gain} dB</span>
                  </div>
                  <Slider
                    value={[config.gain]}
                    min={0}
                    max={80}
                    step={1}
                    onValueChange={handleGainChange}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Phase legend */}
          <div className="space-y-2">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Phase Legend
            </span>
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full border-2 border-red-400" />
                <span className="text-muted-foreground">Upper tip (reversed)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-400" />
                <span className="text-muted-foreground">Lower tip (same)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-0.5 bg-cyan-400" />
                <span className="text-muted-foreground">Lateral wave</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-0.5 bg-orange-400" />
                <span className="text-muted-foreground">Backwall echo</span>
              </div>
            </div>

            {colorMode === "grayscale" && (
              <div className="mt-2">
                <div
                  className="h-3 rounded"
                  style={{
                    background: "linear-gradient(to right, #000, #808080, #fff)",
                  }}
                />
                <div className="flex justify-between text-[9px] text-muted-foreground mt-0.5">
                  <span>-RF</span>
                  <span>0</span>
                  <span>+RF</span>
                </div>
              </div>
            )}

            {colorMode === "phase-color" && (
              <div className="mt-2">
                <div
                  className="h-3 rounded"
                  style={{
                    background: "linear-gradient(to right, #0066ff, #003388, #000, #883300, #ff6600)",
                  }}
                />
                <div className="flex justify-between text-[9px] text-muted-foreground mt-0.5">
                  <span>-Phase</span>
                  <span>0</span>
                  <span>+Phase</span>
                </div>
              </div>
            )}
          </div>

          {/* Info readout */}
          {hoverInfo && (
            <div className="space-y-1 text-xs font-mono bg-secondary/30 rounded p-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Time:</span>
                <span>{hoverInfo.time.toFixed(2)} us</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Depth:</span>
                <span>
                  {convertValue(hoverInfo.depth).toFixed(1)} {unitLabel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amp:</span>
                <span>{(hoverInfo.amplitude * 100).toFixed(0)}% RF</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Scan:</span>
                <span>
                  {convertValue(hoverInfo.scanPos).toFixed(1)} {unitLabel}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
