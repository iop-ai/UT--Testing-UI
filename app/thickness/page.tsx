/**
 * Thickness Gauge Page — Primary UT thickness measurement simulator.
 *
 * Full-featured ultrasonic thickness gauge with:
 *   - Real-time A-scan waveform display (Canvas 2D via AScanDisplay)
 *   - Instrument-centered layout: InstrumentPanel (40%) + WorkspacePanel (60%)
 *   - Physical button panel with 2ndF modifier support
 *   - Multi-step calibration workflow (zero offset, velocity, probe delay)
 *   - 3 measurement modes: Pulse-Echo, Auto Echo-Echo, Manual Echo-Echo
 *   - 7 transducer presets (dual & single element) with auto-rectification
 *   - 8 material presets with 70+ material velocity database
 *   - 4-column expandable info panels (Material, Probe, Beam Info)
 *   - Educational dialogs for Near Field (Fresnel zone) and Wavelength concepts
 *   - K-Value beam spread customization (-3dB to -20dB edge definitions)
 *   - Auto-gate tracking with EMA smoothing and echo-loss hold
 *
 * Unit system: All internal values stored in mm and m/s. Display converts via
 * toDisplay() for imperial (inches). Default unit is imperial ("in").
 *
 * State architecture: Pure React hooks (useState/useMemo/useCallback/useEffect).
 * Stale closure prevention via useRef pattern for keyboard and calibration handlers.
 * No external state management (Redux/Zustand).
 *
 * @see lib/thickness-types.ts for shared types, constants, helpers
 * @see lib/softkey-maps.ts for softkey label and button action routing
 * @see lib/ut-signal.ts for the physics engine (waveform generation, gate measurement)
 * @see lib/ut-calibration.ts for calibration algorithms (two-point zero, velocity)
 * @see components/ascan-display.tsx for the Canvas 2D oscilloscope renderer
 */
"use client"

// ---------------------------------------------------------------------------
// Imports — React, UI components, physics engine, calibration, beam math
// ---------------------------------------------------------------------------

import { useState, useCallback, useMemo, useEffect, useRef } from "react"
import { Info, Radio, Layers, Radar } from "lucide-react"
import { AScanDisplay } from "@/components/ascan-display"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  type WaveformPoint,
  generateAScan,        // Core physics: generates A-scan waveform points
  applyRectification,   // RF / half-wave / full-wave signal processing
  measureGate,          // Gate measurement: peak time, amplitude, threshold crossing
  getVelocity,          // Effective velocity considering wave mode + temperature
  calculateThickness,   // TOF-to-thickness: t = (TOF * V) / 2
  calculateDeadZone,    // Initial pulse ringdown duration (transducer + velocity)
} from "@/lib/ut-signal"
import {
  calculateNearField,   // N = D^2 * f / (4V) — Fresnel zone length
  calculateBeamSpread,  // sin(theta) = K * lambda / D
  calculateWavelength,  // lambda = V / f
} from "@/lib/ut-materials"
import {
  calculateZeroOffsetTwoPoint,   // Two-point probe delay from thin + thick measurements
  calculateZeroOffsetSinglePoint, // Single-point zero offset from known thickness
  calculateVelocitySinglePoint,   // Velocity from known thickness + measured TOF
  suggestGatePosition,            // Gate placement for expected echo at given thickness
  isEchoCaptured,                 // Echo stability check (amplitude variance over N readings)
} from "@/lib/ut-calibration"

// New component imports
import { InstrumentPanel } from "@/components/instrument-panel"
import { InstrumentScreen } from "@/components/instrument-screen"
import { ButtonPanel } from "@/components/button-panel"
import { ScreenOverlay } from "@/components/screen-overlay"
import { WorkspacePanel } from "@/components/workspace-panel"

// Shared types and constants (extracted from this file)
import {
  type MeasMode,
  type ActiveFunction,
  type SetupSub,
  type Param,
  type CalState,
  type CalBlock,
  MEAS_MODE_LABELS,
  MATERIAL_PRESETS,
  TRANSDUCER_PRESETS,
  CAL_BLOCKS,
  K_VALUES,
  K_VALUE_LABELS,
  clamp,
  fmt,
  initialCalState,
} from "@/lib/thickness-types"

// Softkey and button action routing
import { getSoftkeyLabels, getButtonAction } from "@/lib/softkey-maps"

// ---------------------------------------------------------------------------
// Auto-gate tracking constants
//
// In P-E and Auto-EE modes, gates automatically follow echo peaks using
// exponential moving average (EMA) smoothing. When an echo is temporarily
// lost (e.g., probe lift-off), gates hold their last position for up to
// MAX_LOST_CYCLES before releasing. This prevents measurement flicker
// during brief coupling interruptions.
// ---------------------------------------------------------------------------

const MIN_PEAK = 0.05          // 5% FSH minimum to consider a peak
const MARGIN_FACTOR = 0.5      // half pulse-width margin each side of gate
const MIN_GATE_WIDTH = 1.0     // us minimum gate width
const GATE_THRESHOLD = 10      // % FSH default gate threshold
const TRACKING_ALPHA = 0.3     // EMA smoothing factor (0=no update, 1=instant snap)
const MAX_LOST_CYCLES = 10     // hold last gate position this many cycles when echo lost

// ---------------------------------------------------------------------------
// Echo peak detection
//
// Scans the rectified waveform for local maxima above MIN_PEAK threshold,
// starting after the dead zone. Closely-spaced peaks within 3 RF cycles
// are merged (keeps the strongest). Returns peaks sorted by arrival time.
//
// Used by auto-gate tracking to locate the first and second backwall echoes.
// ---------------------------------------------------------------------------

interface EchoPeak {
  time: number       // us — peak location
  amplitude: number  // 0-1 rectified amplitude
  pulseWidth: number // us — estimated width at half-amplitude
}

function findEchoPeaks(
  waveform: WaveformPoint[],
  deadZoneUs: number,
  minPeak: number,
  frequency: number,
): EchoPeak[] {
  const period = 1 / frequency // μs per cycle
  const mergeWindow = 3 * period
  const peaks: EchoPeak[] = []

  // Scan for local maxima above minPeak after the dead zone
  for (let i = 1; i < waveform.length - 1; i++) {
    const p = waveform[i]!
    if (p.time < deadZoneUs) continue
    const amp = Math.abs(p.amplitude)
    if (amp < minPeak) continue

    const prev = Math.abs(waveform[i - 1]!.amplitude)
    const next = Math.abs(waveform[i + 1]!.amplitude)
    if (amp >= prev && amp >= next) {
      // Estimate pulse width from half-amplitude crossings
      const halfAmp = amp * 0.5
      let leftTime = p.time
      let rightTime = p.time
      for (let j = i - 1; j >= 0; j--) {
        if (Math.abs(waveform[j]!.amplitude) < halfAmp) { leftTime = waveform[j]!.time; break }
      }
      for (let j = i + 1; j < waveform.length; j++) {
        if (Math.abs(waveform[j]!.amplitude) < halfAmp) { rightTime = waveform[j]!.time; break }
      }
      const pulseWidth = Math.max(rightTime - leftTime, period)

      // Merge closely-spaced peaks — keep the strongest
      const existing = peaks.find((pk) => Math.abs(pk.time - p.time) < mergeWindow)
      if (existing) {
        if (amp > existing.amplitude) {
          existing.time = p.time
          existing.amplitude = amp
          existing.pulseWidth = pulseWidth
        }
      } else {
        peaks.push({ time: p.time, amplitude: amp, pulseWidth })
      }
    }
  }

  peaks.sort((a, b) => a.time - b.time)
  return peaks
}

// ---------------------------------------------------------------------------
// Auto-gate computation
//
// Given detected echo peaks and the current measurement mode, computes
// gate positions with EMA smoothing against previous positions.
//
// P-E mode:      Gate A tracks first echo only
// Auto-EE mode:  Gate A tracks first echo, Gate B tracks second echo
// Manual-EE:     No auto computation (returns null for both gates)
//
// When peaks are lost, gates hold their last known position for up to
// MAX_LOST_CYCLES (via holdOrNull), then release to null.
// ---------------------------------------------------------------------------

function computeAutoGates(
  peaks: EchoPeak[],
  mode: MeasMode,
  lastA: { start: number; width: number } | null,
  lastB: { start: number; width: number } | null,
  lostCounter: number,
): { gateA: { start: number; width: number } | null; gateB: { start: number; width: number } | null } {
  function gateFromPeak(pk: EchoPeak): { start: number; width: number } {
    const margin = pk.pulseWidth * MARGIN_FACTOR
    const width = Math.max(pk.pulseWidth + 2 * margin, MIN_GATE_WIDTH)
    const start = Math.max(0, pk.time - margin - pk.pulseWidth / 2)
    return { start, width }
  }

  function smooth(
    newPos: { start: number; width: number },
    prev: { start: number; width: number } | null,
  ): { start: number; width: number } {
    if (!prev) return newPos
    return {
      start: prev.start + TRACKING_ALPHA * (newPos.start - prev.start),
      width: prev.width + TRACKING_ALPHA * (newPos.width - prev.width),
    }
  }

  function holdOrNull(prev: { start: number; width: number } | null): { start: number; width: number } | null {
    return lostCounter < MAX_LOST_CYCLES ? prev : null
  }

  if (mode === "pe") {
    if (peaks.length >= 1) {
      return { gateA: smooth(gateFromPeak(peaks[0]!), lastA), gateB: null }
    }
    return { gateA: holdOrNull(lastA), gateB: null }
  }

  if (mode === "auto-ee") {
    if (peaks.length >= 2) {
      return {
        gateA: smooth(gateFromPeak(peaks[0]!), lastA),
        gateB: smooth(gateFromPeak(peaks[1]!), lastB),
      }
    }
    if (peaks.length === 1) {
      return {
        gateA: smooth(gateFromPeak(peaks[0]!), lastA),
        gateB: holdOrNull(lastB),
      }
    }
    return { gateA: holdOrNull(lastA), gateB: holdOrNull(lastB) }
  }

  // manual-ee — no auto computation
  return { gateA: null, gateB: null }
}

// ===========================================================================
// COMPONENT — ThicknessPage
// ===========================================================================

