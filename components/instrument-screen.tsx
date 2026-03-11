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
  modeLabel?: string
}

interface StatusBarData {
  gainDb: string
  range: string
  rangeUnit: string
  modeLabel: string
}

interface InstrumentScreenProps {
  children: ReactNode
  overlay?: ReactNode

  poweredOn: boolean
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
  poweredOn,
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

  return (
    // Outer bezel
    <div className="rounded-[22px] border border-white/8 bg-gradient-to-b from-[#323944] to-[#1a2028] p-3 sm:p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-12px_20px_rgba(0,0,0,0.22),0_10px_20px_rgba(0,0,0,0.18)]">
      {/* Inner border frame */}
      <div className="overflow-hidden rounded-[16px] border-[3px] border-[#11161d] shadow-[0_2px_15px_rgba(0,0,0,0.45)]">
        {/* LCD area */}
        <div className="relative w-full bg-[#08131e] flex flex-col font-mono text-[10px] sm:text-xs select-none">
          {!poweredOn ? (
            <>
              <div className="z-10 flex items-center justify-between border-b border-cyan-500/15 bg-[#0b1721] px-2 py-1.5 text-cyan-200/85">
                <div />
                <div className="flex gap-2 text-white items-center">
                  <span className="rounded bg-slate-700 px-1.5 text-[9px] font-bold text-slate-100">OFF</span>
                </div>
              </div>

              <div className="flex aspect-[16/9] flex-col items-center justify-center bg-gradient-to-b from-[#071018] to-[#03070b] text-slate-500">
                <div className="text-lg font-bold tracking-[0.3em] text-slate-300">OFF</div>
                <div className="mt-2 text-[9px] uppercase tracking-[0.2em] text-slate-500">Press ON/OFF</div>
              </div>

              <div className="border-t border-cyan-500/12 bg-[#09141f] px-2 py-3">
                <div className="flex items-baseline justify-center gap-2 mb-1">
                  <div className="text-3xl sm:text-4xl font-black tracking-tighter text-slate-700">
                    ---
                  </div>
                  <div className="text-cyan-900/80 text-sm font-bold">
                    {unitLabel}
                  </div>
                </div>
                <div className="flex justify-end text-cyan-900/80 text-[10px] font-bold">
                  <div className="flex gap-4">
                    <span>GN: --</span>
                    <span>RNG: --</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>

              {/* ── Status Bar ──────────────────────────────────────────── */}
              <div className="z-10 flex items-center justify-between border-b border-cyan-500/15 bg-[#0b1721] px-2 py-1.5 text-cyan-200/85">
                <div />
                <div className="flex gap-2 text-white items-center">
                  <span className={`px-1.5 rounded text-[9px] font-bold ${stabilityColor(measurement.stability)}`}>
                    {measurement.stability}
                  </span>
                  <span className="rounded bg-cyan-700/80 px-1 text-[9px] font-bold text-white">
                    {measurement.modeLabel || status.modeLabel}
                  </span>
                  {calActive && (
                    <span className="rounded bg-[#b8892c] px-1.5 text-[9px] font-bold text-[#1f1707]">CAL</span>
                  )}
                  {secondFActive && (
                    <span className="rounded bg-slate-600 px-1.5 text-[9px] font-bold text-slate-100">2F</span>
                  )}
                  {frozen && (
                    <span className="rounded bg-[#b64744] px-1.5 text-[9px] font-bold text-white animate-pulse">FREEZE</span>
                  )}
                </div>
              </div>

              {/* ── Waveform Area ───────────────────────────────────────── */}
              <div className="relative flex-1 overflow-hidden aspect-[16/9]">
                {children}
                {overlay && (
                  <div className="absolute inset-0 z-10">
                    {overlay}
                  </div>
                )}
              </div>

              {/* ── Measurement Display ─────────────────────────────────── */}
              <div className="border-t border-cyan-500/12 bg-[#09141f] px-2 py-3">
                <div className="flex items-baseline justify-center gap-2 mb-1">
                  <div
                    className={`text-3xl sm:text-4xl font-black tracking-tighter ${
                      measurement.valid ? "text-slate-50" : "text-[#d16a67]"
                    }`}
                  >
                    {measurement.valid ? measurement.displayValue : "---"}
                  </div>
                  <div className="text-cyan-300 text-sm font-bold">
                    {unitLabel}
                  </div>
                </div>
                <div className="flex justify-end text-cyan-200/85 text-[10px] font-bold">
                  <div className="flex gap-4">
                    <span>GN: {status.gainDb}dB</span>
                    <span>RNG: {status.range}{status.rangeUnit}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Softkeys (outside LCD, inside bezel) ──────────────────── */}
      <div className="mt-2 flex gap-1">
        {softkeyLabels.map((label, i) => (
          <button
            key={i}
            onClick={() => poweredOn && label && onSoftkeyPress(i)}
            className={`flex-1 rounded-lg border py-1.5 text-[9px] font-semibold tracking-[0.12em] uppercase
              ${poweredOn && label
                ? activeSoftkeyIndex === i
                  ? "border-cyan-500/60 bg-cyan-600 text-white shadow-[0_2px_0_#0c4a6e]"
                  : "border-white/10 bg-[#2b323c] text-slate-200 hover:bg-[#343d49] shadow-[0_2px_0_#161b22]"
                : "border-transparent bg-transparent text-transparent cursor-default"
              }`}
            disabled={!poweredOn || !label}
          >
            {label || "\u00A0"}
          </button>
        ))}
      </div>
    </div>
  )
}
