"use client"

import { useMemo, useState, useEffect } from "react"
import type { PhysicsReading } from "@/hooks/useScanReading"
import {
  generateAScan,
  applyRectification,
  measureGate,
  calculateDeadZone,
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  type WaveformPoint,
  type GateMeasurement,
} from "@/lib/ut-signal"

// D790-SM dual element probe (matches corrosion-001 specimen setup)
const TRANSDUCER: TransducerConfig = {
  frequency: 5,
  elementSize: 10,
  waveMode: "longitudinal",
  damping: 0.5,
  bandwidth: "medium",
}

const BASE_VELOCITY = 5900 // m/s
const BASE_ATTENUATION = 0.04 // dB/mm

export interface ScanWaveformResult {
  waveform: WaveformPoint[]
  signal: SignalConfig
  gateA?: GateConfig
  gateAMeasurement?: GateMeasurement
  effectiveVelocity: number
}

export function useScanWaveform(
  physicsReading: PhysicsReading | null,
  opts: { gain: number; range: number; frozen: boolean; dryCoupling: boolean; dryFlicker: boolean },
): ScanWaveformResult {
  // Noise ticker: forces waveform regeneration at ~12Hz for live noise hiss
  const [noiseTick, setNoiseTick] = useState(0)
  useEffect(() => {
    if (opts.frozen) return
    const id = setInterval(() => setNoiseTick((t) => (t + 1) % 10000), 80)
    return () => clearInterval(id)
  }, [opts.frozen])

  return useMemo(() => {
    const thickness = physicsReading?.effectiveMetalThicknessMm ?? 0
    const hasContact = thickness > 0.1

    // Fleeting weak echo — triggered by page when position is actively moving
    const dryFlicker = opts.dryFlicker && hasContact

    const material: MaterialConfig = {
      velocity: BASE_VELOCITY,
      thickness: opts.dryCoupling
        ? (dryFlicker ? thickness : 999)
        : (hasContact ? thickness : 999),
      attenuation: opts.dryCoupling ? 0.15 : BASE_ATTENUATION,
    }

    const signal: SignalConfig = {
      gain: opts.gain,
      range: opts.range,
      delay: 0,
      noiseFloor: opts.dryCoupling ? (dryFlicker ? 0.12 : 0.25) : 0.03,
      rectification: "full-wave",
      prf: 1000,
      pulserEnergy: "medium",
      ...(opts.dryCoupling && {
        couplingQuality: dryFlicker ? 0.15 : 0.02,
      }),
    }

    // Generate raw waveform (noise seed randomized each call)
    const rawWaveform = generateAScan(TRANSDUCER, material, signal)

    // Suppress initial pulse (dual element: zero before 1.5x dead zone)
    const deadZone = calculateDeadZone(TRANSDUCER, BASE_VELOCITY)
    const suppressBefore = deadZone.deadZoneUs * 1.5
    const cleanWaveform: WaveformPoint[] = rawWaveform.map((p) =>
      p.time < suppressBefore ? { time: p.time, amplitude: 0 } : p,
    )

    // Apply full-wave rectification
    const waveform = applyRectification(cleanWaveform, "full-wave")

    // Gate A auto-positioned around expected backwall echo (only when contact)
    let gateA: GateConfig | undefined
    let gateAMeasurement: GateMeasurement | undefined

    const showGate = opts.dryCoupling ? dryFlicker : hasContact
    if (showGate) {
      const expectedTofUs = (thickness * 2000) / BASE_VELOCITY
      gateA = {
        enabled: true,
        start: Math.max(0, expectedTofUs - 0.5),
        width: 1.0,
        threshold: 20,
        mode: "peak" as const,
      }
      gateAMeasurement = measureGate(waveform, gateA, material, BASE_VELOCITY)
    }

    return { waveform, signal, gateA, gateAMeasurement, effectiveVelocity: BASE_VELOCITY }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [physicsReading, opts.gain, opts.range, opts.dryCoupling, opts.dryFlicker, noiseTick])
}