export default function ThicknessPage() {
  // =========================================================================
  // STATE
  // =========================================================================

  // Defer waveform generation until after hydration to avoid SSR mismatch
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  const [frozen, setFrozen] = useState(false)
  const [poweredOn, setPoweredOn] = useState(true)
  const [updateKey, setUpdateKey] = useState(0)
  const [measMode, setMeasMode] = useState<MeasMode>("pe")

  // Transducer config
  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 5,
    elementSize: 10,
    waveMode: "longitudinal",
    damping: 0.5,
    bandwidth: "medium",
  })
  const [probePresetIdx, setProbePresetIdx] = useState(0)

  // Material config
  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,
    thickness: 25,
    attenuation: 0.03,
  })
  const [materialPresetIdx, setMaterialPresetIdx] = useState(0)

  // Signal/instrument config
  const [signal, setSignal] = useState<SignalConfig>({
    gain: 40,
    range: 100,
    delay: 0,
    noiseFloor: 0.02,
    rectification: "full-wave",
    prf: 1000,
    pulserEnergy: "medium",
    pulserMode: "spike",
    pulserVoltage: 200,
    pulserImpedance: 50,
    receiverMode: "pe",
    filter: "broadband",
    filterLow: 1,
    filterHigh: 10,
  })

  // Gate configs
  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true, start: 2, width: 80, threshold: 20, mode: "peak",
  })
  const [gateB, setGateB] = useState<GateConfig>({
    enabled: false, start: 30, width: 40, threshold: 20, mode: "peak",
  })

  const [units, setUnits] = useState<"mm" | "in">("in")
  const [zeroOffset, setZeroOffset] = useState(0)

  // NEW: Unified active function state (replaces activeMenu + calActive)
  const [activeFunction, setActiveFunction] = useState<ActiveFunction>(null)
  const [secondFActive, setSecondFActive] = useState(false)
  const [setupSub, setSetupSub] = useState<SetupSub>(null)
  const [paramIdx, setParamIdx] = useState(0)

  // Derived: calibration is active when activeFunction starts with "CAL_"
  const calActive = activeFunction?.startsWith("CAL_") ?? false

  // Calibration state
  const [calState, setCalState] = useState<CalState>(initialCalState())
  const [calStepHighlight, setCalStepHighlight] = useState<number | null>(null)
  const preCalRef = useRef<{ thickness: number; gateA: GateConfig; gain: number; noiseFloor: number } | null>(null)

  // Collapsible info panels
  const [probeExpanded, setProbeExpanded] = useState(false)
  const [materialExpanded, setMaterialExpanded] = useState(false)
  const [beamExpanded, setBeamExpanded] = useState(false)
  const [isCoated, setIsCoated] = useState(false)
  const [beamSpreadKValue, setBeamSpreadKValue] = useState<number>(1.22)

  // Info dialog states
  const [wavelengthDialogOpen, setWavelengthDialogOpen] = useState(false)
  const [nearFieldDialogOpen, setNearFieldDialogOpen] = useState(false)

  // Auto-gate tracking refs
  const lastGateARef = useRef<{ start: number; width: number } | null>(null)
  const lastGateBRef = useRef<{ start: number; width: number } | null>(null)
  const echoLostCounterRef = useRef(0)

  // STALE CLOSURE PREVENTION
  const stateRef = useRef({ signal, transducer, material, activeFunction, setupSub, paramIdx, frozen, poweredOn, units, measMode, zeroOffset, materialPresetIdx, probePresetIdx, gateA, gateB, calState, calStepHighlight, secondFActive })
  stateRef.current = { signal, transducer, material, activeFunction, setupSub, paramIdx, frozen, poweredOn, units, measMode, zeroOffset, materialPresetIdx, probePresetIdx, gateA, gateB, calState, calStepHighlight, secondFActive }

  // =========================================================================
  // DERIVED VALUES — useMemo chain for signal generation pipeline
  // =========================================================================

  const effectiveVelocity = useMemo(() => getVelocity(transducer, material), [transducer, material])
  const isDualElement = TRANSDUCER_PRESETS[probePresetIdx]?.isDual ?? false

  // Stage 1: Raw A-scan generation
  const rawWaveform = useMemo(
    () => mounted ? generateAScan(transducer, material, signal, []) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transducer, material, signal, updateKey, mounted],
  )

  // Stage 2: Suppress initial pulse for dual element probes
  const cleanWaveform = useMemo(() => {
    if (!isDualElement) return rawWaveform
    const dz = calculateDeadZone(transducer, effectiveVelocity)
    const blankEnd = dz.deadZoneUs * 1.5
    return rawWaveform.map(p => p.time < blankEnd ? { ...p, amplitude: 0 } : p)
  }, [rawWaveform, isDualElement, transducer, effectiveVelocity])

  // Stage 3: Apply rectification
  const waveform = useMemo(
    () => applyRectification(cleanWaveform, signal.rectification),
    [cleanWaveform, signal.rectification],
  )

  // Stage 4: Gate measurements
  const gateAMeas = useMemo(
    () => measureGate(waveform, gateA, material, effectiveVelocity),
    [waveform, gateA, material, effectiveVelocity],
  )

  const gateBMeas = useMemo(
    () => measureGate(waveform, gateB, material, effectiveVelocity),
    [waveform, gateB, material, effectiveVelocity],
  )

  // Stage 5: Thickness calculation
  const thkMeas = useMemo(() => {
    if (measMode === "pe" && gateAMeas.triggered) {
      const measured = calculateThickness(gateAMeas.peakTime, effectiveVelocity) - zeroOffset
      const ampPct = gateAMeas.peakAmplitude
      const stability: "STABLE" | "UNSTABLE" | "LOS" = ampPct > 30 ? "STABLE" : ampPct > 15 ? "UNSTABLE" : "LOS"
      return { thickness: Math.max(0, measured), amplitude: ampPct, stable: true, stability }
    }
    const afterPulse = waveform.filter((p) => p.time > 1)
    let maxAmp = 0, maxTime = 0
    for (const p of afterPulse) {
      const a = Math.abs(p.amplitude)
      if (a > maxAmp) { maxAmp = a; maxTime = p.time }
    }
    const measured = calculateThickness(maxTime, effectiveVelocity) - zeroOffset
    const ampPct = maxAmp * 100
    const hasEcho = maxAmp > 0.02
    const stability: "STABLE" | "UNSTABLE" | "LOS" = !hasEcho ? "LOS" : ampPct > 30 ? "STABLE" : "UNSTABLE"
    return { thickness: Math.max(0, measured), amplitude: ampPct, stable: hasEcho, stability }
  }, [measMode, waveform, gateAMeas, effectiveVelocity, zeroOffset])

  // Echo-echo thickness
  const eeThk = useMemo(() => {
    if ((measMode !== "auto-ee" && measMode !== "manual-ee") || !gateAMeas.triggered || !gateBMeas.triggered)
      return { value: 0, valid: false }
    const dt = Math.abs(gateBMeas.peakTime - gateAMeas.peakTime)
    return { value: Math.max(0, (dt * effectiveVelocity) / 2 / 1000), valid: true }
  }, [measMode, gateAMeas, gateBMeas, effectiveVelocity])

  // Current amplitude
  const currentAmpPct = useMemo(() => {
    if (gateAMeas.triggered && gateAMeas.peakAmplitude > 0) return gateAMeas.peakAmplitude
    let maxAmp = 0
    for (const p of waveform) {
      if (p.time < 1) continue
      const a = Math.abs(p.amplitude)
      if (a > maxAmp) maxAmp = a
    }
    return maxAmp * 100
  }, [gateAMeas, waveform])

  // Unit conversion helpers
  const displayThk = (measMode === "auto-ee" || measMode === "manual-ee") && eeThk.valid ? eeThk.value : thkMeas.thickness
  const toDisplay = useCallback((v: number) => (units === "in" ? v / 25.4 : v), [units])
  const unitLabel = units === "in" ? "in" : "mm"
  const decimals = units === "in" ? 4 : 2
  const rangeDec = units === "in" ? 2 : 0
  const velDisplay = units === "in" ? material.velocity / 25400 : material.velocity
  const velUnit = units === "in" ? "in/\u00B5s" : "m/s"
  const velDec = units === "in" ? 4 : 0

  // Beam characteristics
  const beamInfo = useMemo(() => {
    const wavelength = calculateWavelength(transducer.frequency, material.velocity)
    const beamSpreadRadians = Math.asin(beamSpreadKValue * wavelength / transducer.elementSize)
    const beamSpreadDegrees = (beamSpreadRadians * 180) / Math.PI
    return {
      nearField: calculateNearField(transducer.elementSize, transducer.frequency, material.velocity),
      beamSpread: beamSpreadDegrees,
      wavelength: wavelength,
    }
  }, [transducer.elementSize, transducer.frequency, material.velocity, beamSpreadKValue])

  // =========================================================================
  // CALIBRATION HELPERS
  // =========================================================================

  const calBlock = CAL_BLOCKS[calState.blockIdx] ?? CAL_BLOCKS[0]!

  function resolveStep(idx: number, block: CalBlock): number {
    return idx < 0 ? block.steps.length - 1 : Math.min(idx, block.steps.length - 1)
  }

  function stepThkMm(idx: number, block: CalBlock): number {
    return block.steps[resolveStep(idx, block)]!.thicknessMm
  }

  function getCalEditableThk(): number {
    const cs = calState
    if (activeFunction === "CAL_DO_ZERO") return cs.captureTarget === "thin" ? cs.zeroThinThk : cs.zeroThickThk
    if (activeFunction === "CAL_VEL") return cs.velThk
    if (activeFunction === "CAL_ZERO") return cs.calZeroThk
    return 0
  }

  function setCalEditableThk(thkMm: number) {
    const cs = calState
    const v = Math.max(0.01, thkMm)
    if (activeFunction === "CAL_DO_ZERO") {
      if (cs.captureTarget === "thin") setCalState((s) => ({ ...s, zeroThinThk: v }))
      else setCalState((s) => ({ ...s, zeroThickThk: v }))
    } else if (activeFunction === "CAL_VEL") {
      setCalState((s) => ({ ...s, velThk: v }))
    } else if (activeFunction === "CAL_ZERO") {
      setCalState((s) => ({ ...s, calZeroThk: v }))
    }
  }

  function getActiveStepIdx(): number | null {
    if (!calActive) return null
    const block = CAL_BLOCKS[calState.blockIdx] ?? CAL_BLOCKS[0]!
    if (activeFunction === "CAL_DO_ZERO") {
      return calState.captureTarget === "thin"
        ? resolveStep(calState.zeroThinStep, block)
        : resolveStep(calState.zeroThickStep, block)
    }
    if (activeFunction === "CAL_VEL") return resolveStep(calState.velStep, block)
    if (activeFunction === "CAL_ZERO") return resolveStep(calState.calZeroStep, block)
    return calStepHighlight
  }

  function enterCalibration() {
    const s = stateRef.current
    preCalRef.current = {
      thickness: s.material.thickness,
      gateA: { ...s.gateA },
      gain: s.signal.gain,
      noiseFloor: s.signal.noiseFloor,
    }
    setSignal((sig) => ({ ...sig, noiseFloor: 0.005 }))
    const dz = calculateDeadZone(transducer, effectiveVelocity)
    const peaks = findEchoPeaks(waveform, dz.deadZoneUs, 0.02, transducer.frequency)
    if (peaks.length > 0) {
      const firstPeakAmp = peaks[0]!.amplitude
      if (firstPeakAmp > 0.01) {
        const targetAmp = 0.80
        const dbChange = 20 * Math.log10(targetAmp / firstPeakAmp)
        const newGain = clamp(s.signal.gain + dbChange, 0, 110)
        setSignal((sig) => ({ ...sig, gain: newGain, noiseFloor: 0.005 }))
      }
    }
    setActiveFunction("CAL_SELECT_BLOCK")
    setCalState({ ...initialCalState(), mode: "select-block" })
    setCalStepHighlight(null)
    setSetupSub(null)
    setParamIdx(0)
  }

  function exitCalibration() {
    const saved = preCalRef.current
    if (saved) {
      setMaterial((m) => ({ ...m, thickness: saved.thickness }))
      setGateA(saved.gateA)
      setSignal((sig) => ({ ...sig, gain: saved.gain, noiseFloor: saved.noiseFloor }))
    }
    setActiveFunction(null)
    setCalState(initialCalState())
    setCalStepHighlight(null)
    preCalRef.current = null
  }

  function applyCalibration() {
    const cs = calState
    if (cs.computedVelocity != null) {
      setMaterial((m) => ({ ...m, velocity: cs.computedVelocity! }))
    }
    if (cs.computedProbeDelay != null) {
      setSignal((sig) => ({ ...sig, delay: cs.computedProbeDelay! }))
    }
    if (cs.computedZeroOffset != null) {
      setZeroOffset(cs.computedZeroOffset)
    }
    const saved = preCalRef.current
    if (saved) {
      setMaterial((m) => ({ ...m, thickness: saved.thickness }))
      setGateA(saved.gateA)
      setSignal((sig) => ({
        ...sig,
        gain: saved.gain,
        noiseFloor: saved.noiseFloor,
        ...(cs.computedProbeDelay != null ? { delay: cs.computedProbeDelay } : {}),
      }))
    }
    setActiveFunction(null)
    setCalState(initialCalState())
    setCalStepHighlight(null)
    preCalRef.current = null
  }

  function calCapture() {
    const cs = calState
    const peakTime = gateAMeas.peakTime

    if (cs.mode === "do-zero") {
      if (cs.captureTarget === "thin") {
        setCalState((s) => ({ ...s, zeroThinTOF: peakTime, captureTarget: "thick" }))
      } else {
        const t1 = cs.zeroThinThk
        const t2 = cs.zeroThickThk
        const tof1 = cs.zeroThinTOF!
        const tof2 = peakTime
        const result = calculateZeroOffsetTwoPoint(t1, tof1, t2, tof2)
        setCalState((s) => ({
          ...s,
          zeroThickTOF: tof2,
          computedProbeDelay: result.probeDelay,
          computedVelocity: result.velocity,
        }))
      }
    } else if (cs.mode === "cal-vel") {
      const knownThk = cs.velThk
      const probeDelay = cs.computedProbeDelay ?? 0
      const result = calculateVelocitySinglePoint(knownThk, peakTime, probeDelay)
      setCalState((s) => ({ ...s, velTOF: peakTime, computedVelocity: result.velocity }))
    } else if (cs.mode === "cal-zero") {
      const knownThk = cs.calZeroThk
      const velocity = cs.computedVelocity ?? material.velocity
      const result = calculateZeroOffsetSinglePoint(knownThk, peakTime, velocity)
      setCalState((s) => ({ ...s, calZeroTOF: peakTime, computedZeroOffset: result.probeDelay }))
    }
  }

  /** Handle calibration softkey press — uses 4-softkey indices (0-3) */
  function handleCalSoftkey(idx: number) {
    const cs = calState

    if (activeFunction === "CAL_SELECT_BLOCK") {
      if (idx >= 0 && idx <= 2) {
        const block = CAL_BLOCKS[idx] ?? CAL_BLOCKS[0]!
        setCalState((s) => ({
          ...s,
          blockIdx: idx,
          mode: "do-zero",
          captureTarget: "thin",
          zeroThinStep: 0,
          zeroThinThk: block.steps[0]!.thicknessMm,
          zeroThinTOF: null,
          zeroThickStep: block.steps.length - 1,
          zeroThickThk: block.steps[block.steps.length - 1]!.thicknessMm,
          zeroThickTOF: null,
          recentAmplitudes: [],
        }))
        setActiveFunction("CAL_DO_ZERO")
      }
      else if (idx === 3) exitCalibration()
    }

    else if (activeFunction === "CAL_DO_ZERO") {
      if (idx === 0) calCapture()
      else if (idx === 1) {
        // ACCEPT — advance to CAL VEL
        if (cs.computedProbeDelay != null) {
          const block = CAL_BLOCKS[cs.blockIdx] ?? CAL_BLOCKS[0]!
          const lastStep = block.steps[block.steps.length - 1]!
          setCalState((s) => ({
            ...s,
            mode: "cal-vel",
            velStep: block.steps.length - 1,
            velTOF: null,
            velThk: lastStep.thicknessMm,
            captureTarget: "vel",
            recentAmplitudes: [],
          }))
          setActiveFunction("CAL_VEL")
        }
      }
      else if (idx === 2) setActiveFunction("CAL_SELECT_BLOCK") // BACK
      else if (idx === 3) exitCalibration()
    }

    else if (activeFunction === "CAL_VEL") {
      if (idx === 0) calCapture()
      else if (idx === 1) {
        // ACCEPT — advance to CAL ZERO
        if (cs.computedVelocity != null) {
          const block = CAL_BLOCKS[cs.blockIdx] ?? CAL_BLOCKS[0]!
          setCalState((s) => ({
            ...s,
            mode: "cal-zero",
            calZeroStep: 0,
            calZeroTOF: null,
            calZeroThk: block.steps[0]!.thicknessMm,
            captureTarget: "zero",
            recentAmplitudes: [],
          }))
          setActiveFunction("CAL_ZERO")
        }
      }
      else if (idx === 2) setActiveFunction("CAL_DO_ZERO") // BACK
      else if (idx === 3) exitCalibration()
    }

    else if (activeFunction === "CAL_ZERO") {
      if (idx === 0) calCapture()
      else if (idx === 1) {
        // ACCEPT — done
        if (cs.computedZeroOffset != null) {
          setCalState((s) => ({ ...s, mode: "done" }))
          setActiveFunction("CAL_DONE")
        }
      }
      else if (idx === 2) setActiveFunction("CAL_VEL") // BACK
      else if (idx === 3) exitCalibration()
    }

    else if (activeFunction === "CAL_DONE") {
      if (idx === 0) applyCalibration()
      else if (idx === 1) {
        setCalState({ ...initialCalState(), mode: "select-block" })
        setActiveFunction("CAL_SELECT_BLOCK")
      }
      else if (idx === 3) exitCalibration()
    }
  }

  // Calibration function refs for stale closure prevention
  const enterCalibrationRef = useRef(enterCalibration)
  enterCalibrationRef.current = enterCalibration
  const exitCalibrationRef = useRef(exitCalibration)
  exitCalibrationRef.current = exitCalibration
  const handleCalSoftkeyRef = useRef(handleCalSoftkey)
  handleCalSoftkeyRef.current = handleCalSoftkey
  const getCalEditableThkRef = useRef(getCalEditableThk)
  getCalEditableThkRef.current = getCalEditableThk
  const setCalEditableThkRef = useRef(setCalEditableThk)
  setCalEditableThkRef.current = setCalEditableThk

  function getCalInstruction(): string {
    if (activeFunction === "CAL_SELECT_BLOCK") return "Select a calibration block, then press a softkey to begin."

    if (activeFunction === "CAL_DO_ZERO") {
      if (calState.captureTarget === "thin") {
        return calState.zeroThinTOF == null
          ? "Couple probe on THIN step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE when stable."
          : "Thin captured. Press THICK to switch, or recapture."
      }
      return calState.zeroThickTOF == null
        ? "Couple probe on THICK step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE when stable."
        : "Both captured. Press ACCEPT to compute probe delay."
    }

    if (activeFunction === "CAL_VEL") {
      return calState.velTOF == null
        ? "Couple probe on step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE to calibrate velocity."
        : "Velocity refined. Press ACCEPT to continue."
    }

    if (activeFunction === "CAL_ZERO") {
      return calState.calZeroTOF == null
        ? "Couple probe on step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE for zero offset."
        : "Zero offset computed. Press ACCEPT to finish."
    }

    if (activeFunction === "CAL_DONE") return "Calibration complete. Press APPLY to save, REDO to repeat, or EXIT to discard."

    return ""
  }

  const echoStability = useMemo(() => {
    if (!calActive) return { captured: false, stable: false, averageAmplitude: 0 }
    return isEchoCaptured(calState.recentAmplitudes, 20, 5, 10)
  }, [calActive, calState.recentAmplitudes])

  // =========================================================================
  // EFFECTS
  // =========================================================================

  // PRF-based update timer
  useEffect(() => {
    if (frozen) return
    const interval = setInterval(() => setUpdateKey((k) => k + 1), (1000 / signal.prf) * 50)
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  // Echo stability tracking for calibration
  useEffect(() => {
    if (!calActive || activeFunction === "CAL_SELECT_BLOCK" || activeFunction === "CAL_DONE") return
    const amp = gateAMeas.peakAmplitude
    setCalState((s) => ({
      ...s,
      recentAmplitudes: [...s.recentAmplitudes.slice(-9), amp],
    }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calActive, activeFunction, gateAMeas.peakAmplitude])

  // Gate auto-position for calibration
  useEffect(() => {
    if (!calActive || activeFunction === "CAL_SELECT_BLOCK" || activeFunction === "CAL_DONE") return

    let thkMm: number
    if (activeFunction === "CAL_DO_ZERO") {
      thkMm = calState.captureTarget === "thin" ? calState.zeroThinThk : calState.zeroThickThk
    } else if (activeFunction === "CAL_VEL") {
      thkMm = calState.velThk
    } else if (activeFunction === "CAL_ZERO") {
      thkMm = calState.calZeroThk
    } else {
      thkMm = 10
    }

    const probeDelay = calState.computedProbeDelay ?? 0
    const velocity = calState.computedVelocity ?? material.velocity
    const gate = suggestGatePosition(thkMm, velocity, probeDelay)
    setGateA({ enabled: true, start: gate.start, width: gate.width, threshold: GATE_THRESHOLD, mode: "first-crossing" })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calActive, activeFunction, calState.captureTarget, calState.blockIdx,
      calState.zeroThinThk, calState.zeroThickThk, calState.velThk, calState.calZeroThk,
      calState.zeroThinStep, calState.zeroThickStep, calState.velStep, calState.calZeroStep])

  // Sync material.thickness to cal step
  useEffect(() => {
    if (!calActive || activeFunction === "CAL_SELECT_BLOCK" || activeFunction === "CAL_DONE") return

    let thkMm: number
    if (activeFunction === "CAL_DO_ZERO") {
      thkMm = calState.captureTarget === "thin" ? calState.zeroThinThk : calState.zeroThickThk
    } else if (activeFunction === "CAL_VEL") {
      thkMm = calState.velThk
    } else if (activeFunction === "CAL_ZERO") {
      thkMm = calState.calZeroThk
    } else {
      return
    }

    setMaterial((m) => m.thickness === thkMm ? m : { ...m, thickness: thkMm })
    setSignal((sig) => {
      const minRange = thkMm * 2.5
      return sig.range < minRange ? { ...sig, range: Math.ceil(minRange / 10) * 10 } : sig
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calActive, activeFunction, calState.captureTarget,
      calState.zeroThinThk, calState.zeroThickThk, calState.velThk, calState.calZeroThk])

  // Auto-gate tracking effect
  useEffect(() => {
    if (frozen || measMode === "manual-ee" || calActive) return

    const dz = calculateDeadZone(transducer, effectiveVelocity)
    const peaks = findEchoPeaks(waveform, dz.deadZoneUs, MIN_PEAK, transducer.frequency)
    const result = computeAutoGates(
      peaks,
      measMode,
      lastGateARef.current,
      lastGateBRef.current,
      echoLostCounterRef.current,
    )

    if (result.gateA) {
      lastGateARef.current = result.gateA
      echoLostCounterRef.current = 0
      setGateA({ enabled: true, start: result.gateA.start, width: result.gateA.width, threshold: GATE_THRESHOLD, mode: "peak" })
    } else {
      echoLostCounterRef.current++
    }

    if (measMode === "auto-ee") {
      if (result.gateB) {
        lastGateBRef.current = result.gateB
        setGateB({ enabled: true, start: result.gateB.start, width: result.gateB.width, threshold: GATE_THRESHOLD, mode: "peak" })
      } else {
        if (lastGateBRef.current && echoLostCounterRef.current < MAX_LOST_CYCLES) {
          setGateB((g) => g.enabled ? g : { ...g, enabled: true })
        }
      }
    } else {
      setGateB((g) => g.enabled === false ? g : { ...g, enabled: false })
    }
  }, [waveform, measMode, frozen, transducer, effectiveVelocity, calActive])

  // Mode-switch reset effect
  useEffect(() => {
    lastGateARef.current = null
    lastGateBRef.current = null
    echoLostCounterRef.current = 0

    if (measMode === "manual-ee") {
      setGateA({ enabled: true, start: 2, width: 10, threshold: GATE_THRESHOLD, mode: "peak" })
      setGateB({ enabled: true, start: 15, width: 10, threshold: GATE_THRESHOLD, mode: "peak" })
    } else if (measMode === "pe") {
      setGateB((g) => ({ ...g, enabled: false }))
    }
  }, [measMode])

  // =========================================================================
  // PROBE CYCLING
  // =========================================================================

  const cycleProbe = useCallback((dir: number) => {
    const newIdx = clamp(probePresetIdx + dir, 0, TRANSDUCER_PRESETS.length - 1)
    if (newIdx === probePresetIdx) return
    setProbePresetIdx(newIdx)
    const p = TRANSDUCER_PRESETS[newIdx]!
    setTransducer((t) => ({ ...t, ...p.config }))
  }, [probePresetIdx])

  // =========================================================================
  // PARAMETER ADJUSTMENT — Arrow Left/Right handler
  // =========================================================================

  const doAdjust = useCallback((dir: number, fine: boolean) => {
    const s = stateRef.current
    const step = fine ? 0.1 : 1

    if (s.activeFunction === "GAIN") {
      setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + dir * (fine ? 0.5 : 1), 0, 110) }))
      return
    }

    if (s.activeFunction === "RANGE") {
      const inInch = s.units === "in"
      const rangeStep = inInch ? (fine ? 2.54 : 25.4) : (fine ? 1 : 10)
      setSignal((sig) => ({ ...sig, range: clamp(sig.range + dir * rangeStep, 1, 2000) }))
      return
    }

    if (s.activeFunction === "PULSER") {
      const idx = s.paramIdx
      if (idx === 0) setSignal((sig) => ({ ...sig, pulserMode: sig.pulserMode === "spike" ? "square-wave" : "spike" }))
      else if (idx === 1) setSignal((sig) => ({ ...sig, pulserVoltage: clamp((sig.pulserVoltage ?? 200) + dir * 100, 100, 400) }))
      else if (idx === 2) {
        const energies: SignalConfig["pulserEnergy"][] = ["low", "medium", "high"]
        setSignal((sig) => {
          const i = energies.indexOf(sig.pulserEnergy)
          return { ...sig, pulserEnergy: energies[clamp(i + dir, 0, 2)]! }
        })
      }
      else if (idx === 3) setTransducer((t) => ({ ...t, damping: clamp(t.damping + dir * 0.05, 0, 1) }))
      else if (idx === 4) setSignal((sig) => ({ ...sig, prf: clamp(sig.prf + dir * (fine ? 10 : 100), 50, 5000) }))
      else if (idx === 5) setSignal((sig) => ({ ...sig, pulserImpedance: sig.pulserImpedance === 50 ? 75 : 50 }))
      return
    }

    if (s.activeFunction === "RCVR") {
      const idx = s.paramIdx
      if (idx === 0) {
        const rects: SignalConfig["rectification"][] = ["rf", "half-wave", "full-wave"]
        setSignal((sig) => {
          const i = rects.indexOf(sig.rectification)
          return { ...sig, rectification: rects[clamp(i + dir, 0, 2)]! }
        })
      }
      else if (idx === 1) {
        const filters = ["off", "broadband", "1-5mhz", "2-10mhz", "5-15mhz"]
        setSignal((sig) => {
          const i = filters.indexOf(sig.filter ?? "broadband")
          return { ...sig, filter: filters[clamp(i + dir, 0, filters.length - 1)] }
        })
      }
      else if (idx === 2) setSignal((sig) => ({ ...sig, filterLow: clamp((sig.filterLow ?? 1) + dir * (fine ? 0.1 : 0.5), 0.1, 20) }))
      else if (idx === 3) setSignal((sig) => ({ ...sig, filterHigh: clamp((sig.filterHigh ?? 10) + dir * (fine ? 0.1 : 0.5), 0.5, 25) }))
      else if (idx === 4) setSignal((sig) => ({ ...sig, reject: clamp((sig.reject ?? 0) + dir * step, 0, 80) }))
      else if (idx === 5) setSignal((sig) => ({ ...sig, noiseFloor: clamp(sig.noiseFloor + dir * 0.005, 0, 0.1) }))
      return
    }

    if (s.activeFunction === "BEAM") {
      const idx = s.paramIdx
      if (idx === 0) setTransducer((t) => ({ ...t, frequency: clamp(t.frequency + dir * (fine ? 0.1 : 0.5), 0.5, 25) }))
      else if (idx === 1) setTransducer((t) => ({ ...t, elementSize: clamp(t.elementSize + dir * (fine ? 0.5 : 1), 1, 50) }))
      else if (idx === 2) {
        const bws: TransducerConfig["bandwidth"][] = ["narrow", "medium", "wide"]
        setTransducer((t) => {
          const i = bws.indexOf(t.bandwidth)
          return { ...t, bandwidth: bws[clamp(i + dir, 0, 2)]! }
        })
      }
      else if (idx === 3) setTransducer((t) => ({ ...t, waveMode: t.waveMode === "longitudinal" ? "shear" : "longitudinal" }))
      return
    }

    // Manual E-E gate parameter adjustment
    if (s.activeFunction === "MEAS" && s.measMode === "manual-ee") {
      const idx = s.paramIdx
      const gStep = fine ? 0.1 : 1
      if (idx === 0) setGateA((g) => ({ ...g, start: clamp(g.start + dir * gStep, 0, 500) }))
      else if (idx === 1) setGateA((g) => ({ ...g, width: clamp(g.width + dir * gStep, MIN_GATE_WIDTH, 200) }))
      else if (idx === 2) setGateA((g) => ({ ...g, threshold: clamp(g.threshold + dir * (fine ? 1 : 5), 1, 95) }))
      else if (idx === 3) setGateB((g) => ({ ...g, start: clamp(g.start + dir * gStep, 0, 500) }))
      else if (idx === 4) setGateB((g) => ({ ...g, width: clamp(g.width + dir * gStep, MIN_GATE_WIDTH, 200) }))
      else if (idx === 5) setGateB((g) => ({ ...g, threshold: clamp(g.threshold + dir * (fine ? 1 : 5), 1, 95) }))
      return
    }

    if (s.activeFunction === "SETUP") {
      if (s.setupSub === "material") {
        const idx = s.paramIdx
        if (idx === 0) {
          const newIdx = clamp(s.materialPresetIdx + dir, 0, MATERIAL_PRESETS.length - 1)
          setMaterialPresetIdx(newIdx)
          const p = MATERIAL_PRESETS[newIdx]!
          setMaterial((m) => ({ ...m, velocity: p.velocity, attenuation: p.attenuation }))
        }
        else if (idx === 1) setMaterial((m) => ({ ...m, velocity: clamp(m.velocity + dir * (fine ? 1 : 10), 500, 15000) }))
        else if (idx === 2) {
          const tStep = s.units === "in" ? (fine ? 0.001 * 25.4 : 0.01 * 25.4) : (fine ? 0.01 : 0.1)
          setMaterial((m) => ({ ...m, thickness: clamp(m.thickness + dir * tStep, 0.1, 999) }))
        }
        else if (idx === 3) setMaterial((m) => ({ ...m, attenuation: clamp(m.attenuation + dir * 0.005, 0, 5) }))
        else if (idx === 4) setMaterial((m) => ({ ...m, temperature: clamp((m.temperature ?? 20) + dir * (fine ? 1 : 5), -40, 400) }))
      }
      else if (s.setupSub === "calibration") {
        const idx = s.paramIdx
        if (idx === 0 && dir === 1) { enterCalibrationRef.current(); return }
        if (idx === 1) {
          const zStep = s.units === "in" ? (fine ? 0.001 * 25.4 : 0.01 * 25.4) : (fine ? 0.01 : 0.1)
          setZeroOffset((z) => clamp(z + dir * zStep, -10, 10))
        }
        else if (idx === 2) setMaterial((m) => ({ ...m, velocity: clamp(m.velocity + dir * (fine ? 1 : 10), 500, 15000) }))
        else if (idx === 3) {
          const rStep = s.units === "in" ? (fine ? 2.54 : 25.4) : (fine ? 1 : 10)
          setSignal((sig) => ({ ...sig, range: clamp(sig.range + dir * rStep, 1, 2000) }))
        }
        else if (idx === 4) setSignal((sig) => ({ ...sig, delay: clamp(sig.delay + dir * (fine ? 0.01 : 0.1), 0, 50) }))
      }
      else if (s.setupSub === "units") {
        if (s.paramIdx === 0) setUnits((u) => (u === "mm" ? "in" : "mm"))
      }
      else if (s.setupSub === "display") {
        const idx = s.paramIdx
        if (idx === 0) setFrozen((f) => !f)
        else if (idx === 1) {
          const modes: SignalConfig["displayMode"][] = ["normal", "peak-memory", "peak-envelope", "fill"]
          setSignal((sig) => {
            const i = modes.indexOf(sig.displayMode ?? "normal")
            return { ...sig, displayMode: modes[clamp(i + dir, 0, modes.length - 1)] }
          })
        }
      }
    }
  }, [])

  // =========================================================================
  // KEYBOARD HANDLER
  // =========================================================================

  // =========================================================================
  // SOFTKEY / MENU HANDLER
  // =========================================================================

  function handleMeasSelect(idx: number) {
    const modes: MeasMode[] = ["pe", "auto-ee", "manual-ee"]
    if (idx < modes.length) {
      setMeasMode(modes[idx]!)
      setParamIdx(0)
      // P-E and Auto E-E close the menu; Manual E-E keeps it open for gate params
      if (modes[idx] !== "manual-ee") setActiveFunction(null)
    }
  }

  function handleSoftkey(idx: number) {
    // In calibration mode, delegate to calibration handler
    if (calActive) {
      handleCalSoftkey(idx)
      return
    }

    // If no function active, 4 softkeys don't do anything special
    if (!activeFunction) return

    if (activeFunction === "MEAS") {
      handleMeasSelect(idx)
      return
    }

    if (activeFunction === "SETUP") {
      if (idx === 2 && setupSub) { setSetupSub(null); setParamIdx(0); return }
      if (idx === 3) { setActiveFunction(null); setParamIdx(0); return }
      if (!setupSub) {
        const subs: SetupSub[] = ["material", "calibration", null, null] as any
        if (idx === 0) { setSetupSub("material"); setParamIdx(0) }
        else if (idx === 1) { setSetupSub("calibration"); setParamIdx(0) }
      }
      return
    }

    // Most menus: softkey 3 (index 3) = EXIT
    if (idx === 3) {
      setActiveFunction(null)
      setParamIdx(0)
      return
    }
  }

  // =========================================================================
  // BUTTON PRESS HANDLER — routes physical button presses via getButtonAction
  // =========================================================================

  const handleButtonPress = useCallback((buttonId: string) => {
    const s = stateRef.current

    // Handle softkey presses (from InstrumentScreen onSoftkeyPress or keyboard 1-4)
    if (buttonId.startsWith("softkey-")) {
      const idx = parseInt(buttonId.split("-")[1]!)
      // Use ref-based handler to avoid stale closures
      if (s.activeFunction?.startsWith("CAL_")) {
        handleCalSoftkeyRef.current(idx)
      } else {
        // Direct softkey handling inline to read latest state
        if (!s.activeFunction) return

        if (s.activeFunction === "MEAS") {
          const modes: MeasMode[] = ["pe", "auto-ee", "manual-ee"]
          if (idx < modes.length) {
            setMeasMode(modes[idx]!)
            setParamIdx(0)
            if (modes[idx] !== "manual-ee") setActiveFunction(null)
          }
          return
        }

        if (s.activeFunction === "SETUP") {
          if (idx === 2 && s.setupSub) { setSetupSub(null); setParamIdx(0); return }
          if (idx === 3) { setActiveFunction(null); setParamIdx(0); return }
          if (!s.setupSub) {
            if (idx === 0) { setSetupSub("material"); setParamIdx(0) }
            else if (idx === 1) { setSetupSub("calibration"); setParamIdx(0) }
          }
          return
        }

        if (s.activeFunction === "XDCR_RECALL") {
          // softkey 0 = DEFAULT, softkey 1 = CUSTOM
          if (idx === 0) {
            // Reset to default probe preset
            setProbePresetIdx(0)
            const p = TRANSDUCER_PRESETS[0]!
            setTransducer((t) => ({ ...t, ...p.config }))
            setActiveFunction(null)
            setParamIdx(0)
          } else if (idx === 3) {
            setActiveFunction(null)
            setParamIdx(0)
          }
          return
        }

        // Generic: softkey 3 (index 3) = EXIT for most menus
        if (idx === 3) {
          setActiveFunction(null)
          setParamIdx(0)
          return
        }
      }
      return
    }

    if (!s.poweredOn && buttonId !== "on-off") {
      return
    }

    // -----------------------------------------------------------------------
    // Handle "range" button — primary: cycle range up, 2ndF: enter DELAY mode
    // (intercepted before getButtonAction, which maps primary range to RANGE)
    // -----------------------------------------------------------------------
    if (buttonId === "range" && !s.secondFActive) {
      const inInch = s.units === "in"
      const rangeStep = inInch ? 25.4 : 10
      setSignal(sig => ({ ...sig, range: clamp(sig.range + rangeStep, 1, 2000) }))
      return
    }

    // -----------------------------------------------------------------------
    // Route remaining buttons through getButtonAction for standard mapping
    // -----------------------------------------------------------------------
    const action = getButtonAction(buttonId, s.secondFActive)

    // Clear 2ndF after any non-2ndF button press
    if (buttonId !== "second-f" && s.secondFActive) {
      setSecondFActive(false)
    }

    switch (action.type) {
      case "SET_ACTIVE_FUNCTION":
        // Special handling for calibration entry
        if (action.fn === "CAL_SELECT_BLOCK") {
          // "cal-zero" primary: enter full calibration workflow
          enterCalibrationRef.current()
        } else if (action.fn === "CAL_DO_ZERO") {
          // "cal-zero" with 2ndF: enter DO ZERO directly
          // If not already in calibration, start calibration first then go to DO ZERO
          if (!s.activeFunction?.startsWith("CAL_")) {
            enterCalibrationRef.current()
          }
          const block = CAL_BLOCKS[s.calState.blockIdx] ?? CAL_BLOCKS[0]!
          setCalState((cs) => ({
            ...cs,
            mode: "do-zero",
            captureTarget: "thin",
            zeroThinStep: 0,
            zeroThinThk: block.steps[0]!.thicknessMm,
            zeroThinTOF: null,
            zeroThickStep: block.steps.length - 1,
            zeroThickThk: block.steps[block.steps.length - 1]!.thicknessMm,
            zeroThickTOF: null,
            recentAmplitudes: [],
          }))
          setActiveFunction("CAL_DO_ZERO")
        } else {
          setActiveFunction(action.fn)
          setParamIdx(0)
        }
        break
      case "MEAS_RETURN":
        // MEAS button: return to measurement screen from ANY state
        // Exit calibration cleanly, clear ALL state: function, freeze, setupSub, paramIdx, secondF
        if (s.activeFunction?.startsWith("CAL_")) {
          exitCalibrationRef.current()
        } else {
          setActiveFunction(null)
        }
        setFrozen(false)
        setSetupSub(null)
        setParamIdx(0)
        setSecondFActive(false)
        break
      case "TOGGLE_FREEZE":
        setFrozen(f => !f)
        break
      case "TOGGLE_2NDF":
        setSecondFActive(sv => !sv)
        break
      case "TOGGLE_ZOOM":
        // Zoom toggle — currently no zoom state, handled as no-op
        break
      case "GAIN_ADJUST":
        setSignal(sig => ({ ...sig, gain: clamp(sig.gain + action.delta, 0, 110) }))
        break
      case "ARROW": {
        // When GAIN mode is active, arrow-up/down adjust gain by +/-1 dB
        if (s.activeFunction === "GAIN" && (action.direction === "up" || action.direction === "down")) {
          const delta = action.direction === "up" ? 1 : -1
          setSignal(sig => ({ ...sig, gain: clamp(sig.gain + delta, 0, 110) }))
          break
        }
        // Route arrow presses through the parameter adjustment system
        if (action.direction === "up") {
          setParamIdx((i) => Math.max(0, i - 1))
        } else if (action.direction === "down") {
          setParamIdx((i) => i + 1)
        } else {
          const dir = action.direction === "right" ? 1 : -1
          doAdjust(dir, false)
        }
        break
      }
      case "ENTER":
        // Enter in calibration mode: trigger capture (same as softkey 0 = CAPTURE)
        if (s.activeFunction?.startsWith("CAL_")) {
          handleCalSoftkeyRef.current(0)
        }
        // Enter in menu/setup: could confirm selections (future expansion)
        break
      case "SOFTKEY":
        // Already handled above
        break
      case "POWER_TOGGLE":
        setPoweredOn((on) => {
          const next = !on
          if (!next) {
            setActiveFunction(null)
            setSetupSub(null)
            setParamIdx(0)
            setSecondFActive(false)
            setFrozen(false)
          }
          return next
        })
        break
      case "NONE":
        break
    }
  }, [doAdjust])

  // =========================================================================
  // KEYBOARD HANDLER
  // =========================================================================

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const s = stateRef.current

      // Calibration mode intercepts all keys
      if (s.activeFunction?.startsWith("CAL_")) {
        e.preventDefault()
        if (e.key === "Escape") { exitCalibrationRef.current(); return }
        if (e.key === "f" || e.key === "F") { setFrozen((f) => !f); return }
        if (e.key === "g") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain - 1, 0, 110) })); return }
        if (e.key === "G") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + 1, 0, 110) })); return }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          const dir = e.key === "ArrowRight" ? 1 : -1
          const step = e.shiftKey ? 0.01 : 0.1
          const cur = getCalEditableThkRef.current()
          if (cur > 0) setCalEditableThkRef.current(cur + dir * step)
          return
        }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          const block = CAL_BLOCKS[s.calState.blockIdx] ?? CAL_BLOCKS[0]!
          const dir = e.key === "ArrowDown" ? 1 : -1
          const maxIdx = block.steps.length - 1
          if (s.activeFunction === "CAL_DO_ZERO") {
            if (s.calState.captureTarget === "thin") {
              setCalState((st) => {
                const newIdx = clamp(resolveStep(st.zeroThinStep, block) + dir, 0, maxIdx)
                return { ...st, zeroThinStep: newIdx, zeroThinThk: block.steps[newIdx]!.thicknessMm, zeroThinTOF: null }
              })
            } else {
              setCalState((st) => {
                const newIdx = clamp(resolveStep(st.zeroThickStep, block) + dir, 0, maxIdx)
                return { ...st, zeroThickStep: newIdx, zeroThickThk: block.steps[newIdx]!.thicknessMm, zeroThickTOF: null }
              })
            }
          } else if (s.activeFunction === "CAL_VEL") {
            setCalState((st) => {
              const newIdx = clamp(resolveStep(st.velStep, block) + dir, 0, maxIdx)
              return { ...st, velStep: newIdx, velThk: block.steps[newIdx]!.thicknessMm, velTOF: null, recentAmplitudes: [] }
            })
          } else if (s.activeFunction === "CAL_ZERO") {
            setCalState((st) => {
              const newIdx = clamp(resolveStep(st.calZeroStep, block) + dir, 0, maxIdx)
              return { ...st, calZeroStep: newIdx, calZeroThk: block.steps[newIdx]!.thicknessMm, calZeroTOF: null, recentAmplitudes: [] }
            })
          } else {
            setCalStepHighlight((h) => h == null ? 0 : clamp(h + dir, 0, maxIdx))
          }
          return
        }
        // 1-4 softkeys in cal mode
        if (e.key >= "1" && e.key <= "4") {
          handleCalSoftkeyRef.current(parseInt(e.key) - 1)
          return
        }
        return
      }

      if (e.key === "Escape") {
        e.preventDefault()
        if (s.setupSub) { setSetupSub(null); setParamIdx(0) }
        else if (s.activeFunction) { setActiveFunction(null); setParamIdx(0) }
        return
      }
      if (e.key === "f" || e.key === "F") { setFrozen((f) => !f); return }

      // Quick gain: G/g key adjusts gain (1 dB steps)
      if (e.key === "g") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain - 1, 0, 110) })); return }
      if (e.key === "G") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + 1, 0, 110) })); return }

      // MEAS shortcut: m key returns to measurement screen from any state
      if (e.key === "m" || e.key === "M") {
        e.preventDefault()
        handleButtonPress("meas")
        return
      }

      // In GAIN mode, Up/Down also adjust gain (±1 dB, or ±0.5 dB with Shift)
      if (s.activeFunction === "GAIN" && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault()
        doAdjust(e.key === "ArrowUp" ? 1 : -1, e.shiftKey)
        return
      }
      if (e.key === "ArrowUp") { e.preventDefault(); setParamIdx((i) => Math.max(0, i - 1)); return }
      if (e.key === "ArrowDown") { e.preventDefault(); setParamIdx((i) => i + 1); return }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault()
        doAdjust(e.key === "ArrowRight" ? 1 : -1, e.shiftKey)
        return
      }
      // 1-4 softkey press
      if (e.key >= "1" && e.key <= "4") {
        e.preventDefault()
        handleButtonPress(`softkey-${parseInt(e.key) - 1}`)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [doAdjust, handleButtonPress])

  // =========================================================================
  // PARAMETER DISPLAY — generates the parameter list for the active function
  // =========================================================================

  function getParams(): Param[] {
    if (activeFunction === "GAIN") {
      return [{ label: "Gain", value: fmt(signal.gain, 1), unit: "dB" }]
    }
    if (activeFunction === "RANGE") {
      return [{ label: "Range", value: fmt(toDisplay(signal.range), rangeDec), unit: unitLabel }]
    }
    if (activeFunction === "PULSER") {
      return [
        { label: "Pulser Mode", value: (signal.pulserMode ?? "spike").toUpperCase() },
        { label: "Voltage", value: fmt(signal.pulserVoltage ?? 200, 0), unit: "V" },
        { label: "Energy", value: signal.pulserEnergy.toUpperCase() },
        { label: "Damping", value: fmt(transducer.damping * 100, 0), unit: "%" },
        { label: "PRF", value: fmt(signal.prf, 0), unit: "Hz" },
        { label: "Impedance", value: fmt(signal.pulserImpedance ?? 50, 0), unit: "\u03A9" },
      ]
    }
    if (activeFunction === "RCVR") {
      return [
        { label: "Rectification", value: signal.rectification === "rf" ? "RF" : signal.rectification === "half-wave" ? "HALF+" : "FULL" },
        { label: "Filter", value: (signal.filter ?? "broadband").toUpperCase() },
        { label: "Filter Low", value: fmt(signal.filterLow ?? 1, 1), unit: "MHz" },
        { label: "Filter High", value: fmt(signal.filterHigh ?? 10, 1), unit: "MHz" },
        { label: "Reject", value: fmt(signal.reject ?? 0, 0), unit: "%" },
        { label: "Noise Floor", value: fmt(signal.noiseFloor * 100, 1), unit: "%" },
      ]
    }
    if (activeFunction === "BEAM") {
      return [
        { label: "Frequency", value: fmt(transducer.frequency, 2), unit: "MHz" },
        { label: "Element Size", value: fmt(toDisplay(transducer.elementSize), units === "in" ? 3 : 1), unit: unitLabel },
        { label: "Bandwidth", value: transducer.bandwidth.toUpperCase() },
        { label: "Wave Mode", value: transducer.waveMode === "longitudinal" ? "LONG" : "SHEAR" },
        { label: "Near Field", value: fmt(toDisplay(beamInfo.nearField), units === "in" ? 3 : 1), unit: unitLabel },
        { label: "Beam Spread", value: fmt(beamInfo.beamSpread, 1), unit: "\u00B0" },
        { label: "Wavelength", value: fmt(toDisplay(beamInfo.wavelength), units === "in" ? 4 : 2), unit: unitLabel },
      ]
    }
    if (activeFunction === "MEAS" && measMode === "manual-ee") {
      return [
        { label: "Gate A Start", value: fmt(gateA.start, 1), unit: "\u00B5s" },
        { label: "Gate A Width", value: fmt(gateA.width, 1), unit: "\u00B5s" },
        { label: "Gate A Thresh", value: fmt(gateA.threshold, 0), unit: "%" },
        { label: "Gate B Start", value: fmt(gateB.start, 1), unit: "\u00B5s" },
        { label: "Gate B Width", value: fmt(gateB.width, 1), unit: "\u00B5s" },
        { label: "Gate B Thresh", value: fmt(gateB.threshold, 0), unit: "%" },
      ]
    }
    if (activeFunction === "SETUP") {
      if (setupSub === "material") {
        return [
          { label: "Material", value: MATERIAL_PRESETS[materialPresetIdx]?.name ?? "Custom" },
          { label: "Velocity", value: fmt(velDisplay, velDec), unit: velUnit },
          { label: "Thickness", value: fmt(toDisplay(material.thickness), decimals), unit: unitLabel },
          { label: "Attenuation", value: fmt(units === "in" ? material.attenuation * 25.4 : material.attenuation, 3), unit: units === "in" ? "dB/in" : "dB/mm" },
          { label: "Temperature", value: fmt(material.temperature ?? 20, 0), unit: "\u00B0C" },
        ]
      }
      if (setupSub === "calibration") {
        return [
          { label: "Start Cal Wizard", value: "PRESS \u25B6" },
          { label: "Zero Offset", value: fmt(toDisplay(zeroOffset), decimals), unit: unitLabel },
          { label: "Velocity Cal", value: fmt(velDisplay, velDec), unit: velUnit },
          { label: "Range", value: fmt(toDisplay(signal.range), rangeDec), unit: unitLabel },
          { label: "Delay", value: fmt(signal.delay, 2), unit: "\u00B5s" },
        ]
      }
      if (setupSub === "units") {
        return [{ label: "Length Units", value: units === "mm" ? "Metric (mm)" : "Imperial (in)" }]
      }
      if (setupSub === "display") {
        return [
          { label: "Freeze", value: frozen ? "ON" : "OFF" },
          { label: "Display Mode", value: (signal.displayMode ?? "normal").toUpperCase() },
        ]
      }
    }
    return []
  }

  const params = getParams()
  const softkeyLabelsArr = getSoftkeyLabels(activeFunction, setupSub)

  // =========================================================================
  // RENDER
  // =========================================================================

  return (
    <div className="flex flex-col h-full bg-[var(--background)]">
      {/* 1. Full-width Status Bar */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-alt)] border-b border-[var(--inst-border)] text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[var(--inst-accent)] text-base tracking-wider">Ultrasonic Thickness Testing (UTT) Simulator</span>
        </div>
        <div className="flex items-center gap-2">
          {calActive && <span className="px-2 py-0.5 rounded bg-[var(--inst-stable-bg)] text-[var(--inst-accent)] font-bold animate-pulse">CAL</span>}
          {frozen && <span className="px-2 py-0.5 rounded bg-[var(--inst-error-bg)] text-[var(--inst-error)] font-bold animate-pulse">FRZ</span>}
        </div>
      </div>

      {/* 2. Full-width Info Panels Bar */}
      <InfoPanelsBar
        materialExpanded={materialExpanded}
        setMaterialExpanded={setMaterialExpanded}
        probeExpanded={probeExpanded}
        setProbeExpanded={setProbeExpanded}
        beamExpanded={beamExpanded}
        setBeamExpanded={setBeamExpanded}
        isCoated={isCoated}
        setIsCoated={setIsCoated}
        materialPresetIdx={materialPresetIdx}
        probePresetIdx={probePresetIdx}
        cycleProbe={cycleProbe}
        isDualElement={isDualElement}
        transducer={transducer}
        material={material}
        beamInfo={beamInfo}
        beamSpreadKValue={beamSpreadKValue}
        setBeamSpreadKValue={setBeamSpreadKValue}
        wavelengthDialogOpen={wavelengthDialogOpen}
        setWavelengthDialogOpen={setWavelengthDialogOpen}
        nearFieldDialogOpen={nearFieldDialogOpen}
        setNearFieldDialogOpen={setNearFieldDialogOpen}
        units={units}
        unitLabel={unitLabel}
        velDisplay={velDisplay}
        velUnit={velUnit}
        velDec={velDec}
        toDisplay={toDisplay}
        fmt={fmt}
      />

      {/* 3. Main Row: Instrument (40%) + Workspace (60%) */}
      <div className="flex flex-1 min-h-0">
        <InstrumentPanel>
          <InstrumentScreen
            poweredOn={poweredOn}
            secondFActive={secondFActive}
            frozen={frozen}
            calActive={calActive}
            measurement={{
              displayValue: thkMeas.stable ? fmt(toDisplay(displayThk), decimals) : "---",
              valid: thkMeas.stable,
              stability: thkMeas.stability,
              modeLabel: measMode !== "pe" ? MEAS_MODE_LABELS[measMode] : undefined,
            }}
            status={{
              gainDb: fmt(signal.gain, 1),
              range: fmt(toDisplay(signal.range), rangeDec),
              rangeUnit: unitLabel,
              modeLabel: MEAS_MODE_LABELS[measMode],
            }}
            softkeyLabels={softkeyLabelsArr}
            activeSoftkeyIndex={-1}
            onSoftkeyPress={(i) => handleButtonPress(`softkey-${i}`)}
            overlay={
              activeFunction ? (
                <ScreenOverlay
                  activeFunction={activeFunction}
                  setupSub={setupSub}
                  calState={calState}
                  calBlock={CAL_BLOCKS[calState.blockIdx] ?? CAL_BLOCKS[0]!}
                  calStepHighlight={getActiveStepIdx()}
                  calInstruction={getCalInstruction()}
                  onGainDown={() => setSignal(s => ({ ...s, gain: clamp(s.gain - 1, 0, 110) }))}
                  onGainUp={() => setSignal(s => ({ ...s, gain: clamp(s.gain + 1, 0, 110) }))}
                  onExitCal={exitCalibration}
                  gain={signal.gain}
                  range={signal.range}
                  velocity={effectiveVelocity}
                  prf={signal.prf ?? 1000}
                  modeLabel={MEAS_MODE_LABELS[measMode]}
                  params={params}
                  paramIdx={paramIdx}
                  onParamClose={() => { if (setupSub) { setSetupSub(null); setParamIdx(0) } else { setActiveFunction(null); setParamIdx(0) } }}
                  echoStable={thkMeas.stability === "STABLE"}
                  echoDetected={thkMeas.stable}
                  currentAmpPct={currentAmpPct}
                  units={units}
                  toDisplay={toDisplay}
                  fmt={fmt}
                  decimals={decimals}
                />
              ) : null
            }
            units={units}
          >
            {/* A-scan Display */}
            <AScanDisplay
              waveform={waveform}
              signal={signal}
              gateA={gateA.enabled ? gateA : undefined}
              gateB={(measMode === "auto-ee" || measMode === "manual-ee") && gateB.enabled ? gateB : undefined}
              gateAMeasurement={gateAMeas}
              gateBMeasurement={gateBMeas}
              frozen={frozen}
              peakHold={false}
              rectification={signal.rectification}
              effectiveVelocity={effectiveVelocity}
              units={units}
              rejectLevel={signal.reject}
              displayMode={signal.displayMode}
              gridStyle="lines"
              showInitialPulse={!isDualElement}
            />
          </InstrumentScreen>

          <ButtonPanel
            onButtonPress={handleButtonPress}
            secondFActive={secondFActive}
            frozen={frozen}
            gainActive={activeFunction === "GAIN"}
          />
        </InstrumentPanel>

        <WorkspacePanel />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Info Panels Bar — horizontal container for Material, Probe, and Beam Info panels
