/**
 * Thickness Gauge Page — Primary UT thickness measurement simulator.
 *
 * Full-featured ultrasonic thickness gauge with:
 *   - Real-time A-scan waveform display (Canvas 2D via AScanDisplay)
 *   - 7-key softkey menu system (GAIN, RANGE, PULSER, RCVR, BEAM, MEAS, SETUP)
 *   - Multi-step calibration workflow (zero offset, velocity, probe delay)
 *   - 3 measurement modes: Pulse-Echo, Auto Echo-Echo, Manual Echo-Echo
 *   - 7 transducer presets (dual & single element) with auto-rectification
 *   - 8 material presets with 70+ material velocity database
 *   - 4-column expandable info panels (Material, Probe, Beam Info, Dock controls)
 *   - Educational dialogs for Near Field (Fresnel zone) and Wavelength concepts
 *   - K-Value beam spread customization (-3dB to -20dB edge definitions)
 *   - Auto-gate tracking with EMA smoothing and echo-loss hold
 *   - Keyboard-driven parameter adjustment (Arrow keys + Shift for fine)
 *
 * Unit system: All internal values stored in mm and m/s. Display converts via
 * toDisplay() for imperial (inches). Default unit is imperial ("in").
 *
 * State architecture: Pure React hooks (useState/useMemo/useCallback/useEffect).
 * Stale closure prevention via useRef pattern for keyboard and calibration handlers.
 * No external state management (Redux/Zustand).
 *
 * @see THICKNESS-PAGE-UI-REFERENCE.md for line-by-line UI element documentation
 * @see lib/ut-signal.ts for the physics engine (waveform generation, gate measurement)
 * @see lib/ut-calibration.ts for calibration algorithms (two-point zero, velocity)
 * @see components/ascan-display.tsx for the Canvas 2D oscilloscope renderer
 */
"use client"

// ---------------------------------------------------------------------------
// Imports — React, UI components, physics engine, calibration, beam math
// ---------------------------------------------------------------------------

import { useState, useCallback, useMemo, useEffect, useRef } from "react"
import { Info, Radio, Layers, Radar, PanelLeft, PanelBottom, PanelTop } from "lucide-react"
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

// ---------------------------------------------------------------------------
// Thickness Gauge measurement modes
//
// pe:        Pulse-Echo — measures first backwall echo (Gate A only)
// auto-ee:   Auto Echo-Echo — auto-tracks two consecutive echoes (Gates A+B),
//            eliminates probe delay from measurement
// manual-ee: Manual Echo-Echo — user positions both gates manually
// ---------------------------------------------------------------------------

type MeasMode = "pe" | "auto-ee" | "manual-ee"

const MEAS_MODE_LABELS: Record<MeasMode, string> = {
  pe: "P-E",
  "auto-ee": "A-E-E",
  "manual-ee": "M-E-E",
}

// ---------------------------------------------------------------------------
// Material presets — velocity in m/s, attenuation in dB/mm
// These are commonly encountered materials in NDT thickness gauging.
// Velocity is the longitudinal wave speed used for TOF-to-thickness calculation.
// ---------------------------------------------------------------------------

const MATERIAL_PRESETS = [
  { key: "steel", name: "Carbon Steel", velocity: 5900, attenuation: 0.04 },
  { key: "stainless", name: "Stainless 304", velocity: 5800, attenuation: 0.06 },
  { key: "aluminum", name: "Aluminum", velocity: 6320, attenuation: 0.02 },
  { key: "copper", name: "Copper", velocity: 4700, attenuation: 0.08 },
  { key: "titanium", name: "Titanium", velocity: 6100, attenuation: 0.03 },
  { key: "cast-iron", name: "Cast Iron", velocity: 4600, attenuation: 0.15 },
  { key: "plastic", name: "HDPE", velocity: 2400, attenuation: 0.50 },
  { key: "glass", name: "Glass", velocity: 5640, attenuation: 0.01 },
]

// ---------------------------------------------------------------------------
// Transducer presets — frequency in MHz, elementSize in mm
//
// isDual=true:  Dual element probes (separate TX/RX crystals)
//   - No initial pulse visible on A-scan (cleanWaveform zeros dead zone)
//   - Default rectification: full-wave
//   - Ideal for thin-wall corrosion measurements
//
// isDual=false: Single element probes (combined TX/RX)
//   - Initial pulse ("main bang") visible on A-scan
//   - Default rectification: RF (bipolar)
//   - Dead zone limits near-surface detection
//
// When switching probes, rectification auto-sets based on isDual flag.
// ---------------------------------------------------------------------------

const TRANSDUCER_PRESETS = [
  { name: "D790-SM", isDual: true, config: { frequency: 5, elementSize: 10, bandwidth: "medium" as const } },   // General-purpose dual
  { name: "D791", isDual: true, config: { frequency: 10, elementSize: 6, bandwidth: "wide" as const } },         // High-resolution dual
  { name: "D797-SM", isDual: true, config: { frequency: 7.5, elementSize: 6, bandwidth: "wide" as const } },     // Thin-wall dual
  { name: "M2017", isDual: false, config: { frequency: 2.25, elementSize: 13, bandwidth: "medium" as const } },  // Low-freq contact
  { name: "M1036", isDual: false, config: { frequency: 4, elementSize: 10, bandwidth: "medium" as const } },     // Mid-freq contact
  { name: "V260-SM", isDual: false, config: { frequency: 15, elementSize: 3, bandwidth: "wide" as const } },     // Ultra-high-res
  { name: "M1020", isDual: false, config: { frequency: 1, elementSize: 25, bandwidth: "narrow" as const } },     // Max penetration
]

// ---------------------------------------------------------------------------
// Softkey menu system types
//
// TopMenu: 7 softkeys mapped to keys 1-7. null = top-level labels shown.
//   Selecting a menu opens its parameter list; Arrow keys adjust values.
//   MEAS has sub-items (P-E, A-E-E, M-E-E).
//   SETUP has sub-menus (material, calibration, units, display).
//
// DockPosition: Info panels bar can be docked top, left, or bottom of the
//   main A-scan display. Persisted to sessionStorage.
// ---------------------------------------------------------------------------

type TopMenu = null | "GAIN" | "RANGE" | "PULSER" | "RCVR" | "BEAM" | "SETUP" | "MEAS"
type SetupSub = null | "material" | "calibration" | "units" | "display"
type DockPosition = "top" | "left" | "bottom"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function fmt(val: number, dec: number): string {
  return val.toFixed(dec)
}

// ---------------------------------------------------------------------------
// K-Value constants for beam spread: sin(theta) = K * lambda / D
//
// Each K defines the beam edge at a specific dB drop from on-axis maximum:
//   0.44 = -3 dB  (half-power edge)
//   0.51 = -6 dB  (common industry standard)
//   0.88 = -12 dB (extended beam edge)
//   1.22 = -20 dB (null-to-null, full beam — default)
//
// User selects via a slider in the Beam Info panel.
// ---------------------------------------------------------------------------

const K_VALUES = [0.44, 0.51, 0.88, 1.22] as const
const K_VALUE_LABELS = ["-3 dB", "-6 dB", "-12 dB", "-20 dB"] as const

// ---------------------------------------------------------------------------
// Calibration block definitions
//
// Three physical reference blocks used for instrument calibration:
//   5-Step Wedge: 0.100"–0.500" (5 ascending steps)
//   4-Step Block: 0.250"–1.000" (4 ascending steps)
//   Tipsey Block: 8 steps — 4 imperial (in) + 4 metric (mm), split with divider
//
// Each step stores both mm and inch values. During calibration, the user
// couples the probe on known-thickness steps to derive probe delay, velocity,
// and zero offset corrections.
// ---------------------------------------------------------------------------

interface CalBlockStep {
  label: string
  thicknessMm: number
  thicknessIn: number
}

interface CalBlock {
  id: string
  name: string
  steps: CalBlockStep[]
}

const CAL_BLOCKS: CalBlock[] = [
  {
    id: "5-step",
    name: "5-Step Wedge",
    steps: [
      { label: "1", thicknessMm: 2.54, thicknessIn: 0.100 },
      { label: "2", thicknessMm: 5.08, thicknessIn: 0.200 },
      { label: "3", thicknessMm: 7.62, thicknessIn: 0.300 },
      { label: "4", thicknessMm: 10.16, thicknessIn: 0.400 },
      { label: "5", thicknessMm: 12.70, thicknessIn: 0.500 },
    ],
  },
  {
    id: "4-step",
    name: "4-Step Block",
    steps: [
      { label: "1", thicknessMm: 6.35, thicknessIn: 0.250 },
      { label: "2", thicknessMm: 12.70, thicknessIn: 0.500 },
      { label: "3", thicknessMm: 19.05, thicknessIn: 0.750 },
      { label: "4", thicknessMm: 25.40, thicknessIn: 1.000 },
    ],
  },
  {
    id: "tipsey",
    name: "Tipsey Block",
    steps: [
      { label: "1\"",    thicknessMm: 25.40,  thicknessIn: 1.000 },
      { label: "2\"",    thicknessMm: 50.80,  thicknessIn: 2.000 },
      { label: "3\"",    thicknessMm: 76.20,  thicknessIn: 3.000 },
      { label: "4\"",    thicknessMm: 101.60, thicknessIn: 4.000 },
      { label: "25mm",   thicknessMm: 25.00,  thicknessIn: 0.984 },
      { label: "50mm",   thicknessMm: 50.00,  thicknessIn: 1.969 },
      { label: "75mm",   thicknessMm: 75.00,  thicknessIn: 2.953 },
      { label: "100mm",  thicknessMm: 100.00, thicknessIn: 3.937 },
    ],
  },
]

