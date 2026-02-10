"use client"

import { useMemo } from "react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface GateMeasurementData {
  peakAmplitude: number
  peakTime: number
  soundPath: number
  thickness: number
  triggered: boolean
}

interface ReadoutBarProps {
  mode: "thickness" | "flaw-detector"
  // Thickness mode
  thickness: number
  amplitude: number
  stable: boolean
  minThickness: number | null
  maxThickness: number | null
  // Flaw detector mode
  gateAMeasurement?: GateMeasurementData
  gateBMeasurement?: GateMeasurementData
  gateAEnabled: boolean
  gateBEnabled: boolean
  // Common
  gain: number
  units: "mm" | "in"
  couplingQuality?: "excellent" | "good" | "fair" | "poor"
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatValue(value: number, decimals: number): string {
  return value.toFixed(decimals)
}

function formatAmplitude(value: number): string {
  return value.toFixed(1)
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** LED-style circular indicator */
function LedIndicator({
  color,
  glow,
  size = 8,
  label,
}: {
  color: string
  glow?: string
  size?: number
  label?: string
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="rounded-full shrink-0 transition-all duration-200"
        style={{
          width: size,
          height: size,
          backgroundColor: color,
          boxShadow: glow
            ? `0 0 ${size}px ${glow}, inset 0 -1px 2px rgba(0,0,0,0.3)`
            : "inset 0 -1px 2px rgba(0,0,0,0.3)",
        }}
      />
      {label && (
        <span className="text-[10px] font-mono font-semibold uppercase tracking-wider">
          {label}
        </span>
      )}
    </span>
  )
}

/** Stability status indicator for thickness mode */
function StabilityIndicator({ stable, couplingQuality }: { stable: boolean; couplingQuality: string }) {
  const config = useMemo(() => {
    if (couplingQuality === "poor") {
      return {
        color: "var(--ut-led-red)",
        glow: "var(--ut-led-red-glow)",
        label: "NO SIGNAL",
        labelColor: "text-destructive",
      }
    }
    if (stable) {
      return {
        color: "var(--ut-led-on)",
        glow: "var(--ut-led-on-glow)",
        label: "STBL",
        labelColor: "text-ut-readout",
      }
    }
    return {
      color: "var(--ut-led-amber)",
      glow: "var(--ut-led-amber-glow)",
      label: "UNSTBL",
      labelColor: "text-accent",
    }
  }, [stable, couplingQuality])

  return (
    <span className={`inline-flex items-center gap-1.5 ${config.labelColor}`}>
      <LedIndicator color={config.color} glow={config.glow} size={7} />
      <span className="text-[10px] font-mono font-semibold uppercase tracking-wider">
        {config.label}
      </span>
    </span>
  )
}

/** Single gate readout column for flaw detector mode */
function GateColumn({
  label,
  measurement,
  enabled,
  units,
  decimals,
  accentColor,
  borderColor,
}: {
  label: string
  measurement?: GateMeasurementData
  enabled: boolean
  units: string
  decimals: number
  accentColor: string
  borderColor: string
}) {
  const isTriggered = enabled && measurement?.triggered

  return (
    <div
      className={`flex-1 px-3 py-1.5 transition-opacity duration-300 ${
        enabled ? "opacity-100" : "opacity-30"
      }`}
    >
      {/* Gate header */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-sm shrink-0"
            style={{ backgroundColor: accentColor }}
          />
          <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider">
            Gate {label}
          </span>
        </div>
        {enabled && (
          <span className="inline-flex items-center gap-1">
            {isTriggered ? (
              <LedIndicator
                color={accentColor}
                glow={`${accentColor}99`}
                size={7}
                label="TRG"
              />
            ) : (
              <LedIndicator color="var(--ut-led-off)" size={7} />
            )}
          </span>
        )}
      </div>

      {/* Measurements grid */}
      <div className="grid grid-cols-1 gap-0.5 text-xs font-mono">
        {/* Amplitude */}
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground text-[10px]">AMP:</span>
          <span
            className={`font-medium tabular-nums ${
              isTriggered ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            {enabled && measurement
              ? `${formatAmplitude(measurement.peakAmplitude)}%`
              : "---"}
          </span>
        </div>

        {/* TOF */}
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground text-[10px]">TOF:</span>
          <span className="font-medium text-foreground tabular-nums">
            {enabled && measurement
              ? `${measurement.peakTime.toFixed(2)} \u00B5s`
              : "---"}
          </span>
        </div>

        {/* Depth / Sound Path */}
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground text-[10px]">DEPTH:</span>
          <span className="font-medium text-foreground tabular-nums">
            {enabled && measurement
              ? `${formatValue(
                  units === "in" ? measurement.thickness / 25.4 : measurement.thickness,
                  decimals
                )} ${units}`
              : "---"}
          </span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function ReadoutBar({
  mode,
  thickness,
  amplitude,
  stable,
  minThickness,
  maxThickness,
  gateAMeasurement,
  gateBMeasurement,
  gateAEnabled,
  gateBEnabled,
  gain,
  units,
  couplingQuality = "good",
}: ReadoutBarProps) {
  const decimals = units === "in" ? 4 : 2
  const unitsLabel = units
  const isPoorCoupling = couplingQuality === "poor"

  // Convert thickness values for display
  const convertToDisplay = (value: number): number => {
    return units === "in" ? value / 25.4 : value
  }

  const displayThickness = convertToDisplay(thickness)
  const displayMin =
    minThickness !== null ? convertToDisplay(minThickness) : null
  const displayMax =
    maxThickness !== null ? convertToDisplay(maxThickness) : null

  // Determine main reading text
  const mainReading = useMemo(() => {
    if (isPoorCoupling) return "----"
    if (!stable) return "----"
    return formatValue(displayThickness, decimals)
  }, [isPoorCoupling, stable, displayThickness, decimals])

  const showStableGlow = stable && !isPoorCoupling

  // ---------------------------------------------------------------------------
  // Thickness mode
  // ---------------------------------------------------------------------------
  if (mode === "thickness") {
    return (
      <div
        className="w-full bg-ut-display-bg border border-border/60 rounded-md overflow-hidden transition-all duration-300"
        style={{ boxShadow: "var(--ut-inset-shadow)" }}
      >
        <div className="flex items-stretch h-[84px]">
          {/* ── Main reading panel ─────────────────────────────────── */}
          <div className="flex items-center justify-center px-5 border-r border-border/40 min-w-[200px]">
            <div className="flex items-baseline gap-1.5 select-none">
              <span
                className={`font-mono font-bold tracking-tight leading-none transition-all duration-300 ${
                  isPoorCoupling
                    ? "text-destructive/60 text-4xl"
                    : showStableGlow
                      ? "text-ut-readout text-4xl"
                      : "text-muted-foreground text-4xl"
                }`}
                style={{
                  textShadow: showStableGlow
                    ? "0 0 16px var(--ut-readout-glow), 0 0 40px rgba(64, 224, 192, 0.2)"
                    : "none",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {mainReading}
              </span>
              <span className="reading-unit text-muted-foreground ml-1 text-base">
                {unitsLabel}
              </span>
            </div>
          </div>

          {/* ── Secondary readouts panel ───────────────────────────── */}
          <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-x-4 gap-y-0.5 px-4 py-2 content-center">
            {/* Amplitude */}
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-mono text-muted-foreground tracking-wider">
                AMP:
              </span>
              <span className="text-xs font-mono font-medium text-foreground tabular-nums">
                {isPoorCoupling ? "---" : `${formatAmplitude(amplitude)}%`}
              </span>
            </div>

            {/* Stability */}
            <div className="flex items-center justify-end">
              <StabilityIndicator
                stable={stable}
                couplingQuality={couplingQuality}
              />
            </div>

            {/* Min */}
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-mono text-muted-foreground tracking-wider">
                MIN:
              </span>
              <span className="text-xs font-mono font-medium text-foreground tabular-nums">
                {displayMin !== null
                  ? `${formatValue(displayMin, decimals)} ${unitsLabel}`
                  : "---"}
              </span>
            </div>

            {/* Max */}
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-mono text-muted-foreground tracking-wider">
                MAX:
              </span>
              <span className="text-xs font-mono font-medium text-foreground tabular-nums">
                {displayMax !== null
                  ? `${formatValue(displayMax, decimals)} ${unitsLabel}`
                  : "---"}
              </span>
            </div>
          </div>

          {/* ── Gain readout ──────────────────────────────────────── */}
          <div className="flex flex-col items-center justify-center px-4 border-l border-border/40 min-w-[90px]">
            <span className="text-[10px] font-mono text-muted-foreground tracking-wider mb-0.5">
              GAIN
            </span>
            <span
              className="text-sm font-mono font-semibold text-primary tabular-nums"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {gain.toFixed(1)}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">
              dB
            </span>
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Flaw detector mode
  // ---------------------------------------------------------------------------
  return (
    <div
      className="w-full bg-ut-display-bg border border-border/60 rounded-md overflow-hidden transition-all duration-300"
      style={{ boxShadow: "var(--ut-inset-shadow)" }}
    >
      <div className="flex items-stretch h-[84px]">
        {/* ── Gate A readout ──────────────────────────────────── */}
        <GateColumn
          label="A"
          measurement={gateAMeasurement}
          enabled={gateAEnabled}
          units={unitsLabel}
          decimals={decimals}
          accentColor="var(--ut-gate-a)"
          borderColor="var(--ut-gate-a)"
        />

        {/* ── Vertical divider ────────────────────────────────── */}
        <div className="w-px bg-border/40 self-stretch my-2" />

        {/* ── Gate B readout ──────────────────────────────────── */}
        <GateColumn
          label="B"
          measurement={gateBMeasurement}
          enabled={gateBEnabled}
          units={unitsLabel}
          decimals={decimals}
          accentColor="var(--ut-gate-b)"
          borderColor="var(--ut-gate-b)"
        />

        {/* ── Vertical divider ────────────────────────────────── */}
        <div className="w-px bg-border/40 self-stretch my-2" />

        {/* ── Gain readout ────────────────────────────────────── */}
        <div className="flex flex-col items-center justify-center px-4 min-w-[90px]">
          <span className="text-[10px] font-mono text-muted-foreground tracking-wider mb-0.5">
            GAIN
          </span>
          <span
            className="text-sm font-mono font-semibold text-primary tabular-nums"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {gain.toFixed(1)}
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">
            dB
          </span>
        </div>
      </div>
    </div>
  )
}