//
// Always rendered in horizontal (top) layout. Contains two educational dialogs:
//   - Wavelength dialog: lambda = V/f, flaw sizing regions, frequency trade-offs
//   - Near Field dialog: N = D^2*f/(4V), Fresnel zone effects, practical guidelines
//
// K-Value slider in Beam Info panel lets user customize beam spread edge definition.
// ---------------------------------------------------------------------------

interface InfoPanelsBarProps {
  materialExpanded: boolean
  setMaterialExpanded: (v: boolean) => void
  probeExpanded: boolean
  setProbeExpanded: (v: boolean) => void
  beamExpanded: boolean
  setBeamExpanded: (v: boolean) => void
  isCoated: boolean
  setIsCoated: (v: boolean) => void
  materialPresetIdx: number
  probePresetIdx: number
  cycleProbe: (dir: number) => void
  isDualElement: boolean
  transducer: TransducerConfig
  material: MaterialConfig
  beamInfo: { nearField: number; beamSpread: number; wavelength: number }
  beamSpreadKValue: number
  setBeamSpreadKValue: (v: number) => void
  wavelengthDialogOpen: boolean
  setWavelengthDialogOpen: (v: boolean) => void
  nearFieldDialogOpen: boolean
  setNearFieldDialogOpen: (v: boolean) => void
  units: "mm" | "in"
  unitLabel: string
  velDisplay: number
  velUnit: string
  velDec: number
  toDisplay: (v: number) => number
  fmt: (val: number, dec: number) => string
}

