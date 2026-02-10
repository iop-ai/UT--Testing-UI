"use client"

import { useMemo } from "react"
import type { GateMeasurement } from "@/lib/ut-signal"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, Check, X, Bell, BellOff, ArrowDown, Crosshair, Ruler } from "lucide-react"

interface FlawDetectorReadoutProps {
  gateA: GateMeasurement
  gateB: GateMeasurement
  gateAEnabled: boolean
  gateBEnabled: boolean
  units: "mm" | "in"
  onUnitsChange: (units: "mm" | "in") => void
  convertToDisplay: (value: number) => number
  getUnitsLabel: () => string
  // Enhanced props
  equivalentReflectorSize?: number | null
  dacReferenceGain?: number | null
  currentGain?: number
  flawLocation?: { depth: number; surfaceDistance: number; beamPath: number } | null
  acceptRejectStatus?: "accept" | "reject" | "evaluate" | null
  gateAAlarmEnabled?: boolean
  gateBAlarmEnabled?: boolean
  onGateAAlarmChange?: (enabled: boolean) => void
  onGateBAlarmChange?: (enabled: boolean) => void
  /** Angle beam mode - shows surface distance */
  angleBeamMode?: boolean
}

export function FlawDetectorReadout({
  gateA,
  gateB,
  gateAEnabled,
  gateBEnabled,
  units,
  onUnitsChange,
  convertToDisplay,
  getUnitsLabel,
  equivalentReflectorSize = null,
  dacReferenceGain = null,
  currentGain,
  flawLocation = null,
  acceptRejectStatus = null,
  gateAAlarmEnabled = true,
  gateBAlarmEnabled = true,
  onGateAAlarmChange,
  onGateBAlarmChange,
  angleBeamMode = false,
}: FlawDetectorReadoutProps) {
  const decimals = units === "in" ? 4 : 2

  // ERS classification
  const ersClassification = useMemo(() => {
    if (equivalentReflectorSize === null) return null

    if (equivalentReflectorSize > 6) return { label: "REJECT", color: "text-destructive", level: "high" }
    if (equivalentReflectorSize > 0) return { label: "EVALUATE", color: "text-accent", level: "medium" }
    if (equivalentReflectorSize > -6) return { label: "RECORD", color: "text-chart-1", level: "low" }
    return { label: "BELOW DAC", color: "text-muted-foreground", level: "negligible" }
  }, [equivalentReflectorSize])

  // Accept/reject visual
  const dispositionDisplay = useMemo(() => {
    switch (acceptRejectStatus) {
      case "accept":
        return { icon: Check, color: "text-chart-3 bg-chart-3/20 border-chart-3/30", label: "ACCEPT" }
      case "reject":
        return { icon: X, color: "text-destructive bg-destructive/20 border-destructive/30", label: "REJECT" }
      case "evaluate":
        return { icon: AlertTriangle, color: "text-accent bg-accent/20 border-accent/30", label: "EVALUATE" }
      default:
        return null
    }
  }, [acceptRejectStatus])

  // Individual gate readout
  const GateReadout = ({
    label,
    color,
    measurement,
    enabled,
    alarmEnabled,
    onAlarmChange,
  }: {
    label: string
    color: string
    measurement: GateMeasurement
    enabled: boolean
    alarmEnabled: boolean
    onAlarmChange?: (enabled: boolean) => void
  }) => {
    const isTriggered = enabled && measurement.triggered
    const isAlarming = isTriggered && alarmEnabled

    return (
      <div
        className={`rounded-lg border p-3 transition-colors ${
          isAlarming
            ? "bg-amber-500/10 border-amber-500/50 animate-pulse"
            : enabled
              ? "bg-secondary/50 border-border"
              : "bg-muted/20 border-border/50 opacity-50"
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-sm ${color}`} />
            <span className="text-xs font-mono font-medium text-foreground">Gate {label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {/* Alarm toggle */}
            {enabled && onAlarmChange && (
              <button
                onClick={() => onAlarmChange(!alarmEnabled)}
                className="p-0.5 rounded hover:bg-secondary transition-colors"
                title={alarmEnabled ? "Alarm enabled" : "Alarm disabled"}
              >
                {alarmEnabled ? (
                  <Bell className="h-3 w-3 text-accent" />
                ) : (
                  <BellOff className="h-3 w-3 text-muted-foreground" />
                )}
              </button>
            )}
            {/* Trigger LED */}
            {enabled && (
              <div
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  isAlarming
                    ? "bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.6)]"
                    : isTriggered
                      ? "bg-ut-led-on shadow-[0_0_4px_rgba(100,220,180,0.4)]"
                      : "bg-ut-led-off"
                }`}
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
          <div>
            <span className="text-muted-foreground">Amp:</span>
            <span className="ml-1 text-foreground font-medium">
              {enabled ? `${measurement.peakAmplitude.toFixed(1)}%` : "---"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">TOF:</span>
            <span className="ml-1 text-foreground font-medium">
              {enabled ? `${measurement.peakTime.toFixed(2)}\u00B5s` : "---"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Path:</span>
            <span className="ml-1 text-foreground font-medium">
              {enabled
                ? `${convertToDisplay(measurement.soundPath).toFixed(decimals)}${getUnitsLabel()}`
                : "---"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Depth:</span>
            <span className="ml-1 text-foreground font-medium">
              {enabled
                ? `${convertToDisplay(measurement.thickness).toFixed(decimals)}${getUnitsLabel()}`
                : "---"}
            </span>
          </div>
        </div>

        {/* Gate alarm indicator */}
        {isAlarming && (
          <div className="mt-2 text-center">
            <span className="text-[10px] font-mono font-bold text-amber-500 uppercase tracking-wider">
              GATE {label} ALARM
            </span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-card rounded-lg border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider">
          Flaw Detector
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

      {/* Flaw Location Panel */}
      {flawLocation && (
        <div className="rounded-lg border border-border bg-secondary/30 p-3 mb-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Crosshair className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-mono font-medium text-foreground uppercase">Flaw Location</span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            <div className="bg-secondary/50 rounded p-1.5 text-center">
              <span className="text-muted-foreground block text-[10px]">Depth</span>
              <span className="text-sm font-medium text-foreground">
                {convertToDisplay(flawLocation.depth).toFixed(decimals)}
              </span>
              <span className="text-[10px] text-muted-foreground ml-0.5">{getUnitsLabel()}</span>
            </div>

            <div className="bg-secondary/50 rounded p-1.5 text-center">
              <span className="text-muted-foreground block text-[10px]">Beam Path</span>
              <span className="text-sm font-medium text-foreground">
                {convertToDisplay(flawLocation.beamPath).toFixed(decimals)}
              </span>
              <span className="text-[10px] text-muted-foreground ml-0.5">{getUnitsLabel()}</span>
            </div>

            <div className="bg-secondary/50 rounded p-1.5 text-center">
              <span className="text-muted-foreground block text-[10px]">
                {angleBeamMode ? "Surf. Dist" : "S. Dist"}
              </span>
              <span className="text-sm font-medium text-foreground">
                {flawLocation.surfaceDistance > 0
                  ? convertToDisplay(flawLocation.surfaceDistance).toFixed(decimals)
                  : "N/A"}
              </span>
              {flawLocation.surfaceDistance > 0 && (
                <span className="text-[10px] text-muted-foreground ml-0.5">{getUnitsLabel()}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Equivalent Reflector Size (ERS / DAC) */}
      {equivalentReflectorSize !== null && ersClassification && (
        <div className="rounded-lg border border-border bg-secondary/30 p-3 mb-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Ruler className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-mono font-medium text-foreground uppercase">
              ERS / DAC Reference
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-center flex-1">
              <span className="text-[10px] text-muted-foreground block">dB vs DAC</span>
              <span
                className={`text-2xl font-mono font-bold ${
                  equivalentReflectorSize > 0 ? "text-destructive" : "text-chart-3"
                }`}
              >
                {equivalentReflectorSize > 0 ? "+" : ""}
                {equivalentReflectorSize.toFixed(1)}
              </span>
              <span className="text-xs text-muted-foreground ml-1">dB</span>
            </div>

            <div className="text-center flex-1">
              <span className="text-[10px] text-muted-foreground block">Classification</span>
              <span className={`text-sm font-mono font-bold ${ersClassification.color}`}>
                {ersClassification.label}
              </span>
            </div>
          </div>

          {/* DAC reference info */}
          {dacReferenceGain !== null && currentGain !== undefined && (
            <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
              <span>Ref Gain: {dacReferenceGain.toFixed(1)} dB</span>
              <span>Current: {currentGain.toFixed(1)} dB</span>
              <span>Delta: {(currentGain - dacReferenceGain).toFixed(1)} dB</span>
            </div>
          )}

          {/* Visual DAC bar */}
          <div className="mt-2 relative h-4 bg-secondary rounded-full overflow-hidden">
            {/* DAC reference line at center */}
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-foreground/30 z-10" />

            {/* Labels */}
            <div className="absolute left-1 top-0 bottom-0 flex items-center">
              <span className="text-[8px] text-muted-foreground">-20</span>
            </div>
            <div className="absolute right-1 top-0 bottom-0 flex items-center">
              <span className="text-[8px] text-muted-foreground">+20</span>
            </div>

            {/* Indicator */}
            <div
              className={`absolute top-0.5 bottom-0.5 w-2 rounded-full transition-all ${
                equivalentReflectorSize > 6
                  ? "bg-destructive"
                  : equivalentReflectorSize > 0
                    ? "bg-accent"
                    : "bg-chart-3"
              }`}
              style={{
                left: `${Math.max(2, Math.min(98, 50 + (equivalentReflectorSize / 20) * 50))}%`,
                transform: "translateX(-50%)",
              }}
            />
          </div>
        </div>
      )}

      {/* Accept/Reject Indicator */}
      {dispositionDisplay && (
        <div
          className={`rounded-lg border p-3 mb-3 flex items-center justify-center gap-2 ${dispositionDisplay.color}`}
        >
          <dispositionDisplay.icon className="h-5 w-5" />
          <span className="text-sm font-mono font-bold uppercase tracking-wider">
            {dispositionDisplay.label}
          </span>
        </div>
      )}

      {/* Gate Measurements */}
      <div className="space-y-3">
        <GateReadout
          label="A"
          color="bg-ut-gate-a"
          measurement={gateA}
          enabled={gateAEnabled}
          alarmEnabled={gateAAlarmEnabled}
          onAlarmChange={onGateAAlarmChange}
        />
        <GateReadout
          label="B"
          color="bg-ut-gate-b"
          measurement={gateB}
          enabled={gateBEnabled}
          alarmEnabled={gateBAlarmEnabled}
          onAlarmChange={onGateBAlarmChange}
        />
      </div>
    </div>
  )
}
