"use client"

import { type ReactNode } from "react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Stability = "STABLE" | "UNSTABLE" | "LOS"

interface ThicknessMeasurement {
  displayValue: string
  valid: boolean
  stability: Stability
  amplitudePct: number
  modeLabel?: string
}

interface StatusBarData {
  gainDb: string
  range: string
  rangeUnit: string
  velocity: string
  velocityUnit: string
  prf: string
  modeLabel: string
}

interface InstrumentScreenProps {
  children: ReactNode
  overlay?: ReactNode

  secondFActive: boolean
  frozen: boolean
  calActive: boolean

  measurement: ThicknessMeasurement

  status: StatusBarData

  softkeyLabels: [string, string, string, string]
  activeSoftkeyIndex: number
  onSoftkeyPress: (index: number) => void

  units: "mm" | "in"
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function stabilityColor(stability: Stability): string {
  switch (stability) {
    case "STABLE":
      return "text-green-400"
    case "UNSTABLE":
      return "text-amber-400"
    case "LOS":
    default:
      return "text-red-400"
  }
}

// ---------------------------------------------------------------------------
// InstrumentScreen
// ---------------------------------------------------------------------------

export function InstrumentScreen({
  children,
  overlay,
  secondFActive,
  frozen,
  calActive,
  measurement,
  status,
  softkeyLabels,
  activeSoftkeyIndex,
  onSoftkeyPress,
  units,
}: InstrumentScreenProps) {
  const unitLabel = units === "mm" ? "mm" : "in"

  const ampDisplay =
    measurement.amplitudePct > 110
      ? "OL"
      : `${Math.round(Math.max(0, Math.min(110, measurement.amplitudePct)))}%`

  return (
    // Outer bezel
    <div className="bg-[#1a1a1a] p-3 sm:p-4 rounded-xl shadow-[inset_0_6px_20px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.05)] border-b border-white/5">
      {/* Inner border frame */}
      <div className="border-4 border-[#0a0a0a] rounded shadow-[0_2px_15px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* LCD area */}
        <div className="relative w-full bg-[#001020] flex flex-col font-mono text-[10px] sm:text-xs select-none">

          {/* ── Status Bar ──────────────────────────────────────────── */}
          <div className="flex justify-between items-center px-2 py-1.5 bg-black/60 text-sky-400 border-b border-sky-900/50 z-10">
            <div className="flex gap-3 sm:gap-4">
              <span>GN: {status.gainDb}dB</span>
              <span>RNG: {status.range}{status.rangeUnit}</span>
              <span>VEL: {status.velocity}</span>
            </div>
            <div className="flex gap-2 text-white items-center">
              <span className="bg-sky-700 px-1 rounded text-[9px] font-bold">
                {measurement.modeLabel || status.modeLabel}
              </span>
              {calActive && (
                <span className="bg-amber-600 px-1.5 rounded text-[9px] font-bold">CAL</span>
              )}
              {secondFActive && (
                <span className="bg-amber-500 px-1.5 rounded text-[9px] font-bold">2F</span>
              )}
              {frozen && (
                <span className="bg-red-600 px-1.5 rounded text-[9px] font-bold animate-pulse">FREEZE</span>
              )}
            </div>
          </div>

          {/* ── Waveform Area ───────────────────────────────────────── */}
          <div className="relative flex-1 overflow-hidden aspect-[4/3]">
            {children}
            {overlay && (
              <div className="absolute inset-0 z-10">
                {overlay}
              </div>
            )}
          </div>

          {/* ── Measurement Display ─────────────────────────────────── */}
          <div className="bg-[#000a15] border-t border-sky-700/40 px-2 py-3">
            <div className="flex items-baseline justify-center gap-2 mb-1">
              <div
                className={`text-3xl sm:text-4xl font-black drop-shadow-[0_2px_4px_rgba(0,0,0,1)] tracking-tighter ${
                  measurement.valid ? "text-white" : "text-red-400"
                }`}
              >
                {measurement.valid ? measurement.displayValue : "---"}
              </div>
              <div className="text-sky-400 text-sm font-bold drop-shadow-md">
                {unitLabel}
              </div>
            </div>
            <div className="flex gap-4 justify-center text-sky-400 text-[10px] font-bold drop-shadow-md">
              <span className={stabilityColor(measurement.stability)}>
                {measurement.stability}
              </span>
              <span>
                AMP: {measurement.amplitudePct > 110 ? (
                  <span className="text-red-400 font-bold">OL</span>
                ) : (
                  ampDisplay
                )}
              </span>
              <span>PRF: {status.prf}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Softkeys (outside LCD, inside bezel) ──────────────────── */}
      <div className="flex gap-1 mt-2">
        {softkeyLabels.map((label, i) => (
          <button
            key={i}
            onClick={() => label && onSoftkeyPress(i)}
            className={`flex-1 py-1.5 text-[9px] font-bold tracking-wider uppercase rounded
              ${label
                ? activeSoftkeyIndex === i
                  ? "bg-sky-600 text-white shadow-[0_2px_0_#0c4a6e]"
                  : "bg-[#333] text-neutral-300 hover:bg-[#444] shadow-[0_2px_0_#111]"
                : "bg-transparent text-transparent cursor-default"
              }`}
            disabled={!label}
          >
            {label || "\u00A0"}
          </button>
        ))}
      </div>
    </div>
  )
}