function InfoPanelsBar(props: InfoPanelsBarProps) {
  const {
    materialExpanded, setMaterialExpanded,
    probeExpanded, setProbeExpanded,
    beamExpanded, setBeamExpanded,
    isCoated, setIsCoated,
    materialPresetIdx, probePresetIdx, cycleProbe, isDualElement,
    transducer, material, beamInfo, beamSpreadKValue, setBeamSpreadKValue,
    wavelengthDialogOpen, setWavelengthDialogOpen,
    nearFieldDialogOpen, setNearFieldDialogOpen,
    units, unitLabel, velDisplay, velUnit, velDec, toDisplay, fmt,
  } = props

  return (
    <div className="info-panels-container info-panels-dock-top">
      <div className="info-panels-body">

      {/* Material Panel */}
      <div className="info-panel-column">
        <button
          onClick={() => setMaterialExpanded(!materialExpanded)}
          className="info-tab-header"
          data-expanded={materialExpanded}
        >
          <span className="flex items-center gap-1.5"><Layers className="w-3 h-3" />MATERIAL</span>
          <span className="chevron">{"\u25B6"}</span>
        </button>
        {materialExpanded && (
          <div className="info-panel-content text-[10px] space-y-1">
            <div className="info-panel-field">
              <span className="info-panel-field-label">Material:</span>
              <span className="info-panel-field-value">{MATERIAL_PRESETS[materialPresetIdx]?.name ?? "Custom"}</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Thickness:</span>
              <span className="info-panel-field-value">{fmt(toDisplay(material.thickness), units === "in" ? 3 : 2)} {unitLabel}</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Curvature:</span>
              <span className="info-panel-field-value">FLAT</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Coating:</span>
              <button
                onClick={(e) => { e.stopPropagation(); setIsCoated(!isCoated) }}
                className={`px-2 py-0.5 rounded text-[9px] font-bold transition-colors ${
                  isCoated
                    ? "bg-[var(--inst-accent-15)] text-[var(--inst-accent)]"
                    : "bg-[var(--inst-tag-bg)] text-[var(--inst-text-muted)]"
                }`}
              >
                {isCoated ? "COAT" : "NONE"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Probe Panel */}
      <div className="info-panel-column">
        <button
          onClick={() => setProbeExpanded(!probeExpanded)}
          className="info-tab-header"
          data-expanded={probeExpanded}
        >
          <span className="flex items-center gap-1.5"><Radio className="w-3 h-3" />PROBE</span>
          <span className="chevron">{"\u25B6"}</span>
        </button>
        {probeExpanded && (
          <div className="info-panel-content text-[10px] space-y-1">
            <div className="info-panel-field">
              <span className="info-panel-field-label">Probe:</span>
              <button
                onClick={(e) => { e.stopPropagation(); cycleProbe(-1) }}
                disabled={probePresetIdx === 0}
                className="px-1 text-[9px] font-bold rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] disabled:opacity-30 disabled:cursor-default"
              >{"\u25C0"}</button>
              <span className="info-panel-field-value flex-1 text-center truncate">{TRANSDUCER_PRESETS[probePresetIdx]?.name ?? "Custom"}</span>
              <button
                onClick={(e) => { e.stopPropagation(); cycleProbe(1) }}
                disabled={probePresetIdx === TRANSDUCER_PRESETS.length - 1}
                className="px-1 text-[9px] font-bold rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] disabled:opacity-30 disabled:cursor-default"
              >{"\u25B6"}</button>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Frequency:</span>
              <span className="info-panel-field-value">{fmt(transducer.frequency, 1)} MHz</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Type:</span>
              <span className={`px-1.5 py-0.5 rounded text-[9px] ${isDualElement ? "bg-[var(--inst-accent-15)] text-[var(--inst-accent)]" : "bg-[var(--inst-tag-bg)] text-[var(--inst-text-muted)]"} font-bold`}>
                {isDualElement ? "DUAL" : "SE"}
              </span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Wave Mode:</span>
              <span className="info-panel-field-value">{transducer.waveMode === "longitudinal" ? "Longitudinal" : "Shear"}</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Element Size:</span>
              <span className="info-panel-field-value">{fmt(toDisplay(transducer.elementSize), units === "in" ? 2 : 0)} {unitLabel}</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Bandwidth:</span>
              <span className="info-panel-field-value">{transducer.bandwidth.charAt(0).toUpperCase() + transducer.bandwidth.slice(1)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Beam Info Panel */}
      <div className="info-panel-column">
        <button
          onClick={() => setBeamExpanded(!beamExpanded)}
          className="info-tab-header"
          data-expanded={beamExpanded}
        >
          <span className="flex items-center gap-1.5"><Radar className="w-3 h-3" />BEAM INFO</span>
          <span className="chevron">{"\u25B6"}</span>
        </button>
        {beamExpanded && (
          <div className="info-panel-content text-[10px] space-y-1.5">
            <div className="info-panel-field">
              <span className="info-panel-field-label">Sound Velocity:</span>
              <span className="info-panel-field-value">{fmt(velDisplay, velDec)} {velUnit}</span>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">{"Wavelength (\u03BB):"}</span>
              <span className="info-panel-field-value">{fmt(toDisplay(beamInfo.wavelength), units === "in" ? 4 : 2)} {unitLabel}</span>
              <Dialog open={wavelengthDialogOpen} onOpenChange={setWavelengthDialogOpen}>
                <DialogTrigger asChild>
                  <button className="ml-auto text-[var(--inst-accent)] hover:text-[var(--inst-accent-bright)] transition-colors">
                    <Info className="w-3 h-3" />
                  </button>
                </DialogTrigger>
                <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Wavelength ({"\u03BB"}) and Its Effects</DialogTitle>
                    <DialogDescription>
                      How wavelength affects flaw detection, resolution, and beam characteristics
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 text-sm">
                    <div>
                      <h3 className="font-semibold mb-2">Formula</h3>
                      <p className="mb-2">Wavelength is calculated as:</p>
                      <div className="bg-muted p-3 rounded font-mono text-xs">
                        <div>{"\u03BB"} = V / f</div>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        where V is sound velocity in the material (m/s) and f is frequency (MHz)
                      </p>
                      <div className="mt-2 bg-blue-50 dark:bg-blue-950 p-3 rounded">
                        <p className="text-xs">
                          <strong>Current Calculation:</strong> V = {fmt(velDisplay, velDec)} {velUnit}, f = {fmt(transducer.frequency, 1)} MHz<br/>
                          <strong>Wavelength = {fmt(toDisplay(beamInfo.wavelength), units === "in" ? 4 : 2)} {unitLabel}</strong>
                        </p>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Effect on Flaw Sizing</h3>
                      <div className="bg-muted p-3 rounded text-xs space-y-2">
                        <p><strong>Rayleigh Scattering Region (d &lt; {"\u03BB"}/10):</strong> Flaws much smaller than wavelength scatter sound weakly in all directions. Echo amplitude proportional to d{"\u2076"}. Very small flaws (inclusions, porosity) may not be detected.</p>
                        <p><strong>Stochastic Region ({"\u03BB"}/10 &lt; d &lt; {"\u03BB"}):</strong> Intermediate-sized flaws produce echoes with complex phase relationships. Echo amplitude increases rapidly with flaw size but is difficult to predict. Grain scattering becomes significant.</p>
                        <p><strong>Geometric Region (d &gt; {"\u03BB"}):</strong> Large flaws act as geometric reflectors. Echo amplitude depends primarily on flaw area and orientation, not wavelength. Classical beam reflection and refraction apply.</p>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">What Can Be Detected</h3>
                      <ul className="text-xs space-y-1 list-disc list-inside">
                        <li><strong>{"\u03BB"}/2 Rule:</strong> Minimum detectable flaw size is approximately {"\u03BB"}/2 under ideal conditions</li>
                        <li><strong>Practical Detection:</strong> Reliably detect flaws larger than 1-2 wavelengths with good signal-to-noise ratio</li>
                        <li><strong>Resolution Limit:</strong> Cannot resolve two flaws closer than {"\u03BB"}/2 apart (spatial resolution limit)</li>
                        <li><strong>Current Setup:</strong> Can reliably detect flaws &gt; {fmt(toDisplay(beamInfo.wavelength * 2), units === "in" ? 3 : 1)} {unitLabel} in size</li>
                      </ul>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Trade-offs in Frequency Selection</h3>
                      <div className="space-y-2">
                        <div className="bg-green-50 dark:bg-green-950 p-3 rounded text-xs">
                          <p className="font-bold mb-1">High Frequency (Short Wavelength)</p>
                          <p><strong>Advantages:</strong> Better resolution, detects smaller flaws, shorter near field and dead zone</p>
                          <p><strong>Disadvantages:</strong> Limited penetration due to attenuation, more grain scattering noise</p>
                        </div>
                        <div className="bg-amber-50 dark:bg-amber-950 p-3 rounded text-xs">
                          <p className="font-bold mb-1">Low Frequency (Long Wavelength)</p>
                          <p><strong>Advantages:</strong> Maximum penetration, less grain noise, better for coarse-grained materials</p>
                          <p><strong>Disadvantages:</strong> Poor resolution, misses small flaws, longer near field and dead zone</p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Wavelength Effects on Beam Characteristics</h3>
                      <ul className="text-xs space-y-1 list-disc list-inside">
                        <li><strong>Near Field Length:</strong> N = D{"\u00B2"}f / 4V = D{"\u00B2"} / 4{"\u03BB"} (shorter wavelength = longer near field)</li>
                        <li><strong>Beam Spread:</strong> sin {"\u03B8"} = K{"\u03BB"} / D (longer wavelength = wider beam divergence)</li>
                        <li><strong>Dead Zone:</strong> Longer wavelength = longer pulse = longer dead zone</li>
                        <li><strong>Axial Resolution:</strong> Cannot distinguish reflectors closer than {"\u03BB"}/2 in depth</li>
                        <li><strong>Lateral Resolution:</strong> Beam width at a given depth depends on {"\u03BB"}</li>
                      </ul>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Practical Guidelines</h3>
                      <div className="bg-muted p-3 rounded text-xs space-y-2">
                        <p><strong>For Small Flaws:</strong> Use high frequency (short {"\u03BB"}) even if it means limited penetration depth</p>
                        <p><strong>For Thick/Attenuative Materials:</strong> Use low frequency (long {"\u03BB"}) to ensure adequate penetration</p>
                        <p><strong>For Coarse Grains:</strong> Use longer wavelength (lower frequency) to reduce grain scattering noise</p>
                        <p><strong>For Critical Detection:</strong> Choose frequency so target flaw size is at least 2{"\u03BB"} for reliable detection</p>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
            <div className="info-panel-field">
              <span className="info-panel-field-label">Near Field:</span>
              <span className="info-panel-field-value">{fmt(toDisplay(beamInfo.nearField), units === "in" ? 3 : 1)} {unitLabel}</span>
              <Dialog open={nearFieldDialogOpen} onOpenChange={setNearFieldDialogOpen}>
                <DialogTrigger asChild>
                  <button className="ml-auto text-[var(--inst-accent)] hover:text-[var(--inst-accent-bright)] transition-colors">
                    <Info className="w-3 h-3" />
                  </button>
                </DialogTrigger>
                <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Near Field (Fresnel Zone)</DialogTitle>
                    <DialogDescription>
                      Understanding the near field zone and its effects on ultrasonic testing
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 text-sm">
                    <div>
                      <h3 className="font-semibold mb-2">Formula</h3>
                      <p className="mb-2">The near field length (N) is calculated as:</p>
                      <div className="bg-muted p-3 rounded font-mono text-xs space-y-1">
                        <div>N = D{"\u00B2"} / (4{"\u03BB"})</div>
                        <div>N = D{"\u00B2"}f / (4V)</div>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        where D is element diameter, {"\u03BB"} is wavelength, f is frequency, and V is sound velocity.
                      </p>
                      <div className="mt-2 bg-blue-50 dark:bg-blue-950 p-3 rounded">
                        <p className="text-xs">
                          <strong>Current Calculation:</strong> D = {fmt(toDisplay(transducer.elementSize), units === "in" ? 2 : 0)} {unitLabel},
                          f = {fmt(transducer.frequency, 1)} MHz, V = {fmt(velDisplay, velDec)} {velUnit}<br/>
                          <strong>Near Field = {fmt(toDisplay(beamInfo.nearField), units === "in" ? 3 : 1)} {unitLabel}</strong>
                        </p>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Spurious Tone Bursts</h3>
                      <div className="bg-muted p-3 rounded text-xs space-y-2">
                        <p><strong>Amplitude Variations:</strong> In the near field, the sound pressure exhibits erratic variations with multiple pressure maxima and minima. These spurious signals result from constructive and destructive interference of wavelets emanating from different points on the transducer face.</p>
                        <p><strong>Unpredictable Echoes:</strong> Echo amplitudes from reflectors in the near field can vary dramatically ({"\u00B1"}6 dB or more) with small changes in position or probe angle, making quantitative measurements unreliable.</p>
                        <p><strong>Multiple Maxima:</strong> The pressure field oscillates between peaks and nulls along the beam axis until reaching the last maximum at distance N, after which the beam diverges smoothly into the far field.</p>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Effects on Testing</h3>
                      <ul className="text-xs space-y-1 list-disc list-inside">
                        <li><strong>Unreliable Amplitude:</strong> Flaw echoes in near field may be missed or over-called due to amplitude variations</li>
                        <li><strong>Dead Zone:</strong> Combined with initial pulse ringdown, creates a blind zone where near-surface defects cannot be detected</li>
                        <li><strong>Distance Measurement:</strong> Time-of-flight measurements are still accurate in near field, only amplitude is affected</li>
                        <li><strong>Dual Element Advantage:</strong> Dual element probes minimize near field issues with separate TX/RX crystals</li>
                        <li><strong>Focus Effects:</strong> Focused transducers modify the near field, creating a concentrated focal zone</li>
                      </ul>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Far Field (Fraunhofer Zone)</h3>
                      <p className="text-xs mb-2">Beyond the near field distance N, the beam enters the far field where:</p>
                      <ul className="text-xs space-y-1 list-disc list-inside">
                        <li>Sound pressure decreases smoothly and predictably with distance</li>
                        <li>Beam diverges at a constant angle (beam spread)</li>
                        <li>Echo amplitudes are stable and repeatable</li>
                        <li>Distance-amplitude correction (DAC) is more accurate</li>
                      </ul>
                    </div>

                    <div>
                      <h3 className="font-semibold mb-2">Practical Guidelines</h3>
                      <div className="bg-muted p-3 rounded text-xs space-y-2">
                        <p><strong>Minimize Near Field:</strong> Use smaller elements or higher frequencies to reduce N when testing thin materials</p>
                        <p><strong>Work in Far Field:</strong> For flaw detection, position the test zone beyond N where beam behavior is predictable</p>
                        <p><strong>Account for Water Path:</strong> In immersion testing, near field extends through the water path</p>
                        <p><strong>Use Dual Element:</strong> For thin materials where near field cannot be avoided, dual element probes provide reliable near-surface inspection</p>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
            <div className="border-t border-[var(--inst-border-subtle)] pt-1.5 mt-1.5">
              <div className="flex items-center gap-1 flex-nowrap">
                <span className="info-panel-field-label shrink-0">Beam Spread (Half-Angle):</span>
                <span className="info-panel-field-value shrink-0">{fmt(beamInfo.beamSpread, 1)}{"\u00B0"}</span>
                <span className="info-panel-field-label shrink-0 ml-1">K-Value:</span>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={K_VALUES.indexOf(beamSpreadKValue)}
                  onChange={(e) => setBeamSpreadKValue(K_VALUES[parseInt(e.target.value)]!)}
                  className="h-0.5 accent-[var(--inst-accent)] cursor-pointer"
                  style={{ width: "40px", minWidth: "40px" }}
                />
                <span className="text-[8px] font-bold text-[var(--inst-accent)] shrink-0">{K_VALUE_LABELS[K_VALUES.indexOf(beamSpreadKValue)]}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      </div>{/* end info-panels-body */}
    </div>
  )
}
