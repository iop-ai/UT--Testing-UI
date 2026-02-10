"use client"

import { useRef, useEffect, useMemo, useState } from "react"
import { Activity, Signal, Check, AlertTriangle, ArrowDown, ArrowUp, Bell, BellOff } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CollapsiblePanel } from "./collapsible-panel"

interface AlarmConfig {
  hiEnabled: boolean
  loEnabled: boolean
  hiValue: number
  loValue: number
}

interface ThicknessReadoutProps {
  thickness: number
  amplitude: number
  stable: boolean
  couplingQuality: "excellent" | "good" | "fair" | "poor"
  units: "mm" | "in"
  onUnitsChange: (units: "mm" | "in") => void
  convertToDisplay: (value: number) => number
  getUnitsLabel: () => string
  // Enhanced props
  minThickness?: number | null
  maxThickness?: number | null
  confidence?: number
  bScanStrip?: { time: number; thickness: number; amplitude: number }[]
  alarmThresholds?: AlarmConfig
  onAlarmThresholdsChange?: (config: AlarmConfig) => void
  measurementLog?: { timestamp: number; thickness: number; amplitude: number; position: { x: number; y: number } }[]
}

export function ThicknessReadout({
  thickness,
  amplitude,
  stable,
  couplingQuality,
  units,
  onUnitsChange,
  convertToDisplay,
  getUnitsLabel,
  minThickness = null,
  maxThickness = null,
  confidence = 1,
  bScanStrip = [],
  alarmThresholds,
  onAlarmThresholdsChange,
  measurementLog = [],
}: ThicknessReadoutProps) {
  const qualityColors = {
    excellent: "text-primary bg-primary/20",
    good: "text-chart-1 bg-chart-1/20",
    fair: "text-accent bg-accent/20",
    poor: "text-destructive bg-destructive/20",
  }

  const displayThickness = convertToDisplay(thickness)
  const decimals = units === "in" ? 4 : 2
  const bScanRef = useRef<HTMLCanvasElement>(null)

  // Local alarm state if not externally managed
  const [localAlarm, setLocalAlarm] = useState<AlarmConfig>({
    hiEnabled: false,
    loEnabled: true,
    hiValue: 30,
    loValue: 5,
  })

  const alarm = alarmThresholds ?? localAlarm
  const setAlarm = onAlarmThresholdsChange ?? setLocalAlarm

  // Alarm status
  const hiAlarmActive = stable && alarm.hiEnabled && thickness > alarm.hiValue
  const loAlarmActive = stable && alarm.loEnabled && thickness < alarm.loValue
  const anyAlarm = hiAlarmActive || loAlarmActive

  // Confidence indicator
  const confidenceLabel = useMemo(() => {
    if (confidence > 0.9) return { text: "HIGH", color: "text-chart-3" }
    if (confidence > 0.6) return { text: "MED", color: "text-chart-1" }
    if (confidence > 0.3) return { text: "LOW", color: "text-accent" }
    return { text: "NONE", color: "text-destructive" }
  }, [confidence])

  // Draw B-scan strip
  useEffect(() => {
    const canvas = bScanRef.current
    if (!canvas || bScanStrip.length < 2) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const w = canvas.width
    const h = canvas.height

    // Clear
    ctx.fillStyle = "#1a1c22"
    ctx.fillRect(0, 0, w, h)

    // Get thickness range
    const thicknesses = bScanStrip.map((p) => p.thickness).filter((t) => t > 0)
    if (thicknesses.length === 0) return

    const minT = Math.min(...thicknesses)
    const maxT = Math.max(...thicknesses)
    const range = Math.max(maxT - minT, 1)
    const pad = range * 0.15

    const scaleY = (val: number) =>
      h - ((val - minT + pad) / (range + 2 * pad)) * h

    // Draw alarm threshold lines
    if (alarm.loEnabled) {
      const y = scaleY(alarm.loValue)
      if (y >= 0 && y <= h) {
        ctx.strokeStyle = "rgba(255, 80, 80, 0.4)"
        ctx.lineWidth = 1
        ctx.setLineDash([2, 2])
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }

    if (alarm.hiEnabled) {
      const y = scaleY(alarm.hiValue)
      if (y >= 0 && y <= h) {
        ctx.strokeStyle = "rgba(255, 80, 80, 0.4)"
        ctx.lineWidth = 1
        ctx.setLineDash([2, 2])
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }

    // Draw gradient fill under the trace
    const gradient = ctx.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, "rgba(100, 220, 180, 0.15)")
    gradient.addColorStop(1, "rgba(100, 220, 180, 0)")

    ctx.fillStyle = gradient
    ctx.beginPath()
    const startIdx = Math.max(0, bScanStrip.length - w)
    ctx.moveTo(0, h)

    for (let i = startIdx; i < bScanStrip.length; i++) {
      const x = i - startIdx
      const y = scaleY(bScanStrip[i].thickness)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(bScanStrip.length - startIdx - 1, h)
    ctx.closePath()
    ctx.fill()

    // Draw thickness trace line
    ctx.strokeStyle = "rgba(100, 220, 180, 0.9)"
    ctx.lineWidth = 1.5
    ctx.beginPath()

    for (let i = startIdx; i < bScanStrip.length; i++) {
      const x = i - startIdx
      const y = scaleY(bScanStrip[i].thickness)
      if (i === startIdx) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()

    // Current position marker
    const lastX = Math.min(bScanStrip.length - startIdx - 1, w - 1)
    const lastY = scaleY(bScanStrip[bScanStrip.length - 1].thickness)
    ctx.fillStyle = "#64dcb4"
    ctx.beginPath()
    ctx.arc(lastX, lastY, 3, 0, Math.PI * 2)
    ctx.fill()
  }, [bScanStrip, alarm])

  return (
    <div className="bg-card rounded-lg border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider">
          Thickness Measurement
        </h3>
        <div className="flex items-center gap-1 bg-secondary rounded-md p-0.5">
          <button
            onClick={() => onUnitsChange("mm")}
            className={`px-2 py-0.5 text-xs font-mono rounded ${
              units === "mm" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            mm
          </button>
          <button
            onClick={() => onUnitsChange("in")}
            className={`px-2 py-0.5 text-xs font-mono rounded ${
              units === "in" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            }`}
          >
            in
          </button>
        </div>
      </div>

      {/* Main Thickness Display */}
      <div
        className={`bg-ut-display-bg rounded-lg p-4 mb-4 border ${
          anyAlarm ? "border-destructive animate-pulse" : "border-ut-grid/30"
        }`}
      >
        <div className="flex items-baseline justify-center">
          <span
            className={`text-5xl font-mono font-bold tracking-tight ${
              anyAlarm
                ? "text-destructive"
                : stable
                  ? "text-ut-readout"
                  : "text-muted-foreground"
            }`}
            style={{
              textShadow: anyAlarm
                ? "0 0 20px rgba(255, 80, 80, 0.5)"
                : stable
                  ? "0 0 20px rgba(80, 255, 120, 0.5)"
                  : "none",
            }}
          >
            {stable ? displayThickness.toFixed(decimals) : "---"}
          </span>
          <span className="text-xl font-mono text-muted-foreground ml-2">{getUnitsLabel()}</span>
        </div>

        {/* Alarm indicators */}
        {anyAlarm && (
          <div className="flex justify-center mt-2 gap-2">
            {loAlarmActive && (
              <span className="text-xs font-mono text-destructive flex items-center gap-1">
                <ArrowDown className="h-3 w-3" /> LO ALARM
              </span>
            )}
            {hiAlarmActive && (
              <span className="text-xs font-mono text-destructive flex items-center gap-1">
                <ArrowUp className="h-3 w-3" /> HI ALARM
              </span>
            )}
          </div>
        )}
      </div>

      {/* Min/Max Capture */}
      {(minThickness !== null || maxThickness !== null) && (
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="bg-secondary/50 rounded-md p-2">
            <div className="flex items-center gap-1.5 mb-0.5">
              <ArrowDown className="h-3 w-3 text-destructive" />
              <span className="text-xs font-mono text-muted-foreground">Min</span>
            </div>
            <span className="text-lg font-mono font-semibold text-foreground">
              {minThickness !== null ? convertToDisplay(minThickness).toFixed(decimals) : "---"}
            </span>
            <span className="text-xs font-mono text-muted-foreground ml-1">{getUnitsLabel()}</span>
          </div>
          <div className="bg-secondary/50 rounded-md p-2">
            <div className="flex items-center gap-1.5 mb-0.5">
              <ArrowUp className="h-3 w-3 text-chart-3" />
              <span className="text-xs font-mono text-muted-foreground">Max</span>
            </div>
            <span className="text-lg font-mono font-semibold text-foreground">
              {maxThickness !== null ? convertToDisplay(maxThickness).toFixed(decimals) : "---"}
            </span>
            <span className="text-xs font-mono text-muted-foreground ml-1">{getUnitsLabel()}</span>
          </div>
        </div>
      )}

      {/* Secondary Readouts */}
      <div className="grid grid-cols-3 gap-3 mb-3">
        {/* Signal Amplitude */}
        <div className="bg-secondary/50 rounded-md p-2">
          <div className="flex items-center gap-1.5 mb-0.5">
            <Activity className="w-3 h-3 text-muted-foreground" />
            <span className="text-[10px] font-mono text-muted-foreground">Amplitude</span>
          </div>
          <div className="flex items-baseline">
            <span className="text-lg font-mono font-semibold text-foreground">{amplitude.toFixed(1)}</span>
            <span className="text-[10px] font-mono text-muted-foreground ml-1">%</span>
          </div>
        </div>

        {/* Coupling Quality */}
        <div className="bg-secondary/50 rounded-md p-2">
          <div className="flex items-center gap-1.5 mb-0.5">
            <Signal className="w-3 h-3 text-muted-foreground" />
            <span className="text-[10px] font-mono text-muted-foreground">Coupling</span>
          </div>
          <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded ${qualityColors[couplingQuality]}`}>
            {couplingQuality === "excellent" || couplingQuality === "good" ? (
              <Check className="w-3 h-3" />
            ) : (
              <AlertTriangle className="w-3 h-3" />
            )}
            <span className="text-[10px] font-mono font-medium uppercase">{couplingQuality}</span>
          </div>
        </div>

        {/* Measurement Confidence */}
        <div className="bg-secondary/50 rounded-md p-2">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-[10px] font-mono text-muted-foreground">Confidence</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`text-sm font-mono font-medium ${confidenceLabel.color}`}>
              {confidenceLabel.text}
            </span>
          </div>
          <div className="w-full h-1 bg-secondary rounded-full overflow-hidden mt-1">
            <div
              className={`h-full transition-all ${
                confidence > 0.8 ? "bg-chart-3" :
                confidence > 0.5 ? "bg-chart-1" :
                confidence > 0.3 ? "bg-accent" :
                "bg-destructive"
              }`}
              style={{ width: `${confidence * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* B-Scan Strip Chart */}
      {bScanStrip.length > 0 && (
        <div className="mb-3">
          <span className="text-[10px] font-mono text-muted-foreground uppercase mb-1 block">
            B-Scan Strip
          </span>
          <canvas
            ref={bScanRef}
            width={280}
            height={60}
            className="rounded border border-border/50 w-full"
          />
        </div>
      )}

      {/* Alarm Thresholds */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono text-muted-foreground uppercase">Alarm Thresholds</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* LO Alarm */}
          <div className={`rounded-md border p-2 ${
            loAlarmActive ? "border-destructive bg-destructive/10" : "border-border bg-secondary/30"
          }`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                {alarm.loEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                LO
              </span>
              <Switch
                checked={alarm.loEnabled}
                onCheckedChange={(enabled) => setAlarm({ ...alarm, loEnabled: enabled })}
              />
            </div>
            {alarm.loEnabled && (
              <Input
                type="number"
                value={alarm.loValue}
                onChange={(e) => setAlarm({ ...alarm, loValue: Number.parseFloat(e.target.value) || 0 })}
                className="h-6 text-xs font-mono text-center"
                step={0.5}
              />
            )}
          </div>

          {/* HI Alarm */}
          <div className={`rounded-md border p-2 ${
            hiAlarmActive ? "border-destructive bg-destructive/10" : "border-border bg-secondary/30"
          }`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                {alarm.hiEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                HI
              </span>
              <Switch
                checked={alarm.hiEnabled}
                onCheckedChange={(enabled) => setAlarm({ ...alarm, hiEnabled: enabled })}
              />
            </div>
            {alarm.hiEnabled && (
              <Input
                type="number"
                value={alarm.hiValue}
                onChange={(e) => setAlarm({ ...alarm, hiValue: Number.parseFloat(e.target.value) || 0 })}
                className="h-6 text-xs font-mono text-center"
                step={0.5}
              />
            )}
          </div>
        </div>
      </div>

      {/* Stability Indicator */}
      <div className="mt-3 flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${stable ? "bg-ut-led-on animate-pulse" : "bg-ut-led-off"}`} />
        <span className="text-xs font-mono text-muted-foreground">{stable ? "Reading Stable" : "Searching..."}</span>

        {/* Data log count */}
        {measurementLog.length > 0 && (
          <span className="text-[10px] font-mono text-muted-foreground ml-auto">
            {measurementLog.length} readings logged
          </span>
        )}
      </div>
    </div>
  )
}
