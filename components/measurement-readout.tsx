"use client"

import { useRef, useEffect, useMemo } from "react"
import type { AlarmThresholds } from "./training-platform"

interface MeasurementReadoutProps {
  thickness: number
  stable: boolean
  units: "mm" | "in"
  onUnitsChange: (units: "mm" | "in") => void
  convertToDisplay: (value: number) => number
  getUnitsLabel: () => string
  amplitude: number
  // New enhanced props
  minThickness: number | null
  maxThickness: number | null
  confidence: number // 0-1, measurement confidence level
  couplingQuality: "excellent" | "good" | "fair" | "poor"
  alarmState: {
    hiAlarm: boolean
    loAlarm: boolean
    gateAAlarm: boolean
    gateBAlarm: boolean
    combinedGateAlarm: boolean
  }
  alarmThresholds: AlarmThresholds
  onAlarmThresholdsChange: (thresholds: AlarmThresholds) => void
  bScanStrip: { time: number; thickness: number; amplitude: number }[]
}

export function MeasurementReadout({
  thickness,
  stable,
  units,
  onUnitsChange,
  convertToDisplay,
  getUnitsLabel,
  amplitude,
  minThickness,
  maxThickness,
  confidence,
  couplingQuality,
  alarmState,
  alarmThresholds,
  onAlarmThresholdsChange,
  bScanStrip,
}: MeasurementReadoutProps) {
  const displayThickness = convertToDisplay(thickness)
  const decimals = units === "in" ? 4 : 2
  const bScanRef = useRef<HTMLCanvasElement>(null)

  // Confidence bar color
  const confidenceColor = useMemo(() => {
    if (confidence > 0.8) return "bg-chart-3"
    if (confidence > 0.5) return "bg-chart-1"
    if (confidence > 0.3) return "bg-accent"
    return "bg-destructive"
  }, [confidence])

  // Stability indicator text
  const stabilityText = useMemo(() => {
    if (!stable) return "SEARCH"
    if (confidence > 0.9) return "STABLE"
    if (confidence > 0.6) return "FAIR"
    return "WEAK"
  }, [stable, confidence])

  // Coupling quality color
  const couplingColor = useMemo(() => {
    switch (couplingQuality) {
      case "excellent": return "text-chart-3"
      case "good": return "text-chart-1"
      case "fair": return "text-accent"
      case "poor": return "text-destructive"
    }
  }, [couplingQuality])

  // Alarm flashing class
  const alarmActive = alarmState.hiAlarm || alarmState.loAlarm

  // Draw B-scan strip chart
  useEffect(() => {
    const canvas = bScanRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const w = canvas.width
    const h = canvas.height

    // Clear
    ctx.fillStyle = "#1a1c22"
    ctx.fillRect(0, 0, w, h)

    if (bScanStrip.length < 2) return

    // Determine thickness range for scaling
    const thicknesses = bScanStrip.map((p) => p.thickness).filter((t) => t > 0)
    if (thicknesses.length === 0) return

    const minT = Math.min(...thicknesses)
    const maxT = Math.max(...thicknesses)
    const range = Math.max(maxT - minT, 1)
    const padding = range * 0.1

    const scaleY = (val: number) => {
      return h - ((val - minT + padding) / (range + 2 * padding)) * h
    }

    // Draw alarm thresholds
    if (alarmThresholds.loEnabled) {
      const loY = scaleY(alarmThresholds.loValue)
      ctx.strokeStyle = "rgba(255, 80, 80, 0.5)"
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(0, loY)
      ctx.lineTo(w, loY)
      ctx.stroke()
      ctx.setLineDash([])
    }

    if (alarmThresholds.hiEnabled) {
      const hiY = scaleY(alarmThresholds.hiValue)
      ctx.strokeStyle = "rgba(255, 80, 80, 0.5)"
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(0, hiY)
      ctx.lineTo(w, hiY)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Draw thickness trace
    ctx.strokeStyle = "rgba(100, 220, 180, 0.9)"
    ctx.lineWidth = 1.5
    ctx.beginPath()

    const startIdx = Math.max(0, bScanStrip.length - w)
    for (let i = startIdx; i < bScanStrip.length; i++) {
      const x = i - startIdx
      const y = scaleY(bScanStrip[i].thickness)

      if (i === startIdx) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.stroke()

    // Draw current position marker
    if (bScanStrip.length > 0) {
      const lastX = Math.min(bScanStrip.length - startIdx - 1, w - 1)
      const lastY = scaleY(bScanStrip[bScanStrip.length - 1].thickness)
      ctx.fillStyle = "rgba(100, 220, 180, 1)"
      ctx.beginPath()
      ctx.arc(lastX, lastY, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // Scale labels
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)"
    ctx.font = "9px monospace"
    ctx.textAlign = "left"
    ctx.fillText(`${(minT - padding).toFixed(1)}`, 2, h - 2)
    ctx.fillText(`${(maxT + padding).toFixed(1)}`, 2, 10)
  }, [bScanStrip, alarmThresholds])

  return (
    <div className="flex items-center gap-3">
      {/* Main thickness display */}
      <div className="flex items-baseline gap-1.5">
        <span className="text-xs text-muted-foreground">THK:</span>
        <span
          className={`text-xl font-mono font-bold tabular-nums ${
            alarmActive
              ? "text-destructive animate-pulse"
              : stable
                ? "text-ut-readout"
                : "text-muted-foreground"
          }`}
          style={{
            textShadow: stable && !alarmActive
              ? "0 0 8px rgba(100, 220, 180, 0.4)"
              : alarmActive
                ? "0 0 8px rgba(255, 80, 80, 0.6)"
                : "none",
          }}
        >
          {stable ? displayThickness.toFixed(decimals) : "---"}
        </span>
        <button
          onClick={() => onUnitsChange(units === "mm" ? "in" : "mm")}
          className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
        >
          {getUnitsLabel()}
        </button>
      </div>

      {/* Min/Max */}
      {(minThickness !== null || maxThickness !== null) && (
        <div className="flex flex-col gap-0 text-[10px] font-mono">
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground w-6">MIN:</span>
            <span className="text-foreground tabular-nums">
              {minThickness !== null ? convertToDisplay(minThickness).toFixed(decimals) : "---"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground w-6">MAX:</span>
            <span className="text-foreground tabular-nums">
              {maxThickness !== null ? convertToDisplay(maxThickness).toFixed(decimals) : "---"}
            </span>
          </div>
        </div>
      )}

      {/* Amplitude */}
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">AMP:</span>
        <span className="text-sm font-mono tabular-nums text-foreground">{amplitude.toFixed(0)}%</span>
      </div>

      {/* Measurement confidence / stability */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <div
            className={`w-2 h-2 rounded-full ${
              stable
                ? confidence > 0.8
                  ? "bg-ut-led-on"
                  : "bg-accent"
                : "bg-ut-led-off"
            }`}
            style={{
              boxShadow: stable && confidence > 0.8 ? "0 0 6px rgba(100, 220, 180, 0.6)" : "none",
            }}
          />
          <span className="text-xs text-muted-foreground">{stabilityText}</span>
        </div>
        {/* Confidence bar */}
        <div className="w-16 h-1 bg-secondary rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${confidenceColor}`}
            style={{ width: `${confidence * 100}%` }}
          />
        </div>
      </div>

      {/* B-scan strip chart */}
      <div className="flex flex-col gap-0.5">
        <span className="text-[9px] text-muted-foreground font-mono">B-SCAN</span>
        <canvas
          ref={bScanRef}
          width={120}
          height={28}
          className="rounded border border-border/50"
          style={{ imageRendering: "pixelated" }}
        />
      </div>
    </div>
  )
}
