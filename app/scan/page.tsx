"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { ScanSurface, type ScanPositionMm } from "@/components/scan-surface"
import { ScanReadout } from "@/components/scan-readout"
import { AScanDisplay } from "@/components/ascan-display"
import { InstrumentPanel } from "@/components/instrument-panel"
import { InstrumentScreen } from "@/components/instrument-screen"
import { ButtonPanel } from "@/components/button-panel"
import { useScanReading } from "@/hooks/useScanReading"
import { useScanWaveform } from "@/hooks/useScanWaveform"
import { clamp, fmt } from "@/lib/thickness-types"

type ReadingMode = "pulse-echo" | "auto-echo-echo" | "manual-echo-echo" | "thru-coat"
type ActiveMode = null | "GAIN" | "RANGE"

const MODE_CYCLE: ReadingMode[] = [
  "pulse-echo",
  "auto-echo-echo",
  "manual-echo-echo",
  "thru-coat",
]

const MODE_LABELS: Record<ReadingMode, string> = {
  "pulse-echo": "P-E",
  "auto-echo-echo": "A-EE",
  "manual-echo-echo": "M-EE",
  "thru-coat": "T-C",
}

// Buttons greyed out in scan mode (calibration / setup done pre-inspection)
const DISABLED_BUTTONS = new Set([
  "cal-zero",
  "cal-vel",
  "xdcr-recall",
  "setup-menu",
  "zoom",
  "wave-adj",
  "second-f",
])

