"use client"

import { useState, useRef, useCallback } from "react"
import { ScanSurface, type ScanPositionMm } from "@/components/scan-surface"
import { ScanReadout } from "@/components/scan-readout"
import { useScanReading } from "@/hooks/useScanReading"

type ReadingMode = "pulse-echo" | "auto-echo-echo" | "manual-echo-echo" | "thru-coat"

const MODE_CYCLE: ReadingMode[] = [
  "pulse-echo",
  "auto-echo-echo",
  "manual-echo-echo",
  "thru-coat",
]

export default function ScanPage() {
  const [probePosition, setProbePosition] = useState<ScanPositionMm | null>(null)
  const [readingMode, setReadingMode] = useState<ReadingMode>("pulse-echo")

  const modeRef = useRef<ReadingMode>(readingMode)
  modeRef.current = readingMode

  const { physicsReading, fetchReading, resetPosition } = useScanReading(modeRef)

  const handlePositionChange = useCallback(
    (pos: ScanPositionMm) => {
      setProbePosition(pos)
      fetchReading(pos)
    },
    [fetchReading],
  )

  const cycleMode = useCallback(() => {
    setReadingMode((prev) => {
      const idx = MODE_CYCLE.indexOf(prev)
      return MODE_CYCLE[(idx + 1) % MODE_CYCLE.length]
    })
    resetPosition()
  }, [resetPosition])

  return (
    <div className="size-full flex flex-col">
      <ScanReadout
        probePosition={probePosition}
        physicsReading={physicsReading}
        readingMode={readingMode}
        onCycleMode={cycleMode}
      />

      <div className="flex-1 relative" style={{ backgroundColor: "var(--background)" }}>
        <ScanSurface
          className="absolute inset-0"
          onPositionChange={handlePositionChange}
          onPointerLeave={() => setProbePosition(null)}
          aria-label="Scan area - move Wacom pen to report XY position (4in x 4in grid)"
        />
      </div>
    </div>
  )
}
