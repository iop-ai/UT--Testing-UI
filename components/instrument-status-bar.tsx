"use client"

import { useMemo } from "react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface InstrumentStatusBarProps {
  gain: number
  range: number
  rangeUnits: string // "mm" | "in"
  delay: number // in microseconds
  rectification: "rf" | "half-wave" | "full-wave"
  zeroOffset: number
  prf: number
  filter: string // e.g. "WIDEBAND", "1-5MHz", "2-8MHz"
  reject: number // reject level 0-100%
  units: "mm" | "in"
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Map rectification mode to compact label */
function rectLabel(rect: "rf" | "half-wave" | "full-wave"): string {
  switch (rect) {
    case "rf":
      return "RF"
    case "half-wave":
      return "HALF+"
    case "full-wave":
      return "FULL"
    default:
      return "FULL"
  }
}

/** Format a numeric value with fixed decimals */
function fmt(val: number, decimals: number): string {
  return val.toFixed(decimals)
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Individual status badge -- monospace, compact */
function StatusBadge({
  label,
  value,
  unit,
  highlight,
  warn,
}: {
  label: string
  value: string
  unit?: string
  highlight?: boolean
  warn?: boolean
}) {
  // Determine value color
  let valueColor = "#8ac0a8" // normal green-cyan
  if (warn) {
    valueColor = "#e04050" // red for warning conditions
  } else if (highlight) {
    valueColor = "#00d4aa" // bright primary for highlighted items
  }

  return (
    <div className="flex items-baseline gap-[3px] whitespace-nowrap">
      <span
        className="text-[9px] font-mono font-semibold uppercase tracking-wider"
        style={{ color: "#4a7a68" }}
      >
        {label}:
      </span>
      <span
        className="text-[10px] font-mono font-bold tabular-nums"
        style={{ color: valueColor }}
      >
        {value}
      </span>
      {unit && (
        <span
          className="text-[8px] font-mono"
          style={{ color: "#3a6a58" }}
        >
          {unit}
        </span>
      )}
    </div>
  )
}

/** Vertical separator between status items */
function StatusSep() {
  return (
    <div
      className="w-px h-[10px] mx-1 self-center shrink-0"
      style={{ backgroundColor: "#1a3a30" }}
    />
  )
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function InstrumentStatusBar({
  gain,
  range,
  rangeUnits,
  delay,
  rectification,
  zeroOffset,
  prf,
  filter,
  reject,
  units,
}: InstrumentStatusBarProps) {
  // Determine if gain is in warning zone (>80dB is very high)
  const gainWarn = gain > 80

  // Determine if reject is active (>0)
  const rejectActive = reject > 0

  // Rectification label
  const rectStr = useMemo(() => rectLabel(rectification), [rectification])

  // Range display value: convert if needed
  const rangeDisplay = useMemo(() => {
    if (units === "in" && rangeUnits === "mm") {
      return fmt(range / 25.4, 2)
    }
    return fmt(range, units === "in" ? 2 : 1)
  }, [range, rangeUnits, units])

  const rangeUnitLabel = units === "in" ? "in" : "mm"

  // Zero offset display
  const zeroDisplay = useMemo(() => {
    if (zeroOffset === 0) return null // hide when zero
    return fmt(Math.abs(zeroOffset), 3)
  }, [zeroOffset])

  // PRF display: compact format
  const prfDisplay = useMemo(() => {
    if (prf >= 1000) {
      return `${fmt(prf / 1000, 1)}k`
    }
    return `${Math.round(prf)}`
  }, [prf])

  return (
    <div
      className="flex-shrink-0 flex items-center px-2 py-[3px] font-mono select-none overflow-x-auto"
      style={{
        backgroundColor: "#0d1218",
        borderTop: "1px solid #1a2a25",
      }}
    >
      {/* ===== Primary parameters ===== */}

      {/* Gain */}
      <StatusBadge
        label="GAIN"
        value={fmt(gain, 1)}
        unit="dB"
        warn={gainWarn}
        highlight={!gainWarn}
      />

      <StatusSep />

      {/* Range */}
      <StatusBadge
        label="RNG"
        value={rangeDisplay}
        unit={rangeUnitLabel}
      />

      <StatusSep />

      {/* Delay */}
      <StatusBadge
        label="DLY"
        value={fmt(delay, 2)}
        unit={"\u00B5s"}
      />

      <StatusSep />

      {/* Rectification */}
      <StatusBadge
        label="RECT"
        value={rectStr}
        highlight={rectification === "rf"}
      />

      <StatusSep />

      {/* Zero Offset -- only shown when non-zero */}
      {zeroDisplay !== null && (
        <>
          <StatusBadge
            label="ZERO"
            value={`${zeroOffset >= 0 ? "+" : "-"}${zeroDisplay}`}
            unit={rangeUnitLabel}
          />
          <StatusSep />
        </>
      )}

      {/* PRF */}
      <StatusBadge
        label="PRF"
        value={prfDisplay}
        unit="Hz"
      />

      <StatusSep />

      {/* Filter */}
      <StatusBadge
        label="FLT"
        value={filter}
      />

      {/* Reject -- only shown when active (>0) */}
      {rejectActive && (
        <>
          <StatusSep />
          <StatusBadge
            label="REJ"
            value={fmt(reject, 0)}
            unit="%"
            warn={reject > 50}
            highlight={reject > 0 && reject <= 50}
          />
        </>
      )}
    </div>
  )
}