// ---------------------------------------------------------------------------
// Calibration state types
//
// Calibration workflow (sequential):
//   1. select-block → User picks 5-Step, 4-Step, or Tipsey block
//   2. do-zero      → Two-point zero: capture thin + thick step TOFs
//                      Computes probe delay via calculateZeroOffsetTwoPoint()
//   3. cal-vel      → Refine velocity: capture TOF on known-thickness step
//                      Computes velocity via calculateVelocitySinglePoint()
//   4. cal-zero     → Final zero offset: capture TOF on known-thickness step
//                      Computes zero offset via calculateZeroOffsetSinglePoint()
//   5. done         → Review results → APPLY (saves) / REDO / EXIT (discards)
//
// CaptureTarget tracks which measurement the next CAPTURE press records.
// ---------------------------------------------------------------------------

type CalMode = "select-block" | "do-zero" | "cal-vel" | "cal-zero" | "done" | null
type CaptureTarget = "thin" | "thick" | "vel" | "zero"

interface CalState {
  mode: CalMode
  blockIdx: number
  zeroThinStep: number
  zeroThickStep: number
  zeroThinTOF: number | null
  zeroThickTOF: number | null
  zeroThinThk: number        // user-editable thickness (mm) for thin step
  zeroThickThk: number       // user-editable thickness (mm) for thick step
  velStep: number
  velTOF: number | null
  velThk: number              // user-editable thickness (mm) for vel step
  calZeroStep: number
  calZeroTOF: number | null
  calZeroThk: number          // user-editable thickness (mm) for cal-zero step
  computedProbeDelay: number | null
  computedVelocity: number | null
  computedZeroOffset: number | null
  recentAmplitudes: number[]
  captureTarget: CaptureTarget
}

function initialCalState(): CalState {
  return {
    mode: null,
    blockIdx: 0,
    zeroThinStep: 0,
    zeroThickStep: -1, // -1 means "last step" (resolved dynamically)
    zeroThinTOF: null,
    zeroThickTOF: null,
    zeroThinThk: CAL_BLOCKS[0]!.steps[0]!.thicknessMm,
    zeroThickThk: CAL_BLOCKS[0]!.steps[CAL_BLOCKS[0]!.steps.length - 1]!.thicknessMm,
    velStep: -1,
    velTOF: null,
    velThk: CAL_BLOCKS[0]!.steps[CAL_BLOCKS[0]!.steps.length - 1]!.thicknessMm,
    calZeroStep: 0,
    calZeroTOF: null,
    calZeroThk: CAL_BLOCKS[0]!.steps[0]!.thicknessMm,
    computedProbeDelay: null,
    computedVelocity: null,
    computedZeroOffset: null,
    recentAmplitudes: [],
    captureTarget: "thin",
  }
}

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
//
// This is a single large component (~1900 lines) that manages:
//   - 25+ state variables for instrument configuration
//   - Signal generation pipeline (useMemo chain)
//   - Keyboard event handling (useEffect with refs for stale closure prevention)
//   - Softkey menu navigation and parameter adjustment
//   - Multi-step calibration workflow with state machine
//   - Auto-gate tracking with EMA smoothing
//   - Responsive UI layout with dockable info panels
//
// State flows down to child components via props. No context providers.
// ===========================================================================

