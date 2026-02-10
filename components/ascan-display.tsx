"use client"

import { useRef, useEffect, useMemo, useState, useCallback } from "react"
import { useTheme } from "next-themes"
import type { WaveformPoint, SignalConfig, GateConfig, GateMeasurement } from "@/lib/ut-signal"
import { linearToDb } from "@/lib/ut-signal"

// ── Neumorphic color scheme for premium recessed instrument display ──────────
// Single cohesive scheme replaces the old multi-phosphor presets.
// All colors are tuned to the teal primary / dark instrument aesthetic.

interface NeuColors {
  waveform: string
  waveformGlow: string
  peakHold: string
  peakHoldFill: string
  peakMemory: string
  peakMemoryFill: string
  peakEnvelopeFill: string
  graticule: string
  graticuleMajor: string
  graticuleMinor: string
  graticuleDot: string
  text: string
  textDim: string
  background: string
  plotBackground: string
  gateA: string
  gateAFill: string
  gateB: string
  gateBFill: string
  ifGate: string
  reject: string
  cursor: string
  triggered: string
  dac: string
  dacDim: string
  dacDimmer: string
  refCursor: string
  tcgBadge: string
}

const NEU_COLORS: NeuColors = {
  waveform: "#00d4aa",
  waveformGlow: "rgba(0, 212, 170, 0.55)",
  peakHold: "rgba(224, 64, 80, 0.45)",
  peakHoldFill: "rgba(224, 64, 80, 0.15)",
  peakMemory: "rgba(255, 160, 40, 0.7)",
  peakMemoryFill: "rgba(255, 160, 40, 0.12)",
  peakEnvelopeFill: "rgba(255, 160, 40, 0.15)",
  graticule: "rgba(0, 180, 160, 0.18)",
  graticuleMajor: "rgba(0, 180, 160, 0.28)",
  graticuleMinor: "rgba(0, 180, 160, 0.07)",
  graticuleDot: "rgba(0, 180, 160, 0.35)",
  text: "rgba(160, 220, 200, 0.9)",
  textDim: "rgba(120, 170, 155, 0.7)",
  background: "#0d1117",
  plotBackground: "#0a0e14",
  gateA: "#f0a030",
  gateAFill: "rgba(240, 160, 48, 0.08)",
  gateB: "#4488cc",
  gateBFill: "rgba(68, 136, 204, 0.08)",
  ifGate: "rgba(180, 80, 200, 1)",
  reject: "rgba(200, 60, 60, 0.20)",
  cursor: "rgba(255, 100, 100, 0.9)",
  triggered: "rgba(255, 220, 60, 1)",
  dac: "rgba(220, 60, 180, 1)",
  dacDim: "rgba(220, 60, 180, 0.55)",
  dacDimmer: "rgba(220, 60, 180, 0.35)",
  refCursor: "rgba(100, 220, 255, 0.9)",
  tcgBadge: "rgba(60, 200, 120, 0.9)",
}

// ── Light mode colors for theme-aware canvas ─────────────────────────────────
const NEU_COLORS_LIGHT: NeuColors = {
  waveform: "#0891b2",
  waveformGlow: "rgba(8, 145, 178, 0.35)",
  peakHold: "rgba(220, 38, 38, 0.45)",
  peakHoldFill: "rgba(220, 38, 38, 0.10)",
  peakMemory: "rgba(217, 119, 6, 0.7)",
  peakMemoryFill: "rgba(217, 119, 6, 0.08)",
  peakEnvelopeFill: "rgba(217, 119, 6, 0.10)",
  graticule: "rgba(8, 145, 178, 0.12)",
  graticuleMajor: "rgba(8, 145, 178, 0.22)",
  graticuleMinor: "rgba(8, 145, 178, 0.05)",
  graticuleDot: "rgba(8, 145, 178, 0.25)",
  text: "rgba(26, 46, 58, 0.9)",
  textDim: "rgba(106, 136, 152, 0.7)",
  background: "#f0f2f5",
  plotBackground: "#f8fafb",
  gateA: "#d97706",
  gateAFill: "rgba(217, 119, 6, 0.06)",
  gateB: "#2563eb",
  gateBFill: "rgba(37, 99, 235, 0.06)",
  ifGate: "rgba(124, 58, 237, 1)",
  reject: "rgba(220, 38, 38, 0.12)",
  cursor: "rgba(220, 38, 38, 0.9)",
  triggered: "rgba(217, 119, 6, 1)",
  dac: "rgba(192, 38, 150, 1)",
  dacDim: "rgba(192, 38, 150, 0.45)",
  dacDimmer: "rgba(192, 38, 150, 0.25)",
  refCursor: "rgba(8, 145, 178, 0.9)",
  tcgBadge: "rgba(13, 148, 136, 0.9)",
}

// ── Keep the old PhosphorScheme type for backward-compat props ───────────────
type PhosphorScheme = "green" | "yellow" | "white" | "blue"

// ── Types ─────────────────────────────────────────────────────────────────────

interface CursorPosition {
  time: number
  amplitude: number
}

interface AScanDisplayProps {
  waveform: WaveformPoint[]
  signal: SignalConfig
  gateA?: GateConfig
  gateB?: GateConfig
  ifGate?: GateConfig
  gateAMeasurement?: GateMeasurement
  gateBMeasurement?: GateMeasurement
  frozen: boolean
  peakHold: boolean
  rectification: "rf" | "half-wave" | "full-wave"
  effectiveVelocity: number
  units: "mm" | "in"
  // New optional props - all backward compatible with defaults
  amplitudeScale?: "fsh" | "db"
  phosphor?: PhosphorScheme
  rejectLevel?: number // 0-100 %FSH
  showInitialPulse?: boolean
  showPersistence?: boolean
  zoomGate?: "A" | "B" | null
  zoomFactor?: number
  enableCursors?: boolean
  materialConfig?: { velocity: number; thickness: number; attenuation: number }
  // ── Flaw Detector display features ───────────────────────────────────────────
  /** Display mode: normal trace, peak memory accumulation, peak envelope fill, or fill under waveform */
  displayMode?: "normal" | "peak-memory" | "peak-envelope" | "fill"
  /** Grid/graticule style: dot intersections, full lines, or off */
  gridStyle?: "dots" | "lines" | "off"
  /** Reference cursor crosshair position (null to hide) */
  refCursor?: { time: number; amplitude: number } | null
  /** DAC (Distance Amplitude Correction) curve points for overlay */
  dacCurve?: { time: number; amplitude: number }[]
  /** Show TCG (Time Corrected Gain) active indicator badge */
  tcgEnabled?: boolean
  /** Zoom mode: off, expand gate-a/gate-b region, or custom range */
  zoomMode?: "off" | "gate-a" | "gate-b" | "custom"
  /** Callback to clear peak memory when in peak-memory or peak-envelope mode */
  onClearPeakMemory?: () => void
}

