"use client"

import { useMemo } from "react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface InstrumentHeaderProps {
  mode: "THK" | "FD"
  transducerFreq: number
  receiverMode: string // "PE" | "DUAL" | "THRU"
  angleBeam?: number // refracted angle, if angle beam
  material: string
  velocity: number
  velocityUnits: string
  frozen: boolean
  peakHold: boolean
  alarmActive: boolean
  logging: boolean
  dacEnabled: boolean
  tcgEnabled: boolean
  measurementMode: string // "E-E" | "NORMAL" | etc.
  batteryPercent: number
  units: "mm" | "in"
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format frequency for compact display: "5MHz", "2.25MHz", "10MHz" */
function formatFreq(freq: number): string {
  if (freq === Math.floor(freq)) return `${freq}MHz`
  return `${freq}MHz`
}

/** Format probe info: "5MHz PE", "4MHz SW45" */
function formatProbeInfo(freq: number, receiverMode: string, angleBeam?: number): string {
  const freqStr = formatFreq(freq)
  if (angleBeam !== undefined && angleBeam > 0) {
    return `${freqStr} SW${angleBeam}\u00B0`
  }
  return `${freqStr} ${receiverMode}`
}

/** Format velocity for compact display: "5920m/s" */
function formatVelocity(velocity: number, velocityUnits: string): string {
  return `${Math.round(velocity)}${velocityUnits}`
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Compact badge with label text */
function HeaderBadge({
  children,
  bg,
  fg,
  pulse,
}: {
  children: React.ReactNode
  bg: string
  fg: string
  pulse?: boolean
}) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-[1px] rounded-[3px] text-[10px] font-bold font-mono leading-tight tracking-wide select-none whitespace-nowrap ${pulse ? "animate-pulse" : ""}`}
      style={{ backgroundColor: bg, color: fg }}
    >
      {children}
    </span>
  )
}

/** Simulated battery gauge with percentage + bar graphic */
function BatteryGauge({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent))

  // Color based on charge level
  const barColor =
    clamped > 50
      ? "#00d4aa"
      : clamped > 20
        ? "#f0a030"
        : "#e04050"

  const textColor =
    clamped > 50
      ? "#5a9a88"
      : clamped > 20
        ? "#f0a030"
        : "#e04050"

  return (
    <div className="flex items-center gap-1">
      {/* Battery outline */}
      <div className="relative flex items-center">
        <div
          className="relative w-[22px] h-[10px] rounded-[2px] border overflow-hidden"
          style={{ borderColor: "#3a6a58", backgroundColor: "#0a0e14" }}
        >
          {/* Fill bar */}
          <div
            className="absolute top-[1px] left-[1px] bottom-[1px] rounded-[1px] transition-all duration-500"
            style={{
              width: `${Math.max(0, (clamped / 100) * 18)}px`,
              backgroundColor: barColor,
            }}
          />
        </div>
        {/* Battery nub (positive terminal) */}
        <div
          className="w-[2px] h-[5px] rounded-r-[1px]"
          style={{ backgroundColor: "#3a6a58" }}
        />
      </div>
      {/* Percentage text */}
      <span
        className="text-[9px] font-mono font-bold tabular-nums"
        style={{ color: textColor }}
      >
        {clamped}%
      </span>
    </div>
  )
}

/** Vertical separator between header sections */
function HeaderSep() {
  return <div className="w-px h-[14px] mx-0.5" style={{ backgroundColor: "#1a3a30" }} />
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function InstrumentHeader({
  mode,
  transducerFreq,
  receiverMode,
  angleBeam,
  material,
  velocity,
  velocityUnits,
  frozen,
  peakHold,
  alarmActive,
  logging,
  dacEnabled,
  tcgEnabled,
  measurementMode,
  batteryPercent,
}: InstrumentHeaderProps) {
  // Derive probe info string
  const probeInfo = useMemo(
    () => formatProbeInfo(transducerFreq, receiverMode, angleBeam),
    [transducerFreq, receiverMode, angleBeam],
  )

  // Derive velocity string
  const velocityStr = useMemo(
    () => formatVelocity(velocity, velocityUnits),
    [velocity, velocityUnits],
  )

  // Mode badge colors
  const modeBg = mode === "THK" ? "#00d4aa" : "#4488cc"
  const modeFg = "#0a0e14"

  // Collect active status indicators for the right side
  const statusIndicators = useMemo(() => {
    const indicators: { key: string; label: string; bg: string; fg: string; pulse?: boolean }[] = []

    if (frozen) {
      indicators.push({
        key: "freeze",
        label: "\u2744 FRZ",
        bg: "rgba(224,64,80,0.2)",
        fg: "#e04050",
        pulse: true,
      })
    }

    if (peakHold) {
      indicators.push({
        key: "peak",
        label: "\u2191 PEAK",
        bg: "rgba(240,160,48,0.2)",
        fg: "#f0a030",
      })
    }

    if (alarmActive) {
      indicators.push({
        key: "alarm",
        label: "\u26A0 ALM",
        bg: "rgba(224,64,80,0.25)",
        fg: "#e04050",
        pulse: true,
      })
    }

    if (logging) {
      indicators.push({
        key: "log",
        label: "\u25CF LOG",
        bg: "rgba(68,136,204,0.2)",
        fg: "#4488cc",
      })
    }

    if (dacEnabled) {
      indicators.push({
        key: "dac",
        label: "DAC",
        bg: "rgba(160,100,220,0.2)",
        fg: "#a064dc",
      })
    }

    if (tcgEnabled) {
      indicators.push({
        key: "tcg",
        label: "TCG",
        bg: "rgba(160,100,220,0.2)",
        fg: "#a064dc",
      })
    }

    if (measurementMode === "E-E") {
      indicators.push({
        key: "ee",
        label: "E-E",
        bg: "rgba(0,212,170,0.15)",
        fg: "#00d4aa",
      })
    }

    return indicators
  }, [frozen, peakHold, alarmActive, logging, dacEnabled, tcgEnabled, measurementMode])

  return (
    <div
      className="flex-shrink-0 flex items-center justify-between px-2 py-1 font-mono select-none"
      style={{
        backgroundColor: "#0d1218",
        borderBottom: "1px solid #1a2a25",
      }}
    >
      {/* ===== LEFT SECTION: Model + Mode + Probe + Material + Velocity ===== */}
      <div className="flex items-center gap-1 min-w-0">
        {/* Model name */}
        <span
          className="text-[11px] font-bold tracking-[0.08em] shrink-0"
          style={{ color: "#00d4aa" }}
        >
          UT-5000
        </span>

        <HeaderSep />

        {/* Mode badge */}
        <HeaderBadge bg={modeBg} fg={modeFg}>
          {mode}
        </HeaderBadge>

        <HeaderSep />

        {/* Probe info */}
        <span
          className="text-[10px] font-semibold tracking-wide shrink-0"
          style={{ color: "#8ac0a8" }}
        >
          {probeInfo}
        </span>

        <HeaderSep />

        {/* Material */}
        <span
          className="text-[10px] font-medium truncate max-w-[80px]"
          style={{ color: "#6a9a88" }}
          title={material}
        >
          {material}
        </span>

        <HeaderSep />

        {/* Velocity */}
        <span
          className="text-[10px] tabular-nums shrink-0"
          style={{ color: "#5a8a78" }}
        >
          {velocityStr}
        </span>
      </div>

      {/* ===== RIGHT SECTION: Status indicators + Battery ===== */}
      <div className="flex items-center gap-1 ml-2 shrink-0">
        {/* Status indicator badges */}
        {statusIndicators.map((ind) => (
          <HeaderBadge key={ind.key} bg={ind.bg} fg={ind.fg} pulse={ind.pulse}>
            {ind.label}
          </HeaderBadge>
        ))}

        {statusIndicators.length > 0 && <HeaderSep />}

        {/* Battery gauge */}
        <BatteryGauge percent={batteryPercent} />
      </div>
    </div>
  )
}
