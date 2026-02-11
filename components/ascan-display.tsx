/**
 * AScanDisplay — Primary A-scan oscilloscope visualization (HTML5 Canvas 2D)
 *
 * An A-scan plots signal amplitude (Y-axis, 0–100% FSH or dB) against sound
 * path / time-of-flight (X-axis). It is the fundamental UT display: each
 * vertical spike represents an ultrasonic echo returning from a reflector
 * (backwall, flaw, interface, etc.).
 *
 * This component is consumed exclusively by the thickness page (`/thickness`)
 * and renders into a double-buffered canvas pair:
 *   - Main canvas: waveform, gates, graticule, DAC curves, badges, axis labels
 *   - Persistence canvas: phosphor afterglow trail composited behind the main
 *
 * Rendering pipeline (drawn back-to-front each frame):
 *   1. Background fill + radial vignette (CRT screen simulation)
 *   2. Graticule grid (lines / dots / off) + center crosshair
 *   3. Rejection band overlay (suppresses low-amplitude noise)
 *   4. Gates (IF, A, B) — time windows with threshold lines; when the
 *      waveform crosses a gate threshold the gate "triggers" and a peak
 *      marker + measurement appears
 *   5. DAC curve overlay (primary, -6 dB, -14 dB)
 *   6. Initial Pulse "IP" label (visible for single-element probes)
 *   7. Peak hold trace + peak memory / envelope accumulation
 *   8. Waveform stroke with glow shadow + optional gradient fill
 *   9. Persistence afterglow (composited from persistence canvas at 40% alpha)
 *  10. Cursors, reference cursor, axis labels, status badges
 *
 * Theme-aware: `useTheme()` from next-themes selects between NEU_COLORS (dark)
 * and NEU_COLORS_LIGHT palettes. All canvas drawing reads from the active
 * palette so colors update instantly on theme toggle.
 *
 * Key UT concepts used here:
 *   - FSH (Full Scale Height): Normalized 0–100% amplitude scale
 *   - Gates: Timed measurement windows with amplitude thresholds
 *   - Rectification: RF (bipolar), half-wave (+only), full-wave (absolute)
 *   - DAC (Distance Amplitude Correction): Compensates signal loss over distance
 *   - TCG (Time Corrected Gain): Gain-vs-time curve that flattens the DAC
 *   - Persistence: Phosphor afterglow effect showing recent waveform history
 */
"use client"

import { useRef, useEffect, useMemo, useState, useCallback } from "react"
import { useTheme } from "next-themes"
import type { WaveformPoint, SignalConfig, GateConfig, GateMeasurement } from "@/lib/ut-signal"
import { linearToDb } from "@/lib/ut-signal"

// ═══════════════════════════════════════════════════════════════════════════════
// COLOR PALETTES — Neumorphic dark & light schemes for Canvas 2D rendering
// ═══════════════════════════════════════════════════════════════════════════════
// Each palette defines every color the canvas uses: waveform trace, gates,
// graticule, text, DAC curves, status indicators, etc. The active palette is
// selected at render time via useTheme() so both canvases stay in sync with
// the CSS theme class on <html>.

// Type contract for a complete canvas color palette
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

// Dark mode palette — teal waveform on near-black background, gold Gate A, blue Gate B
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

// Light mode palette — darker teal waveform on light gray, amber Gate A, blue Gate B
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

// Legacy phosphor selector — retained for prop compatibility but no longer drives rendering
type PhosphorScheme = "green" | "yellow" | "white" | "blue"

// ═══════════════════════════════════════════════════════════════════════════════
// TYPE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════════

// Measurement cursor placed by clicking on the canvas (when enableCursors is true)
interface CursorPosition {
  time: number
  amplitude: number
}