export default function ThicknessPage() {
  // =========================================================================
  // STATE — 25+ variables organized by concern
  // =========================================================================

  // Defer waveform generation until after hydration to avoid SSR mismatch
  // (generateAScan uses Math.random() for noise — non-deterministic)
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  const [frozen, setFrozen] = useState(false)       // Freeze display (F key toggle)
  const [updateKey, setUpdateKey] = useState(0)      // Incremented by PRF timer to trigger re-render
  const [measMode, setMeasMode] = useState<MeasMode>("pe") // Active measurement mode

  // Transducer config — drives physics calculations (near field, beam spread, dead zone)
  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 5,
    elementSize: 10,        // mm (internal), converted for display
    waveMode: "longitudinal",
    damping: 0.5,
    bandwidth: "medium",
  })
  const [probePresetIdx, setProbePresetIdx] = useState(0) // Index into TRANSDUCER_PRESETS

  // Material config — velocity (m/s) and thickness (mm) drive echo positions
  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,         // m/s — Carbon Steel default
    thickness: 25,          // mm — simulated test piece thickness
    attenuation: 0.03,      // dB/mm
  })
  const [materialPresetIdx, setMaterialPresetIdx] = useState(0) // Index into MATERIAL_PRESETS

  // Signal/instrument config — gain, range, pulser, receiver, display settings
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

  // Gate configs — start/width in microseconds, threshold in % FSH
  // Gate A: primary measurement gate (always used)
  // Gate B: second echo gate (only active in echo-echo modes)
  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true, start: 2, width: 80, threshold: 20, mode: "peak",
  })
  const [gateB, setGateB] = useState<GateConfig>({
    enabled: false, start: 30, width: 40, threshold: 20, mode: "peak",
  })

  const [units, setUnits] = useState<"mm" | "in">("in") // Default imperial per spec
  const [zeroOffset, setZeroOffset] = useState(0)        // Probe delay correction (mm)

  // Softkey menu state — tracks which menu/submenu is open and which param is selected
  const [activeMenu, setActiveMenu] = useState<TopMenu>(null)
  const [setupSub, setSetupSub] = useState<SetupSub>(null)
  const [paramIdx, setParamIdx] = useState(0)

  // Calibration state — active when user enters cal workflow from SETUP > Cal
  // preCalRef saves instrument state before cal, restored on exit/apply
  const [calActive, setCalActive] = useState(false)
  const [calState, setCalState] = useState<CalState>(initialCalState())
  const [calStepHighlight, setCalStepHighlight] = useState<number | null>(null)
  const preCalRef = useRef<{ thickness: number; gateA: GateConfig; gain: number; noiseFloor: number } | null>(null)

  // Collapsible info panels — each panel expands/collapses independently
  const [probeExpanded, setProbeExpanded] = useState(false)
  const [materialExpanded, setMaterialExpanded] = useState(false)
  const [beamExpanded, setBeamExpanded] = useState(false)
  const [isCoated, setIsCoated] = useState(false)
  const [beamSpreadKValue, setBeamSpreadKValue] = useState<number>(1.22)

  // Info dialog states
  const [wavelengthDialogOpen, setWavelengthDialogOpen] = useState(false)
  const [nearFieldDialogOpen, setNearFieldDialogOpen] = useState(false)

  // Info panels dock position (persisted to sessionStorage)
  const [dockPosition, setDockPositionRaw] = useState<DockPosition>("top")
  const dockInitRef = useRef(false)
  useEffect(() => {
    if (!dockInitRef.current) {
      dockInitRef.current = true
      try {
        const saved = sessionStorage.getItem("infoPanelsDock")
        if (saved === "left" || saved === "bottom") setDockPositionRaw(saved)
      } catch { /* SSR or storage unavailable */ }
    }
  }, [])
  const setDockPosition = useCallback((pos: DockPosition) => {
    setDockPositionRaw(pos)
    try { sessionStorage.setItem("infoPanelsDock", pos) } catch { /* ignore */ }
  }, [])

  // Auto-gate tracking refs — persist between renders for EMA smoothing continuity
  const lastGateARef = useRef<{ start: number; width: number } | null>(null)
  const lastGateBRef = useRef<{ start: number; width: number } | null>(null)
  const echoLostCounterRef = useRef(0) // Counts consecutive renders with no detected echo

  // STALE CLOSURE PREVENTION — Critical pattern for keyboard handlers.
  //
  // The keydown listener is registered once (empty deps or [doAdjust]) and never
  // re-registered. Without refs, it would capture stale values from the initial
  // render. stateRef.current is reassigned every render so the keyboard handler
  // always reads the latest state through the ref.
  const stateRef = useRef({ signal, transducer, material, activeMenu, setupSub, paramIdx, frozen, units, measMode, zeroOffset, materialPresetIdx, probePresetIdx, gateA, gateB, calActive, calState, calStepHighlight })
  stateRef.current = { signal, transducer, material, activeMenu, setupSub, paramIdx, frozen, units, measMode, zeroOffset, materialPresetIdx, probePresetIdx, gateA, gateB, calActive, calState, calStepHighlight }

  // =========================================================================
  // DERIVED VALUES — useMemo chain for signal generation pipeline
  //
  // Pipeline: generateAScan → cleanWaveform (dual-element IP removal) →
  //           applyRectification → measureGate (A & B) → thickness calc
  //
  // Each stage memoizes on its specific dependencies. updateKey is bumped
  // by the PRF timer to trigger periodic waveform regeneration (with new noise).
  // =========================================================================

  const effectiveVelocity = useMemo(() => getVelocity(transducer, material), [transducer, material])
  const isDualElement = TRANSDUCER_PRESETS[probePresetIdx]?.isDual ?? false

  // Stage 1: Raw A-scan generation (physics engine). Empty array = no DAC curve.
  // Deferred until mounted to avoid SSR hydration mismatch (noise is random).
  const rawWaveform = useMemo(
    () => mounted ? generateAScan(transducer, material, signal, []) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transducer, material, signal, updateKey, mounted],
  )

  // Stage 2: Suppress initial pulse for dual element probes.
  // Dual probes have separate TX/RX crystals, so there's no "main bang" —
  // zero out amplitudes within 1.5x the dead zone duration.
  const cleanWaveform = useMemo(() => {
    if (!isDualElement) return rawWaveform
    const dz = calculateDeadZone(transducer, effectiveVelocity)
    const blankEnd = dz.deadZoneUs * 1.5
    return rawWaveform.map(p => p.time < blankEnd ? { ...p, amplitude: 0 } : p)
  }, [rawWaveform, isDualElement, transducer, effectiveVelocity])

  // Stage 3: Apply rectification (RF=bipolar, half-wave=positive, full-wave=absolute)
  const waveform = useMemo(
    () => applyRectification(cleanWaveform, signal.rectification),
    [cleanWaveform, signal.rectification],
  )

  // Stage 4: Gate measurements — finds peak time, amplitude, and threshold crossings
  // within each gate's time window. Returns { triggered, peakTime, peakAmplitude, ... }
  const gateAMeas = useMemo(
    () => measureGate(waveform, gateA, material, effectiveVelocity),
    [waveform, gateA, material, effectiveVelocity],
  )

  const gateBMeas = useMemo(
    () => measureGate(waveform, gateB, material, effectiveVelocity),
    [waveform, gateB, material, effectiveVelocity],
  )

  // Stage 5: Thickness calculation — TOF-to-thickness with zero offset correction
  const thkMeas = useMemo(() => {
    // P-E mode: prefer gate-based measurement if gate has locked
    if (measMode === "pe" && gateAMeas.triggered) {
      const measured = calculateThickness(gateAMeas.peakTime, effectiveVelocity) - zeroOffset
      const ampPct = gateAMeas.peakAmplitude
      const stability: "STABLE" | "UNSTABLE" | "LOS" = ampPct > 30 ? "STABLE" : ampPct > 15 ? "UNSTABLE" : "LOS"
      return { thickness: Math.max(0, measured), amplitude: ampPct, stable: true, stability }
    }
    // Fallback: scan full waveform for max peak (after initial pulse)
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

  // Echo-echo thickness: delta-TOF between Gate A and Gate B peaks.
  // This eliminates probe delay because both echoes travel through the same delay path.
  // Formula: thickness = (dt * V) / 2, where dt = |tofB - tofA|
  const eeThk = useMemo(() => {
    if ((measMode !== "auto-ee" && measMode !== "manual-ee") || !gateAMeas.triggered || !gateBMeas.triggered)
      return { value: 0, valid: false }
    const dt = Math.abs(gateBMeas.peakTime - gateAMeas.peakTime)
    return { value: Math.max(0, (dt * effectiveVelocity) / 2 / 1000), valid: true }
  }, [measMode, gateAMeas, gateBMeas, effectiveVelocity])

  // Current amplitude: gate reading if triggered, else waveform peak (always provides a value)
  const currentAmpPct = useMemo(() => {
    if (gateAMeas.triggered && gateAMeas.peakAmplitude > 0) return gateAMeas.peakAmplitude
    // Scan waveform for max amplitude (skip initial pulse < 1μs)
    let maxAmp = 0
    for (const p of waveform) {
      if (p.time < 1) continue
      const a = Math.abs(p.amplitude)
      if (a > maxAmp) maxAmp = a
    }
    return maxAmp * 100
  }, [gateAMeas, waveform])

  // Unit conversion helpers — all internal values in mm/m·s^-1
  // toDisplay() converts mm to inches (÷25.4) when imperial mode is active.
  // Decimal places: imperial uses more (4 for thickness, 2 for range) because
  // inch values are smaller numbers that need more precision.
  const displayThk = (measMode === "auto-ee" || measMode === "manual-ee") && eeThk.valid ? eeThk.value : thkMeas.thickness
  const toDisplay = useCallback((v: number) => (units === "in" ? v / 25.4 : v), [units])
  const unitLabel = units === "in" ? "in" : "mm"
  const decimals = units === "in" ? 4 : 2   // Thickness decimal places
  const rangeDec = units === "in" ? 2 : 0    // Range decimal places
  // Velocity: m/s in metric, in/us in imperial (1 m/s = 1/25400 in/us)
  const velDisplay = units === "in" ? material.velocity / 25400 : material.velocity
  const velUnit = units === "in" ? "in/\u00B5s" : "m/s"
  const velDec = units === "in" ? 4 : 0

  // Beam characteristics — derived from transducer geometry + material velocity
  // beamSpread uses the user-selected K-Value (0.44–1.22) for edge definition
  const beamInfo = useMemo(() => {
    const wavelength = calculateWavelength(transducer.frequency, material.velocity)
    const beamSpreadRadians = Math.asin(beamSpreadKValue * wavelength / transducer.elementSize)
    const beamSpreadDegrees = (beamSpreadRadians * 180) / Math.PI
    return {
      nearField: calculateNearField(transducer.elementSize, transducer.frequency, material.velocity),
      beamSpread: beamSpreadDegrees,   // Half-angle in degrees
      wavelength: wavelength,          // mm
    }
  }, [transducer.elementSize, transducer.frequency, material.velocity, beamSpreadKValue])

  // =========================================================================
  // CALIBRATION HELPERS
  // =========================================================================

  const calBlock = CAL_BLOCKS[calState.blockIdx] ?? CAL_BLOCKS[0]!

  /** Resolve step index — -1 means last step */
  function resolveStep(idx: number, block: CalBlock): number {
    return idx < 0 ? block.steps.length - 1 : Math.min(idx, block.steps.length - 1)
  }

  /** Get thickness (mm) for a step index */
  function stepThkMm(idx: number, block: CalBlock): number {
    return block.steps[resolveStep(idx, block)]!.thicknessMm
  }

  /** Get the user-editable thickness (mm) for the current capture target */
  function getCalEditableThk(): number {
    const cs = calState
    if (cs.mode === "do-zero") return cs.captureTarget === "thin" ? cs.zeroThinThk : cs.zeroThickThk
    if (cs.mode === "cal-vel") return cs.velThk
    if (cs.mode === "cal-zero") return cs.calZeroThk
    return 0
  }

  /** Set the user-editable thickness (mm) for the current capture target */
  function setCalEditableThk(thkMm: number) {
    const cs = calState
    const v = Math.max(0.01, thkMm)
    if (cs.mode === "do-zero") {
      if (cs.captureTarget === "thin") setCalState((s) => ({ ...s, zeroThinThk: v }))
      else setCalState((s) => ({ ...s, zeroThickThk: v }))
    } else if (cs.mode === "cal-vel") {
      setCalState((s) => ({ ...s, velThk: v }))
    } else if (cs.mode === "cal-zero") {
      setCalState((s) => ({ ...s, calZeroThk: v }))
    }
  }

  /** Get the currently active step index based on cal mode + captureTarget */
  function getActiveStepIdx(): number | null {
    if (!calActive || !calState.mode) return null
    const block = CAL_BLOCKS[calState.blockIdx] ?? CAL_BLOCKS[0]!
    if (calState.mode === "do-zero") {
      return calState.captureTarget === "thin"
        ? resolveStep(calState.zeroThinStep, block)
        : resolveStep(calState.zeroThickStep, block)
    }
    if (calState.mode === "cal-vel") return resolveStep(calState.velStep, block)
    if (calState.mode === "cal-zero") return resolveStep(calState.calZeroStep, block)
    return calStepHighlight
  }

  /** Enter calibration mode — saves current instrument state, lowers noise floor,
   *  auto-adjusts gain to target 80% FSH on first backwall, opens cal state machine */
  function enterCalibration() {
    const s = stateRef.current
    preCalRef.current = {
      thickness: s.material.thickness,
      gateA: { ...s.gateA },
      gain: s.signal.gain,
      noiseFloor: s.signal.noiseFloor,
    }
    // Lower noise floor to simulate a real instrument (quieter baseline)
    setSignal((sig) => ({ ...sig, noiseFloor: 0.005 }))
    // Auto-set gain: aim for first backwall at ~80% FSH
    // Estimate current first-backwall amplitude from the waveform
    const dz = calculateDeadZone(transducer, effectiveVelocity)
    const peaks = findEchoPeaks(waveform, dz.deadZoneUs, 0.02, transducer.frequency)
    if (peaks.length > 0) {
      const firstPeakAmp = peaks[0]!.amplitude // 0-1 rectified
      if (firstPeakAmp > 0.01) {
        // Target 80% FSH (0.8) — compute dB adjustment needed
        const targetAmp = 0.80
        const dbChange = 20 * Math.log10(targetAmp / firstPeakAmp)
        const newGain = clamp(s.signal.gain + dbChange, 0, 110)
        setSignal((sig) => ({ ...sig, gain: newGain, noiseFloor: 0.005 }))
      }
    }
    setCalActive(true)
    setCalState({ ...initialCalState(), mode: "select-block" })
    setCalStepHighlight(null)
    setActiveMenu(null)
    setSetupSub(null)
    setParamIdx(0)
  }

  /** Exit calibration, restore pre-cal state */
  function exitCalibration() {
    const saved = preCalRef.current
    if (saved) {
      setMaterial((m) => ({ ...m, thickness: saved.thickness }))
      setGateA(saved.gateA)
      setSignal((sig) => ({ ...sig, gain: saved.gain, noiseFloor: saved.noiseFloor }))
    }
    setCalActive(false)
    setCalState(initialCalState())
    setCalStepHighlight(null)
    preCalRef.current = null
  }

  /** Apply calibration results to instrument */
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
    // Restore pre-cal thickness, gate, gain, noiseFloor
    const saved = preCalRef.current
    if (saved) {
      setMaterial((m) => ({ ...m, thickness: saved.thickness }))
      setGateA(saved.gateA)
      setSignal((sig) => ({
        ...sig,
        gain: saved.gain,
        noiseFloor: saved.noiseFloor,
        // Keep the delay if we computed one
        ...(cs.computedProbeDelay != null ? { delay: cs.computedProbeDelay } : {}),
      }))
    }
    setCalActive(false)
    setCalState(initialCalState())
    setCalStepHighlight(null)
    preCalRef.current = null
  }

  /** Capture current gate A reading for the given target */
  function calCapture() {
    const cs = calState
    const peakTime = gateAMeas.peakTime

    if (cs.mode === "do-zero") {
      if (cs.captureTarget === "thin") {
        setCalState((s) => ({ ...s, zeroThinTOF: peakTime, captureTarget: "thick" }))
      } else {
        // Thick captured — compute two-point result using user-editable thicknesses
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

  /** Handle calibration softkey press */
  function handleCalSoftkey(idx: number) {
    const cs = calState

    if (cs.mode === "select-block") {
      if (idx >= 0 && idx <= 2) setCalState((s) => ({ ...s, blockIdx: idx })) // 5-step / 4-step / TIPSEY
      else if (idx === 4) { // DO ZERO
        const block = CAL_BLOCKS[calState.blockIdx] ?? CAL_BLOCKS[0]!
        setCalState((s) => ({
          ...s,
          mode: "do-zero",
          captureTarget: "thin",
          zeroThinStep: 0,
          zeroThickStep: block.steps.length - 1,
          zeroThinTOF: null,
          zeroThickTOF: null,
          zeroThinThk: block.steps[0]!.thicknessMm,
          zeroThickThk: block.steps[block.steps.length - 1]!.thicknessMm,
          recentAmplitudes: [],
        }))
      }
      else if (idx === 6) exitCalibration() // EXIT
    }

    else if (cs.mode === "do-zero") {
      if (idx === 0) setCalState((s) => ({ ...s, captureTarget: "thin" }))      // THIN
      else if (idx === 1) setCalState((s) => ({ ...s, captureTarget: "thick" })) // THICK
      else if (idx === 3) calCapture()                                            // CAPTURE
      else if (idx === 5) { // ACCEPT → advance to CAL VEL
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
        }
      }
      else if (idx === 6) setCalState((s) => ({ ...s, mode: "select-block" })) // BACK
    }

    else if (cs.mode === "cal-vel") {
      if (idx === 0) { // STEP cycle
        const block = CAL_BLOCKS[cs.blockIdx] ?? CAL_BLOCKS[0]!
        const nextStep = (resolveStep(cs.velStep, block) + 1) % block.steps.length
        setCalState((s) => ({
          ...s,
          velStep: nextStep,
          velTOF: null,
          velThk: block.steps[nextStep]!.thicknessMm,
          recentAmplitudes: [],
        }))
      }
      else if (idx === 3) calCapture() // CAPTURE
      else if (idx === 5) { // ACCEPT → advance to CAL ZERO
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
        }
      }
      else if (idx === 6) setCalState((s) => ({ ...s, mode: "do-zero" })) // BACK
    }

    else if (cs.mode === "cal-zero") {
      if (idx === 0) { // STEP cycle
        const block = CAL_BLOCKS[cs.blockIdx] ?? CAL_BLOCKS[0]!
        const nextStep = (resolveStep(cs.calZeroStep, block) + 1) % block.steps.length
        setCalState((s) => ({
          ...s,
          calZeroStep: nextStep,
          calZeroTOF: null,
          calZeroThk: block.steps[nextStep]!.thicknessMm,
          recentAmplitudes: [],
        }))
      }
      else if (idx === 3) calCapture() // CAPTURE
      else if (idx === 5) { // ACCEPT → done
        if (cs.computedZeroOffset != null) {
          setCalState((s) => ({ ...s, mode: "done" }))
        }
      }
      else if (idx === 6) setCalState((s) => ({ ...s, mode: "cal-vel" })) // BACK
    }

    else if (cs.mode === "done") {
      if (idx === 3) applyCalibration()                                              // APPLY
      else if (idx === 5) setCalState({ ...initialCalState(), mode: "select-block" }) // REDO
      else if (idx === 6) exitCalibration()                                           // EXIT
    }
  }

  // Calibration function refs — same stale closure prevention pattern as stateRef.
  // These functions close over calState which changes frequently during calibration,
  // so we keep current references accessible to the keyboard handler.
  const enterCalibrationRef = useRef(enterCalibration)
  enterCalibrationRef.current = enterCalibration
  const handleCalSoftkeyRef = useRef(handleCalSoftkey)
  handleCalSoftkeyRef.current = handleCalSoftkey
  const getCalEditableThkRef = useRef(getCalEditableThk)
  getCalEditableThkRef.current = getCalEditableThk
  const setCalEditableThkRef = useRef(setCalEditableThk)
  setCalEditableThkRef.current = setCalEditableThk

  /** Get softkey labels for calibration mode */
  function getCalSoftkeyLabels(): string[] {
    const mode = calState.mode
    if (mode === "select-block") return ["5-STEP", "4-STEP", "TIPSEY", "", "DO ZERO", "", "EXIT"]
    if (mode === "do-zero") return ["THIN", "THICK", "", "CAPTURE", "", calState.computedProbeDelay != null ? "ACCEPT" : "", "BACK"]
    if (mode === "cal-vel") return ["STEP", "", "", "CAPTURE", "", calState.velTOF != null ? "ACCEPT" : "", "BACK"]
    if (mode === "cal-zero") return ["STEP", "", "", "CAPTURE", "", calState.calZeroTOF != null ? "ACCEPT" : "", "BACK"]
    if (mode === "done") return ["", "", "", "APPLY", "", "REDO", "EXIT"]
    return ["", "", "", "", "", "", "EXIT"]
  }

  /** Get instruction text for current calibration step */
  function getCalInstruction(): string {
    const cs = calState

    if (cs.mode === "select-block") return "Select a calibration block, then press DO ZERO to begin."

    if (cs.mode === "do-zero") {
      if (cs.captureTarget === "thin") {
        return cs.zeroThinTOF == null
          ? "Couple probe on THIN step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE when stable."
          : "Thin captured. Press THICK to switch, or recapture."
      }
      return cs.zeroThickTOF == null
        ? "Couple probe on THICK step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE when stable."
        : "Both captured. Press ACCEPT to compute probe delay."
    }

    if (cs.mode === "cal-vel") {
      return cs.velTOF == null
        ? "Couple probe on step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE to calibrate velocity."
        : "Velocity refined. Press ACCEPT to continue."
    }

    if (cs.mode === "cal-zero") {
      return cs.calZeroTOF == null
        ? "Couple probe on step. \u2191\u2193 select step, \u2190\u2192 fine-tune thickness. Press CAPTURE for zero offset."
        : "Zero offset computed. Press ACCEPT to finish."
    }

    if (cs.mode === "done") return "Calibration complete. Press APPLY to save, REDO to repeat, or EXIT to discard."

    return ""
  }

  /** Echo stability status derived from calState.recentAmplitudes */
  const echoStability = useMemo(() => {
    if (!calActive) return { captured: false, stable: false, averageAmplitude: 0 }
    return isEchoCaptured(calState.recentAmplitudes, 20, 5, 10)
  }, [calActive, calState.recentAmplitudes])

  // =========================================================================
  // EFFECTS
  // =========================================================================

  // PRF-based update timer — triggers waveform regeneration at scaled PRF rate.
  // The *50 factor slows the visual update rate (e.g., 1000 Hz PRF → ~20ms interval)
  // to avoid excessive re-renders while still simulating pulse repetition.
  useEffect(() => {
    if (frozen) return
    const interval = setInterval(() => setUpdateKey((k) => k + 1), (1000 / signal.prf) * 50)
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  // Echo stability tracking for calibration
  useEffect(() => {
    if (!calActive || !calState.mode || calState.mode === "select-block" || calState.mode === "done") return
    const amp = gateAMeas.peakAmplitude
    setCalState((s) => ({
      ...s,
      recentAmplitudes: [...s.recentAmplitudes.slice(-9), amp],
    }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calActive, calState.mode, gateAMeas.peakAmplitude])

  // Gate auto-position for calibration (does NOT override material.thickness)
  // The A-scan stays on the real workpiece; the gate positions to where the
  // backwall echo is expected for the user-entered thickness.
  useEffect(() => {
    if (!calActive || !calState.mode || calState.mode === "select-block" || calState.mode === "done") return

    // Read user-editable thickness for the current target
    let thkMm: number
    if (calState.mode === "do-zero") {
      thkMm = calState.captureTarget === "thin" ? calState.zeroThinThk : calState.zeroThickThk
    } else if (calState.mode === "cal-vel") {
      thkMm = calState.velThk
    } else if (calState.mode === "cal-zero") {
      thkMm = calState.calZeroThk
    } else {
      thkMm = 10
    }

    const probeDelay = calState.computedProbeDelay ?? 0
    const velocity = calState.computedVelocity ?? material.velocity
    const gate = suggestGatePosition(thkMm, velocity, probeDelay)
    // Use first-crossing mode during calibration to lock onto first echo, not max
    setGateA({ enabled: true, start: gate.start, width: gate.width, threshold: GATE_THRESHOLD, mode: "first-crossing" })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calActive, calState.mode, calState.captureTarget, calState.blockIdx,
      calState.zeroThinThk, calState.zeroThickThk, calState.velThk, calState.calZeroThk,
      calState.zeroThinStep, calState.zeroThickStep, calState.velStep, calState.calZeroStep])

  // Sync material.thickness to cal step so echoes appear at the right position
  useEffect(() => {
    if (!calActive || !calState.mode || calState.mode === "select-block" || calState.mode === "done") return

    let thkMm: number
    if (calState.mode === "do-zero") {
      thkMm = calState.captureTarget === "thin" ? calState.zeroThinThk : calState.zeroThickThk
    } else if (calState.mode === "cal-vel") {
      thkMm = calState.velThk
    } else if (calState.mode === "cal-zero") {
      thkMm = calState.calZeroThk
    } else {
      return
    }

    setMaterial((m) => m.thickness === thkMm ? m : { ...m, thickness: thkMm })
    // Auto-adjust range if echo would be off-screen
    setSignal((sig) => {
      const minRange = thkMm * 2.5
      return sig.range < minRange ? { ...sig, range: Math.ceil(minRange / 10) * 10 } : sig
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calActive, calState.mode, calState.captureTarget,
      calState.zeroThinThk, calState.zeroThickThk, calState.velThk, calState.calZeroThk])

  // Auto-gate tracking effect — runs after every waveform update.
  // Detects echo peaks in the rectified waveform, then positions gates using
  // EMA smoothing against previous positions. Skipped when frozen, in manual-EE
  // mode (user controls gates), or during calibration (cal has its own gate logic).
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
        // Keep gate B enabled but at last position if we still have it
        if (lastGateBRef.current && echoLostCounterRef.current < MAX_LOST_CYCLES) {
          setGateB((g) => g.enabled ? g : { ...g, enabled: true })
        }
      }
    } else {
      // P-E mode: disable gate B (bail out if already disabled to avoid extra re-render)
      setGateB((g) => g.enabled === false ? g : { ...g, enabled: false })
    }
  }, [waveform, measMode, frozen, transducer, effectiveVelocity, calActive])

  // Mode-switch reset effect
  useEffect(() => {
    lastGateARef.current = null
    lastGateBRef.current = null
    echoLostCounterRef.current = 0

    if (measMode === "manual-ee") {
      // Initialize gates at reasonable positions for manual mode
      setGateA({ enabled: true, start: 2, width: 10, threshold: GATE_THRESHOLD, mode: "peak" })
      setGateB({ enabled: true, start: 15, width: 10, threshold: GATE_THRESHOLD, mode: "peak" })
    } else if (measMode === "pe") {
      setGateB((g) => ({ ...g, enabled: false }))
    }
    // auto-ee gates will be set by the auto-gate effect
  }, [measMode])

  // =========================================================================
  // PROBE CYCLING (used by info panel buttons)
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
  //
  // Reads the active menu/submenu/paramIdx from stateRef (not closure) to
  // determine which parameter to adjust. dir=+1 (Right) or -1 (Left).
  // fine=true (Shift held) uses smaller step sizes for precise adjustment.
  //
  // Each menu section has its own parameter list. The paramIdx (set by Up/Down
  // arrows) selects which parameter in that list is active for adjustment.
  //
  // useCallback([]) means this function is created once and never recreated,
  // which is why it must read from stateRef instead of closing over state.
  // =========================================================================

  const doAdjust = useCallback((dir: number, fine: boolean) => {
    const s = stateRef.current
    const step = fine ? 0.1 : 1

    // Direct GAIN mode - always accessible
    if (s.activeMenu === "GAIN") {
      setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + dir * (fine ? 0.5 : 2), 0, 110) }))
      return
    }

    // Direct RANGE mode (steps are in display units: mm or inches)
    if (s.activeMenu === "RANGE") {
      const inInch = s.units === "in"
      const rangeStep = inInch ? (fine ? 2.54 : 25.4) : (fine ? 1 : 10) // 0.1"/1" or 1mm/10mm
      setSignal((sig) => ({ ...sig, range: clamp(sig.range + dir * rangeStep, 1, 2000) }))
      return
    }

    if (s.activeMenu === "PULSER") {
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

    if (s.activeMenu === "RCVR") {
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

    if (s.activeMenu === "BEAM") {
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
    if (s.activeMenu === "MEAS" && s.measMode === "manual-ee") {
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

    if (s.activeMenu === "SETUP") {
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
        // Index 0 = "Start Cal Wizard" — pressing Right activates it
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
  // KEYBOARD HANDLER — global keydown listener
  //
  // Registered once with [doAdjust] dependency. Reads all state through
  // stateRef.current and function refs to avoid stale closures.
  //
  // Key bindings:
  //   1-7:           Softkey press (menu selection)
  //   Arrow Up/Down: Select parameter within active menu
  //   Arrow L/R:     Adjust selected parameter (Shift=fine step)
  //   G/g:           Quick gain up/down (2 dB steps)
  //   F:             Freeze/unfreeze display
  //   Escape:        Close menu/submenu or exit calibration
  //
  // In calibration mode, all keys are intercepted — Arrow Up/Down cycles
  // cal block steps, Arrow L/R fine-tunes editable thickness values.
  // =========================================================================

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const s = stateRef.current

      // Calibration mode intercepts all keys
      if (s.calActive) {
        e.preventDefault()
        if (e.key === "Escape") { exitCalibration(); return }
        if (e.key === "f" || e.key === "F") { setFrozen((f) => !f); return }
        if (e.key === "g") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain - 2, 0, 110) })); return }
        if (e.key === "G") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + 2, 0, 110) })); return }
        // Left/Right: adjust editable thickness for active cal step
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          const dir = e.key === "ArrowRight" ? 1 : -1
          const step = e.shiftKey ? 0.01 : 0.1 // mm; fine with Shift
          const cur = getCalEditableThkRef.current()
          if (cur > 0) setCalEditableThkRef.current(cur + dir * step)
          return
        }
        // Up/Down: cycle step selection for the current capture target
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          const block = CAL_BLOCKS[s.calState.blockIdx] ?? CAL_BLOCKS[0]!
          const dir = e.key === "ArrowDown" ? 1 : -1
          const maxIdx = block.steps.length - 1
          if (s.calState.mode === "do-zero") {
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
          } else if (s.calState.mode === "cal-vel") {
            setCalState((st) => {
              const newIdx = clamp(resolveStep(st.velStep, block) + dir, 0, maxIdx)
              return { ...st, velStep: newIdx, velThk: block.steps[newIdx]!.thicknessMm, velTOF: null, recentAmplitudes: [] }
            })
          } else if (s.calState.mode === "cal-zero") {
            setCalState((st) => {
              const newIdx = clamp(resolveStep(st.calZeroStep, block) + dir, 0, maxIdx)
              return { ...st, calZeroStep: newIdx, calZeroThk: block.steps[newIdx]!.thicknessMm, calZeroTOF: null, recentAmplitudes: [] }
            })
          } else {
            setCalStepHighlight((h) => h == null ? 0 : clamp(h + dir, 0, maxIdx))
          }
          return
        }
        if (e.key >= "1" && e.key <= "7") {
          handleCalSoftkeyRef.current(parseInt(e.key) - 1)
          return
        }
        return // swallow all other keys
      }

      if (e.key === "Escape") {
        e.preventDefault()
        if (s.setupSub) { setSetupSub(null); setParamIdx(0) }
        else if (s.activeMenu) { setActiveMenu(null); setParamIdx(0) }
        return
      }
      if (e.key === "f" || e.key === "F") { setFrozen((f) => !f); return }

      // Quick gain: G key adjusts gain without opening a menu
      if (e.key === "g") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain - 2, 0, 110) })); return }
      if (e.key === "G") { setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + 2, 0, 110) })); return }

      if (e.key === "ArrowUp") { e.preventDefault(); setParamIdx((i) => Math.max(0, i - 1)); return }
      if (e.key === "ArrowDown") { e.preventDefault(); setParamIdx((i) => i + 1); return }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault()
        doAdjust(e.key === "ArrowRight" ? 1 : -1, e.shiftKey)
        return
      }
      if (e.key >= "1" && e.key <= "7") {
        e.preventDefault()
        handleSoftkeyByRef(parseInt(e.key) - 1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [doAdjust])

  // =========================================================================
  // MENU NAVIGATION — softkey press routing
  //
  // Two versions exist: handleSoftkey (uses closure state, called by onClick)
  // and handleSoftkeyByRef (uses stateRef, called by keyboard handler).
  // Both implement the same logic — the ref version exists solely to avoid
  // stale closures in the keyboard effect.
  //
  // Menu behavior:
  //   No menu open → softkey 1-7 opens that top-level menu
  //   Menu open    → softkey selects sub-item or switches to different menu
  //   Same key     → toggles menu closed
  //   MEAS menu    → P-E and A-E-E close menu; M-E-E keeps it open for gate params
  //   SETUP menu   → opens sub-menu (Material, Cal, Units, Display)
  // =========================================================================

  function handleMeasSelect(idx: number, closeMenu: boolean) {
    const modes: MeasMode[] = ["pe", "auto-ee", "manual-ee"]
    if (idx < modes.length) {
      setMeasMode(modes[idx]!)
      setParamIdx(0)
      if (closeMenu) setActiveMenu(null)
    }
  }

  function handleSoftkeyByRef(idx: number) {
    const s = stateRef.current
    if (!s.activeMenu) {
      const menus: TopMenu[] = ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
      setActiveMenu(menus[idx] ?? null)
      setParamIdx(0)
      setSetupSub(null)
      return
    }
    if (s.activeMenu === "MEAS") {
      // P-E and Auto E-E close the menu; Manual E-E keeps it open for gate params
      const modes: MeasMode[] = ["pe", "auto-ee", "manual-ee"]
      if (idx < modes.length) {
        const selected = modes[idx]!
        handleMeasSelect(idx, selected !== "manual-ee")
      }
      return
    }
    if (s.activeMenu === "SETUP") {
      const subs: SetupSub[] = ["material", "calibration", "units", "display"]
      if (idx < subs.length) { setSetupSub(subs[idx]!); setParamIdx(0) }
      return
    }
    // GAIN, RANGE, PULSER, RCVR, BEAM: switch between top-level menus
    const menus: TopMenu[] = ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
    const newMenu = menus[idx] ?? null
    if (newMenu === s.activeMenu) {
      setActiveMenu(null); setParamIdx(0)
    } else {
      setActiveMenu(newMenu); setParamIdx(0); setSetupSub(null)
    }
  }

  function handleSoftkey(idx: number) {
    if (!activeMenu) {
      const menus: TopMenu[] = ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
      setActiveMenu(menus[idx] ?? null)
      setParamIdx(0)
      setSetupSub(null)
      return
    }
    if (activeMenu === "MEAS") {
      const modes: MeasMode[] = ["pe", "auto-ee", "manual-ee"]
      if (idx < modes.length) {
        const selected = modes[idx]!
        handleMeasSelect(idx, selected !== "manual-ee")
      }
      return
    }
    if (activeMenu === "SETUP") {
      const subs: SetupSub[] = ["material", "calibration", "units", "display"]
      if (idx < subs.length) { setSetupSub(subs[idx]!); setParamIdx(0) }
      return
    }
    // GAIN, RANGE, PULSER, RCVR, BEAM: switch between top-level menus
    const menus: TopMenu[] = ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
    const newMenu = menus[idx] ?? null
    if (newMenu === activeMenu) {
      setActiveMenu(null); setParamIdx(0)
    } else {
      setActiveMenu(newMenu); setParamIdx(0); setSetupSub(null)
    }
  }

  // =========================================================================
  // SOFTKEY LABELS
  // =========================================================================

  function getSoftkeyLabels(): string[] {
    if (!activeMenu) return ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
    if (activeMenu === "MEAS") return ["P-E", "A-E-E", "M-E-E"]
    if (activeMenu === "SETUP") return ["Matl", "Cal", "Units", "Display"]
    // GAIN, RANGE, PULSER, RCVR, BEAM: show top-level menus so user can switch
    return ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
  }

  function getActiveSoftkeyIdx(): number {
    if (!activeMenu) return -1
    if (activeMenu === "MEAS") {
      const modes: MeasMode[] = ["pe", "auto-ee", "manual-ee"]
      return modes.indexOf(measMode)
    }
    if (activeMenu === "SETUP") {
      const subs: SetupSub[] = ["material", "calibration", "units", "display"]
      return setupSub ? subs.indexOf(setupSub) : -1
    }
    const menus: TopMenu[] = ["GAIN", "RANGE", "PULSER", "RCVR", "BEAM", "MEAS", "SETUP"]
    return menus.indexOf(activeMenu)
  }

  // =========================================================================
  // PARAMETER DISPLAY — generates the parameter list for the active menu
  //
  // Returns an array of { label, value, unit } objects rendered in the
  // parameter panel below the A-scan. The paramIdx (set by Up/Down arrows)
  // highlights one row and makes it the target for Left/Right adjustment.
  //
  // All values are pre-formatted with correct units (toDisplay for mm→in,
  // velDisplay for m/s→in/us, etc.). Unit-aware decimal places are applied.
  // =========================================================================

  interface Param { label: string; value: string; unit?: string }

  function getParams(): Param[] {
    // GAIN: single-param quick-access
    if (activeMenu === "GAIN") {
      return [{ label: "Gain", value: fmt(signal.gain, 1), unit: "dB" }]
    }
    if (activeMenu === "RANGE") {
      return [{ label: "Range", value: fmt(toDisplay(signal.range), rangeDec), unit: unitLabel }]
    }
    if (activeMenu === "PULSER") {
      return [
        { label: "Pulser Mode", value: (signal.pulserMode ?? "spike").toUpperCase() },
        { label: "Voltage", value: fmt(signal.pulserVoltage ?? 200, 0), unit: "V" },
        { label: "Energy", value: signal.pulserEnergy.toUpperCase() },
        { label: "Damping", value: fmt(transducer.damping * 100, 0), unit: "%" },
        { label: "PRF", value: fmt(signal.prf, 0), unit: "Hz" },
        { label: "Impedance", value: fmt(signal.pulserImpedance ?? 50, 0), unit: "\u03A9" },
      ]
    }
    if (activeMenu === "RCVR") {
      return [
        { label: "Rectification", value: signal.rectification === "rf" ? "RF" : signal.rectification === "half-wave" ? "HALF+" : "FULL" },
        { label: "Filter", value: (signal.filter ?? "broadband").toUpperCase() },
        { label: "Filter Low", value: fmt(signal.filterLow ?? 1, 1), unit: "MHz" },
        { label: "Filter High", value: fmt(signal.filterHigh ?? 10, 1), unit: "MHz" },
        { label: "Reject", value: fmt(signal.reject ?? 0, 0), unit: "%" },
        { label: "Noise Floor", value: fmt(signal.noiseFloor * 100, 1), unit: "%" },
      ]
    }
    if (activeMenu === "BEAM") {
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
    if (activeMenu === "MEAS" && measMode === "manual-ee") {
      return [
        { label: "Gate A Start", value: fmt(gateA.start, 1), unit: "\u00B5s" },
        { label: "Gate A Width", value: fmt(gateA.width, 1), unit: "\u00B5s" },
        { label: "Gate A Thresh", value: fmt(gateA.threshold, 0), unit: "%" },
        { label: "Gate B Start", value: fmt(gateB.start, 1), unit: "\u00B5s" },
        { label: "Gate B Width", value: fmt(gateB.width, 1), unit: "\u00B5s" },
        { label: "Gate B Thresh", value: fmt(gateB.threshold, 0), unit: "%" },
      ]
    }
    if (activeMenu === "SETUP") {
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
  const softkeyLabels = calActive ? getCalSoftkeyLabels() : getSoftkeyLabels()
  const activeSoftkeyIdx = calActive
    ? (calState.mode === "select-block" ? calState.blockIdx : -1)
    : getActiveSoftkeyIdx()
  const menuOpen = activeMenu !== null
  const showParams = !calActive && menuOpen && params.length > 0

  // Breadcrumb
  const breadcrumb = !activeMenu ? "" : setupSub ? `SETUP > ${setupSub.toUpperCase()}` : activeMenu

  // Calibration panel derived values
  const calModeLabel: Record<string, string> = {
    "select-block": "SELECT BLOCK",
    "do-zero": "DO ZERO",
    "cal-vel": "CAL VEL",
    "cal-zero": "CAL ZERO",
    "done": "COMPLETE",
  }
  const activeStepIdx = getActiveStepIdx()

  // =========================================================================
  // RENDER — 8 vertical sections (top to bottom):
  //
  //   1. Status Bar:       Title + CAL/FRZ indicators
  //   2. Info Panels Bar:  4-column expandable panels (Material, Probe, Beam, Dock)
  //                        Dockable: top, left, or bottom of main display
  //   3. Thickness Readout: Large numeric display + stability + amplitude
  //   4. A-Scan Display:   Canvas 2D oscilloscope (flex-grows to fill space)
  //   5. Calibration Panel: Replaces parameter panel during cal workflow
  //   6. Parameter Panel:  Menu-driven parameter list (when menu open)
  //   7. Softkey Bar:      7 programmable buttons (keys 1-7)
  //   8. Quick Params Bar: Summary stats when no menu is open
  //   9. Key Hints Bar:    Keyboard shortcut reference
  //
  // All colors use CSS variables via var(--inst-*) for theme support.
  // Never hardcode hex values — always use Tailwind [var(--inst-xxx)] syntax.
  // =========================================================================

  return (
    <div className="flex flex-col h-full bg-[var(--inst-bg)] text-[var(--inst-text)] font-mono select-none overflow-hidden">

      {/* ===== STATUS BAR — instrument title + CAL/FRZ status indicators ===== */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-alt)] border-b border-[var(--inst-border)] text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[var(--inst-accent)] text-base tracking-wider">Ultrasonic Thickness Testing (UTT) Simulator</span>
        </div>
        <div className="flex items-center gap-2">
          {calActive && <span className="px-2 py-0.5 rounded bg-[var(--inst-stable-bg)] text-[var(--inst-accent)] font-bold animate-pulse">CAL</span>}
          {frozen && <span className="px-2 py-0.5 rounded bg-[var(--inst-error-bg)] text-[var(--inst-error)] font-bold animate-pulse">FRZ</span>}
        </div>
      </div>

      {/* ===== INFO PANELS (dockable: top / left / bottom) =====
           InfoPanelsBar renders 3 times in JSX but only one is visible based on
           dockPosition state. Contains Material, Probe, Beam Info panels + dock controls. */}
      {dockPosition === "top" && (
        <InfoPanelsBar
          dock={dockPosition}
          onDockChange={setDockPosition}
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
      )}

      {/* ===== MIDDLE SECTION (flex-row when left-docked, flex-col otherwise) ===== */}
      <div className={`flex-1 min-h-0 flex ${dockPosition === "left" ? "flex-row" : "flex-col"}`}>

        {dockPosition === "left" && (
          <InfoPanelsBar
            dock={dockPosition}
            onDockChange={setDockPosition}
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
        )}

        {/* ===== MAIN CONTENT ===== */}
        <div className="flex-1 min-h-0 flex flex-col">

      {/* ===== THICKNESS READOUT — large numeric display =====
           Color-coded by stability: green=STABLE (>30% amp), amber=UNSTABLE (15-30%),
           red=LOS (loss of signal, <15%). Shows "---" when no echo detected.
           In echo-echo modes, displays delta-TOF thickness and mode badge. */}
      <div className="flex-shrink-0 flex items-baseline justify-between px-4 py-2 bg-[var(--inst-bg-panel)] border-b border-[var(--inst-border)]">
        <div className="flex items-baseline gap-2">
          <span className={`text-4xl font-bold tabular-nums tracking-tight ${thkMeas.stability === "STABLE" ? "text-[var(--inst-readout-stable)]" : thkMeas.stability === "UNSTABLE" ? "text-[var(--inst-readout-unstable)]" : "text-[var(--inst-readout-los)]"}`}>
            {thkMeas.stable ? fmt(toDisplay(displayThk), decimals) : "---"}
          </span>
          <span className="text-lg text-[var(--inst-text-muted)]">{unitLabel}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <div className="flex items-center gap-2 text-[11px]">
            <span className={`px-1.5 py-0.5 rounded-sm font-bold ${thkMeas.stability === "STABLE" ? "bg-[var(--inst-stable-bg)] text-[var(--inst-accent)]" : thkMeas.stability === "UNSTABLE" ? "bg-[var(--inst-unstable-bg)] text-[var(--inst-warning)]" : "bg-[var(--inst-los-bg)] text-[var(--inst-readout-los)]"}`}>
              {thkMeas.stability}
            </span>
            <span className="text-[var(--inst-text-muted)]">Amp: {currentAmpPct > 110
              ? <span className="text-[var(--inst-error)] font-bold">OL</span>
              : <span className="text-[var(--inst-text-secondary)]">{fmt(clamp(currentAmpPct, 0, 110), 0)}%</span>
            }</span>
          </div>
          {(measMode === "auto-ee" || measMode === "manual-ee") && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold">{MEAS_MODE_LABELS[measMode]}</span>
              <span className="text-[var(--inst-text-muted)]">{eeThk.valid ? "ACTIVE" : "NO ECHO"}</span>
            </div>
          )}
        </div>
      </div>

      {/* ===== A-SCAN (PRIMARY DISPLAY) — Canvas 2D oscilloscope =====
           flex-1 min-h-0 allows this to grow/shrink to fill available space.
           showInitialPulse is false for dual-element probes (no main bang).
           Gate B only passed when in echo-echo modes. */}
      <div className="flex-1 min-h-0">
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
      </div>

        </div>{/* end MAIN CONTENT */}
      </div>{/* end MIDDLE SECTION */}

      {/* ===== CALIBRATION PANEL (replaces parameter panel when calActive) =====
           Contains: gain control, block name, SVG block visualization, editable
           thickness input, instruction text, echo stability status, and captured
           values (TOF, probe delay, velocity, zero offset). Each cal mode shows
           different content — controlled by calState.mode state machine. */}
      {calActive && calState.mode && (
        <div className="flex-shrink-0 bg-[var(--inst-bg-panel)] border-t-2 border-[var(--inst-accent-border)]" style={{ maxHeight: 320 }}>
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]">
            <span className="text-xs text-[var(--inst-accent)] font-bold tracking-wider">
              CALIBRATION {calState.mode !== "select-block" ? `> ${calModeLabel[calState.mode] ?? ""}` : ""}
            </span>
            <button
              onClick={exitCalibration}
              className="text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold"
            >
              {"\u2715"} EXIT
            </button>
          </div>

          <div className="overflow-y-auto px-4 py-2 space-y-2" style={{ maxHeight: 280 }}>
            {/* Gain control row */}
            <div className="flex items-center justify-between bg-[var(--inst-bg-alt)] rounded px-3 py-1.5">
              <span className="text-[11px] text-[var(--inst-text-muted)] font-bold">GAIN</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSignal((sig) => ({ ...sig, gain: clamp(sig.gain - 2, 0, 110) }))}
                  className="w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold"
                >{"\u2212"}</button>
                <span className="text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums w-14 text-center">
                  {fmt(signal.gain, 1)} <span className="text-[10px] text-[var(--inst-text-muted)]">dB</span>
                </span>
                <button
                  onClick={() => setSignal((sig) => ({ ...sig, gain: clamp(sig.gain + 2, 0, 110) }))}
                  className="w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold"
                >+</button>
              </div>
            </div>

            {/* Block name */}
            <div className="text-xs text-[var(--inst-text-muted)]">
              Block: <span className="text-[var(--inst-text-secondary)] font-bold">{calBlock.name}</span>
            </div>

            {/* SVG Block Visualization */}
            <CalBlockSVG
              block={calBlock}
              activeStep={activeStepIdx}
              units={units}
            />

            {/* Active step indicator + editable thickness */}
            {calState.mode !== "select-block" && calState.mode !== "done" && (() => {
              const thkMm = getCalEditableThk()
              const thkDisplay = units === "in" ? thkMm / 25.4 : thkMm
              const thkDec = units === "in" ? 4 : 2
              const thkStep = units === "in" ? 0.001 * 25.4 : 0.1
              const stepIdx = activeStepIdx
              const stepLabel = stepIdx != null && calBlock.steps[stepIdx]
                ? `Step ${stepIdx + 1}: ${calBlock.steps[stepIdx]!.label}`
                : ""
              return (
                <div className="space-y-1">
                  {stepLabel && (
                    <div className="text-[10px] text-[var(--inst-text-muted)] px-1">
                      {"\u25B6"} {stepLabel} <span className="text-[var(--inst-text-secondary)]">({"\u2191\u2193"} to change)</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between bg-[var(--inst-accent-10)] rounded px-3 py-1.5 border border-[var(--inst-accent-border)]">
                    <span className="text-[11px] text-[var(--inst-accent)] font-bold">
                      {calState.mode === "do-zero"
                        ? (calState.captureTarget === "thin" ? "THIN THK" : "THICK THK")
                        : calState.mode === "cal-vel" ? "VEL THK" : "ZERO THK"}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setCalEditableThk(thkMm - thkStep)}
                        className="w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold"
                      >{"\u25C0"}</button>
                      <input
                        type="number"
                        value={fmt(thkDisplay, thkDec)}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value)
                          if (!isNaN(val)) {
                            const mm = units === "in" ? val * 25.4 : val
                            setCalEditableThk(clamp(mm, 0.1, 999))
                          }
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        step={units === "in" ? 0.001 : 0.1}
                        className="w-20 text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums text-center bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] rounded px-1 py-0.5 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none focus:outline-none focus:border-[var(--inst-accent)]"
                      />
                      <span className="text-[10px] text-[var(--inst-text-muted)]">{unitLabel}</span>
                      <button
                        onClick={() => setCalEditableThk(thkMm + thkStep)}
                        className="w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold"
                      >{"\u25B6"}</button>
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* Instruction text */}
            <div className="text-xs text-[var(--inst-text)] leading-relaxed">
              {getCalInstruction()}
            </div>

            {/* Status row (for active measurement steps) */}
            {calState.mode !== "select-block" && calState.mode !== "done" && (
              <div className="flex items-center gap-4 text-[11px]">
                <span className="text-[var(--inst-text-muted)]">Echo:
                  <span className={`ml-1 font-bold ${echoStability.stable && echoStability.captured ? "text-[var(--inst-accent)]" : echoStability.captured ? "text-[var(--inst-warning)]" : "text-[var(--inst-readout-los)]"}`}>
                    {echoStability.stable && echoStability.captured ? "STABLE" : echoStability.captured ? "UNSTABLE" : "NO ECHO"}
                  </span>
                  {echoStability.stable && echoStability.captured && <span className="ml-1 text-[var(--inst-accent)]">{"\u25CF"}</span>}
                </span>
                <span className="text-[var(--inst-text-muted)]">Amp: {echoStability.averageAmplitude > 110
                  ? <span className="text-[var(--inst-error)] font-bold">OL</span>
                  : <span className="text-[var(--inst-text-secondary)]">{fmt(clamp(echoStability.averageAmplitude, 0, 110), 0)}%</span>
                }</span>
              </div>
            )}

            {/* Captured values */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
              {calState.mode === "do-zero" && (
                <>
                  <CalValue label="Thin Thk" value={units === "in" ? calState.zeroThinThk / 25.4 : calState.zeroThinThk} unit={unitLabel} dec={units === "in" ? 4 : 2} />
                  <CalValue label="Thick Thk" value={units === "in" ? calState.zeroThickThk / 25.4 : calState.zeroThickThk} unit={unitLabel} dec={units === "in" ? 4 : 2} />
                  <CalValue label="Thin TOF" value={calState.zeroThinTOF} unit={"\u00B5s"} dec={3} />
                  <CalValue label="Thick TOF" value={calState.zeroThickTOF} unit={"\u00B5s"} dec={3} />
                </>
              )}
              {calState.mode === "done" && (
                <>
                  <CalValue label="Thin Step" value={units === "in" ? calState.zeroThinThk / 25.4 : calState.zeroThinThk} unit={unitLabel} dec={units === "in" ? 4 : 2} />
                  <CalValue label="Thick Step" value={units === "in" ? calState.zeroThickThk / 25.4 : calState.zeroThickThk} unit={unitLabel} dec={units === "in" ? 4 : 2} />
                </>
              )}
              <CalValue label="Probe Delay" value={calState.computedProbeDelay} unit={"\u00B5s"} dec={3} />
              <CalValue label="Velocity" value={calState.computedVelocity != null ? (units === "in" ? calState.computedVelocity / 25400 : calState.computedVelocity) : null} unit={velUnit} dec={velDec} />
              {(calState.mode === "cal-zero" || calState.mode === "done") && (
                <CalValue label="Zero Offset" value={calState.computedZeroOffset != null ? toDisplay(calState.computedZeroOffset) : null} unit={unitLabel} dec={decimals} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== PARAMETER PANEL — shows adjustable parameters for active menu =====
           Selected row (paramIdx) highlighted with accent border. Up/Down arrows
           change selection, Left/Right arrows adjust value. Shift=fine step. */}
      {showParams && (
        <div className="flex-shrink-0 bg-[var(--inst-bg-panel)] border-t-2 border-[var(--inst-accent-border)]" style={{ maxHeight: 220 }}>
          {/* Breadcrumb header */}
          <div className="flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]">
            <span className="text-xs text-[var(--inst-accent)] font-bold tracking-wider">{breadcrumb}</span>
            <button
              onClick={() => {
                if (setupSub) { setSetupSub(null); setParamIdx(0) }
                else { setActiveMenu(null); setParamIdx(0) }
              }}
              className="text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold"
            >
              {setupSub ? "\u2190 BACK" : "\u2715 CLOSE"}
            </button>
          </div>

          {/* Parameter rows */}
          <div className="overflow-y-auto" style={{ maxHeight: 180 }}>
            {params.map((p, i) => (
              <div
                key={p.label}
                onClick={() => setParamIdx(i)}
                className={`flex items-center justify-between px-4 py-2 cursor-pointer transition-colors border-l-3 ${
                  i === paramIdx
                    ? "bg-[var(--inst-accent-10)] border-l-[var(--inst-accent)] text-[var(--inst-accent-bright)]"
                    : "border-l-transparent text-[var(--inst-text-secondary)] hover:bg-[var(--inst-hover)]"
                }`}
              >
                <span className="text-sm font-medium">{p.label}</span>
                <div className="flex items-center gap-2">
                  {i === paramIdx && <span className="text-xs text-[var(--inst-text-muted)]">{"\u25C0"} {"\u25B6"}</span>}
                  <span className="text-sm font-bold tabular-nums">{p.value}</span>
                  {p.unit && <span className="text-xs text-[var(--inst-text-muted)]">{p.unit}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== SOFTKEY BAR — 7 programmable buttons (keys 1-7) =====
           Labels change based on context: top-level menus, MEAS sub-items,
           SETUP sub-menus, or calibration-specific actions.
           Active softkey gets accent highlight. Empty labels render as non-interactive. */}
      <div className="flex-shrink-0 flex border-t border-[var(--inst-border)] bg-[var(--inst-bg-alt)]">
        {softkeyLabels.map((label, i) => (
          <button
            key={`${label}-${i}`}
            onClick={() => calActive ? handleCalSoftkey(i) : handleSoftkey(i)}
            disabled={!label}
            className={`flex-1 py-2.5 text-xs font-bold tracking-wide border-r last:border-r-0 border-[var(--inst-border)] transition-colors ${
              !label
                ? "text-[var(--inst-hint-text)]"
                : i === activeSoftkeyIdx
                  ? "text-[var(--inst-accent-bright)] bg-[var(--inst-accent-15)] border-b-2 border-b-[var(--inst-accent)]"
                  : "text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] active:bg-[var(--inst-accent-10)]"
            }`}
          >
            {label || "\u00a0"}
          </button>
        ))}
      </div>

      {/* ===== QUICK STATUS BAR — 5-column summary of key instrument params =====
           Shown only when no softkey menu is open and not in calibration.
           Displays: Gain (dB), Range, Velocity, PRF (Hz), Measurement Mode */}
      {!menuOpen && !calActive && (
        <div className="flex-shrink-0 bg-[var(--inst-bg-panel)] border-t border-[var(--inst-border)] px-4 py-2">
          <div className="grid grid-cols-5 gap-3 text-center">
            <QuickParam label="Gain" value={`${fmt(signal.gain, 1)}`} unit="dB" />
            <QuickParam label="Range" value={`${fmt(toDisplay(signal.range), rangeDec)}`} unit={unitLabel} />
            <QuickParam label="Vel" value={`${fmt(velDisplay, velDec)}`} unit={velUnit} />
            <QuickParam label="PRF" value={`${fmt(signal.prf, 0)}`} unit="Hz" />
            <QuickParam label="Mode" value={MEAS_MODE_LABELS[measMode]} />
          </div>
        </div>
      )}

      {/* ===== INFO PANELS (bottom dock) ===== */}
      {dockPosition === "bottom" && (
        <InfoPanelsBar
          dock={dockPosition}
          onDockChange={setDockPosition}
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
      )}

      {/* ===== KEY HINTS BAR — keyboard shortcut reference at bottom of screen =====
           Shows context-appropriate hints (different for cal mode vs normal mode).
           Also displays current wave mode indicator (L-wave or S-wave). */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 py-1 bg-[var(--inst-bg-hint)] border-t border-[var(--inst-border-subtle)] text-[10px] text-[var(--inst-hint-text)]">
        {calActive ? (
          <span>1-7 Softkeys | {"\u2191\u2193"} Step | {"\u2190\u2192"} Thickness | Shift=Fine | G/g Gain | ESC Exit | F Freeze</span>
        ) : (
          <span>1-7 Softkeys | {"\u2191\u2193"} Select | {"\u2190\u2192"} Adjust | Shift=Fine | G/g Gain | ESC Back | F Freeze</span>
        )}
        <span>{transducer.waveMode === "longitudinal" ? "L" : "S"}-wave</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sub-components — small presentational components used within the page
// ---------------------------------------------------------------------------

/** Quick parameter display cell for the status bar (label on top, value below) */
function QuickParam({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[10px] text-[var(--inst-text-muted)] uppercase tracking-wider">{label}</span>
      <span className="text-sm text-[var(--inst-text)] font-bold tabular-nums">
        {value}
        {unit && <span className="text-[10px] text-[var(--inst-text-muted)] ml-0.5">{unit}</span>}
      </span>
    </div>
  )
}

/** Calibration value display — shows "---" when null */
function CalValue({ label, value, unit, dec }: { label: string; value: number | null; unit: string; dec: number }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--inst-text-muted)]">{label}:</span>
      <span className="text-[var(--inst-text-secondary)] font-bold tabular-nums">
        {value != null ? value.toFixed(dec) : "---"}
        <span className="text-[var(--inst-text-muted)] ml-0.5">{unit}</span>
      </span>
    </div>
  )
}

/** SVG calibration block visualization — renders a proportional cross-section
 *  of the selected calibration block with step heights scaled to actual thickness.
 *  Active step gets accent highlight and a pulsing indicator dot.
 *  Tipsey block renders with a divider between imperial and metric halves. */
function CalBlockSVG({ block, activeStep, units }: { block: CalBlock; activeStep: number | null; units: "mm" | "in" }) {
  const maxThk = Math.max(...block.steps.map((s) => s.thicknessMm))
  const isTipsey = block.id === "tipsey"
  const svgW = isTipsey ? 320 : 260
  const svgH = isTipsey ? 90 : 80
  const gap = isTipsey ? 12 : 4 // wider gap between sides for tipsey
  const stepW = Math.min(40, (svgW - 20) / block.steps.length - gap)
  const baseY = svgH - 18

  // For Tipsey: split into two groups with a divider
  const halfCount = isTipsey ? block.steps.length / 2 : block.steps.length
  const groupGap = isTipsey ? 16 : 0
  const totalW = block.steps.length * (stepW + 4) - 4 + groupGap
  const offsetX = (svgW - totalW) / 2

  return (
    <svg width={svgW} height={svgH} className="mx-auto">
      {block.steps.map((step, i) => {
        const groupOffset = isTipsey && i >= halfCount ? groupGap : 0
        const x = offsetX + i * (stepW + 4) + groupOffset
        const h = Math.max(6, (step.thicknessMm / maxThk) * (baseY - 8))
        const y = baseY - h
        const isActive = i === activeStep

        return (
          <g key={i}>
            <rect
              x={x} y={y} width={stepW} height={h}
              rx={2}
              fill={isActive ? "var(--inst-accent-15)" : "var(--inst-bg-alt)"}
              stroke={isActive ? "var(--inst-accent)" : "var(--inst-border)"}
              strokeWidth={isActive ? 2 : 1}
            />
            {isActive && (
              <circle
                cx={x + stepW / 2}
                cy={y + h / 2}
                r={3}
                fill="var(--inst-accent)"
              >
                <animate attributeName="opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite" />
              </circle>
            )}
            <text
              x={x + stepW / 2}
              y={baseY + 12}
              textAnchor="middle"
              className="text-[7px]"
              fill={isActive ? "var(--inst-accent)" : "var(--inst-text-muted)"}
              fontFamily="monospace"
            >
              {step.label}
            </text>
          </g>
        )
      })}
      {/* Tipsey divider line + side labels */}
      {isTipsey && (() => {
        const dividerX = offsetX + halfCount * (stepW + 4) - 2 + groupGap / 2
        const inchCenter = offsetX + (halfCount * (stepW + 4) - 4) / 2
        const mmCenter = offsetX + halfCount * (stepW + 4) + groupGap + (halfCount * (stepW + 4) - 4) / 2
        return (
          <>
            <line x1={dividerX} y1={4} x2={dividerX} y2={baseY} stroke="var(--inst-border)" strokeWidth={1} strokeDasharray="3,2" />
            <text x={inchCenter} y={10} textAnchor="middle" fill="var(--inst-text-muted)" fontFamily="monospace" className="text-[7px]">REGULAR (in)</text>
            <text x={mmCenter} y={10} textAnchor="middle" fill="var(--inst-text-muted)" fontFamily="monospace" className="text-[7px]">FLIPPED (mm)</text>
          </>
        )
      })()}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Dock control buttons — allow user to reposition the info panels bar
// Shows only the two positions that differ from current (e.g., if docked top,
// shows left and bottom options).
// ---------------------------------------------------------------------------

interface DockButtonsProps {
  current: DockPosition
  onChange: (pos: DockPosition) => void
}

function DockButtons({ current, onChange }: DockButtonsProps) {
  const positions: { pos: DockPosition; icon: typeof PanelTop; title: string }[] = [
    { pos: "top", icon: PanelTop, title: "Dock top" },
    { pos: "left", icon: PanelLeft, title: "Dock left" },
    { pos: "bottom", icon: PanelBottom, title: "Dock bottom" },
  ]
  return (
    <div className="flex items-center gap-1">
      {positions
        .filter((p) => p.pos !== current)
        .map(({ pos, icon: Icon, title }) => (
          <button
            key={pos}
            onClick={() => onChange(pos)}
            className="dock-control-btn"
            title={title}
          >
            <Icon className="w-3 h-3" />
          </button>
        ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Info Panels Bar — dockable container for Material, Probe, and Beam Info panels
//
// Rendered at top (horizontal row), left (vertical sidebar), or bottom of the
// main A-scan display. CSS classes (info-panels-dock-*) in globals.css handle
// layout differences. Each panel expands/collapses independently.
//
// Contains two educational dialogs:
//   - Wavelength dialog: lambda = V/f, flaw sizing regions, frequency trade-offs
//   - Near Field dialog: N = D^2*f/(4V), Fresnel zone effects, practical guidelines
//
// K-Value slider in Beam Info panel lets user customize beam spread edge definition.
// ---------------------------------------------------------------------------

interface InfoPanelsBarProps {
  dock: DockPosition
  onDockChange: (pos: DockPosition) => void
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
    dock, onDockChange,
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

  const isLeft = dock === "left"
  const dockClass = dock === "top"
    ? "info-panels-dock-top"
    : dock === "left"
      ? "info-panels-dock-left"
      : "info-panels-dock-bottom"

  return (
    <div className={`info-panels-container ${dockClass}`}>
      {/* Sidebar header (left dock only) */}
      {isLeft && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]">
          <span className="text-[10px] font-bold text-[var(--inst-text-muted)] tracking-wider uppercase">Panels</span>
          <DockButtons current={dock} onChange={onDockChange} />
        </div>
      )}

      {/* Panel body — scrollable in left-dock, grid in top/bottom dock.
           Contains all 3 panels + dock toolbar (top/bottom only). */}
      <div className="info-panels-body">

      {/* Material Panel — name, thickness, curvature (fixed FLAT), coating toggle
           Coating toggle (COAT/NONE) is visual-only — no calculation effect yet. */}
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

      {/* Probe Panel — name (with prev/next cycling), frequency, type (DUAL/SE badge),
           wave mode, element size, bandwidth. Cycling probes triggers auto-rectification. */}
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

      {/* Beam Info Panel — velocity, wavelength (with Info dialog), near field (with Info dialog),
           beam spread half-angle with K-Value slider. All values are units-aware. */}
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

      {/* Dock toolbar (top/bottom dock only) — pinned to far right of header row.
           In left-dock mode, these appear in the sidebar header instead. */}
      {!isLeft && (
        <div className="info-panels-dock-toolbar">
          <DockButtons current={dock} onChange={onDockChange} />
        </div>
      )}

      </div>{/* end info-panels-body */}
    </div>
  )
}
