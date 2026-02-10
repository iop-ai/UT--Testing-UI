"use client"

import { useState, useCallback, useMemo, useEffect } from "react"
import { AScanDisplay } from "@/components/ascan-display"
import { ControlPanel } from "@/components/control-panel"
import { FlawDetectorReadout } from "@/components/flaw-detector-readout"
import { TransducerPanel } from "@/components/transducer-panel"
import { GatePanel } from "@/components/gate-panel"
import { PresetSelector } from "@/components/preset-selector"
import { DisplayControls } from "@/components/display-controls"
import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  generateAScan,
  applyRectification,
  measureGate,
  getVelocity,
  PRESETS,
} from "@/lib/ut-signal"
import { Search } from "lucide-react"

export default function FlawDetectionPage() {
  const [frozen, setFrozen] = useState(false)
  const [peakHold, setPeakHold] = useState(false)
  const [updateKey, setUpdateKey] = useState(0)

  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 4,
    elementSize: 10,
    waveMode: "shear",
    damping: 0.5,
    bandwidth: "medium",
  })

  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,
    thickness: 25,
    attenuation: 0.03,
  })

  const [signal, setSignal] = useState<SignalConfig>({
    gain: 40,
    range: 125,
    delay: 0,
    noiseFloor: 0.02,
    rectification: "full-wave",
    prf: 1000,
    pulserEnergy: "medium",
  })

  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true,
    start: 5,
    width: 15,
    threshold: 20,
    mode: "peak",
  })

  const [gateB, setGateB] = useState<GateConfig>({
    enabled: false,
    start: 25,
    width: 15,
    threshold: 20,
    mode: "peak",
  })

  const [flaws] = useState([{ depth: 15, reflectivity: 0.4 }])
  const [units, setUnits] = useState<"mm" | "in">("mm")

  const effectiveVelocity = useMemo(() => {
    return getVelocity(transducer, material)
  }, [transducer, material])

  const rawWaveform = useMemo(() => {
    return generateAScan(transducer, material, signal, flaws)
  }, [transducer, material, signal, flaws, updateKey])

  const waveform = useMemo(() => {
    return applyRectification(rawWaveform, signal.rectification)
  }, [rawWaveform, signal.rectification])

  const gateAMeasurement = useMemo(() => {
    return measureGate(waveform, gateA, material, effectiveVelocity)
  }, [waveform, gateA, material, effectiveVelocity])

  const gateBMeasurement = useMemo(() => {
    return measureGate(waveform, gateB, material, effectiveVelocity)
  }, [waveform, gateB, material, effectiveVelocity])

  // Auto-refresh
  useEffect(() => {
    if (frozen) return
    const interval = setInterval(() => {
      setUpdateKey((k) => k + 1)
    }, (1000 / signal.prf) * 50)
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  const applyPreset = useCallback((presetKey: string) => {
    const preset = PRESETS[presetKey as keyof typeof PRESETS]
    if (preset) {
      setTransducer((prev) => ({ ...prev, ...preset.transducer }))
      setMaterial((prev) => ({ ...prev, ...preset.material }))
      setSignal((prev) => ({ ...prev, ...preset.signal, rectification: prev.rectification }))
    }
  }, [])

  const convertToDisplay = useCallback(
    (value: number) => (units === "in" ? value / 25.4 : value),
    [units],
  )

  const getUnitsLabel = useCallback(() => (units === "in" ? "in" : "mm"), [units])

  const maxTime = (signal.range * 2000) / effectiveVelocity

  return (
    <div className="h-full flex flex-col overflow-hidden animate-fade-in-up">
      {/* Mode Header */}
      <div className="flex-shrink-0 border-b border-border bg-card/50 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-primary" />
            <h1 className="text-sm font-semibold text-foreground">Flaw Detection</h1>
          </div>
          <div className="w-px h-4 bg-border" />
          <PresetSelector onSelect={applyPreset} />
          <div className="w-px h-4 bg-border" />
          <span className="text-xs font-mono text-muted-foreground">
            Wave: {transducer.waveMode === "shear" ? "SHEAR" : "LONG"} |
            Vel: {effectiveVelocity.toFixed(0)} m/s
          </span>
        </div>

        <DisplayControls
          frozen={frozen}
          onFreezeToggle={() => setFrozen(!frozen)}
          peakHold={peakHold}
          onPeakHoldToggle={() => setPeakHold(!peakHold)}
          onClear={() => setUpdateKey((k) => k + 1)}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden p-3">
        <div className="h-full grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-3">
          {/* Left: A-Scan + Readout */}
          <div className="flex flex-col gap-3 min-h-0">
            <div className="flex-1 min-h-0">
              <AScanDisplay
                waveform={waveform}
                signal={signal}
                gateA={gateA}
                gateB={gateB.enabled ? gateB : undefined}
                frozen={frozen}
                peakHold={peakHold}
                rectification={signal.rectification}
                effectiveVelocity={effectiveVelocity}
                units={units}
              />
            </div>
            <div className="flex-shrink-0 grid grid-cols-1 md:grid-cols-2 gap-3">
              <FlawDetectorReadout
                gateA={gateAMeasurement}
                gateB={gateBMeasurement}
                gateAEnabled={gateA.enabled}
                gateBEnabled={gateB.enabled}
                units={units}
                onUnitsChange={setUnits}
                convertToDisplay={convertToDisplay}
                getUnitsLabel={getUnitsLabel}
              />
              <TransducerPanel
                transducer={transducer}
                onTransducerChange={setTransducer}
              />
            </div>
          </div>

          {/* Right: Controls */}
          <div className="overflow-y-auto space-y-3">
            <ControlPanel
              mode="flaw-detector"
              signal={signal}
              onSignalChange={setSignal}
              material={material}
              onMaterialChange={setMaterial}
            />
            <GatePanel
              gateA={gateA}
              onGateAChange={setGateA}
              gateB={gateB}
              onGateBChange={setGateB}
              maxTime={maxTime}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