/**
 * Props for the AScanDisplay component.
 *
 * Required props supply the waveform data, signal configuration, display state
 * (frozen, rectification, units), and measurement context (gates, velocity).
 * Optional props add advanced features: DAC curves, zoom, cursors, display
 * modes, peak memory, and TCG indication. All optional props have safe defaults
 * so the component works with minimal configuration.
 */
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

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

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
  // ── Refs & State ──────────────────────────────────────────────────────────
  const canvasRef = useRef<HTMLCanvasElement>(null)             // Main drawing surface
  const persistenceCanvasRef = useRef<HTMLCanvasElement>(null)  // Off-screen phosphor afterglow buffer
  const containerRef = useRef<HTMLDivElement>(null)             // Outer div for ResizeObserver
  const [peakWaveform, setPeakWaveform] = useState<WaveformPoint[]>([])        // Peak-hold envelope (max of all frames)
  const [peakMemoryWaveform, setPeakMemoryWaveform] = useState<WaveformPoint[]>([]) // Accumulated peak memory trace
  const [dimensions, setDimensions] = useState({ width: 800, height: 450 })    // Canvas pixel dimensions (responsive)
  const [cursor1, setCursor1] = useState<CursorPosition | null>(null)          // First measurement cursor
  const [cursor2, setCursor2] = useState<CursorPosition | null>(null)          // Second measurement cursor
  const [settingCursor, setSettingCursor] = useState<1 | 2>(1)                 // Which cursor the next click places
  const [gateAFlash, setGateAFlash] = useState(false)   // 150 ms flash on Gate A trigger edge
  const [gateBFlash, setGateBFlash] = useState(false)    // 150 ms flash on Gate B trigger edge
  const prevTriggeredA = useRef(false)   // Previous frame trigger state for edge detection
  const prevTriggeredB = useRef(false)
  const animFrameRef = useRef<number>(0)
  const persistenceFrameCount = useRef(0)  // Frame counter — persistence fades every 3rd frame

  // ── Theme-aware palette selection ─────────────────────────────────────────
  // Reads the current theme from next-themes; every canvas draw call reads
  // from `colors` so the display repaints correctly on theme toggle.
  const { theme } = useTheme()
  const colors = theme === "light" ? NEU_COLORS_LIGHT : NEU_COLORS

  // ── Time range calculation with zoom/expansion support ────────────────────
  // Converts the physical range (mm or in) into a microsecond time window for
  // the X-axis. When a zoom mode is active the window narrows around the
  // selected gate, expanding that region to fill the display.
  const timeRange = useMemo(() => {
    // Convert range to round-trip time: t = 2d/v (factor of 2000 for mm→us)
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
  // Detects the rising edge of a gate trigger (false→true transition) and
  // fires a 150 ms visual flash on the gate's threshold line and fill.
  // This gives the operator instant feedback that a signal crossed the gate.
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
  // Maintains a running maximum-amplitude envelope across all frames. Each new
  // waveform sample is compared against the stored peak; the larger value wins.
  // The resulting trace shows the highest signal ever seen at each time position.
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
  // Similar to peak hold but rendered as a separate amber trace (peak-memory)
  // or as a filled envelope (peak-envelope). Cleared when parent changes the
  // onClearPeakMemory callback identity.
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
  // Computes Signal-to-Noise Ratio in dB: 20*log10(peakSignal / rmsNoise).
  // Ignores the initial pulse region (< 2 us) and uses a 10% threshold to
  // separate "noise floor" samples from "signal" samples. Displayed in the
  // status bar with color coding: green (>20 dB), amber (12–20), red (<12).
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
  // Maps a mouse click in pixel space back to (time, amplitude) coordinates
  // and alternates between placing cursor C1 and C2. When both cursors are
  // placed, a delta measurement (distance + dB difference) is drawn between them.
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

  // ═════════════════════════════════════════════════════════════════════════
  // MAIN DRAW LOOP — runs on every dependency change (effectively every frame)
  // ═════════════════════════════════════════════════════════════════════════
  // This single useEffect contains the entire Canvas 2D rendering pipeline.
  // Drawing order matters: later stages paint over earlier ones (painter's
  // algorithm). The pipeline is:
  //   1. Persistence fade (off-screen canvas)
  //   2. Background + vignette
  //   3. Graticule (grid)
  //   4. Rejection band
  //   5. Gates (IF → A → B)
  //   6. DAC curves
  //   7. Initial Pulse label
  //   8. Peak hold / peak memory traces
  //   9. Live waveform stroke + fill
  //  10. Persistence composite
  //  11. Cursors + reference cursor
  //  12. Axis labels + titles
  //  13. Plot border
  //  14. Zoom indicator
  //  15. Frozen overlay
  //  16. Status badges (PEAK, PK MEM, TCG, DAC, cursor mode)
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

    // ── STAGE 1: Persistence / afterglow effect ──────────────────────────
    // Every 3rd frame, partially erase the persistence canvas using
    // "destination-out" compositing (subtractive alpha). This creates a
    // phosphor decay trail: old traces fade gradually while the current
    // waveform stays bright. The persistence canvas is composited onto the
    // main canvas later (stage 10) at 40% opacity.
    if (showPersistence && !frozen) {
      persistenceFrameCount.current++
      if (persistenceFrameCount.current % 3 === 0) {
        pCtx.globalCompositeOperation = "destination-out"
        pCtx.fillStyle = "rgba(0, 0, 0, 0.15)"
        pCtx.fillRect(padding.left, padding.top, plotWidth, plotHeight)
        pCtx.globalCompositeOperation = "source-over"
      }
    }

    // ── STAGE 2a: Clear main canvas with background fill ─────────────────
    ctx.fillStyle = colors.background
    ctx.fillRect(0, 0, width, height)

    // Plot background - deep dark for contrast with neumorphic surround
    ctx.fillStyle = colors.plotBackground
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── STAGE 2b: Inner vignette effect (CRT/LCD screen simulation) ──────
    // Radial gradient darkens the plot edges, simulating the look of a
    // recessed CRT display. Transparent at center, 25% black at edges.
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

    // ── STAGE 3: Graticule (10x10 grid with 5 minor subdivisions per major)
    // Three styles: "lines" draws a full mesh, "dots" draws only at grid
    // intersections, "off" skips the grid entirely. A center crosshair is
    // always drawn (dashed in dot mode) for amplitude/time reference.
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

    // Zero-line emphasis for RF mode — in RF (unrectified) mode the waveform
    // swings above and below the center baseline; this line marks 0% amplitude.
    if (rectification === "rf") {
      ctx.strokeStyle = colors.graticuleMajor
      ctx.lineWidth = 1.5
      ctx.beginPath()
      const zeroY = padding.top + plotHeight / 2
      ctx.moveTo(padding.left, zeroY)
      ctx.lineTo(padding.left + plotWidth, zeroY)
      ctx.stroke()
    }

    // ── STAGE 4: Reject level band ────────────────────────────────────────
    // Rejection suppresses signals below a threshold (% FSH). Drawn as a
    // translucent red band from the baseline up to the reject level. In RF
    // mode it is symmetric around zero. Any waveform amplitude within the
    // band is zeroed out during waveform rendering (stage 9).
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
    // Map between UT domain (time in us, amplitude 0..1 or -1..1) and canvas
    // pixel coordinates. Used by every subsequent drawing stage.
    // timeToX: microseconds → horizontal pixel position within the plot area
    const timeToX = (t: number) => {
      return padding.left + ((t - timeRange.min) / (timeRange.max - timeRange.min)) * plotWidth
    }

    // ampToY: normalized amplitude → vertical pixel position
    // RF mode: bipolar -1..+1 mapped around vertical center (0 at midpoint)
    // Rectified modes: unipolar 0..1 mapped from bottom (0%) to top (100%)
    const ampToY = (amp: number) => {
      if (rectification === "rf") {
        return padding.top + plotHeight / 2 - (amp * plotHeight) / 2
      }
      return padding.top + plotHeight - amp * plotHeight
    }

    // ── STAGE 5: Gate rendering ───────────────────────────────────────────
    // Gates are timed measurement windows with amplitude thresholds. When the
    // waveform crosses a gate's threshold within its time span, the gate
    // "triggers" and captures the peak amplitude + time-of-flight for thickness
    // calculation. Each gate draws:
    //   - Translucent fill across its time span (brightens on trigger)
    //   - Horizontal threshold line (solid when triggered, dashed otherwise)
    //   - Vertical boundary markers with triangle indicators at top
    //   - Neumorphic badge label (e.g. "A", "B", "IF")
    //   - Diamond peak marker + amplitude text when triggered
    // Gate types: IF (Interface), A (primary measurement), B (second echo for E-E mode)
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

    // ── STAGE 6: DAC Curve Overlay ─────────────────────────────────────
    // DAC (Distance Amplitude Correction) compensates for signal loss as
    // sound travels further into the material. Three curves are drawn:
    //   - Primary DAC: the reference amplitude at each distance (solid line)
    //   - -6 dB: warning level (amplitude * 0.501, dashed)
    //   - -14 dB: reject/evaluation level (amplitude * 0.2, dotted)
    // Points are connected with quadratic bezier curves for smoothness.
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

    // ── STAGE 7: Initial Pulse (Main Bang) label ────────────────────────
    // The "IP" or "main bang" is the electrical excitation pulse at time zero.
    // Single-element probes show this; dual-element probes suppress it
    // (showInitialPulse=false) because separate TX/RX crystals eliminate it.
    // Only labels the region — the actual waveform spike comes from the data.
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

    // ── STAGE 8a: Peak hold trace ─────────────────────────────────────────
    // Renders the accumulated peak-hold envelope as a red trace with triangle
    // markers at local maxima. Helps the operator see the maximum amplitude
    // reached at each point in time, useful for scanning across a test piece.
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

    // ── STAGE 8b: Peak memory / envelope trace ───────────────────────────
    // "peak-memory" draws an amber stroke showing the accumulated maximum.
    // "peak-envelope" adds a gradient fill beneath the amber trace, creating
    // a shaded region that makes the peak envelope visually prominent.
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

    // ── STAGE 9: Main waveform stroke + optional fill ────────────────────
    // The live waveform is the core visualization. Built in two passes:
    //   Pass 1: Build the waveform path array, applying reject suppression
    //           (amplitudes below reject level are zeroed out).
    //   Pass 2a: Gradient fill under the waveform (rectified or "fill" mode)
    //   Pass 2b: Stroke the waveform with a 2px teal line + glow shadow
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

    // Waveform stroke with glow shadow — the teal glow simulates CRT phosphor bloom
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

    // ── STAGE 10: Draw persistence layer onto main canvas ─────────────────
    // The current waveform is drawn onto the persistence canvas (building up
    // the trail), then the entire persistence buffer is composited onto the
    // main canvas at 40% opacity. This creates the phosphor afterglow effect
    // seen on real CRT-based UT instruments.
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

    // ── STAGE 11a: Measurement cursors (C1, C2) ──────────────────────────
    // User-placed crosshair cursors for manual distance/amplitude measurement.
    // Each cursor shows its position in display units + %FSH. When both C1
    // and C2 are placed, a delta line and badge show the distance and dB
    // difference between them — useful for sizing and comparison.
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

    // ── STAGE 11b: Reference cursor (REF crosshair) ─────────────────────
    // A fixed reference crosshair placed by the parent component, showing a
    // known position. Displays the dB difference between the current peak
    // amplitude and the reference amplitude — green if above, orange if below.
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

    // ── STAGE 12: Axis labels + titles ────────────────────────────────────
    // X-axis: sound path distance in the selected unit system (mm or in),
    // computed from time-of-flight: distance = velocity * time / 2.
    // Y-axis: amplitude in %FSH or dB (logarithmic), with RF mode showing
    // a bipolar scale (-100% to +100%) and rectified modes showing 0–100%.
    ctx.fillStyle = colors.text
    ctx.font = "10px monospace"

    // X-axis labels (sound path distance)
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

    // ── STAGE 13: Plot border ──────────────────────────────────────────────
    ctx.strokeStyle = colors.graticule
    ctx.lineWidth = 1.5
    ctx.strokeRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── STAGE 14: Zoom indicator badge ─────────────────────────────────────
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

    // ── STAGE 15: Frozen overlay ───────────────────────────────────────────
    // When frozen, a semi-transparent black layer dims the entire plot area.
    // The waveform data is not updated while frozen (handled by parent).
    if (frozen) {
      // Subtle dimming overlay
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)"
      ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)
    }

    // ── STAGE 16: Top-left status badges row ───────────────────────────────
    // Badges indicate active display modes: PEAK, PK MEM, PK ENV, FILL,
    // TCG (Time Corrected Gain), DAC, and cursor mode. Each badge is a small
    // neumorphic rounded rect with text, positioned left-to-right.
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

  // ═════════════════════════════════════════════════════════════════════════
  // JSX LAYOUT — Three layers: bezel → screen well → canvas pair + overlays
  // Below the display is a status bar with instrument parameter badges.
  // ═════════════════════════════════════════════════════════════════════════
  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Neumorphic recessed display bezel (outer shell with inset shadow) ── */}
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

      {/* ── Status bar — shows Range, Delay, Velocity, SNR, TCG, DAC, Zoom,
           Reject, Rectification mode, Amplitude scale, and Gain badges.
           Each badge is color-coded: green/teal = good, amber = warning,
           red = critical. ─────────────────────────────────────────────── */}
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
