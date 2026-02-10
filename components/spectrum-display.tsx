"use client"

import { useRef, useEffect, useMemo, useState, useCallback } from "react"
import type { WaveformPoint, GateConfig } from "@/lib/ut-signal"
import { useSignalWorker } from "@/hooks/use-signal-worker"
import type { FFTResult } from "@/lib/ut-worker"

// ── Phosphor color scheme (matching ascan-display) ───────────────────────────

type PhosphorScheme = "green" | "yellow" | "white" | "blue"

interface PhosphorColors {
  spectrum: string
  spectrumGlow: string
  spectrumFill: string
  reference: string
  referenceFill: string
  graticule: string
  graticuleMajor: string
  graticuleMinor: string
  text: string
  textDim: string
  background: string
  plotBackground: string
  marker: string
  markerText: string
  bandwidth: string
  waterfall: string[]
}

const PHOSPHOR_SCHEMES: Record<PhosphorScheme, PhosphorColors> = {
  green: {
    spectrum: "rgb(100, 220, 180)",
    spectrumGlow: "rgba(100, 220, 180, 0.5)",
    spectrumFill: "rgba(100, 220, 180, 0.12)",
    reference: "rgba(200, 100, 100, 0.7)",
    referenceFill: "rgba(200, 100, 100, 0.08)",
    graticule: "rgba(60, 140, 120, 0.35)",
    graticuleMajor: "rgba(60, 140, 120, 0.45)",
    graticuleMinor: "rgba(60, 140, 120, 0.12)",
    text: "rgba(140, 200, 170, 0.9)",
    textDim: "rgba(120, 160, 140, 0.7)",
    background: "#0a0e0d",
    plotBackground: "#060a09",
    marker: "rgba(255, 220, 60, 0.9)",
    markerText: "rgba(255, 220, 60, 1)",
    bandwidth: "rgba(100, 220, 180, 0.15)",
    waterfall: [
      "rgb(0, 0, 20)", "rgb(0, 20, 80)", "rgb(0, 60, 120)",
      "rgb(0, 120, 140)", "rgb(60, 180, 120)", "rgb(140, 220, 80)",
      "rgb(220, 220, 40)", "rgb(255, 160, 20)", "rgb(255, 80, 20)", "rgb(255, 255, 255)",
    ],
  },
  yellow: {
    spectrum: "rgb(240, 220, 80)",
    spectrumGlow: "rgba(240, 220, 80, 0.5)",
    spectrumFill: "rgba(240, 220, 80, 0.12)",
    reference: "rgba(100, 180, 220, 0.7)",
    referenceFill: "rgba(100, 180, 220, 0.08)",
    graticule: "rgba(140, 130, 60, 0.35)",
    graticuleMajor: "rgba(140, 130, 60, 0.45)",
    graticuleMinor: "rgba(140, 130, 60, 0.12)",
    text: "rgba(200, 190, 120, 0.9)",
    textDim: "rgba(160, 150, 100, 0.7)",
    background: "#0e0d0a",
    plotBackground: "#0a0906",
    marker: "rgba(100, 200, 255, 0.9)",
    markerText: "rgba(100, 200, 255, 1)",
    bandwidth: "rgba(240, 220, 80, 0.15)",
    waterfall: [
      "rgb(10, 0, 0)", "rgb(40, 20, 0)", "rgb(80, 40, 0)",
      "rgb(140, 80, 0)", "rgb(200, 140, 0)", "rgb(240, 200, 20)",
      "rgb(255, 230, 80)", "rgb(255, 240, 160)", "rgb(255, 250, 220)", "rgb(255, 255, 255)",
    ],
  },
  white: {
    spectrum: "rgb(220, 230, 240)",
    spectrumGlow: "rgba(220, 230, 240, 0.4)",
    spectrumFill: "rgba(220, 230, 240, 0.1)",
    reference: "rgba(255, 120, 80, 0.7)",
    referenceFill: "rgba(255, 120, 80, 0.08)",
    graticule: "rgba(100, 110, 130, 0.35)",
    graticuleMajor: "rgba(100, 110, 130, 0.45)",
    graticuleMinor: "rgba(100, 110, 130, 0.12)",
    text: "rgba(180, 190, 210, 0.9)",
    textDim: "rgba(140, 150, 170, 0.7)",
    background: "#0d0e10",
    plotBackground: "#08090b",
    marker: "rgba(255, 200, 80, 0.9)",
    markerText: "rgba(255, 200, 80, 1)",
    bandwidth: "rgba(220, 230, 240, 0.12)",
    waterfall: [
      "rgb(5, 5, 15)", "rgb(20, 30, 60)", "rgb(40, 60, 120)",
      "rgb(80, 100, 180)", "rgb(140, 160, 220)", "rgb(180, 200, 240)",
      "rgb(210, 220, 240)", "rgb(230, 235, 245)", "rgb(245, 248, 252)", "rgb(255, 255, 255)",
    ],
  },
  blue: {
    spectrum: "rgb(80, 160, 255)",
    spectrumGlow: "rgba(80, 160, 255, 0.45)",
    spectrumFill: "rgba(80, 160, 255, 0.12)",
    reference: "rgba(255, 140, 80, 0.7)",
    referenceFill: "rgba(255, 140, 80, 0.08)",
    graticule: "rgba(50, 80, 140, 0.35)",
    graticuleMajor: "rgba(50, 80, 140, 0.45)",
    graticuleMinor: "rgba(50, 80, 140, 0.12)",
    text: "rgba(140, 180, 230, 0.9)",
    textDim: "rgba(100, 140, 190, 0.7)",
    background: "#0a0c12",
    plotBackground: "#060810",
    marker: "rgba(255, 220, 60, 0.9)",
    markerText: "rgba(255, 220, 60, 1)",
    bandwidth: "rgba(80, 160, 255, 0.15)",
    waterfall: [
      "rgb(0, 0, 10)", "rgb(0, 10, 40)", "rgb(10, 30, 80)",
      "rgb(20, 60, 140)", "rgb(40, 100, 200)", "rgb(80, 160, 255)",
      "rgb(160, 200, 255)", "rgb(220, 230, 255)", "rgb(240, 245, 255)", "rgb(255, 255, 255)",
    ],
  },
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface SpectrumDisplayProps {
  /** The A-scan waveform data */
  waveform: WaveformPoint[]
  /** Sample rate in samples per microsecond (default 100, matching generateAScan) */
  sampleRate?: number
  /** Gate to use for gated FFT (if provided, FFT is computed only within the gate) */
  gate?: GateConfig
  /** Reference spectrum for overlay comparison */
  referenceSpectrum?: FFTResult | null
  /** Whether the display is frozen */
  frozen?: boolean
  /** Color scheme */
  phosphor?: PhosphorScheme
  /** Frequency scale: "linear" or "log" */
  frequencyScale?: "linear" | "log"
  /** Amplitude scale: "linear" or "log" (dB) */
  amplitudeScale?: "linear" | "log"
  /** Maximum frequency to display in MHz (default: auto from transducer frequency) */
  maxFrequencyMHz?: number
  /** Transducer center frequency in MHz (for reference marker) */
  transducerFrequency?: number
  /** FFT window function */
  windowFunction?: "hanning" | "hamming" | "blackman" | "rectangular"
  /** Show waterfall (time-frequency) display */
  showWaterfall?: boolean
  /** Number of waterfall history lines to keep */
  waterfallDepth?: number
}

// ── Waterfall line storage ─────────────────────────────────────────────────────

interface WaterfallLine {
  magnitudes: number[]
  timestamp: number
}

// ── Component ──────────────────────────────────────────────────────────────────

export function SpectrumDisplay({
  waveform,
  sampleRate = 100,
  gate,
  referenceSpectrum = null,
  frozen = false,
  phosphor = "green",
  frequencyScale = "linear",
  amplitudeScale = "log",
  maxFrequencyMHz,
  transducerFrequency,
  windowFunction = "hanning",
  showWaterfall = false,
  waterfallDepth = 64,
}: SpectrumDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const waterfallRef = useRef<WaterfallLine[]>([])
  const [dimensions, setDimensions] = useState({ width: 640, height: 360 })
  const [fftResult, setFftResult] = useState<FFTResult | null>(null)
  const [isComputing, setIsComputing] = useState(false)

  const { computeFFT, workerAvailable } = useSignalWorker()
  const colors = PHOSPHOR_SCHEMES[phosphor]

  // ── Responsive sizing ────────────────────────────────────────────────────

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

  // ── Extract gated signal ─────────────────────────────────────────────────

  const gatedSignal = useMemo((): number[] => {
    if (waveform.length === 0) return []

    let subset = waveform
    if (gate && gate.enabled) {
      const gateEnd = gate.start + gate.width
      subset = waveform.filter((p) => p.time >= gate.start && p.time <= gateEnd)
    }

    if (subset.length < 4) return []
    return subset.map((p) => p.amplitude)
  }, [waveform, gate])

  // ── Compute FFT ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (gatedSignal.length < 4 || frozen) return

    let cancelled = false
    setIsComputing(true)

    computeFFT({
      signal: gatedSignal,
      sampleRate,
      logScale: amplitudeScale === "log",
      window: windowFunction,
    })
      .then((result) => {
        if (!cancelled) {
          setFftResult(result)
          // Append to waterfall history
          if (showWaterfall) {
            waterfallRef.current.push({
              magnitudes: [...result.magnitudes],
              timestamp: Date.now(),
            })
            // Trim to depth
            while (waterfallRef.current.length > waterfallDepth) {
              waterfallRef.current.shift()
            }
          }
        }
      })
      .catch(() => {
        // Silently ignore worker errors (e.g., timeout during rapid changes)
      })
      .finally(() => {
        if (!cancelled) setIsComputing(false)
      })

    return () => {
      cancelled = true
    }
  }, [gatedSignal, sampleRate, amplitudeScale, windowFunction, frozen, showWaterfall, waterfallDepth, computeFFT])

  // ── Determine display frequency range ────────────────────────────────────

  const freqRange = useMemo(() => {
    const maxF = maxFrequencyMHz
      ?? (transducerFrequency ? transducerFrequency * 2.5 : 20)
    return { min: 0, max: Math.max(1, maxF) }
  }, [maxFrequencyMHz, transducerFrequency])

  // ── Draw the spectrum ────────────────────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { width, height } = dimensions
    canvas.width = width
    canvas.height = height

    // Layout: spectrum occupies top portion, waterfall the bottom
    const waterfallHeight = showWaterfall ? Math.floor(height * 0.3) : 0
    const spectrumHeight = height - waterfallHeight

    const padding = { top: 24, right: 16, bottom: 36, left: 56 }
    const plotWidth = width - padding.left - padding.right
    const plotHeight = spectrumHeight - padding.top - padding.bottom

    if (plotWidth <= 0 || plotHeight <= 0) return

    // ── Background ────────────────────────────────────────────────────────
    ctx.fillStyle = colors.background
    ctx.fillRect(0, 0, width, height)

    // Plot area background
    ctx.fillStyle = colors.plotBackground
    ctx.fillRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Graticule ─────────────────────────────────────────────────────────
    const divisionsX = 10
    const divisionsY = 8

    // Minor grid
    ctx.strokeStyle = colors.graticuleMinor
    ctx.lineWidth = 0.5
    ctx.beginPath()
    for (let i = 0; i <= divisionsX * 5; i++) {
      const x = padding.left + (i / (divisionsX * 5)) * plotWidth
      ctx.moveTo(x, padding.top)
      ctx.lineTo(x, padding.top + plotHeight)
    }
    for (let i = 0; i <= divisionsY * 4; i++) {
      const y = padding.top + (i / (divisionsY * 4)) * plotHeight
      ctx.moveTo(padding.left, y)
      ctx.lineTo(padding.left + plotWidth, y)
    }
    ctx.stroke()

    // Major grid
    ctx.strokeStyle = colors.graticule
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i <= divisionsX; i++) {
      const x = padding.left + (i / divisionsX) * plotWidth
      ctx.moveTo(x, padding.top)
      ctx.lineTo(x, padding.top + plotHeight)
    }
    for (let i = 0; i <= divisionsY; i++) {
      const y = padding.top + (i / divisionsY) * plotHeight
      ctx.moveTo(padding.left, y)
      ctx.lineTo(padding.left + plotWidth, y)
    }
    ctx.stroke()

    // ── Coordinate converters ─────────────────────────────────────────────
    const freqToX = (freq: number): number => {
      if (frequencyScale === "log") {
        const minLog = Math.log10(Math.max(0.01, freqRange.min || 0.01))
        const maxLog = Math.log10(Math.max(0.02, freqRange.max))
        const fLog = Math.log10(Math.max(0.01, freq))
        return padding.left + ((fLog - minLog) / (maxLog - minLog)) * plotWidth
      }
      return padding.left + ((freq - freqRange.min) / (freqRange.max - freqRange.min)) * plotWidth
    }

    const magToY = (mag: number): number => {
      if (amplitudeScale === "log") {
        // dB scale: 0 dB at top, -60 dB at bottom
        const dbMin = -60
        const dbMax = 0
        const dbVal = Math.max(dbMin, Math.min(dbMax, mag))
        return padding.top + plotHeight - ((dbVal - dbMin) / (dbMax - dbMin)) * plotHeight
      }
      // Linear: 0 at bottom, 1 at top
      return padding.top + plotHeight - Math.max(0, Math.min(1, mag)) * plotHeight
    }

    // ── Draw -6dB bandwidth shading ───────────────────────────────────────
    if (fftResult) {
      const x1 = freqToX(fftResult.lowerFreq6dB)
      const x2 = freqToX(fftResult.upperFreq6dB)
      ctx.fillStyle = colors.bandwidth
      ctx.fillRect(
        Math.max(padding.left, x1),
        padding.top,
        Math.min(padding.left + plotWidth, x2) - Math.max(padding.left, x1),
        plotHeight,
      )
    }

    // ── Draw reference spectrum overlay ────────────────────────────────────
    if (referenceSpectrum && referenceSpectrum.frequencies.length > 0) {
      drawSpectrum(
        ctx,
        referenceSpectrum.frequencies,
        referenceSpectrum.magnitudes,
        freqToX,
        magToY,
        padding,
        plotWidth,
        plotHeight,
        colors.reference,
        colors.referenceFill,
        1.0,
        false, // no glow for reference
      )
    }

    // ── Draw current spectrum ─────────────────────────────────────────────
    if (fftResult && fftResult.frequencies.length > 0) {
      drawSpectrum(
        ctx,
        fftResult.frequencies,
        fftResult.magnitudes,
        freqToX,
        magToY,
        padding,
        plotWidth,
        plotHeight,
        colors.spectrum,
        colors.spectrumFill,
        1.5,
        true, // glow effect
      )

      // ── Center frequency marker ──────────────────────────────────────
      const cfX = freqToX(fftResult.centerFrequency)
      if (cfX >= padding.left && cfX <= padding.left + plotWidth) {
        ctx.strokeStyle = colors.marker
        ctx.lineWidth = 1.5
        ctx.setLineDash([5, 3])
        ctx.beginPath()
        ctx.moveTo(cfX, padding.top)
        ctx.lineTo(cfX, padding.top + plotHeight)
        ctx.stroke()
        ctx.setLineDash([])

        // Marker label
        ctx.fillStyle = colors.markerText
        ctx.font = "bold 10px monospace"
        ctx.textAlign = "center"
        ctx.fillText(
          `fc = ${fftResult.centerFrequency.toFixed(2)} MHz`,
          cfX,
          padding.top - 6,
        )
      }

      // ── -6dB bandwidth markers ───────────────────────────────────────
      const bwLowX = freqToX(fftResult.lowerFreq6dB)
      const bwHighX = freqToX(fftResult.upperFreq6dB)

      ctx.strokeStyle = colors.marker
      ctx.lineWidth = 1
      ctx.setLineDash([3, 4])

      if (bwLowX >= padding.left && bwLowX <= padding.left + plotWidth) {
        ctx.beginPath()
        ctx.moveTo(bwLowX, padding.top)
        ctx.lineTo(bwLowX, padding.top + plotHeight)
        ctx.stroke()
      }
      if (bwHighX >= padding.left && bwHighX <= padding.left + plotWidth) {
        ctx.beginPath()
        ctx.moveTo(bwHighX, padding.top)
        ctx.lineTo(bwHighX, padding.top + plotHeight)
        ctx.stroke()
      }
      ctx.setLineDash([])

      // Bandwidth label
      ctx.fillStyle = colors.textDim
      ctx.font = "9px monospace"
      ctx.textAlign = "left"
      const bwText = `BW(-6dB) = ${fftResult.bandwidth6dB.toFixed(2)} MHz (${
        fftResult.centerFrequency > 0
          ? ((fftResult.bandwidth6dB / fftResult.centerFrequency) * 100).toFixed(0)
          : "0"
      }%)`
      ctx.fillText(bwText, padding.left + 4, padding.top + 14)
    }

    // ── Transducer nominal frequency marker ───────────────────────────────
    if (transducerFrequency) {
      const nomX = freqToX(transducerFrequency)
      if (nomX >= padding.left && nomX <= padding.left + plotWidth) {
        ctx.strokeStyle = colors.graticuleMajor
        ctx.lineWidth = 1
        ctx.setLineDash([2, 3])
        ctx.beginPath()
        ctx.moveTo(nomX, padding.top)
        ctx.lineTo(nomX, padding.top + plotHeight)
        ctx.stroke()
        ctx.setLineDash([])

        // Small label at bottom
        ctx.fillStyle = colors.textDim
        ctx.font = "8px monospace"
        ctx.textAlign = "center"
        ctx.fillText(`${transducerFrequency}MHz`, nomX, padding.top + plotHeight + 10)
      }
    }

    // ── X-axis labels ─────────────────────────────────────────────────────
    ctx.fillStyle = colors.text
    ctx.font = "9px monospace"
    ctx.textAlign = "center"

    if (frequencyScale === "log") {
      // Log frequency axis: label at powers and half-powers
      const logLabels = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]
      for (const freq of logLabels) {
        if (freq < (freqRange.min || 0.01) || freq > freqRange.max) continue
        const x = freqToX(freq)
        if (x >= padding.left && x <= padding.left + plotWidth) {
          ctx.fillText(freq < 1 ? freq.toFixed(1) : freq.toFixed(0), x, spectrumHeight - 6)
        }
      }
    } else {
      for (let i = 0; i <= divisionsX; i++) {
        const freq = freqRange.min + (i / divisionsX) * (freqRange.max - freqRange.min)
        const x = padding.left + (i / divisionsX) * plotWidth
        ctx.fillText(freq.toFixed(1), x, spectrumHeight - 6)
      }
    }

    // Y-axis labels
    ctx.textAlign = "right"
    if (amplitudeScale === "log") {
      for (let i = 0; i <= divisionsY; i++) {
        const dbVal = 0 - (i / divisionsY) * 60 // 0 to -60 dB
        const y = padding.top + (i / divisionsY) * plotHeight
        ctx.fillText(`${dbVal.toFixed(0)}`, padding.left - 4, y + 3)
      }
    } else {
      for (let i = 0; i <= divisionsY; i++) {
        const val = 1 - i / divisionsY
        const y = padding.top + (i / divisionsY) * plotHeight
        ctx.fillText(val.toFixed(1), padding.left - 4, y + 3)
      }
    }

    // Axis titles
    ctx.fillStyle = colors.textDim
    ctx.font = "10px monospace"
    ctx.textAlign = "center"
    ctx.fillText("Frequency (MHz)", width / 2, spectrumHeight - 0)

    ctx.save()
    ctx.translate(12, padding.top + plotHeight / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText(amplitudeScale === "log" ? "Magnitude (dB)" : "Magnitude", 0, 0)
    ctx.restore()

    // ── Plot border ───────────────────────────────────────────────────────
    ctx.strokeStyle = colors.graticule
    ctx.lineWidth = 1.5
    ctx.strokeRect(padding.left, padding.top, plotWidth, plotHeight)

    // ── Frozen indicator ──────────────────────────────────────────────────
    if (frozen) {
      ctx.fillStyle = "rgba(220, 60, 60, 0.9)"
      ctx.font = "bold 11px monospace"
      ctx.textAlign = "right"
      ctx.fillText("FROZEN", width - 12, 16)
    }

    // ── Computing indicator ───────────────────────────────────────────────
    if (isComputing) {
      ctx.fillStyle = colors.textDim
      ctx.font = "9px monospace"
      ctx.textAlign = "left"
      ctx.fillText("FFT...", padding.left + plotWidth - 40, padding.top + plotHeight - 6)
    }

    // ── Waterfall display ─────────────────────────────────────────────────
    if (showWaterfall && waterfallHeight > 0) {
      drawWaterfall(
        ctx,
        waterfallRef.current,
        fftResult,
        padding.left,
        spectrumHeight,
        plotWidth,
        waterfallHeight,
        freqRange,
        frequencyScale,
        colors,
      )

      // Waterfall border
      ctx.strokeStyle = colors.graticule
      ctx.lineWidth = 1
      ctx.strokeRect(padding.left, spectrumHeight, plotWidth, waterfallHeight)

      // Waterfall label
      ctx.fillStyle = colors.textDim
      ctx.font = "8px monospace"
      ctx.textAlign = "left"
      ctx.fillText("Waterfall", padding.left + 4, spectrumHeight + 12)
    }
  }, [
    fftResult,
    referenceSpectrum,
    dimensions,
    frozen,
    isComputing,
    phosphor,
    colors,
    frequencyScale,
    amplitudeScale,
    freqRange,
    transducerFrequency,
    showWaterfall,
  ])

  return (
    <div className="h-full flex flex-col rounded-lg border border-border bg-card overflow-hidden">
      <div ref={containerRef} className="flex-1 min-h-0 relative">
        <canvas
          ref={canvasRef}
          width={dimensions.width}
          height={dimensions.height}
          className="w-full h-full"
          style={{ imageRendering: "crisp-edges" }}
        />
      </div>

      {/* Status bar */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-1.5 border-t border-border bg-secondary/30 text-xs font-mono text-muted-foreground">
        <div className="flex items-center gap-3">
          {fftResult && (
            <>
              <span>
                fc: {fftResult.centerFrequency.toFixed(2)} MHz
              </span>
              <span>
                BW: {fftResult.bandwidth6dB.toFixed(2)} MHz
              </span>
              <span>
                ({fftResult.centerFrequency > 0
                  ? ((fftResult.bandwidth6dB / fftResult.centerFrequency) * 100).toFixed(0)
                  : "0"}%)
              </span>
            </>
          )}
          {!fftResult && <span>No FFT data</span>}
        </div>
        <div className="flex items-center gap-3">
          {gate?.enabled && (
            <span className="px-1.5 py-0.5 rounded bg-yellow-900/30 text-yellow-400 text-xs">
              GATED
            </span>
          )}
          <span
            className={`px-1.5 py-0.5 rounded text-xs ${
              frequencyScale === "log" ? "bg-purple-900/30 text-purple-400" : "bg-emerald-900/30 text-emerald-400"
            }`}
          >
            {frequencyScale === "log" ? "LOG" : "LIN"} freq
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-xs ${
              amplitudeScale === "log" ? "bg-blue-900/30 text-blue-400" : "bg-emerald-900/30 text-emerald-400"
            }`}
          >
            {amplitudeScale === "log" ? "dB" : "LIN"} amp
          </span>
          <span className="text-xs">{windowFunction}</span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Helper: draw a spectrum line with optional fill and glow
// ---------------------------------------------------------------------------

function drawSpectrum(
  ctx: CanvasRenderingContext2D,
  frequencies: number[],
  magnitudes: number[],
  freqToX: (f: number) => number,
  magToY: (m: number) => number,
  padding: { top: number; left: number },
  plotWidth: number,
  plotHeight: number,
  strokeColor: string,
  fillColor: string,
  lineWidth: number,
  glow: boolean,
) {
  if (frequencies.length === 0) return

  const plotLeft = padding.left
  const plotRight = padding.left + plotWidth
  const plotBottom = padding.top + plotHeight

  // Build path
  ctx.beginPath()
  let started = false

  for (let i = 0; i < frequencies.length; i++) {
    const x = freqToX(frequencies[i])
    if (x < plotLeft || x > plotRight) continue
    const y = magToY(magnitudes[i])
    const clampedY = Math.max(padding.top, Math.min(plotBottom, y))

    if (!started) {
      ctx.moveTo(x, clampedY)
      started = true
    } else {
      ctx.lineTo(x, clampedY)
    }
  }

  if (!started) return

  // Stroke with optional glow
  if (glow) {
    ctx.shadowColor = strokeColor.replace("rgb", "rgba").replace(")", ", 0.6)")
    ctx.shadowBlur = 8
  }
  ctx.strokeStyle = strokeColor
  ctx.lineWidth = lineWidth
  ctx.stroke()
  ctx.shadowBlur = 0

  // Fill under the curve
  // Close the path down to the baseline and back
  ctx.lineTo(freqToX(frequencies[frequencies.length - 1]), plotBottom)
  ctx.lineTo(freqToX(frequencies[0]), plotBottom)
  ctx.closePath()
  ctx.fillStyle = fillColor
  ctx.fill()
}

// ---------------------------------------------------------------------------
// Helper: draw waterfall (time-frequency) display
// ---------------------------------------------------------------------------

function drawWaterfall(
  ctx: CanvasRenderingContext2D,
  history: WaterfallLine[],
  currentResult: FFTResult | null,
  x: number,
  y: number,
  width: number,
  height: number,
  freqRange: { min: number; max: number },
  frequencyScale: "linear" | "log",
  colors: PhosphorColors,
) {
  if (history.length === 0) return

  const lineHeight = Math.max(1, height / history.length)

  // Find global magnitude range for consistent color mapping
  let magMin = Infinity
  let magMax = -Infinity
  for (const line of history) {
    for (const m of line.magnitudes) {
      if (isFinite(m)) {
        magMin = Math.min(magMin, m)
        magMax = Math.max(magMax, m)
      }
    }
  }
  if (!isFinite(magMin)) magMin = -60
  if (!isFinite(magMax)) magMax = 0
  const magRange = Math.max(1, magMax - magMin)

  const waterfallColors = colors.waterfall

  for (let lineIdx = 0; lineIdx < history.length; lineIdx++) {
    const line = history[lineIdx]
    const lineY = y + height - (lineIdx + 1) * lineHeight

    // Each magnitude maps to a pixel column
    const numBins = line.magnitudes.length
    if (numBins === 0) continue

    const pixelsPerBin = Math.max(1, width / numBins)

    for (let bin = 0; bin < numBins; bin++) {
      const normalized = Math.max(0, Math.min(1, (line.magnitudes[bin] - magMin) / magRange))

      // Map normalized value to color scale
      const colorIdx = normalized * (waterfallColors.length - 1)
      const lo = Math.floor(colorIdx)
      const hi = Math.min(waterfallColors.length - 1, lo + 1)
      const t = colorIdx - lo

      // Parse rgb strings (simple fast parser)
      const cLo = parseRgb(waterfallColors[lo])
      const cHi = parseRgb(waterfallColors[hi])

      const r = Math.round(cLo.r + t * (cHi.r - cLo.r))
      const g = Math.round(cLo.g + t * (cHi.g - cLo.g))
      const b = Math.round(cLo.b + t * (cHi.b - cLo.b))

      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
      ctx.fillRect(
        x + bin * pixelsPerBin,
        lineY,
        pixelsPerBin + 0.5,
        lineHeight + 0.5,
      )
    }
  }
}

// Simple RGB parser for "rgb(r, g, b)" strings
const rgbCache = new Map<string, { r: number; g: number; b: number }>()

function parseRgb(str: string): { r: number; g: number; b: number } {
  const cached = rgbCache.get(str)
  if (cached) return cached

  const match = str.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
  const result = match
    ? { r: parseInt(match[1]), g: parseInt(match[2]), b: parseInt(match[3]) }
    : { r: 0, g: 0, b: 0 }

  rgbCache.set(str, result)
  return result
}