export default function ScanPage() {
  const [probePosition, setProbePosition] = useState<ScanPositionMm | null>(null)
  const [inOverhang, setInOverhang] = useState(false)
  const [readingMode, setReadingMode] = useState<ReadingMode>("pulse-echo")
  const [gain, setGain] = useState(20)
  const [range, setRange] = useState(20)
  const [frozen, setFrozen] = useState(false)
  const [poweredOn, setPoweredOn] = useState(true)
  const [activeMode, setActiveMode] = useState<ActiveMode>(null)
  const [dryCoupling, setDryCoupling] = useState(false)
  const [penLifted, setPenLifted] = useState(false)
  const badCoupling = dryCoupling || penLifted
  const [dryFlicker, setDryFlicker] = useState(false)
  const dryTickRef = useRef(0)
  const lastMoveRef = useRef(0)
  const recoveryPendingRef = useRef(false)

  const modeRef = useRef<ReadingMode>(readingMode)
  modeRef.current = readingMode

  const { physicsReading, fetchReading, resetPosition } = useScanReading(modeRef)
  const scanWaveform = useScanWaveform(physicsReading, { gain, range, frozen, dryCoupling: badCoupling, dryFlicker })

  // Dry coupling: tick counter at ~5Hz for erratic reading randomness,
  // plus rare flicker (~7s avg) only while position is actively moving
  useEffect(() => {
    if (!badCoupling) return
    const id = setInterval(() => {
      dryTickRef.current++
      const isMoving = (Date.now() - lastMoveRef.current) < 400
      if (isMoving && Math.random() < 0.028) {
        setDryFlicker(true)
        setTimeout(() => setDryFlicker(false), 25)
      }
    }, 200)
    return () => clearInterval(id)
  }, [badCoupling])

  const toggleDryCoupling = useCallback(() => {
    setDryCoupling((dc) => {
      if (dc) {
        // Already active — mark recovery pending, stay degraded until position changes
        recoveryPendingRef.current = true
        return true
      }
      return true // activate
    })
  }, [])

  const handlePositionChange = useCallback(
    (pos: ScanPositionMm) => {
      if (recoveryPendingRef.current) {
        recoveryPendingRef.current = false
        setDryCoupling(false)
        setInOverhang(!!pos.inOverhang)
        setProbePosition(pos)
        if (!frozen && pos.source === "pen") fetchReading(pos)
        return
      }
      setInOverhang(!!pos.inOverhang)
      if (badCoupling && Math.random() < 0.4) return // drop 40% of updates
      lastMoveRef.current = Date.now()
      setProbePosition(
        badCoupling
          ? { xMm: pos.xMm + (Math.random() - 0.5) * 1.5,
              yMm: pos.yMm + (Math.random() - 0.5) * 1.5 }
          : pos
      )
      // Only fetch physics from pen (Wacom) — ignore trackpad for readings
      if (!frozen && pos.source === "pen") fetchReading(pos)
    },
    [fetchReading, frozen, badCoupling],
  )

  const cycleMode = useCallback(() => {
    setReadingMode((prev) => {
      const idx = MODE_CYCLE.indexOf(prev)
      return MODE_CYCLE[(idx + 1) % MODE_CYCLE.length]
    })
    resetPosition()
  }, [resetPosition])

  const handleButtonPress = useCallback(
    (buttonId: string) => {
      if (DISABLED_BUTTONS.has(buttonId)) return
      if (!poweredOn && buttonId !== "on-off") return

      // Softkeys
      if (buttonId.startsWith("softkey-")) {
        const idx = parseInt(buttonId.split("-")[1]!)
        if (idx === 3 && activeMode) setActiveMode(null) // EXIT
        return
      }

      switch (buttonId) {
        case "on-off":
          setPoweredOn((on) => {
            if (on) {
              setActiveMode(null)
              setFrozen(false)
            }
            return !on
          })
          break
        case "gain":
          setActiveMode((m) => (m === "GAIN" ? null : "GAIN"))
          break
        case "range":
          setActiveMode((m) => (m === "RANGE" ? null : "RANGE"))
          break
        case "freeze":
          setFrozen((f) => !f)
          break
        case "meas":
          setActiveMode(null)
          break
        case "arrow-up":
          if (activeMode === "GAIN") setGain((g) => clamp(g + 1, 0, 110))
          else if (activeMode === "RANGE") setRange((r) => clamp(r + 5, 5, 200))
          break
        case "arrow-down":
          if (activeMode === "GAIN") setGain((g) => clamp(g - 1, 0, 110))
          else if (activeMode === "RANGE") setRange((r) => clamp(r - 5, 5, 200))
          break
      }
    },
    [poweredOn, activeMode],
  )

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "g") setGain((g) => clamp(g - 1, 0, 110))
      if (e.key === "G") setGain((g) => clamp(g + 1, 0, 110))
      if (e.key === "f" || e.key === "F") setFrozen((f) => !f)
      if (e.key === "d") toggleDryCoupling()
      if (e.key === "Escape") setActiveMode(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Derive measurement display from physics reading
  const modeLabel = MODE_LABELS[readingMode]
  let measurement: {
    displayValue: string
    valid: boolean
    stability: "STABLE" | "UNSTABLE" | "LOS"
    modeLabel?: string
  }

  if (badCoupling && physicsReading) {
    // Erratic readings: 70% LOS, 30% wild value — only when actively moving
    const tick = dryTickRef.current
    const isMoving = (Date.now() - lastMoveRef.current) < 400
    const showWild = isMoving && (tick % 10) < 3
    if (showWild) {
      const wild = physicsReading.displayedThicknessMm + (Math.sin(tick * 7.3) * 2)
      measurement = {
        displayValue: fmt(Math.abs(wild), 3),
        valid: false,
        stability: "LOS",
        modeLabel: readingMode !== "pulse-echo" ? modeLabel : undefined,
      }
    } else {
      measurement = {
        displayValue: "---",
        valid: false,
        stability: "LOS",
        modeLabel: readingMode !== "pulse-echo" ? modeLabel : undefined,
      }
    }
  } else if (physicsReading) {
    const baseStability = physicsReading.stability === "stable" ? "STABLE" : "UNSTABLE"
    measurement = {
      displayValue: fmt(physicsReading.displayedThicknessMm, 3),
      valid: true,
      stability: (inOverhang ? "UNSTABLE" : baseStability) as
        | "STABLE"
        | "UNSTABLE"
        | "LOS",
      modeLabel: readingMode !== "pulse-echo" ? modeLabel : undefined,
    }
  } else {
    measurement = {
      displayValue: "---",
      valid: false,
      stability: "LOS" as const,
    }
  }

  const softkeyLabels: [string, string, string, string] = activeMode
    ? ["", "", "", "EXIT"]
    : ["", "", "", ""]

  return (
    <div className="flex flex-col h-full bg-[var(--background)]">
      <ScanReadout
        probePosition={probePosition}
        physicsReading={physicsReading}
        readingMode={readingMode}
        onCycleMode={cycleMode}
        dryCoupling={badCoupling}
        inOverhang={inOverhang}
      />

      <div className="flex flex-1 min-h-0">
        <InstrumentPanel brandSubtitle="CORROSION SCAN">
          <InstrumentScreen
            poweredOn={poweredOn}
            secondFActive={false}
            frozen={frozen}
            calActive={false}
            measurement={measurement}
            status={{
              gainDb: fmt(gain, 1),
              range: fmt(range, 0),
              rangeUnit: "mm",
              modeLabel,
            }}
            softkeyLabels={softkeyLabels}
            activeSoftkeyIndex={-1}
            onSoftkeyPress={(i) => handleButtonPress(`softkey-${i}`)}
            units="mm"
          >
            <AScanDisplay
              waveform={scanWaveform.waveform}
              signal={scanWaveform.signal}
              gateA={scanWaveform.gateA}
              gateAMeasurement={scanWaveform.gateAMeasurement}
              frozen={frozen}
              peakHold={false}
              rectification="full-wave"
              effectiveVelocity={scanWaveform.effectiveVelocity}
              units="mm"
              showInitialPulse={false}
              phosphor="green"
              gridStyle="dots"
            />
          </InstrumentScreen>

          <ButtonPanel
            onButtonPress={handleButtonPress}
            secondFActive={false}
            frozen={frozen}
            gainActive={activeMode === "GAIN"}
            rangeActive={activeMode === "RANGE"}
            disabledButtons={DISABLED_BUTTONS}
          />
        </InstrumentPanel>

        <div
          className="flex-1 min-w-0 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--background)" }}
          onAuxClick={(e) => { if (e.button === 1) toggleDryCoupling() }}
          onPointerLeave={() => {
            if (!frozen) {
              setProbePosition(null)
              setInOverhang(false)
            }
          }}
        >
          <ScanSurface
            onPositionChange={handlePositionChange}
            onPointerLeave={() => {
              if (!frozen) setInOverhang(true)
            }}
            onPenLeave={() => { if (!frozen) setPenLifted(true) }}
            onPenEnter={() => { setPenLifted(false) }}
            aria-label="Scan area - move Wacom pen to report XY position (4in x 4in grid)"
          />
        </div>
      </div>
    </div>
  )
}
