"use client"

import { useState, useCallback, useMemo, useEffect } from "react"
import { AScanDisplay } from "./ascan-display"
import { ControlPanel } from "./control-panel"
import { ModeSwitch } from "./mode-switch"
import { ThicknessReadout } from "./thickness-readout"
import { FlawDetectorReadout } from "./flaw-detector-readout"
import { TransducerPanel } from "./transducer-panel"
import { GatePanel } from "./gate-panel"
import { DisplayControls } from "./display-controls"
import { PresetSelector } from "./preset-selector"
import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  generateAScan,
  applyRectification,
  measureGate,
  getVelocity,
  calculateThickness,
  PRESETS,
} from "@/lib/ut-signal"

export type InstrumentMode = "thickness" | "flaw-detector"

export function UTInstrument() {
  const [mode, setMode] = useState<InstrumentMode>("thickness")
  const [frozen, setFrozen] = useState(false)
  const [peakHold, setPeakHold] = useState(false)
  const [updateKey, setUpdateKey] = useState(0)

  // Transducer configuration
  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 5,
    elementSize: 10,
    waveMode: "longitudinal",
    damping: 0.5,
    bandwidth: "medium",
  })

  // Material configuration
  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,
    thickness: 25,
    attenuation: 0.03,
  })

  // Signal configuration
  const [signal, setSignal] = useState<SignalConfig>({
    gain: 29,
    range: 100,
    delay: 0,
    noiseFloor: 0.02,
    rectification: "full-wave",
    prf: 1000,
    pulserEnergy: "medium",
  })

  // Gate configurations
  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true,
    start: 5,
    width: 10,
    threshold: 20,
    mode: "peak",
  })

  const [gateB, setGateB] = useState<GateConfig>({
    enabled: false,
    start: 20,
    width: 10,
    threshold: 20,
    mode: "peak",
  })

  // Simulated flaws for flaw detector mode
  const [flaws] = useState([{ depth: 15, reflectivity: 0.4 }])

  // Display units
  const [units, setUnits] = useState<"mm" | "in">("mm")

  // Calculate velocity based on wave mode
  const effectiveVelocity = useMemo(() => {
    return getVelocity(transducer, material)
  }, [transducer, material])

  // Generate waveform
  const rawWaveform = useMemo(() => {
    return generateAScan(transducer, material, signal, mode === "flaw-detector" ? flaws : [])
  }, [transducer, material, signal, mode, flaws, updateKey])

  // Apply rectification
  const waveform = useMemo(() => {
    return applyRectification(rawWaveform, signal.rectification)
  }, [rawWaveform, signal.rectification])

  // Gate measurements
  const gateAMeasurement = useMemo(() => {
    return measureGate(waveform, gateA, material, effectiveVelocity)
  }, [waveform, gateA, material, effectiveVelocity])

  const gateBMeasurement = useMemo(() => {
    return measureGate(waveform, gateB, material, effectiveVelocity)
  }, [waveform, gateB, material, effectiveVelocity])

  // Thickness measurement (from backwall in thickness mode)
  const thicknessMeasurement = useMemo(() => {
    if (mode === "thickness") {
      // Find backwall echo (highest amplitude after initial pulse)
      const afterInitialPulse = waveform.filter((p) => p.time > 1)
      let maxAmp = 0
      let maxTime = 0
      afterInitialPulse.forEach((p) => {
        if (Math.abs(p.amplitude) > maxAmp) {
          maxAmp = Math.abs(p.amplitude)
          maxTime = p.time
        }
      })
      return {
        thickness: calculateThickness(maxTime, effectiveVelocity),
        amplitude: maxAmp * 100,
        stable: maxAmp > 0.1,
      }
    }
    return { thickness: 0, amplitude: 0, stable: false }
  }, [waveform, mode, effectiveVelocity])

  // Coupling quality indicator
  const couplingQuality = useMemo(() => {
    const signalLevel = thicknessMeasurement.amplitude
    if (signalLevel > 80) return "excellent"
    if (signalLevel > 50) return "good"
    if (signalLevel > 20) return "fair"
    return "poor"
  }, [thicknessMeasurement.amplitude])

  // Auto-refresh simulation
  useEffect(() => {
    if (frozen) return
    const interval = setInterval(
      () => {
        setUpdateKey((k) => k + 1)
      },
      (1000 / signal.prf) * 50,
    ) // Simulate visual refresh
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  // Apply preset
  const applyPreset = useCallback((presetKey: string) => {
    const preset = PRESETS[presetKey as keyof typeof PRESETS]
    if (preset) {
      setTransducer((prev) => ({ ...prev, ...preset.transducer }))
      setMaterial((prev) => ({ ...prev, ...preset.material }))
      setSignal((prev) => ({ ...prev, ...preset.signal, rectification: prev.rectification }))
    }
  }, [])

  // Convert units
  const convertToDisplay = useCallback(
    (value: number) => {
      if (units === "in") return value / 25.4
      return value
    },
    [units],
  )

  const getUnitsLabel = useCallback(() => {
    return units === "in" ? "in" : "mm"
  }, [units])

  return (
    <div className="flex flex-col gap-3 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between bg-card rounded-lg p-3 border border-border">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold text-primary font-mono tracking-wider">UT-5000</h1>
          <ModeSwitch mode={mode} onModeChange={setMode} />
        </div>
        <div className="flex items-center gap-3">
          <PresetSelector onSelect={applyPreset} />
          <DisplayControls
            frozen={frozen}
            onFreezeToggle={() => setFrozen(!frozen)}
            peakHold={peakHold}
            onPeakHoldToggle={() => setPeakHold(!peakHold)}
            onClear={() => setUpdateKey((k) => k + 1)}
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-3">
        {/* Left: A-Scan and Readouts */}
        <div className="flex flex-col gap-3">
          {/* A-Scan Display */}
          <AScanDisplay
            waveform={waveform}
            signal={signal}
            gateA={mode === "flaw-detector" ? gateA : undefined}
            gateB={mode === "flaw-detector" && gateB.enabled ? gateB : undefined}
            frozen={frozen}
            peakHold={peakHold}
            rectification={signal.rectification}
            effectiveVelocity={effectiveVelocity}
            units={units}
          />

          {/* Readouts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mode === "thickness" ? (
              <ThicknessReadout
                thickness={thicknessMeasurement.thickness}
                amplitude={thicknessMeasurement.amplitude}
                stable={thicknessMeasurement.stable}
                couplingQuality={couplingQuality}
                units={units}
                onUnitsChange={setUnits}
                convertToDisplay={convertToDisplay}
                getUnitsLabel={getUnitsLabel}
              />
            ) : (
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
            )}

            {/* Transducer Panel */}
            <TransducerPanel transducer={transducer} onTransducerChange={setTransducer} />
          </div>
        </div>

        {/* Right: Control Panels */}
        <div className="flex flex-col gap-3">
          {/* Signal Controls */}
          <ControlPanel
            mode={mode}
            signal={signal}
            onSignalChange={setSignal}
            material={material}
            onMaterialChange={setMaterial}
          />

          {/* Gate Controls (Flaw Detector Mode) */}
          {mode === "flaw-detector" && (
            <GatePanel
              gateA={gateA}
              onGateAChange={setGateA}
              gateB={gateB}
              onGateBChange={setGateB}
              maxTime={(signal.range * 2000) / effectiveVelocity}
            />
          )}
        </div>
      </div>
    </div>
  )
}
