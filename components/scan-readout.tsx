"use client"

import type { ScanPositionMm } from "@/components/scan-surface"
import type { PhysicsReading } from "@/hooks/useScanReading"

type ReadingMode = "pulse-echo" | "auto-echo-echo" | "manual-echo-echo" | "thru-coat"

const MODE_LABELS: Record<ReadingMode, string> = {
  "pulse-echo": "P-E",
  "auto-echo-echo": "A-EE",
  "manual-echo-echo": "M-EE",
  "thru-coat": "T-C",
}

interface ScanReadoutProps {
  probePosition: ScanPositionMm | null
  physicsReading: PhysicsReading | null
  readingMode: ReadingMode
  onCycleMode: () => void
  dryCoupling?: boolean
  inOverhang?: boolean
}

export function ScanReadout({
  probePosition,
  physicsReading,
  readingMode,
  onCycleMode,
  dryCoupling,
  inOverhang,
}: ScanReadoutProps) {
  const effectiveStability =
    dryCoupling ? null
    : inOverhang ? "unstable"
    : physicsReading?.stability ?? null

  return (
    <div
      className="shrink-0 px-3 py-2 text-sm font-mono flex items-center gap-4 flex-wrap"
      style={{
        backgroundColor: "var(--inst-bg)",
        color: "var(--inst-text)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <span>Probe:</span>
      {probePosition ? (
        <span>
          {probePosition.source === "pen" ? "Pen" : "Pad"}:{" "}
          X={probePosition.xMm.toFixed(2)}mm Y={probePosition.yMm.toFixed(2)}mm
        </span>
      ) : (
        <span style={{ color: "var(--muted-foreground)" }}>
          Move pen over scan area
        </span>
      )}

      {physicsReading && (
        <>
          <span style={{ color: "var(--muted-foreground)" }}>|</span>
          <span style={{ color: dryCoupling ? "var(--muted-foreground)" : "var(--primary)" }}>
            {dryCoupling ? "N/A" : `${physicsReading.displayedThicknessMm.toFixed(3)}mm`}
          </span>
          <span
            style={{
              color: dryCoupling
                ? "var(--inst-readout-los, var(--inst-readout-unstable))"
                : effectiveStability === "stable"
                  ? "var(--inst-readout-stable)"
                  : "var(--inst-readout-unstable)",
            }}
          >
            {dryCoupling
              ? "inadequate coupling"
              : effectiveStability ?? physicsReading.stability}
          </span>
          <span style={{ color: "var(--muted-foreground)" }}>
            conf={dryCoupling ? "N/A" : physicsReading.confidence.toFixed(2)}
          </span>
        </>
      )}

      <span style={{ color: "var(--muted-foreground)" }}>|</span>
      <button
        onClick={onCycleMode}
        className="px-2 py-0.5 rounded text-xs font-bold transition-colors"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-foreground)",
        }}
        title="Click to cycle measurement mode"
      >
        {MODE_LABELS[readingMode]}
      </button>
    </div>
  )
}