export function AScanDisplay({
  waveform,
  signal,
  gateA,
  gateB,
  ifGate,
  gateAMeasurement,
  gateBMeasurement,
  frozen,
  peakHold,
  rectification,
  effectiveVelocity,
  units,
  amplitudeScale = "fsh",
  phosphor = "green",
  rejectLevel = 0,
  showInitialPulse = true,
  showPersistence = true,
  zoomGate = null,
  zoomFactor = 2,
  enableCursors = false,
  materialConfig,
  displayMode = "normal",
  gridStyle = "lines",
  refCursor = null,
  dacCurve,
  tcgEnabled = false,
  zoomMode = "off",
  onClearPeakMemory,
}: AScanDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const persistenceCanvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [peakWaveform, setPeakWaveform] = useState<WaveformPoint[]>([])
  const [peakMemoryWaveform, setPeakMemoryWaveform] = useState<WaveformPoint[]>([])
  const [dimensions, setDimensions] = useState({ width: 800, height: 450 })
  const [cursor1, setCursor1] = useState<CursorPosition | null>(null)
  const [cursor2, setCursor2] = useState<CursorPosition | null>(null)
  const [settingCursor, setSettingCursor] = useState<1 | 2>(1)
  const [gateAFlash, setGateAFlash] = useState(false)
  const [gateBFlash, setGateBFlash] = useState(false)
  const prevTriggeredA = useRef(false)
  const prevTriggeredB = useRef(false)
  const animFrameRef = useRef<number>(0)
  const persistenceFrameCount = useRef(0)

  // Theme-aware color scheme: dark mode uses original NEU_COLORS, light mode uses lighter palette
  const { theme } = useTheme()
  const colors = theme === "light" ? NEU_COLORS_LIGHT : NEU_COLORS

  // ── Time range calculation with zoom/expansion support ────────────────────
  const timeRange = useMemo(() => {
    const fullMax = (signal.range * 2000) / effectiveVelocity + signal.delay
    const fullMin = signal.delay

    // Legacy zoomGate prop support
    if (zoomGate === "A" && gateA?.enabled) {
      const gateCenter = gateA.start + gateA.width / 2
      const gateSpan = gateA.width * zoomFactor
      return {
        min: Math.max(fullMin, gateCenter - gateSpan),
        max: Math.min(fullMax, gateCenter + gateSpan),
      }
    }
    if (zoomGate === "B" && gateB?.enabled) {
      const gateCenter = gateB.start + gateB.width / 2
      const gateSpan = gateB.width * zoomFactor
      return {
        min: Math.max(fullMin, gateCenter - gateSpan),
        max: Math.min(fullMax, gateCenter + gateSpan),
      }
    }

    // Flaw Detector zoomMode prop support
    if (zoomMode === "gate-a" && gateA?.enabled) {
      // Expand gate A region to fill the display
      const margin = gateA.width * 0.1
      return {
        min: Math.max(fullMin, gateA.start - margin),
        max: Math.min(fullMax, gateA.start + gateA.width + margin),
      }
    }
    if (zoomMode === "gate-b" && gateB?.enabled) {
      const margin = gateB.width * 0.1
      return {
        min: Math.max(fullMin, gateB.start - margin),
        max: Math.min(fullMax, gateB.start + gateB.width + margin),
      }
    }

    return { min: fullMin, max: fullMax }
  }, [signal.range, signal.delay, effectiveVelocity, zoomGate, zoomFactor, zoomMode, gateA, gateB])

  // ── Zoom factor calculation for zoom mode indicators ────────────────────
  const computedZoomFactor = useMemo(() => {
    const fullSpan = (signal.range * 2000) / effectiveVelocity
    const currentSpan = timeRange.max - timeRange.min
    if (currentSpan <= 0 || fullSpan <= 0) return 1
    return fullSpan / currentSpan
  }, [signal.range, effectiveVelocity, timeRange])

  // ── Gate trigger flash detection ──────────────────────────────────────────
  useEffect(() => {
    const aTriggered = gateAMeasurement?.triggered ?? false
    if (aTriggered && !prevTriggeredA.current) {
      setGateAFlash(true)
      const t = setTimeout(() => setGateAFlash(false), 150)
      return () => clearTimeout(t)
    }
    prevTriggeredA.current = aTriggered
  }, [gateAMeasurement?.triggered])

  useEffect(() => {
    const bTriggered = gateBMeasurement?.triggered ?? false
    if (bTriggered && !prevTriggeredB.current) {
      setGateBFlash(true)
      const t = setTimeout(() => setGateBFlash(false), 150)
      return () => clearTimeout(t)
    }
    prevTriggeredB.current = bTriggered
  }, [gateBMeasurement?.triggered])

  // ── Peak hold update ──────────────────────────────────────────────────────
  useEffect(() => {
    if (peakHold && !frozen) {
      setPeakWaveform((prev) => {
        if (prev.length === 0) return waveform
        return waveform.map((point, i) => ({
          time: point.time,
          amplitude: Math.max(Math.abs(point.amplitude), Math.abs(prev[i]?.amplitude || 0)),
        }))
      })
    } else if (!peakHold) {
      setPeakWaveform([])
    }
  }, [waveform, peakHold, frozen])

  // ── Peak memory accumulation for displayMode peak-memory / peak-envelope ─
  useEffect(() => {
    if ((displayMode === "peak-memory" || displayMode === "peak-envelope") && !frozen) {
      setPeakMemoryWaveform((prev) => {
        if (prev.length === 0) return waveform.map((p) => ({ time: p.time, amplitude: Math.abs(p.amplitude) }))
        return waveform.map((point, i) => ({
          time: point.time,
          amplitude: Math.max(Math.abs(point.amplitude), Math.abs(prev[i]?.amplitude || 0)),
        }))
      })
    } else if (displayMode !== "peak-memory" && displayMode !== "peak-envelope") {
      setPeakMemoryWaveform([])
    }
  }, [waveform, displayMode, frozen])

  // Clear peak memory when parent triggers onClearPeakMemory (identity change)
  useEffect(() => {
    if (onClearPeakMemory) {
      setPeakMemoryWaveform([])
    }
  }, [onClearPeakMemory])

  // ── Responsive canvas via ResizeObserver ─────────────────────────────────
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

  // ── SNR calculation ───────────────────────────────────────────────────────
  const snr = useMemo(() => {
    if (waveform.length === 0) return null

    let peakSignal = 0
    let noiseSum = 0
    let noiseCount = 0
    const ipEndTime = 2.0

    for (const point of waveform) {
      const absAmp = Math.abs(point.amplitude)
      if (point.time > ipEndTime) {
        if (absAmp > peakSignal) peakSignal = absAmp
      }
    }

    const noiseThreshold = peakSignal * 0.1
    for (const point of waveform) {
      const absAmp = Math.abs(point.amplitude)
      if (point.time > ipEndTime && absAmp < noiseThreshold) {
        noiseSum += absAmp * absAmp
        noiseCount++
      }
    }

    if (noiseCount === 0 || peakSignal === 0) return null
    const rmsNoise = Math.sqrt(noiseSum / noiseCount)
    if (rmsNoise === 0) return null
    return 20 * Math.log10(peakSignal / rmsNoise)
  }, [waveform])

  // ── Cursor click handler ──────────────────────────────────────────────────
  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!enableCursors) return
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const scaleX = canvas.width / rect.width
      const scaleY = canvas.height / rect.height
      const pixelX = (e.clientX - rect.left) * scaleX
      const pixelY = (e.clientY - rect.top) * scaleY

      const padding = { top: 28, right: 52, bottom: 40, left: 60 }
      const plotWidth = dimensions.width - padding.left - padding.right
      const plotHeight = dimensions.height - padding.top - padding.bottom

      if (
        pixelX < padding.left ||
        pixelX > padding.left + plotWidth ||
        pixelY < padding.top ||
        pixelY > padding.top + plotHeight
      ) {
        return
      }

      const timeVal = timeRange.min + ((pixelX - padding.left) / plotWidth) * (timeRange.max - timeRange.min)
      let ampVal: number
      if (rectification === "rf") {
        ampVal = 1 - ((pixelY - padding.top) / plotHeight) * 2
      } else {
        ampVal = 1 - (pixelY - padding.top) / plotHeight
      }

      const cursorPos: CursorPosition = { time: timeVal, amplitude: ampVal }

      if (settingCursor === 1) {
        setCursor1(cursorPos)
        setSettingCursor(2)
      } else {
        setCursor2(cursorPos)
        setSettingCursor(1)
      }
    },
    [enableCursors, dimensions, timeRange, rectification, settingCursor],
  )

  // ── Main drawing effect ───────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    const persistenceCanvas = persistenceCanvasRef.current
    if (!canvas || !persistenceCanvas) return
    const ctx = canvas.getContext("2d")
    const pCtx = persistenceCanvas.getContext("2d")
    if (!ctx || !pCtx) return

    const { width, height } = dimensions
    canvas.width = width
    canvas.height = height
    persistenceCanvas.width = width
    persistenceCanvas.height = height

    const padding = { top: 28, right: 52, bottom: 40, left: 60 }
    const plotWidth = width - padding.left - padding.right
    const plotHeight = height - padding.top - padding.bottom

    if (plotWidth <= 0 || plotHeight <= 0) return

    // ── Persistence / afterglow effect ────────────────────────────────────
    if (showPersistence && !frozen) {
      persistenceFrameCount.current++
      if (persistenceFrameCount.current % 3 === 0) {
        pCtx.globalCompositeOperation = "destination-out"
        pCtx.fillStyle = "rgba(0, 0, 0, 0.15)"
        pCtx.fillRect(padding.left, padding.top, plotWidth, plotHeight)
        pCtx.globalCompositeOperation = "source-over"
      }
    }

    // ── Clear main canvas with dark background ───────────────────────────
    ctx.fillStyle = colors.background
    ctx.fillRect(0, 0, width, height)

    // Plot background - deep dark for contrast with neumorphic surround
    ctx.fillStyle = colors.plotBackground
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Inner vignette effect (CRT/LCD screen simulation) ────────────────
    // Radial gradient darker at the edges, transparent in center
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
    vignetteGrad.addColorStop(1, "rgba(0, 0, 0, 0.25)")
    ctx.fillStyle = vignetteGrad
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── 10x10 Graticule - supports dots, lines, or off ──────────────────
    const majorDivisionsX = 10
    const majorDivisionsY = 10
    const minorPerMajor = 5
    const centerX = padding.left + plotWidth / 2
    const centerY = padding.top + plotHeight / 2

    if (gridStyle === "lines") {
      // Minor grid
      ctx.strokeStyle = colors.graticuleMinor
      ctx.lineWidth = 0.5
      ctx.beginPath()
      for (let i = 0; i <= majorDivisionsX * minorPerMajor; i++) {
        const x = padding.left + (i / (majorDivisionsX * minorPerMajor)) * plotWidth
        ctx.moveTo(x, padding.top)
        ctx.lineTo(x, padding.top + plotHeight)
      }
      for (let i = 0; i <= majorDivisionsY * minorPerMajor; i++) {
        const y = padding.top + (i / (majorDivisionsY * minorPerMajor)) * plotHeight
        ctx.moveTo(padding.left, y)
        ctx.lineTo(padding.left + plotWidth, y)
      }
      ctx.stroke()

      // Major grid
      ctx.strokeStyle = colors.graticule
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 0; i <= majorDivisionsX; i++) {
        const x = padding.left + (i / majorDivisionsX) * plotWidth
        ctx.moveTo(x, padding.top)
        ctx.lineTo(x, padding.top + plotHeight)
      }
      for (let i = 0; i <= majorDivisionsY; i++) {
        const y = padding.top + (i / majorDivisionsY) * plotHeight
        ctx.moveTo(padding.left, y)
        ctx.lineTo(padding.left + plotWidth, y)
      }
      ctx.stroke()

      // Center crosshair lines
      ctx.strokeStyle = colors.graticuleMajor
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(centerX, padding.top)
      ctx.lineTo(centerX, padding.top + plotHeight)
      ctx.moveTo(padding.left, centerY)
      ctx.lineTo(padding.left + plotWidth, centerY)
      ctx.stroke()
    } else if (gridStyle === "dots") {
      // Flaw Detector dot graticule - only intersection points
      const dotRadius = 1.2
      ctx.fillStyle = colors.graticuleDot

      // Major grid intersection dots
      for (let ix = 0; ix <= majorDivisionsX; ix++) {
        for (let iy = 0; iy <= majorDivisionsY; iy++) {
          const x = padding.left + (ix / majorDivisionsX) * plotWidth
          const y = padding.top + (iy / majorDivisionsY) * plotHeight
          ctx.beginPath()
          ctx.arc(x, y, dotRadius, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Minor grid intersection dots (smaller, dimmer)
      ctx.fillStyle = colors.graticuleMinor
      const smallDotRadius = 0.7
      for (let ix = 0; ix <= majorDivisionsX * minorPerMajor; ix++) {
        // Skip positions that coincide with major dots
        if (ix % minorPerMajor === 0) continue
        for (let iy = 0; iy <= majorDivisionsY * minorPerMajor; iy++) {
          if (iy % minorPerMajor === 0) continue
          const x = padding.left + (ix / (majorDivisionsX * minorPerMajor)) * plotWidth
          const y = padding.top + (iy / (majorDivisionsY * minorPerMajor)) * plotHeight
          ctx.beginPath()
          ctx.arc(x, y, smallDotRadius, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Center crosshair lines (still drawn in dot mode for reference)
      ctx.strokeStyle = colors.graticuleMajor
      ctx.lineWidth = 1
      ctx.setLineDash([2, 4])
      ctx.beginPath()
      ctx.moveTo(centerX, padding.top)
      ctx.lineTo(centerX, padding.top + plotHeight)
      ctx.moveTo(padding.left, centerY)
      ctx.lineTo(padding.left + plotWidth, centerY)
      ctx.stroke()
      ctx.setLineDash([])
    }
    // gridStyle === "off" -- no graticule drawn

    // Zero line emphasis for RF mode (always drawn regardless of grid style)
    if (rectification === "rf") {
      ctx.strokeStyle = colors.graticuleMajor
      ctx.lineWidth = 1.5
      ctx.beginPath()
      const zeroY = padding.top + plotHeight / 2
      ctx.moveTo(padding.left, zeroY)
      ctx.lineTo(padding.left + plotWidth, zeroY)
      ctx.stroke()
    }

    // ── Reject level band ─────────────────────────────────────────────────
    if (rejectLevel > 0) {
      const rejectFraction = rejectLevel / 100
      if (rectification === "rf") {
        const bandHalf = (rejectFraction * plotHeight) / 2
        const zeroY = padding.top + plotHeight / 2
        ctx.fillStyle = colors.reject
        ctx.fillRect(padding.left, zeroY - bandHalf, plotWidth, bandHalf * 2)
        ctx.fillStyle = colors.cursor
        ctx.font = "bold 9px monospace"
        ctx.textAlign = "left"
        ctx.fillText(`REJ ${rejectLevel}%`, padding.left + 4, zeroY - bandHalf - 2)
      } else {
        const bandHeight = rejectFraction * plotHeight
        ctx.fillStyle = colors.reject
        ctx.fillRect(padding.left, padding.top + plotHeight - bandHeight, plotWidth, bandHeight)
        ctx.fillStyle = colors.cursor
        ctx.font = "bold 9px monospace"
        ctx.textAlign = "left"
        ctx.fillText(`REJ ${rejectLevel}%`, padding.left + 4, padding.top + plotHeight - bandHeight - 2)
      }
    }

    // ── Coordinate converters ─────────────────────────────────────────────
    const timeToX = (t: number) => {
      return padding.left + ((t - timeRange.min) / (timeRange.max - timeRange.min)) * plotWidth
    }

    const ampToY = (amp: number) => {
      if (rectification === "rf") {
        return padding.top + plotHeight / 2 - (amp * plotHeight) / 2
      }
      return padding.top + plotHeight - amp * plotHeight
    }

    // ── Gate rendering (neumorphic badge labels, translucent fills) ──────
    const drawGate = (
      gate: GateConfig,
      baseColor: string,
      fillColor: string,
      label: string,
      measurement?: GateMeasurement,
      isFlashing?: boolean,
    ) => {
      if (!gate.enabled) return

      const startX = timeToX(gate.start)
      const endX = timeToX(gate.start + gate.width)
      const clampedStartX = Math.max(padding.left, startX)
      const clampedEndX = Math.min(padding.left + plotWidth, endX)
      if (clampedStartX >= clampedEndX) return

      const thresholdY =
        rectification === "rf"
          ? padding.top + plotHeight / 2 - ((gate.threshold / 100) * plotHeight) / 2
          : padding.top + plotHeight - (gate.threshold / 100) * plotHeight

      // Gate region translucent fill
      const triggered = measurement?.triggered ?? false
      const activeAlpha = triggered ? (isFlashing ? 0.18 : 0.12) : 0.06
      ctx.fillStyle = fillColor.replace(/[\d.]+\)$/, `${activeAlpha})`)
      ctx.fillRect(clampedStartX, padding.top, clampedEndX - clampedStartX, plotHeight)

      // Gate threshold line
      const threshColor = triggered ? (isFlashing ? colors.triggered : baseColor) : baseColor
      ctx.strokeStyle = threshColor
      ctx.lineWidth = triggered ? 2.5 : 2
      ctx.setLineDash(triggered ? [] : [6, 4])
      ctx.beginPath()
      ctx.moveTo(clampedStartX, thresholdY)
      ctx.lineTo(clampedEndX, thresholdY)
      ctx.stroke()
      ctx.setLineDash([])

      // Negative threshold for RF mode
      if (rectification === "rf") {
        const negThresholdY = padding.top + plotHeight / 2 + ((gate.threshold / 100) * plotHeight) / 2
        ctx.strokeStyle = threshColor
        ctx.lineWidth = triggered ? 2.5 : 2
        ctx.setLineDash(triggered ? [] : [6, 4])
        ctx.beginPath()
        ctx.moveTo(clampedStartX, negThresholdY)
        ctx.lineTo(clampedEndX, negThresholdY)
        ctx.stroke()
        ctx.setLineDash([])
      }

      // Gate boundary vertical lines
      ctx.strokeStyle = baseColor + "b3" // ~70% opacity hex
      ctx.lineWidth = 1.5
      ctx.setLineDash([3, 3])

      // Start marker
      if (startX >= padding.left && startX <= padding.left + plotWidth) {
        ctx.beginPath()
        ctx.moveTo(startX, padding.top)
        ctx.lineTo(startX, padding.top + plotHeight)
        ctx.stroke()

        // Start triangle marker at top
        ctx.fillStyle = baseColor
        ctx.beginPath()
        ctx.moveTo(startX, padding.top)
        ctx.lineTo(startX - 5, padding.top - 8)
        ctx.lineTo(startX + 5, padding.top - 8)
        ctx.closePath()
        ctx.fill()
      }

      // End marker
      if (endX >= padding.left && endX <= padding.left + plotWidth) {
        ctx.beginPath()
        ctx.moveTo(endX, padding.top)
        ctx.lineTo(endX, padding.top + plotHeight)
        ctx.stroke()

        ctx.fillStyle = baseColor
        ctx.beginPath()
        ctx.moveTo(endX, padding.top)
        ctx.lineTo(endX - 5, padding.top - 8)
        ctx.lineTo(endX + 5, padding.top - 8)
        ctx.closePath()
        ctx.fill()
      }
      ctx.setLineDash([])

      // ── Gate label as neumorphic badge (small rounded rect with text) ──
      const labelText = label
      ctx.font = `bold ${triggered ? 11 : 10}px monospace`
      const labelWidth = ctx.measureText(labelText).width + 10
      const badgeX = clampedStartX + 3
      const badgeY = padding.top + 4
      const badgeH = 16
      const badgeR = 3

      // Badge background (dark with subtle border simulation)
      ctx.fillStyle = "rgba(13, 17, 23, 0.85)"
      ctx.beginPath()
      ctx.roundRect(badgeX, badgeY, labelWidth, badgeH, badgeR)
      ctx.fill()

      // Badge border (subtle highlight)
      ctx.strokeStyle = triggered ? colors.triggered : baseColor
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(badgeX, badgeY, labelWidth, badgeH, badgeR)
      ctx.stroke()

      // Badge text
      ctx.fillStyle = triggered ? colors.triggered : baseColor
      ctx.textAlign = "left"
      ctx.fillText(labelText, badgeX + 5, badgeY + 12)

      // Threshold percentage label
      ctx.font = "9px monospace"
      ctx.fillStyle = baseColor + "cc" // ~80% opacity
      ctx.textAlign = "right"
      ctx.fillText(`${gate.threshold}%`, clampedEndX - 3, thresholdY - 3)

      // If triggered, show peak marker in gate
      if (triggered && measurement) {
        const peakX = timeToX(measurement.peakTime)
        const peakAmpNorm = measurement.peakAmplitude / 100
        const peakY = ampToY(peakAmpNorm)

        if (peakX >= padding.left && peakX <= padding.left + plotWidth) {
          // Diamond marker at peak
          ctx.fillStyle = colors.triggered
          ctx.beginPath()
          ctx.moveTo(peakX, peakY - 6)
          ctx.lineTo(peakX + 4, peakY)
          ctx.lineTo(peakX, peakY + 6)
          ctx.lineTo(peakX - 4, peakY)
          ctx.closePath()
          ctx.fill()

          // Peak amplitude text
          ctx.fillStyle = colors.triggered
          ctx.font = "bold 9px monospace"
          ctx.textAlign = "center"
          const ampText =
            amplitudeScale === "db"
              ? `${linearToDb(peakAmpNorm).toFixed(1)}dB`
              : `${measurement.peakAmplitude.toFixed(1)}%`
          ctx.fillText(ampText, peakX, peakY - 10)
        }
      }
    }

    // Draw IF (Interface) gate
    if (ifGate) {
      drawGate(ifGate, colors.ifGate, "rgba(180, 80, 200, 0.08)", "IF")
    }

    // Draw Gate A - amber/gold
    if (gateA) {
      drawGate(gateA, colors.gateA, colors.gateAFill, "A", gateAMeasurement, gateAFlash)
    }

    // Draw Gate B - blue
    if (gateB) {
      drawGate(gateB, colors.gateB, colors.gateBFill, "B", gateBMeasurement, gateBFlash)
    }

    // ── DAC Curve Overlay ───────────────────────────────────────────────
    if (dacCurve && dacCurve.length >= 2) {
      // Helper to draw a smooth DAC curve through points with amplitude scaling
      const drawDacLine = (
        points: { time: number; amplitude: number }[],
        color: string,
        lineWidth: number,
        dash: number[],
        label: string,
      ) => {
        ctx.strokeStyle = color
        ctx.lineWidth = lineWidth
        ctx.setLineDash(dash)
        ctx.beginPath()
        let dacStarted = false
        for (let i = 0; i < points.length; i++) {
          const pt = points[i]
          if (pt.time < timeRange.min || pt.time > timeRange.max) continue
          const x = timeToX(pt.time)
          const y = ampToY(pt.amplitude)
          if (!dacStarted) {
            ctx.moveTo(x, y)
            dacStarted = true
          } else {
            // Smooth curve using quadratic bezier between points
            if (i > 0) {
              const prevPt = points[i - 1]
              const prevX = timeToX(prevPt.time)
              const prevY = ampToY(prevPt.amplitude)
              const cpX = (prevX + x) / 2
              const cpY = (prevY + y) / 2
              ctx.quadraticCurveTo(prevX + (x - prevX) * 0.5, prevY, cpX, cpY)
              ctx.lineTo(x, y)
            } else {
              ctx.lineTo(x, y)
            }
          }
        }
        ctx.stroke()
        ctx.setLineDash([])

        // Label at right edge
        if (points.length > 0) {
          const lastPt = points[points.length - 1]
          const labelX = Math.min(timeToX(lastPt.time), padding.left + plotWidth - 4)
          const labelY = ampToY(lastPt.amplitude)
          ctx.fillStyle = color
          ctx.font = "bold 9px monospace"
          ctx.textAlign = "right"
          ctx.fillText(label, padding.left + plotWidth - 4, Math.max(padding.top + 12, Math.min(labelY - 3, padding.top + plotHeight - 4)))
        }
      }

      // Primary DAC curve (full amplitude)
      drawDacLine(dacCurve, colors.dac, 2, [], "DAC")

      // -6dB warning curve (amplitude * 0.501 = -6dB)
      const dac6dB = dacCurve.map((p) => ({ time: p.time, amplitude: p.amplitude * 0.501 }))
      drawDacLine(dac6dB, colors.dacDim, 1.5, [6, 4], "-6dB")

      // -14dB reject curve (amplitude * 0.2 = -14dB)
      const dac14dB = dacCurve.map((p) => ({ time: p.time, amplitude: p.amplitude * 0.2 }))
      drawDacLine(dac14dB, colors.dacDimmer, 1, [3, 3], "-14dB")
    }

    // ── Initial Pulse (Main Bang) label ──────────────────────────────────
    if (showInitialPulse) {
      const ipEnd = timeToX(1.5)
      const ipStart = timeToX(0)
      const clampedIpStart = Math.max(padding.left, ipStart)
      const clampedIpEnd = Math.min(padding.left + plotWidth, ipEnd)

      if (clampedIpEnd > clampedIpStart && clampedIpEnd - clampedIpStart > 20) {
        ctx.fillStyle = colors.textDim
        ctx.font = "8px monospace"
        ctx.textAlign = "center"
        ctx.fillText("IP", (clampedIpStart + clampedIpEnd) / 2, padding.top + plotHeight - 4)
      }
    }

    // ── Peak hold waveform (#e04050 at reduced opacity) ───────────────────
    if (peakHold && peakWaveform.length > 0) {
      ctx.strokeStyle = colors.peakHold
      ctx.lineWidth = 1
      ctx.beginPath()
      let started = false

      for (const point of peakWaveform) {
        if (point.time < timeRange.min || point.time > timeRange.max) continue
        const x = timeToX(point.time)
        const y = ampToY(point.amplitude)
        if (!started) {
          ctx.moveTo(x, y)
          started = true
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.stroke()

      // Peak markers (small triangles at local peaks)
      const peakPositions: { x: number; y: number; amp: number }[] = []
      for (let i = 2; i < peakWaveform.length - 2; i++) {
        const p = peakWaveform[i]
        if (p.time < timeRange.min || p.time > timeRange.max) continue
        const absAmp = Math.abs(p.amplitude)
        if (absAmp < 0.05) continue

        const prevAmp = Math.abs(peakWaveform[i - 1]?.amplitude ?? 0)
        const nextAmp = Math.abs(peakWaveform[i + 1]?.amplitude ?? 0)
        const prev2Amp = Math.abs(peakWaveform[i - 2]?.amplitude ?? 0)
        const next2Amp = Math.abs(peakWaveform[i + 2]?.amplitude ?? 0)

        if (absAmp >= prevAmp && absAmp >= nextAmp && absAmp >= prev2Amp && absAmp >= next2Amp) {
          peakPositions.push({
            x: timeToX(p.time),
            y: ampToY(p.amplitude),
            amp: absAmp,
          })
        }
      }

      // Deduplicate close peaks
      const filteredPeaks: typeof peakPositions = []
      for (const pk of peakPositions) {
        const existing = filteredPeaks.find((fp) => Math.abs(fp.x - pk.x) < 10)
        if (!existing) {
          filteredPeaks.push(pk)
        } else if (pk.amp > existing.amp) {
          Object.assign(existing, pk)
        }
      }

      // Draw peak marker triangles
      ctx.fillStyle = colors.peakHoldFill.replace(/[\d.]+\)$/, "0.6)")
      for (const pk of filteredPeaks) {
        if (pk.amp > 0.1) {
          const markerY = rectification === "rf" ? Math.min(pk.y, centerY) - 2 : pk.y - 2
          ctx.beginPath()
          ctx.moveTo(pk.x, markerY)
          ctx.lineTo(pk.x - 4, markerY - 7)
          ctx.lineTo(pk.x + 4, markerY - 7)
          ctx.closePath()
          ctx.fill()
        }
      }
    }

    // ── Peak Memory trace (displayMode: "peak-memory" or "peak-envelope") ─
    if ((displayMode === "peak-memory" || displayMode === "peak-envelope") && peakMemoryWaveform.length > 0) {
      // Build peak memory path
      const peakMemPath: { x: number; y: number }[] = []
      for (const point of peakMemoryWaveform) {
        if (point.time < timeRange.min || point.time > timeRange.max) continue
        peakMemPath.push({ x: timeToX(point.time), y: ampToY(point.amplitude) })
      }

      if (peakMemPath.length > 1) {
        // Peak memory trace stroke (amber/orange, distinct from live teal)
        ctx.strokeStyle = colors.peakMemory
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(peakMemPath[0].x, peakMemPath[0].y)
        for (let i = 1; i < peakMemPath.length; i++) {
          ctx.lineTo(peakMemPath[i].x, peakMemPath[i].y)
        }
        ctx.stroke()

        // For peak-envelope mode, fill area under peak memory trace
        if (displayMode === "peak-envelope") {
          const baseline = rectification === "rf"
            ? padding.top + plotHeight / 2
            : padding.top + plotHeight
          const envGrad = ctx.createLinearGradient(0, padding.top, 0, baseline)
          envGrad.addColorStop(0, colors.peakEnvelopeFill)
          envGrad.addColorStop(1, "rgba(255, 160, 40, 0.02)")

          ctx.fillStyle = envGrad
          ctx.beginPath()
          ctx.moveTo(peakMemPath[0].x, baseline)
          for (const pt of peakMemPath) {
            ctx.lineTo(pt.x, pt.y)
          }
          ctx.lineTo(peakMemPath[peakMemPath.length - 1].x, baseline)
          ctx.closePath()
          ctx.fill()
        }
      }
    }

    // ── Main waveform: bright teal with glow, 2px width ──────────────────
    const rejectFraction = rejectLevel / 100

    // Build the waveform path once for both stroke and fill
    const waveformPath: { x: number; y: number }[] = []
    for (const point of waveform) {
      if (point.time < timeRange.min || point.time > timeRange.max) continue
      let amp = point.amplitude

      // Apply reject level
      if (rejectLevel > 0) {
        if (rectification === "rf") {
          if (Math.abs(amp) < rejectFraction) amp = 0
        } else {
          if (amp < rejectFraction) amp = 0
        }
      }

      waveformPath.push({ x: timeToX(point.time), y: ampToY(amp) })
    }

    // Gradient fill under waveform for rectified modes (teal to transparent)
    // Enhanced fill behavior based on displayMode
    if (waveformPath.length > 1) {
      const shouldFillRectified = rectification !== "rf"
      const isFillMode = displayMode === "fill"

      if (shouldFillRectified || isFillMode) {
        const baseline = rectification === "rf"
          ? padding.top + plotHeight / 2  // RF fill mode: fill from zero line
          : padding.top + plotHeight      // Rectified: fill from bottom

        if (isFillMode) {
          // Fill mode: stronger gradient fill under the waveform
          const fillGrad = ctx.createLinearGradient(0, padding.top, 0, baseline)
          fillGrad.addColorStop(0, "rgba(0, 212, 170, 0.40)")
          fillGrad.addColorStop(0.3, "rgba(0, 212, 170, 0.25)")
          fillGrad.addColorStop(0.7, "rgba(0, 212, 170, 0.12)")
          fillGrad.addColorStop(1, "rgba(0, 212, 170, 0.03)")

          ctx.fillStyle = fillGrad
          ctx.beginPath()
          ctx.moveTo(waveformPath[0].x, baseline)
          for (const pt of waveformPath) {
            ctx.lineTo(pt.x, pt.y)
          }
          ctx.lineTo(waveformPath[waveformPath.length - 1].x, baseline)
          ctx.closePath()
          ctx.fill()
        } else if (shouldFillRectified) {
          // Default subtle fill for rectified modes
          const fillGrad = ctx.createLinearGradient(0, padding.top, 0, baseline)
          fillGrad.addColorStop(0, "rgba(0, 212, 170, 0.18)")
          fillGrad.addColorStop(0.5, "rgba(0, 212, 170, 0.08)")
          fillGrad.addColorStop(1, "rgba(0, 212, 170, 0.0)")

          ctx.fillStyle = fillGrad
          ctx.beginPath()
          ctx.moveTo(waveformPath[0].x, baseline)
          for (const pt of waveformPath) {
            ctx.lineTo(pt.x, pt.y)
          }
          ctx.lineTo(waveformPath[waveformPath.length - 1].x, baseline)
          ctx.closePath()
          ctx.fill()
        }
      }
    }

    // Waveform stroke with glow shadow
    ctx.shadowColor = colors.waveformGlow
    ctx.shadowBlur = 12
    ctx.strokeStyle = colors.waveform
    ctx.lineWidth = 2
    ctx.beginPath()
    let started = false
    for (const pt of waveformPath) {
      if (!started) {
        ctx.moveTo(pt.x, pt.y)
        started = true
      } else {
        ctx.lineTo(pt.x, pt.y)
      }
    }
    ctx.stroke()
    ctx.shadowBlur = 0

    // ── Draw persistence layer onto main canvas ───────────────────────────
    if (showPersistence && !frozen) {
      pCtx.strokeStyle = "rgba(0, 212, 170, 0.25)"
      pCtx.lineWidth = 1
      pCtx.beginPath()
      let pStarted = false
      for (const point of waveform) {
        if (point.time < timeRange.min || point.time > timeRange.max) continue
        const x = timeToX(point.time)
        const y = ampToY(point.amplitude)
        if (!pStarted) {
          pCtx.moveTo(x, y)
          pStarted = true
        } else {
          pCtx.lineTo(x, y)
        }
      }
      pCtx.stroke()

      ctx.globalAlpha = 0.4
      ctx.drawImage(persistenceCanvas, 0, 0)
      ctx.globalAlpha = 1.0
    }

    // ── Reference cursors ─────────────────────────────────────────────────
    if (enableCursors) {
      const drawCursor = (cursor: CursorPosition, label: string, color: string) => {
        const cx = timeToX(cursor.time)
        const cy = ampToY(cursor.amplitude)

        if (cx < padding.left || cx > padding.left + plotWidth) return
        if (cy < padding.top || cy > padding.top + plotHeight) return

        ctx.strokeStyle = color
        ctx.lineWidth = 1
        ctx.setLineDash([4, 3])
        ctx.beginPath()
        ctx.moveTo(cx, padding.top)
        ctx.lineTo(cx, padding.top + plotHeight)
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(padding.left, cy)
        ctx.lineTo(padding.left + plotWidth, cy)
        ctx.stroke()
        ctx.setLineDash([])

        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(cx, cy, 6, 0, Math.PI * 2)
        ctx.stroke()

        ctx.fillStyle = color
        ctx.font = "bold 10px monospace"
        ctx.textAlign = "left"
        const distance = (effectiveVelocity * cursor.time) / 2000
        const displayDist = units === "in" ? distance / 25.4 : distance
        const ampPercent = Math.abs(cursor.amplitude) * 100
        ctx.fillText(
          `${label}: ${displayDist.toFixed(2)}${units} / ${ampPercent.toFixed(1)}%`,
          cx + 10,
          cy - 10,
        )
      }

      if (cursor1) drawCursor(cursor1, "C1", colors.cursor)
      if (cursor2) drawCursor(cursor2, "C2", "rgba(100, 200, 255, 0.9)")

      // Delta measurement between cursors
      if (cursor1 && cursor2) {
        const deltaTime = Math.abs(cursor2.time - cursor1.time)
        const deltaDist = (effectiveVelocity * deltaTime) / 2000
        const displayDelta = units === "in" ? deltaDist / 25.4 : deltaDist
        const deltaAmp = Math.abs(Math.abs(cursor2.amplitude) - Math.abs(cursor1.amplitude)) * 100
        const deltaDb = linearToDb(Math.abs(cursor2.amplitude) || 0.001) - linearToDb(Math.abs(cursor1.amplitude) || 0.001)

        const c1x = timeToX(cursor1.time)
        const c1y = ampToY(cursor1.amplitude)
        const c2x = timeToX(cursor2.time)
        const c2y = ampToY(cursor2.amplitude)

        ctx.strokeStyle = "rgba(255, 180, 100, 0.6)"
        ctx.lineWidth = 1
        ctx.setLineDash([2, 2])
        ctx.beginPath()
        ctx.moveTo(c1x, c1y)
        ctx.lineTo(c2x, c2y)
        ctx.stroke()
        ctx.setLineDash([])

        const boxX = Math.min(c1x, c2x) + Math.abs(c2x - c1x) / 2
        const boxY = Math.min(c1y, c2y) - 20
        ctx.fillStyle = "rgba(0, 0, 0, 0.8)"
        ctx.fillRect(boxX - 60, boxY - 24, 120, 22)
        ctx.strokeStyle = "rgba(255, 180, 100, 0.6)"
        ctx.lineWidth = 1
        ctx.strokeRect(boxX - 60, boxY - 24, 120, 22)
        ctx.fillStyle = "rgba(255, 200, 140, 0.9)"
        ctx.font = "9px monospace"
        ctx.textAlign = "center"
        ctx.fillText(
          `d=${displayDelta.toFixed(2)}${units} dA=${deltaDb.toFixed(1)}dB`,
          boxX,
          boxY - 10,
        )
      }
    }

    // ── Reference Cursor (Flaw Detector style REF crosshair) ─────────────────
    if (refCursor) {
      const refX = timeToX(refCursor.time)
      const refY = ampToY(refCursor.amplitude)
      const inPlotX = refX >= padding.left && refX <= padding.left + plotWidth
      const inPlotY = refY >= padding.top && refY <= padding.top + plotHeight

      if (inPlotX || inPlotY) {
        // Vertical crosshair line
        if (inPlotX) {
          ctx.strokeStyle = colors.refCursor
          ctx.lineWidth = 1
          ctx.setLineDash([6, 3])
          ctx.beginPath()
          ctx.moveTo(refX, padding.top)
          ctx.lineTo(refX, padding.top + plotHeight)
          ctx.stroke()
          ctx.setLineDash([])
        }

        // Horizontal crosshair line
        if (inPlotY) {
          ctx.strokeStyle = colors.refCursor
          ctx.lineWidth = 1
          ctx.setLineDash([6, 3])
          ctx.beginPath()
          ctx.moveTo(padding.left, refY)
          ctx.lineTo(padding.left + plotWidth, refY)
          ctx.stroke()
          ctx.setLineDash([])
        }

        // Crosshair intersection marker
        if (inPlotX && inPlotY) {
          ctx.strokeStyle = colors.refCursor
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(refX, refY, 5, 0, Math.PI * 2)
          ctx.stroke()

          // Small cross at center
          ctx.beginPath()
          ctx.moveTo(refX - 3, refY)
          ctx.lineTo(refX + 3, refY)
          ctx.moveTo(refX, refY - 3)
          ctx.lineTo(refX, refY + 3)
          ctx.stroke()
        }

        // REF label with time and amplitude values
        const refDist = (effectiveVelocity * refCursor.time) / 2000
        const refDisplayDist = units === "in" ? refDist / 25.4 : refDist
        const refAmpPercent = Math.abs(refCursor.amplitude) * 100

        // Badge background
        const refLabelX = inPlotX ? Math.min(refX + 10, padding.left + plotWidth - 130) : padding.left + 4
        const refLabelY = inPlotY ? Math.max(refY - 24, padding.top + 4) : padding.top + 4
        ctx.fillStyle = "rgba(13, 17, 23, 0.9)"
        ctx.beginPath()
        ctx.roundRect(refLabelX - 2, refLabelY - 2, 128, 20, 3)
        ctx.fill()
        ctx.strokeStyle = colors.refCursor
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.roundRect(refLabelX - 2, refLabelY - 2, 128, 20, 3)
        ctx.stroke()

        ctx.fillStyle = colors.refCursor
        ctx.font = "bold 9px monospace"
        ctx.textAlign = "left"
        ctx.fillText(
          `REF ${refDisplayDist.toFixed(2)}${units} ${refAmpPercent.toFixed(1)}%`,
          refLabelX + 2,
          refLabelY + 12,
        )

        // dB difference between reference and current peak
        let currentPeakAmp = 0
        for (const point of waveform) {
          const absAmp = Math.abs(point.amplitude)
          if (absAmp > currentPeakAmp) currentPeakAmp = absAmp
        }
        if (currentPeakAmp > 0.001 && Math.abs(refCursor.amplitude) > 0.001) {
          const dbDiff = linearToDb(currentPeakAmp) - linearToDb(Math.abs(refCursor.amplitude))
          const dbSign = dbDiff >= 0 ? "+" : ""
          ctx.fillStyle = dbDiff >= 0 ? "rgba(100, 255, 180, 0.9)" : "rgba(255, 140, 100, 0.9)"
          ctx.font = "bold 10px monospace"
          ctx.textAlign = "left"
          ctx.fillText(
            `${dbSign}${dbDiff.toFixed(1)}dB`,
            refLabelX + 2,
            refLabelY + 32,
          )
        }
      }
    }

    // ── Axis labels ───────────────────────────────────────────────────────
    ctx.fillStyle = colors.text
    ctx.font = "10px monospace"

    // X-axis labels
    for (let i = 0; i <= majorDivisionsX; i++) {
      const time = timeRange.min + (i / majorDivisionsX) * (timeRange.max - timeRange.min)
      const distance = (effectiveVelocity * time) / 2000
      const displayValue = units === "in" ? distance / 25.4 : distance
      const x = padding.left + (i / majorDivisionsX) * plotWidth
      ctx.textAlign = "center"
      ctx.fillText(displayValue.toFixed(1), x, height - 10)
    }

    // Y-axis labels
    ctx.textAlign = "right"
    if (amplitudeScale === "db") {
      for (let i = 0; i <= majorDivisionsY; i++) {
        let dbVal: number
        if (rectification === "rf") {
          const fraction = i / majorDivisionsY
          if (fraction <= 0.5) {
            const linVal = 1 - fraction * 2
            dbVal = linVal > 0.001 ? 20 * Math.log10(linVal) : -60
          } else {
            const linVal = (fraction - 0.5) * 2
            dbVal = linVal > 0.001 ? -(20 * Math.log10(linVal)) : 60
          }
          const y = padding.top + (i / majorDivisionsY) * plotHeight
          if (fraction < 0.5) {
            const lin = 1 - fraction * 2
            const db = lin > 0.001 ? 20 * Math.log10(lin) : -60
            ctx.fillText(`${db > -60 ? db.toFixed(0) : "-inf"}`, padding.left - 6, y + 3)
          } else if (fraction === 0.5) {
            ctx.fillText("0", padding.left - 6, y + 3)
          } else {
            const lin = (fraction - 0.5) * 2
            const db = lin > 0.001 ? 20 * Math.log10(lin) : -60
            ctx.fillText(`${db > -60 ? db.toFixed(0) : "-inf"}`, padding.left - 6, y + 3)
          }
        } else {
          const fraction = i / majorDivisionsY
          const linVal = 1 - fraction
          dbVal = linVal > 0.001 ? 20 * Math.log10(linVal) : -60
          const y = padding.top + (i / majorDivisionsY) * plotHeight
          ctx.fillText(`${dbVal > -60 ? dbVal.toFixed(0) : "-inf"}`, padding.left - 6, y + 3)
        }
      }
    } else {
      for (let i = 0; i <= majorDivisionsY; i++) {
        let percent: number
        if (rectification === "rf") {
          percent = 100 - (i / majorDivisionsY) * 200
        } else {
          percent = 100 - (i / majorDivisionsY) * 100
        }
        const y = padding.top + (i / majorDivisionsY) * plotHeight
        ctx.fillText(`${percent.toFixed(0)}%`, padding.left - 6, y + 3)
      }
    }

    // Axis titles
    ctx.font = "11px monospace"
    ctx.fillStyle = colors.textDim
    ctx.textAlign = "center"
    ctx.fillText(`Sound Path (${units})`, width / 2, height - 1)

    ctx.save()
    ctx.translate(12, height / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText(amplitudeScale === "db" ? "dB" : "% FSH", 0, 0)
    ctx.restore()

    // ── Plot border ───────────────────────────────────────────────────────
    ctx.strokeStyle = colors.graticule
    ctx.lineWidth = 1.5
    ctx.strokeRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Zoom indicator (legacy zoomGate + new zoomMode) ─────────────────
    if (zoomGate) {
      ctx.fillStyle = "rgba(255, 200, 80, 0.9)"
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.fillText(`ZOOM: Gate ${zoomGate} (${zoomFactor}x)`, padding.left + 4, padding.top + plotHeight - 4)
    } else if (zoomMode !== "off") {
      // Flaw Detector zoom mode indicator
      const zoomLabel = zoomMode === "gate-a" ? "Gate A" : zoomMode === "gate-b" ? "Gate B" : "Custom"
      const zoomFactorDisplay = computedZoomFactor >= 1.1 ? `x${computedZoomFactor.toFixed(1)}` : ""

      // ZOOM badge background
      const zoomBadgeX = padding.left + 4
      const zoomBadgeY = padding.top + plotHeight - 20
      const zoomText = `ZOOM ${zoomLabel} ${zoomFactorDisplay}`
      ctx.font = "bold 10px monospace"
      const zoomTextW = ctx.measureText(zoomText).width + 12

      ctx.fillStyle = "rgba(13, 17, 23, 0.85)"
      ctx.beginPath()
      ctx.roundRect(zoomBadgeX, zoomBadgeY, zoomTextW, 16, 3)
      ctx.fill()
      ctx.strokeStyle = "rgba(255, 200, 80, 0.5)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(zoomBadgeX, zoomBadgeY, zoomTextW, 16, 3)
      ctx.stroke()

      ctx.fillStyle = "rgba(255, 200, 80, 0.9)"
      ctx.textAlign = "left"
      ctx.fillText(zoomText, zoomBadgeX + 6, zoomBadgeY + 12)
    }

    // ── Frozen overlay (drawn on canvas, dimming) ─────────────────────────
    if (frozen) {
      // Subtle dimming overlay
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)"
      ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)
    }

    // ── Top-left status badges row ─────────────────────────────────────────
    let badgeOffsetX = padding.left + 4

    // Peak hold indicator
    if (peakHold) {
      ctx.fillStyle = colors.peakHold
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.fillText("PEAK", badgeOffsetX, 18)
      badgeOffsetX += ctx.measureText("PEAK").width + 8
    }

    // Display mode indicator (when not normal)
    if (displayMode !== "normal") {
      const modeLabels: Record<string, string> = {
        "peak-memory": "PK MEM",
        "peak-envelope": "PK ENV",
        "fill": "FILL",
      }
      const modeLabel = modeLabels[displayMode] || displayMode.toUpperCase()
      ctx.fillStyle = colors.peakMemory
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.fillText(modeLabel, badgeOffsetX, 18)
      badgeOffsetX += ctx.measureText(modeLabel).width + 8
    }

    // TCG active indicator badge
    if (tcgEnabled) {
      // Draw TCG badge with neumorphic styling
      const tcgBadgeX = badgeOffsetX
      const tcgBadgeY = 6
      const tcgBadgeW = 36
      const tcgBadgeH = 16

      ctx.fillStyle = "rgba(13, 17, 23, 0.85)"
      ctx.beginPath()
      ctx.roundRect(tcgBadgeX, tcgBadgeY, tcgBadgeW, tcgBadgeH, 3)
      ctx.fill()
      ctx.strokeStyle = "rgba(60, 200, 120, 0.4)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(tcgBadgeX, tcgBadgeY, tcgBadgeW, tcgBadgeH, 3)
      ctx.stroke()

      ctx.fillStyle = colors.tcgBadge
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.fillText("TCG", tcgBadgeX + 5, tcgBadgeY + 12)
      badgeOffsetX += tcgBadgeW + 8
    }

    // DAC indicator (when DAC curve is present)
    if (dacCurve && dacCurve.length >= 2) {
      const dacBadgeX = badgeOffsetX
      const dacBadgeY = 6
      const dacBadgeW = 36
      const dacBadgeH = 16

      ctx.fillStyle = "rgba(13, 17, 23, 0.85)"
      ctx.beginPath()
      ctx.roundRect(dacBadgeX, dacBadgeY, dacBadgeW, dacBadgeH, 3)
      ctx.fill()
      ctx.strokeStyle = "rgba(220, 60, 180, 0.4)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(dacBadgeX, dacBadgeY, dacBadgeW, dacBadgeH, 3)
      ctx.stroke()

      ctx.fillStyle = colors.dac
      ctx.font = "bold 10px monospace"
      ctx.textAlign = "left"
      ctx.fillText("DAC", dacBadgeX + 5, dacBadgeY + 12)
      badgeOffsetX += dacBadgeW + 8
    }

    // ── Cursor mode indicator ─────────────────────────────────────────────
    if (enableCursors) {
      ctx.fillStyle = colors.cursor
      ctx.font = "9px monospace"
      ctx.textAlign = "right"
      ctx.fillText(`Cursor: C${settingCursor}`, width - padding.right - 4, 18)
    }
  }, [
    waveform,
    peakWaveform,
    peakMemoryWaveform,
    dimensions,
    timeRange,
    gateA,
    gateB,
    ifGate,
    gateAMeasurement,
    gateBMeasurement,
    gateAFlash,
    gateBFlash,
    rectification,
    frozen,
    peakHold,
    effectiveVelocity,
    units,
    colors,
    amplitudeScale,
    rejectLevel,
    showInitialPulse,
    showPersistence,
    zoomGate,
    zoomFactor,
    enableCursors,
    cursor1,
    cursor2,
    settingCursor,
    displayMode,
    gridStyle,
    refCursor,
    dacCurve,
    tcgEnabled,
    zoomMode,
    computedZoomFactor,
  ])

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Neumorphic recessed display bezel ─────────────────────────────── */}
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
        {/* Inner screen well -- second level of neumorphic depth */}
        <div
          ref={containerRef}
          className="relative w-full h-full overflow-hidden"
          style={{
            background: "#0d1117",
            borderRadius: "6px",
            boxShadow: [
              "inset 0 2px 10px rgba(0, 0, 0, 0.8)",
              "inset 0 0 30px rgba(0, 0, 0, 0.3)",
              "inset 0 0 2px rgba(0, 0, 0, 0.6)",
            ].join(", "),
          }}
        >
          {/* Persistence layer (behind main canvas) */}
          <canvas
            ref={persistenceCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ imageRendering: "crisp-edges", opacity: 0 }}
          />
          {/* Main canvas */}
          <canvas
            ref={canvasRef}
            width={dimensions.width}
            height={dimensions.height}
            className="absolute inset-0 w-full h-full"
            style={{
              imageRendering: "crisp-edges",
              cursor: enableCursors ? "crosshair" : "default",
            }}
            onClick={handleCanvasClick}
          />

          {/* Inner vignette overlay (CSS) -- reinforces the canvas vignette */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              borderRadius: "6px",
              boxShadow: "inset 0 0 40px rgba(0, 0, 0, 0.35), inset 0 0 80px rgba(0, 0, 0, 0.15)",
            }}
          />

          {/* ── FROZEN badge overlay (neumorphic raised style) ──────────── */}
          {frozen && (
            <div
              className="absolute top-3 right-3 z-10 pointer-events-none select-none"
              style={{
                background: "linear-gradient(180deg, #2a2030 0%, #1e1828 100%)",
                color: "#e04050",
                fontFamily: "var(--font-mono, monospace)",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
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
              FROZEN
            </div>
          )}
        </div>
      </div>

      {/* ── Status bar (neumorphic appearance) ─────────────────────────────── */}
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
          {/* Range badge */}
          <span
            style={{
              background: "rgba(0, 180, 216, 0.08)",
              border: "1px solid rgba(0, 180, 216, 0.15)",
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: "#8ab4c0",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Range: {signal.range.toFixed(0)} {units}
          </span>
          {/* Delay badge */}
          <span
            style={{
              background: "rgba(0, 180, 216, 0.08)",
              border: "1px solid rgba(0, 180, 216, 0.15)",
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: "#8ab4c0",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Delay: {signal.delay.toFixed(1)} us
          </span>
          {/* Velocity badge */}
          <span
            style={{
              background: "rgba(0, 180, 216, 0.08)",
              border: "1px solid rgba(0, 180, 216, 0.15)",
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: "#8ab4c0",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Vel: {effectiveVelocity.toFixed(0)} m/s
          </span>
          {/* SNR badge */}
          {snr !== null && (
            <span
              style={{
                background: snr > 20
                  ? "rgba(46, 196, 178, 0.10)"
                  : snr > 12
                    ? "rgba(255, 183, 3, 0.10)"
                    : "rgba(230, 57, 70, 0.10)",
                border: `1px solid ${
                  snr > 20
                    ? "rgba(46, 196, 178, 0.2)"
                    : snr > 12
                      ? "rgba(255, 183, 3, 0.2)"
                      : "rgba(230, 57, 70, 0.2)"
                }`,
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.65rem",
                color: snr > 20 ? "#5ee0c0" : snr > 12 ? "#f0c040" : "#e04050",
                boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
              }}
            >
              SNR: {snr.toFixed(1)} dB
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* TCG status bar badge */}
          {tcgEnabled && (
            <span
              style={{
                background: "rgba(60, 200, 120, 0.10)",
                border: "1px solid rgba(60, 200, 120, 0.25)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.65rem",
                fontWeight: 700,
                color: "#3cc878",
                boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
              }}
            >
              TCG
            </span>
          )}
          {/* DAC status bar badge */}
          {dacCurve && dacCurve.length >= 2 && (
            <span
              style={{
                background: "rgba(220, 60, 180, 0.10)",
                border: "1px solid rgba(220, 60, 180, 0.25)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.65rem",
                fontWeight: 700,
                color: "#dc3cb4",
                boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
              }}
            >
              DAC
            </span>
          )}
          {/* Zoom mode status bar badge */}
          {zoomMode !== "off" && (
            <span
              style={{
                background: "rgba(255, 200, 80, 0.10)",
                border: "1px solid rgba(255, 200, 80, 0.25)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.65rem",
                fontWeight: 700,
                color: "#ffc850",
                boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
              }}
            >
              ZOOM {computedZoomFactor >= 1.1 ? `x${computedZoomFactor.toFixed(1)}` : ""}
            </span>
          )}
          {/* Reject badge */}
          {rejectLevel > 0 && (
            <span
              style={{
                background: "rgba(230, 57, 70, 0.10)",
                border: "1px solid rgba(230, 57, 70, 0.2)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.65rem",
                fontWeight: 600,
                color: "#e04050",
                boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
              }}
            >
              REJ {rejectLevel}%
            </span>
          )}
          {/* Rectification mode badge */}
          <span
            style={{
              background: rectification === "rf"
                ? "rgba(0, 180, 216, 0.12)"
                : rectification === "half-wave"
                  ? "rgba(255, 183, 3, 0.10)"
                  : "rgba(46, 196, 178, 0.10)",
              border: `1px solid ${
                rectification === "rf"
                  ? "rgba(0, 180, 216, 0.2)"
                  : rectification === "half-wave"
                    ? "rgba(255, 183, 3, 0.2)"
                    : "rgba(46, 196, 178, 0.2)"
              }`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              fontWeight: 600,
              color: rectification === "rf"
                ? "#00B4D8"
                : rectification === "half-wave"
                  ? "#FFB703"
                  : "#2EC4B2",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            {rectification === "rf" ? "RF" : rectification === "half-wave" ? "HALF+" : "FULL"}
          </span>
          {/* Amplitude scale badge */}
          <span
            style={{
              background: amplitudeScale === "db"
                ? "rgba(68, 136, 204, 0.10)"
                : "rgba(46, 196, 178, 0.10)",
              border: `1px solid ${
                amplitudeScale === "db"
                  ? "rgba(68, 136, 204, 0.2)"
                  : "rgba(46, 196, 178, 0.2)"
              }`,
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              fontWeight: 600,
              color: amplitudeScale === "db" ? "#6aa8e0" : "#5ee0c0",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            {amplitudeScale === "db" ? "dB" : "%FSH"}
          </span>
          {/* Gain badge */}
          <span
            style={{
              background: "rgba(0, 180, 216, 0.08)",
              border: "1px solid rgba(0, 180, 216, 0.15)",
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.65rem",
              color: "#8ab4c0",
              boxShadow: "inset 0 1px 2px rgba(0, 0, 0, 0.2), 0 1px 0 rgba(255, 255, 255, 0.02)",
            }}
          >
            Gain: {signal.gain.toFixed(1)} dB
          </span>
        </div>
      </div>
    </div>
  )
}
