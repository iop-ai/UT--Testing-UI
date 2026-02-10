"use client"

import { useState, useCallback, useMemo, useEffect, useRef } from "react"
import { AScanDisplay } from "./ascan-display"
import { BScanDisplay, type ColorPalette } from "./bscan-display"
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
} from "@/lib/ut-signal"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Operating mode */
export type InstrumentMode = "THK" | "FD"

/** Display/view mode */
export type ViewMode =
  | "a-scan"
  | "a+b-scan"
  | "b-scan"
  | "digits"

/** Thickness Gauge measurement modes */
export type MeasurementMode =
  | "standard"
  | "min-max"
  | "differential"
  | "rate"
  | "echo-echo"
  | "through-coat"
  | "thru-coat-plus"

/** Top-level menu selection */
export type TopMenu = "MENU" | "VIEW" | "MEAS" | "SETUP" | null

/** Submenu within MENU */
export type MenuSubmenu =
  | "basic"
  | "gate-a"
  | "gate-b"
  | "pulser"
  | "receiver"
  | "display"
  | null

/** Submenu within MEAS */
export type MeasSubmenu =
  | "mode-select"
  | "thickness"
  | "min-max"
  | "differential"
  | "data-log"
  | "alarm"
  | null

/** Submenu within SETUP */
export type SetupSubmenu =
  | "material"
  | "transducer"
  | "calibration"
  | "units"
  | "display"
  | null

/** Measurement stability state */
export type StabilityState = "STABLE" | "UNSTABLE" | "LOS"

/** Min/Max hold option */
export type MinMaxHold = "none" | "min" | "max"

/** Data log entry */
export interface DataLogEntry {
  id: number
  row: number
  col: number
  thickness: number
  amplitude: number
  timestamp: number
  stable: boolean
}

/** Alarm config */
export interface AlarmConfig {
  hiEnabled: boolean
  loEnabled: boolean
  hiValue: number
  loValue: number
}

/** B-scan line for history */
interface BScanLine {
  time: number
  thickness: number
  amplitude: number
}

// ---------------------------------------------------------------------------
// Measurement mode display names and descriptions
// ---------------------------------------------------------------------------

const MEASUREMENT_MODE_INFO: Record<MeasurementMode, { name: string; shortName: string; description: string }> = {
  standard: {
    name: "Standard",
    shortName: "STD",
    description: "Normal pulse-echo thickness from first backwall",
  },
  "min-max": {
    name: "Min/Max",
    shortName: "M/M",
    description: "Captures running min and max during scanning",
  },
  differential: {
    name: "Differential",
    shortName: "DIFF",
    description: "Shows deviation from reference thickness",
  },
  rate: {
    name: "Rate",
    shortName: "RATE",
    description: "Measures rate of thickness change",
  },
  "echo-echo": {
    name: "Echo-to-Echo",
    shortName: "E-E",
    description: "Measures between two backwall echoes (ignores coatings)",
  },
  "through-coat": {
    name: "Through-Coat",
    shortName: "T-CT",
    description: "Auto-detects and subtracts coating thickness",
  },
  "thru-coat-plus": {
    name: "THRU-COAT+",
    shortName: "TC+",
    description: "Enhanced through-coat with coating thickness display",
  },
}

const MEASUREMENT_MODES: MeasurementMode[] = [
  "standard",
  "min-max",
  "differential",
  "rate",
  "echo-echo",
  "through-coat",
  "thru-coat-plus",
]

// ---------------------------------------------------------------------------
// Material library for quick selection
// ---------------------------------------------------------------------------

const MATERIAL_PRESETS: { key: string; name: string; velocity: number; attenuation: number }[] = [
  { key: "steel", name: "Carbon Steel", velocity: 5900, attenuation: 0.04 },
  { key: "stainless-steel", name: "Stainless Steel 304", velocity: 5800, attenuation: 0.06 },
  { key: "aluminum", name: "Aluminum", velocity: 6320, attenuation: 0.02 },
  { key: "copper", name: "Copper", velocity: 4700, attenuation: 0.08 },
  { key: "titanium", name: "Titanium", velocity: 6100, attenuation: 0.03 },
  { key: "cast-iron", name: "Cast Iron", velocity: 4600, attenuation: 0.15 },
  { key: "plastic", name: "HDPE Plastic", velocity: 2400, attenuation: 0.50 },
  { key: "glass", name: "Glass", velocity: 5640, attenuation: 0.01 },
]

// ---------------------------------------------------------------------------
// Transducer presets
// ---------------------------------------------------------------------------

const TRANSDUCER_PRESETS: { name: string; config: Partial<TransducerConfig> }[] = [
  { name: "5 MHz / 10mm", config: { frequency: 5, elementSize: 10, bandwidth: "medium" } },
  { name: "10 MHz / 6mm", config: { frequency: 10, elementSize: 6, bandwidth: "wide" } },
  { name: "2.25 MHz / 13mm", config: { frequency: 2.25, elementSize: 13, bandwidth: "medium" } },
  { name: "4 MHz / 10mm", config: { frequency: 4, elementSize: 10, bandwidth: "medium" } },
  { name: "15 MHz / 3mm", config: { frequency: 15, elementSize: 3, bandwidth: "wide" } },
  { name: "1 MHz / 25mm", config: { frequency: 1, elementSize: 25, bandwidth: "narrow" } },
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function formatValue(val: number, decimals: number): string {
  return val.toFixed(decimals)
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function UTGauge() {
  // =========================================================================
  // INSTRUMENT STATE
  // =========================================================================

  const [mode, setMode] = useState<InstrumentMode>("THK")
  const [frozen, setFrozen] = useState(false)
  const [updateKey, setUpdateKey] = useState(0)

  // View
  const [viewMode, setViewMode] = useState<ViewMode>("a-scan")

  // Measurement mode (Thickness Gauge)
  const [measurementMode, setMeasurementMode] = useState<MeasurementMode>("standard")

  // Menu navigation
  const [activeTopMenu, setActiveTopMenu] = useState<TopMenu>(null)
  const [menuSubmenu, setMenuSubmenu] = useState<MenuSubmenu>(null)
  const [measSubmenu, setMeasSubmenu] = useState<MeasSubmenu>(null)
  const [setupSubmenu, setSetupSubmenu] = useState<SetupSubmenu>(null)
  const [activeParamIndex, setActiveParamIndex] = useState(0)

  // Transducer
  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 5,
    elementSize: 10,
    waveMode: "longitudinal",
    damping: 0.5,
    bandwidth: "medium",
  })

  // Material
  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,
    thickness: 25,
    attenuation: 0.03,
  })

  // Signal
  const [signal, setSignal] = useState<SignalConfig>({
    gain: 40,
    range: 100,
    delay: 0,
    noiseFloor: 0.02,
    rectification: "full-wave",
    prf: 1000,
    pulserEnergy: "medium",
  })

  // Gates
  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true,
    start: 2,
    width: 20,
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

  // Display settings
  const [peakHold, setPeakHold] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [persistence, setPersistence] = useState(true)

  // Measurement state -- Min/Max mode
  const [minThickness, setMinThickness] = useState<number | null>(null)
  const [maxThickness, setMaxThickness] = useState<number | null>(null)
  const [minMaxActive, setMinMaxActive] = useState(false)
  const [minMaxHold, setMinMaxHold] = useState<MinMaxHold>("none")

  // Measurement state -- Differential mode
  const [referenceThickness, setReferenceThickness] = useState<number | null>(null)
  const [diffMode, setDiffMode] = useState(false)

  // Measurement state -- Rate mode
  const [rateValue, setRateValue] = useState<number>(0)
  const prevThicknessRef = useRef<number | null>(null)
  const prevTimeRef = useRef<number>(Date.now())
  const [rateTrend, setRateTrend] = useState<"up" | "down" | "stable">("stable")

  // Measurement state -- Through-Coat / THRU-COAT+ mode
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _coatingVelocity = 2700 // typical paint velocity m/s (reserved for future enhanced simulation)

  // Units
  const [units, setUnits] = useState<"mm" | "in">("mm")

  // Alarm
  const [alarm, setAlarm] = useState<AlarmConfig>({
    hiEnabled: false,
    loEnabled: false,
    hiValue: 30,
    loValue: 3,
  })

  // Data logging
  const [dataLog, setDataLog] = useState<DataLogEntry[]>([])
  const [logGridRows, setLogGridRows] = useState(10)
  const [logGridCols, setLogGridCols] = useState(10)
  const [logCursorRow, setLogCursorRow] = useState(1)
  const [logCursorCol, setLogCursorCol] = useState(1)
  const [logNextId, setLogNextId] = useState(1)

  // B-scan history
  const [bScanHistory, setBScanHistory] = useState<BScanLine[]>([])
  const [bScanPalette, setBScanPalette] = useState<ColorPalette>("hot")

  // Battery simulation (purely cosmetic)
  const [batteryLevel] = useState(87)

  // Simulated flaws for FD mode
  const [flaws] = useState([{ depth: 15, reflectivity: 0.4 }])

  // Material selector index
  const [materialPresetIndex, setMaterialPresetIndex] = useState(0)
  const [transducerPresetIndex, setTransducerPresetIndex] = useState(0)

  // Zero offset for calibration
  const [zeroOffset, setZeroOffset] = useState(0)

  // Scan position for B-scan
  const [scanPosition] = useState({ x: 50, y: 50 })

  // =========================================================================
  // DERIVED VALUES
  // =========================================================================

  const effectiveVelocity = useMemo(() => {
    return getVelocity(transducer, material)
  }, [transducer, material])

  // Generate waveform
  const rawWaveform = useMemo(() => {
    return generateAScan(
      transducer,
      material,
      signal,
      mode === "FD" ? flaws : [],
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transducer, material, signal, mode, flaws, updateKey])

  const waveform = useMemo(() => {
    return applyRectification(rawWaveform, signal.rectification)
  }, [rawWaveform, signal.rectification])

  // Gate measurements
  const gateAMeas = useMemo(() => {
    return measureGate(waveform, gateA, material, effectiveVelocity)
  }, [waveform, gateA, material, effectiveVelocity])

  const gateBMeas = useMemo(() => {
    return measureGate(waveform, gateB, material, effectiveVelocity)
  }, [waveform, gateB, material, effectiveVelocity])

  // Thickness measurement
  const thicknessMeas = useMemo(() => {
    // Find backwall echo (highest amplitude after initial pulse dead zone)
    const afterPulse = waveform.filter((p) => p.time > 1)
    let maxAmp = 0
    let maxTime = 0
    afterPulse.forEach((p) => {
      if (Math.abs(p.amplitude) > maxAmp) {
        maxAmp = Math.abs(p.amplitude)
        maxTime = p.time
      }
    })

    const measured = calculateThickness(maxTime, effectiveVelocity) - zeroOffset
    const stable = maxAmp > 0.1
    const amplitudePct = maxAmp * 100

    let stability: StabilityState = "LOS"
    if (stable && amplitudePct > 15) {
      stability = amplitudePct > 30 ? "STABLE" : "UNSTABLE"
    }

    return {
      thickness: Math.max(0, measured),
      amplitude: amplitudePct,
      stable,
      stability,
    }
  }, [waveform, effectiveVelocity, zeroOffset])

  // Echo-to-Echo measurement: thickness = time between Gate A and Gate B echoes
  const echoEchoMeas = useMemo(() => {
    if (measurementMode !== "echo-echo" || !gateA.enabled || !gateB.enabled) {
      return { substrate: 0, gateSeparation: 0, valid: false }
    }

    if (!gateAMeas.triggered || !gateBMeas.triggered) {
      return { substrate: 0, gateSeparation: 0, valid: false }
    }

    // Time between the two gate echoes (peakTime is in us)
    const timeSeparation = Math.abs(gateBMeas.peakTime - gateAMeas.peakTime)
    // Thickness = time * velocity / 2  (us * m/s / 1000 / 2 = mm)
    const substrate = (timeSeparation * effectiveVelocity) / 2 / 1000
    return {
      substrate: Math.max(0, substrate),
      gateSeparation: timeSeparation,
      valid: true,
    }
  }, [measurementMode, gateA.enabled, gateB.enabled, gateAMeas, gateBMeas, effectiveVelocity])

  // Through-Coat / THRU-COAT+ simulated measurements
  const throughCoatMeas = useMemo(() => {
    if (measurementMode !== "through-coat" && measurementMode !== "thru-coat-plus") {
      return { substrate: 0, coating: 0, total: 0, valid: false }
    }

    if (!thicknessMeas.stable) {
      return { substrate: 0, coating: 0, total: 0, valid: false }
    }

    // Simulate coating detection: model a thin coating layer
    // In a real Thickness Gauge, the instrument detects the coating/substrate interface
    // Here we simulate it based on a coating velocity and a small fraction of TOF
    const totalThickness = thicknessMeas.thickness
    // Simulate coating as ~5% of measured value or a fixed small value, whichever is smaller
    const simulatedCoating = Math.min(totalThickness * 0.05, 0.5)
    const simulatedSubstrate = totalThickness - simulatedCoating

    return {
      substrate: Math.max(0, simulatedSubstrate),
      coating: Math.max(0, simulatedCoating),
      total: totalThickness,
      valid: true,
    }
  }, [measurementMode, thicknessMeas.stable, thicknessMeas.thickness])

  // Unit conversion
  const toDisplay = useCallback(
    (val: number) => (units === "in" ? val / 25.4 : val),
    [units],
  )

  const unitLabel = units === "in" ? "in" : "mm"
  const rateUnitLabel = units === "in" ? "in/s" : "mm/s"
  const decimals = units === "in" ? 4 : 2

  // Alarm state
  const alarmState = useMemo(() => {
    const t = thicknessMeas.thickness
    const s = thicknessMeas.stable
    return {
      hi: s && alarm.hiEnabled && t > alarm.hiValue,
      lo: s && alarm.loEnabled && t < alarm.loValue,
    }
  }, [thicknessMeas, alarm])

  // Differential reading
  const differentialValue = useMemo(() => {
    if (measurementMode !== "differential" || referenceThickness === null) return null
    return thicknessMeas.thickness - referenceThickness
  }, [measurementMode, referenceThickness, thicknessMeas.thickness])

  const differentialPercent = useMemo(() => {
    if (differentialValue === null || referenceThickness === null || referenceThickness === 0) return null
    return (differentialValue / referenceThickness) * 100
  }, [differentialValue, referenceThickness])

  // The effective displayed thickness depends on measurement mode
  const displayedThickness = useMemo(() => {
    switch (measurementMode) {
      case "echo-echo":
        return echoEchoMeas.valid ? echoEchoMeas.substrate : thicknessMeas.thickness
      case "through-coat":
      case "thru-coat-plus":
        return throughCoatMeas.valid ? throughCoatMeas.substrate : thicknessMeas.thickness
      default:
        return thicknessMeas.thickness
    }
  }, [measurementMode, thicknessMeas.thickness, echoEchoMeas, throughCoatMeas])

  // =========================================================================
  // EFFECTS
  // =========================================================================

  // Auto-refresh (PRF simulation)
  useEffect(() => {
    if (frozen) return
    const interval = setInterval(
      () => setUpdateKey((k) => k + 1),
      (1000 / signal.prf) * 50,
    )
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  // Min/Max tracking - activated when measurement mode is min-max
  useEffect(() => {
    const isMinMaxMode = measurementMode === "min-max"
    if ((!isMinMaxMode && !minMaxActive) || !thicknessMeas.stable) return
    if (isMinMaxMode || minMaxActive) {
      const t = thicknessMeas.thickness
      setMinThickness((prev) => (prev === null ? t : Math.min(prev, t)))
      setMaxThickness((prev) => (prev === null ? t : Math.max(prev, t)))
    }
  }, [measurementMode, minMaxActive, thicknessMeas])

  // Rate mode tracking
  useEffect(() => {
    if (measurementMode !== "rate" || !thicknessMeas.stable) {
      prevThicknessRef.current = null
      return
    }

    const now = Date.now()
    const dt = (now - prevTimeRef.current) / 1000 // seconds

    if (prevThicknessRef.current !== null && dt > 0.01) {
      const dThickness = thicknessMeas.thickness - prevThicknessRef.current
      const newRate = dThickness / dt
      // Smooth the rate with exponential moving average
      setRateValue((prev) => prev * 0.7 + newRate * 0.3)
      if (Math.abs(newRate) < 0.01) {
        setRateTrend("stable")
      } else if (newRate > 0) {
        setRateTrend("up")
      } else {
        setRateTrend("down")
      }
    }

    prevThicknessRef.current = thicknessMeas.thickness
    prevTimeRef.current = now
  }, [measurementMode, thicknessMeas, updateKey])

  // Auto-enable gates for echo-echo mode
  useEffect(() => {
    if (measurementMode === "echo-echo") {
      if (!gateA.enabled) setGateA((g) => ({ ...g, enabled: true }))
      if (!gateB.enabled) setGateB((g) => ({ ...g, enabled: true }))
    }
  }, [measurementMode, gateA.enabled, gateB.enabled])

  // Auto-activate min-max tracking when mode is min-max
  useEffect(() => {
    if (measurementMode === "min-max") {
      setMinMaxActive(true)
    }
  }, [measurementMode])

  // Auto-activate diff mode when measurement mode is differential
  useEffect(() => {
    if (measurementMode === "differential") {
      setDiffMode(true)
    } else {
      setDiffMode(false)
    }
  }, [measurementMode])

  // B-scan history accumulation
  useEffect(() => {
    if (frozen || viewMode === "digits") return
    setBScanHistory((prev) => {
      const entry: BScanLine = {
        time: Date.now(),
        thickness: thicknessMeas.thickness,
        amplitude: thicknessMeas.amplitude,
      }
      return [...prev, entry].slice(-500)
    })
  }, [frozen, thicknessMeas, viewMode, updateKey])

  // Keyboard handling
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // ESC goes back one menu level
        if (menuSubmenu || measSubmenu || setupSubmenu) {
          setMenuSubmenu(null)
          setMeasSubmenu(null)
          setSetupSubmenu(null)
          setActiveParamIndex(0)
        } else if (activeTopMenu) {
          setActiveTopMenu(null)
        }
        return
      }

      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault()
        const dir = e.key === "ArrowUp" ? -1 : 1
        setActiveParamIndex((prev) => Math.max(0, prev + dir))
        return
      }

      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        // Adjust active parameter
        const step = e.key === "ArrowRight" ? 1 : -1
        adjustActiveParameter(step, e.shiftKey)
        return
      }

      // Freeze toggle
      if (e.key === "f" || e.key === "F") {
        setFrozen((prev) => !prev)
        return
      }

      // Softkeys 1-4
      if (e.key === "1") handleSoftkey(0)
      if (e.key === "2") handleSoftkey(1)
      if (e.key === "3") handleSoftkey(2)
      if (e.key === "4") handleSoftkey(3)
    }

    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTopMenu, menuSubmenu, measSubmenu, setupSubmenu, activeParamIndex])

  // =========================================================================
  // MENU NAVIGATION
  // =========================================================================

  function handleSoftkey(index: number) {
    const labels = getSoftkeyLabels()
    const label = labels[index]
    if (!label) return

    // Top-level navigation
    if (!activeTopMenu) {
      switch (index) {
        case 0: setActiveTopMenu("MENU"); setMenuSubmenu(null); break
        case 1: setActiveTopMenu("VIEW"); break
        case 2: setActiveTopMenu("MEAS"); setMeasSubmenu(null); break
        case 3: setActiveTopMenu("SETUP"); setSetupSubmenu(null); break
      }
      setActiveParamIndex(0)
      return
    }

    // Within MENU
    if (activeTopMenu === "MENU" && !menuSubmenu) {
      const subs: MenuSubmenu[] = ["basic", "gate-a", "gate-b", "pulser", "receiver", "display"]
      if (index < subs.length) {
        setMenuSubmenu(subs[index] ?? null)
        setActiveParamIndex(0)
      }
      return
    }

    // Within VIEW
    if (activeTopMenu === "VIEW") {
      const views: ViewMode[] = ["a-scan", "a+b-scan", "b-scan", "digits"]
      if (index < views.length) {
        setViewMode(views[index]!)
        setActiveTopMenu(null)
      }
      return
    }

    // Within MEAS
    if (activeTopMenu === "MEAS" && !measSubmenu) {
      const subs: MeasSubmenu[] = ["mode-select", "thickness", "min-max", "differential"]
      if (index < subs.length) {
        setMeasSubmenu(subs[index] ?? null)
        setActiveParamIndex(0)
      }
      return
    }

    // Within SETUP
    if (activeTopMenu === "SETUP" && !setupSubmenu) {
      const subs: SetupSubmenu[] = ["material", "transducer", "calibration", "units", "display"]
      if (index < subs.length) {
        setSetupSubmenu(subs[index] ?? null)
        setActiveParamIndex(0)
      }
      return
    }
  }

  function getSoftkeyLabels(): string[] {
    // No menu open: top-level softkeys
    if (!activeTopMenu) {
      return ["MENU", "VIEW", "MEAS", "SETUP"]
    }

    // MENU top: show submenu categories
    if (activeTopMenu === "MENU" && !menuSubmenu) {
      return ["Basic", "Gate A", "Gate B", "Pulser"]
    }

    // VIEW: show view options
    if (activeTopMenu === "VIEW") {
      return ["A-Scan", "A+B", "B-Scan", "Digits"]
    }

    // MEAS top: show measurement options (Mode is first)
    if (activeTopMenu === "MEAS" && !measSubmenu) {
      return ["Mode", "Thick", "Min/Max", "Diff"]
    }

    // SETUP top: show setup options
    if (activeTopMenu === "SETUP" && !setupSubmenu) {
      return ["Matl", "Probe", "Cal", "Units"]
    }

    // In a submenu: show contextual labels
    if (menuSubmenu === "basic") return ["Gain", "Range", "Delay", "Vel"]
    if (menuSubmenu === "gate-a") return ["Enable", "Start", "Width", "Thres"]
    if (menuSubmenu === "gate-b") return ["Enable", "Start", "Width", "Thres"]
    if (menuSubmenu === "pulser") return ["Energy", "PRF", "Damp", ""]
    if (menuSubmenu === "receiver") return ["Rect", "Reject", "Filter", ""]
    if (menuSubmenu === "display") return ["Freeze", "Peak", "Grid", "Persist"]

    if (measSubmenu === "mode-select") return ["Prev", "Next", "Select", ""]
    if (measSubmenu === "thickness") return ["Gate", "Mode", "", ""]
    if (measSubmenu === "min-max") return ["Start", "Reset", "Hold", ""]
    if (measSubmenu === "differential") return ["SetRef", "Toggle", "", ""]

    if (setupSubmenu === "material") return ["Type", "Vel", "Thick", "Atten"]
    if (setupSubmenu === "transducer") return ["Preset", "Freq", "Size", "Wave"]
    if (setupSubmenu === "calibration") return ["Zero", "Vel Cal", "Sens", ""]
    if (setupSubmenu === "units") return ["mm/in", "", "", ""]
    if (setupSubmenu === "display") return ["Palette", "Bright", "", ""]

    return ["", "", "", ""]
  }

  // Get the current active menu breadcrumb for display
  function getMenuBreadcrumb(): string {
    if (!activeTopMenu) return ""
    let crumb = activeTopMenu
    if (menuSubmenu) crumb += ` > ${menuSubmenu.replace("-", " ").toUpperCase()}`
    if (measSubmenu) crumb += ` > ${measSubmenu.replace("-", " ").toUpperCase()}`
    if (setupSubmenu) crumb += ` > ${setupSubmenu.replace("-", " ").toUpperCase()}`
    return crumb
  }

  // =========================================================================
  // PARAMETER ADJUSTMENT
  // =========================================================================

  function adjustActiveParameter(direction: number, fine: boolean) {
    // The active submenu + param index determines what we adjust
    const coarseStep = fine ? 0.1 : 1
    const fineStep = fine ? 0.01 : 0.1

    if (menuSubmenu === "basic") {
      switch (activeParamIndex) {
        case 0: // Gain
          setSignal((s) => ({ ...s, gain: clamp(s.gain + direction * (fine ? 0.5 : 2), 0, 110) }))
          break
        case 1: // Range
          setSignal((s) => ({ ...s, range: clamp(s.range + direction * (fine ? 1 : 10), 1, 2000) }))
          break
        case 2: // Delay
          setSignal((s) => ({ ...s, delay: clamp(s.delay + direction * fineStep, 0, 50) }))
          break
        case 3: // Velocity
          setMaterial((m) => ({ ...m, velocity: clamp(m.velocity + direction * (fine ? 1 : 10), 500, 15000) }))
          break
      }
    }

    if (menuSubmenu === "gate-a") {
      switch (activeParamIndex) {
        case 0: // Enable
          setGateA((g) => ({ ...g, enabled: !g.enabled }))
          break
        case 1: // Start
          setGateA((g) => ({ ...g, start: clamp(g.start + direction * fineStep, 0, 200) }))
          break
        case 2: // Width
          setGateA((g) => ({ ...g, width: clamp(g.width + direction * fineStep, 0.1, 200) }))
          break
        case 3: // Threshold
          setGateA((g) => ({ ...g, threshold: clamp(g.threshold + direction * coarseStep, 1, 100) }))
          break
      }
    }

    if (menuSubmenu === "gate-b") {
      switch (activeParamIndex) {
        case 0:
          setGateB((g) => ({ ...g, enabled: !g.enabled }))
          break
        case 1:
          setGateB((g) => ({ ...g, start: clamp(g.start + direction * fineStep, 0, 200) }))
          break
        case 2:
          setGateB((g) => ({ ...g, width: clamp(g.width + direction * fineStep, 0.1, 200) }))
          break
        case 3:
          setGateB((g) => ({ ...g, threshold: clamp(g.threshold + direction * coarseStep, 1, 100) }))
          break
      }
    }

    if (menuSubmenu === "pulser") {
      switch (activeParamIndex) {
        case 0: { // Energy
          const energies: SignalConfig["pulserEnergy"][] = ["low", "medium", "high"]
          const idx = energies.indexOf(signal.pulserEnergy)
          const next = energies[clamp(idx + direction, 0, 2)]!
          setSignal((s) => ({ ...s, pulserEnergy: next }))
          break
        }
        case 1: // PRF
          setSignal((s) => ({ ...s, prf: clamp(s.prf + direction * (fine ? 10 : 100), 50, 5000) }))
          break
        case 2: // Damping
          setTransducer((t) => ({ ...t, damping: clamp(t.damping + direction * 0.05, 0, 1) }))
          break
      }
    }

    if (menuSubmenu === "receiver") {
      switch (activeParamIndex) {
        case 0: { // Rectification
          const rects: SignalConfig["rectification"][] = ["rf", "half-wave", "full-wave"]
          const idx = rects.indexOf(signal.rectification)
          const next = rects[clamp(idx + direction, 0, 2)]!
          setSignal((s) => ({ ...s, rectification: next }))
          break
        }
        case 1: // Reject
          setSignal((s) => ({ ...s, reject: clamp((s.reject ?? 0) + direction * coarseStep, 0, 80) }))
          break
      }
    }

    if (menuSubmenu === "display") {
      switch (activeParamIndex) {
        case 0: setFrozen((f) => !f); break
        case 1: setPeakHold((p) => !p); break
        case 2: setShowGrid((g) => !g); break
        case 3: setPersistence((p) => !p); break
      }
    }

    // Mode selection submenu
    if (measSubmenu === "mode-select") {
      switch (activeParamIndex) {
        case 0: { // Cycle through modes
          const currentIdx = MEASUREMENT_MODES.indexOf(measurementMode)
          const newIdx = clamp(currentIdx + direction, 0, MEASUREMENT_MODES.length - 1)
          setMeasurementMode(MEASUREMENT_MODES[newIdx]!)
          break
        }
      }
    }

    if (measSubmenu === "min-max") {
      switch (activeParamIndex) {
        case 0: // Start/stop
          setMinMaxActive((a) => !a)
          break
        case 1: // Reset
          setMinThickness(null)
          setMaxThickness(null)
          break
        case 2: { // Hold mode
          const holds: MinMaxHold[] = ["none", "min", "max"]
          const idx = holds.indexOf(minMaxHold)
          const next = holds[clamp(idx + direction, 0, 2)]!
          setMinMaxHold(next)
          break
        }
      }
    }

    if (measSubmenu === "differential") {
      switch (activeParamIndex) {
        case 0: // Set reference
          setReferenceThickness(thicknessMeas.thickness)
          break
        case 1: // Toggle
          setDiffMode((d) => !d)
          break
      }
    }

    if (measSubmenu === "data-log") {
      switch (activeParamIndex) {
        case 0: { // Store
          const entry: DataLogEntry = {
            id: logNextId,
            row: logCursorRow,
            col: logCursorCol,
            thickness: thicknessMeas.thickness,
            amplitude: thicknessMeas.amplitude,
            timestamp: Date.now(),
            stable: thicknessMeas.stable,
          }
          setDataLog((prev) => [...prev, entry])
          setLogNextId((n) => n + 1)
          // Advance cursor
          if (logCursorCol < logGridCols) {
            setLogCursorCol((c) => c + 1)
          } else if (logCursorRow < logGridRows) {
            setLogCursorCol(1)
            setLogCursorRow((r) => r + 1)
          }
          break
        }
        case 1: // Clear
          setDataLog([])
          setLogCursorRow(1)
          setLogCursorCol(1)
          break
        case 2: // Rows
          setLogGridRows((r) => clamp(r + direction, 1, 100))
          break
        case 3: // Cols
          setLogGridCols((c) => clamp(c + direction, 1, 100))
          break
      }
    }

    if (measSubmenu === "alarm") {
      switch (activeParamIndex) {
        case 0: setAlarm((a) => ({ ...a, hiEnabled: !a.hiEnabled })); break
        case 1: setAlarm((a) => ({ ...a, loEnabled: !a.loEnabled })); break
        case 2: setAlarm((a) => ({ ...a, hiValue: clamp(a.hiValue + direction * coarseStep, 0, 999) })); break
        case 3: setAlarm((a) => ({ ...a, loValue: clamp(a.loValue + direction * fineStep, 0, 999) })); break
      }
    }

    if (setupSubmenu === "material") {
      switch (activeParamIndex) {
        case 0: { // Type preset
          const newIdx = clamp(materialPresetIndex + direction, 0, MATERIAL_PRESETS.length - 1)
          setMaterialPresetIndex(newIdx)
          const preset = MATERIAL_PRESETS[newIdx]!
          setMaterial((m) => ({ ...m, velocity: preset.velocity, attenuation: preset.attenuation }))
          break
        }
        case 1: // Velocity
          setMaterial((m) => ({ ...m, velocity: clamp(m.velocity + direction * (fine ? 1 : 10), 500, 15000) }))
          break
        case 2: // Thickness (nominal)
          setMaterial((m) => ({ ...m, thickness: clamp(m.thickness + direction * fineStep, 0.1, 999) }))
          break
        case 3: // Attenuation
          setMaterial((m) => ({ ...m, attenuation: clamp(m.attenuation + direction * 0.005, 0, 5) }))
          break
      }
    }

    if (setupSubmenu === "transducer") {
      switch (activeParamIndex) {
        case 0: { // Preset
          const newIdx = clamp(transducerPresetIndex + direction, 0, TRANSDUCER_PRESETS.length - 1)
          setTransducerPresetIndex(newIdx)
          const preset = TRANSDUCER_PRESETS[newIdx]!
          setTransducer((t) => ({ ...t, ...preset.config }))
          break
        }
        case 1: // Frequency
          setTransducer((t) => ({ ...t, frequency: clamp(t.frequency + direction * (fine ? 0.25 : 0.5), 0.5, 25) }))
          break
        case 2: // Element size
          setTransducer((t) => ({ ...t, elementSize: clamp(t.elementSize + direction * (fine ? 0.5 : 1), 1, 50) }))
          break
        case 3: { // Wave mode
          setTransducer((t) => ({
            ...t,
            waveMode: t.waveMode === "longitudinal" ? "shear" : "longitudinal",
          }))
          break
        }
      }
    }

    if (setupSubmenu === "calibration") {
      switch (activeParamIndex) {
        case 0: // Zero offset
          setZeroOffset((z) => clamp(z + direction * fineStep, -10, 10))
          break
        case 1: // Velocity cal (same as basic velocity)
          setMaterial((m) => ({ ...m, velocity: clamp(m.velocity + direction * (fine ? 1 : 10), 500, 15000) }))
          break
        case 2: // Sensitivity (gain)
          setSignal((s) => ({ ...s, gain: clamp(s.gain + direction * (fine ? 0.5 : 2), 0, 110) }))
          break
      }
    }

    if (setupSubmenu === "units") {
      if (activeParamIndex === 0) {
        setUnits((u) => (u === "mm" ? "in" : "mm"))
      }
    }

    if (setupSubmenu === "display") {
      switch (activeParamIndex) {
        case 0: { // Palette
          const palettes: ColorPalette[] = ["grayscale", "hot", "rainbow"]
          const idx = palettes.indexOf(bScanPalette)
          setBScanPalette(palettes[clamp(idx + direction, 0, palettes.length - 1)]!)
          break
        }
      }
    }
  }

  // =========================================================================
  // PARAMETER PANEL RENDERING
  // =========================================================================

  function getMenuPanelParams(): { label: string; value: string; unit?: string }[] {
    if (menuSubmenu === "basic") {
      return [
        { label: "Gain", value: formatValue(signal.gain, 1), unit: "dB" },
        { label: "Range", value: formatValue(signal.range, 0), unit: unitLabel },
        { label: "Delay", value: formatValue(signal.delay, 2), unit: "\u00b5s" },
        { label: "Velocity", value: formatValue(material.velocity, 0), unit: "m/s" },
      ]
    }
    if (menuSubmenu === "gate-a") {
      return [
        { label: "Enable", value: gateA.enabled ? "ON" : "OFF" },
        { label: "Start", value: formatValue(gateA.start, 2), unit: "\u00b5s" },
        { label: "Width", value: formatValue(gateA.width, 2), unit: "\u00b5s" },
        { label: "Threshold", value: formatValue(gateA.threshold, 0), unit: "%" },
      ]
    }
    if (menuSubmenu === "gate-b") {
      return [
        { label: "Enable", value: gateB.enabled ? "ON" : "OFF" },
        { label: "Start", value: formatValue(gateB.start, 2), unit: "\u00b5s" },
        { label: "Width", value: formatValue(gateB.width, 2), unit: "\u00b5s" },
        { label: "Threshold", value: formatValue(gateB.threshold, 0), unit: "%" },
      ]
    }
    if (menuSubmenu === "pulser") {
      return [
        { label: "Energy", value: signal.pulserEnergy.toUpperCase() },
        { label: "PRF", value: formatValue(signal.prf, 0), unit: "Hz" },
        { label: "Damping", value: formatValue(transducer.damping * 100, 0), unit: "%" },
      ]
    }
    if (menuSubmenu === "receiver") {
      return [
        { label: "Rectification", value: signal.rectification === "rf" ? "RF" : signal.rectification === "half-wave" ? "HALF+" : "FULL" },
        { label: "Reject", value: formatValue(signal.reject ?? 0, 0), unit: "%" },
        { label: "Filter", value: "WIDEBAND" },
      ]
    }
    if (menuSubmenu === "display") {
      return [
        { label: "Freeze", value: frozen ? "ON" : "OFF" },
        { label: "Peak Hold", value: peakHold ? "ON" : "OFF" },
        { label: "Grid", value: showGrid ? "ON" : "OFF" },
        { label: "Persistence", value: persistence ? "ON" : "OFF" },
      ]
    }

    // Mode selection submenu
    if (measSubmenu === "mode-select") {
      return MEASUREMENT_MODES.map((m) => ({
        label: MEASUREMENT_MODE_INFO[m].name,
        value: m === measurementMode ? "* ACTIVE" : "",
      }))
    }

    if (measSubmenu === "thickness") {
      return [
        { label: "Gate", value: gateA.enabled ? "Gate A" : "Peak" },
        { label: "Mode", value: gateA.mode === "peak" ? "Peak" : gateA.mode === "first-crossing" ? "1st Cross" : "Max Peak" },
      ]
    }
    if (measSubmenu === "min-max") {
      return [
        { label: "Tracking", value: minMaxActive ? "ACTIVE" : "STOPPED" },
        { label: "Min", value: minThickness !== null ? formatValue(toDisplay(minThickness), decimals) : "---", unit: unitLabel },
        { label: "Max", value: maxThickness !== null ? formatValue(toDisplay(maxThickness), decimals) : "---", unit: unitLabel },
        { label: "Hold", value: minMaxHold === "none" ? "OFF" : minMaxHold === "min" ? "MIN HOLD" : "MAX HOLD" },
      ]
    }
    if (measSubmenu === "differential") {
      return [
        { label: "Reference", value: referenceThickness !== null ? formatValue(toDisplay(referenceThickness), decimals) : "---", unit: unitLabel },
        { label: "Diff Mode", value: diffMode ? "ON" : "OFF" },
        { label: "Diff Value", value: differentialValue !== null ? (differentialValue >= 0 ? "+" : "") + formatValue(toDisplay(differentialValue), decimals) : "---", unit: unitLabel },
        { label: "Diff %", value: differentialPercent !== null ? (differentialPercent >= 0 ? "+" : "") + formatValue(differentialPercent, 1) : "---", unit: "%" },
      ]
    }
    if (measSubmenu === "data-log") {
      return [
        { label: "Position", value: `R${logCursorRow} C${logCursorCol}` },
        { label: "Stored", value: `${dataLog.length}` },
        { label: "Grid Rows", value: `${logGridRows}` },
        { label: "Grid Cols", value: `${logGridCols}` },
      ]
    }
    if (measSubmenu === "alarm") {
      return [
        { label: "HI Alarm", value: alarm.hiEnabled ? "ON" : "OFF" },
        { label: "LO Alarm", value: alarm.loEnabled ? "ON" : "OFF" },
        { label: "HI Value", value: formatValue(toDisplay(alarm.hiValue), decimals), unit: unitLabel },
        { label: "LO Value", value: formatValue(toDisplay(alarm.loValue), decimals), unit: unitLabel },
      ]
    }

    if (setupSubmenu === "material") {
      return [
        { label: "Type", value: MATERIAL_PRESETS[materialPresetIndex]?.name ?? "Custom" },
        { label: "Velocity", value: formatValue(material.velocity, 0), unit: "m/s" },
        { label: "Thickness", value: formatValue(toDisplay(material.thickness), decimals), unit: unitLabel },
        { label: "Attenuation", value: formatValue(material.attenuation, 3), unit: "dB/mm" },
      ]
    }
    if (setupSubmenu === "transducer") {
      return [
        { label: "Preset", value: TRANSDUCER_PRESETS[transducerPresetIndex]?.name ?? "Custom" },
        { label: "Frequency", value: formatValue(transducer.frequency, 2), unit: "MHz" },
        { label: "Element", value: formatValue(transducer.elementSize, 1), unit: "mm" },
        { label: "Wave Mode", value: transducer.waveMode === "longitudinal" ? "LONG" : "SHEAR" },
      ]
    }
    if (setupSubmenu === "calibration") {
      return [
        { label: "Zero Offset", value: formatValue(zeroOffset, 3), unit: unitLabel },
        { label: "Velocity", value: formatValue(material.velocity, 0), unit: "m/s" },
        { label: "Sensitivity", value: formatValue(signal.gain, 1), unit: "dB" },
      ]
    }
    if (setupSubmenu === "units") {
      return [
        { label: "Units", value: units === "mm" ? "Metric (mm)" : "Imperial (in)" },
      ]
    }
    if (setupSubmenu === "display") {
      return [
        { label: "B-Scan Palette", value: bScanPalette },
      ]
    }

    // Top-level menu listings
    if (activeTopMenu === "MENU" && !menuSubmenu) {
      return [
        { label: "1. Basic", value: "Gain, Range, Delay, Vel" },
        { label: "2. Gate A", value: gateA.enabled ? "ON" : "OFF" },
        { label: "3. Gate B", value: gateB.enabled ? "ON" : "OFF" },
        { label: "4. Pulser", value: signal.pulserEnergy.toUpperCase() },
        { label: "5. Receiver", value: signal.rectification === "rf" ? "RF" : "RECT" },
        { label: "6. Display", value: frozen ? "FROZEN" : "LIVE" },
      ]
    }
    if (activeTopMenu === "MEAS" && !measSubmenu) {
      return [
        { label: "1. Mode", value: MEASUREMENT_MODE_INFO[measurementMode].name },
        { label: "2. Thickness", value: mode === "THK" ? "Active" : "" },
        { label: "3. Min/Max", value: minMaxActive ? "ACTIVE" : "OFF" },
        { label: "4. Differential", value: diffMode ? "ON" : "OFF" },
        { label: "5. Data Log", value: `${dataLog.length} pts` },
        { label: "6. Alarm", value: alarm.loEnabled || alarm.hiEnabled ? "ON" : "OFF" },
      ]
    }
    if (activeTopMenu === "SETUP" && !setupSubmenu) {
      return [
        { label: "1. Material", value: MATERIAL_PRESETS[materialPresetIndex]?.name ?? "Custom" },
        { label: "2. Transducer", value: `${transducer.frequency} MHz` },
        { label: "3. Calibration", value: zeroOffset !== 0 ? "Calibrated" : "Default" },
        { label: "4. Units", value: units === "mm" ? "Metric" : "Imperial" },
        { label: "5. Display", value: bScanPalette },
      ]
    }
    if (activeTopMenu === "VIEW") {
      return [
        { label: "1. A-Scan", value: viewMode === "a-scan" ? "* ACTIVE" : "" },
        { label: "2. A+B Scan", value: viewMode === "a+b-scan" ? "* ACTIVE" : "" },
        { label: "3. B-Scan", value: viewMode === "b-scan" ? "* ACTIVE" : "" },
        { label: "4. Digits", value: viewMode === "digits" ? "* ACTIVE" : "" },
      ]
    }

    return []
  }

  // =========================================================================
  // MEASUREMENT MODE READOUT RENDERING
  // =========================================================================

  function renderModeSpecificReadout() {
    const modeInfo = MEASUREMENT_MODE_INFO[measurementMode]

    switch (measurementMode) {
      case "standard":
        // Standard mode: just thickness - handled by default readout
        return null

      case "min-max": {
        // Min/Max: current + MIN value + MAX value with colored indicators
        const holdValue = minMaxHold === "min" && minThickness !== null
          ? minThickness
          : minMaxHold === "max" && maxThickness !== null
            ? maxThickness
            : null

        return (
          <div className="flex flex-col items-end gap-0.5">
            {minMaxActive && (
              <div className="flex gap-3 text-[10px]">
                <span>
                  <span className="text-[var(--inst-blue)] font-bold">MIN:</span>{" "}
                  <span className={`font-bold tabular-nums ${minMaxHold === "min" ? "text-[var(--inst-blue)]" : "text-[var(--inst-text-secondary)]"}`}>
                    {minThickness !== null ? formatValue(toDisplay(minThickness), decimals) : "---"}
                  </span>
                </span>
                <span>
                  <span className="text-[var(--inst-error)] font-bold">MAX:</span>{" "}
                  <span className={`font-bold tabular-nums ${minMaxHold === "max" ? "text-[var(--inst-error)]" : "text-[var(--inst-text-secondary)]"}`}>
                    {maxThickness !== null ? formatValue(toDisplay(maxThickness), decimals) : "---"}
                  </span>
                </span>
              </div>
            )}
            {minMaxHold !== "none" && holdValue !== null && (
              <div className="text-[10px]">
                <span className={`font-bold px-1.5 py-0.5 rounded-sm ${
                  minMaxHold === "min" ? "bg-[var(--inst-blue-bg)] text-[var(--inst-blue)]" : "bg-[var(--inst-error-bg)] text-[var(--inst-error)]"
                }`}>
                  {minMaxHold === "min" ? "MIN HOLD" : "MAX HOLD"}: {formatValue(toDisplay(holdValue), decimals)} {unitLabel}
                </span>
              </div>
            )}
          </div>
        )
      }

      case "differential": {
        // Differential: current + REF + DIFF (+-mm and %)
        return (
          <div className="flex flex-col items-end gap-0.5">
            {referenceThickness !== null && (
              <div className="text-[10px]">
                <span className="text-[var(--inst-text-muted)]">REF: </span>
                <span className="text-[var(--inst-text-secondary)] font-bold tabular-nums">
                  {formatValue(toDisplay(referenceThickness), decimals)} {unitLabel}
                </span>
              </div>
            )}
            {differentialValue !== null && (
              <div className="text-[10px]">
                <span className="text-[var(--inst-text-muted)]">DIFF: </span>
                <span className={`font-bold tabular-nums ${differentialValue >= 0 ? "text-[var(--inst-accent)]" : "text-[var(--inst-error)]"}`}>
                  {differentialValue >= 0 ? "+" : ""}
                  {formatValue(toDisplay(differentialValue), decimals)} {unitLabel}
                </span>
              </div>
            )}
            {differentialPercent !== null && (
              <div className="text-[10px]">
                <span className={`font-bold tabular-nums ${differentialPercent >= 0 ? "text-[var(--inst-accent)]" : "text-[var(--inst-error)]"}`}>
                  {differentialPercent >= 0 ? "+" : ""}
                  {formatValue(differentialPercent, 1)}%
                </span>
              </div>
            )}
          </div>
        )
      }

      case "rate": {
        // Rate: current + rate value (mm/s) with trend arrow
        const trendArrow = rateTrend === "up" ? "\u2191" : rateTrend === "down" ? "\u2193" : "\u2194"
        const trendColor = rateTrend === "up" ? "text-[var(--inst-accent)]" : rateTrend === "down" ? "text-[var(--inst-error)]" : "text-[var(--inst-warning)]"

        return (
          <div className="flex flex-col items-end gap-0.5">
            <div className="text-[10px]">
              <span className="text-[var(--inst-text-muted)]">RATE: </span>
              <span className={`font-bold tabular-nums ${trendColor}`}>
                {formatValue(toDisplay(Math.abs(rateValue)), decimals)} {rateUnitLabel}
              </span>
            </div>
            <div className="text-[14px]">
              <span className={`font-bold ${trendColor}`}>
                {trendArrow}
              </span>
              <span className="text-[10px] text-[var(--inst-text-muted)] ml-1">
                {rateTrend === "up" ? "INCREASING" : rateTrend === "down" ? "DECREASING" : "STEADY"}
              </span>
            </div>
          </div>
        )
      }

      case "echo-echo": {
        // E-E: substrate thickness + "E-E" indicator + gate separation display
        return (
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-2 text-[10px]">
              <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold">E-E</span>
              <span className="text-[var(--inst-text-muted)]">
                {echoEchoMeas.valid ? "ACTIVE" : "NO ECHO"}
              </span>
            </div>
            {echoEchoMeas.valid && (
              <>
                <div className="text-[10px]">
                  <span className="text-[var(--inst-text-muted)]">Substrate: </span>
                  <span className="text-[var(--inst-accent-bright)] font-bold tabular-nums">
                    {formatValue(toDisplay(echoEchoMeas.substrate), decimals)} {unitLabel}
                  </span>
                </div>
                <div className="text-[10px]">
                  <span className="text-[var(--inst-text-muted)]">Gate Sep: </span>
                  <span className="text-[var(--inst-text-secondary)] font-bold tabular-nums">
                    {formatValue(echoEchoMeas.gateSeparation, 2)} {"\u00b5s"}
                  </span>
                </div>
              </>
            )}
            <div className="flex gap-2 text-[9px] text-[var(--inst-text-muted)]">
              <span>GA: {gateAMeas.triggered ? formatValue(gateAMeas.peakTime, 2) + "\u00b5s" : "---"}</span>
              <span>GB: {gateBMeas.triggered ? formatValue(gateBMeas.peakTime, 2) + "\u00b5s" : "---"}</span>
            </div>
          </div>
        )
      }

      case "through-coat": {
        // Through-Coat: substrate + coating thickness side by side
        return (
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-2 text-[10px]">
              <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-purple-bg)] text-[var(--inst-purple)] font-bold">T-CT</span>
              <span className="text-[var(--inst-text-muted)]">
                {throughCoatMeas.valid ? "COATING DETECTED" : "NO SIGNAL"}
              </span>
            </div>
            {throughCoatMeas.valid && (
              <div className="flex gap-4 text-[10px]">
                <div>
                  <span className="text-[var(--inst-text-muted)]">Substrate: </span>
                  <span className="text-[var(--inst-accent-bright)] font-bold tabular-nums">
                    {formatValue(toDisplay(throughCoatMeas.substrate), decimals)} {unitLabel}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--inst-text-muted)]">Coating: </span>
                  <span className="text-[var(--inst-purple)] font-bold tabular-nums">
                    {formatValue(toDisplay(throughCoatMeas.coating), decimals)} {unitLabel}
                  </span>
                </div>
              </div>
            )}
          </div>
        )
      }

      case "thru-coat-plus": {
        // THRU-COAT+: substrate + coating + total
        return (
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-2 text-[10px]">
              <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold">TC+</span>
              <span className="text-[var(--inst-text-muted)]">
                {throughCoatMeas.valid ? "COATING DETECTED" : "NO SIGNAL"}
              </span>
            </div>
            {throughCoatMeas.valid && (
              <>
                <div className="flex gap-3 text-[10px]">
                  <div>
                    <span className="text-[var(--inst-text-muted)]">Sub: </span>
                    <span className="text-[var(--inst-accent-bright)] font-bold tabular-nums">
                      {formatValue(toDisplay(throughCoatMeas.substrate), decimals)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--inst-text-muted)]">Coat: </span>
                    <span className="text-[var(--inst-warning)] font-bold tabular-nums">
                      {formatValue(toDisplay(throughCoatMeas.coating), decimals)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--inst-text-muted)]">Tot: </span>
                    <span className="text-[var(--inst-text-secondary)] font-bold tabular-nums">
                      {formatValue(toDisplay(throughCoatMeas.total), decimals)}
                    </span>
                  </div>
                  <span className="text-[9px] text-[var(--inst-text-muted)]">{unitLabel}</span>
                </div>
              </>
            )}
          </div>
        )
      }

      default:
        return null
    }
  }

  // =========================================================================
  // RENDER
  // =========================================================================

  const softkeyLabels = getSoftkeyLabels()
  const menuParams = getMenuPanelParams()
  const breadcrumb = getMenuBreadcrumb()

  // Determine if an alarm is currently active for visual feedback
  const anyAlarm = alarmState.hi || alarmState.lo

  // Mode badge info
  const currentModeInfo = MEASUREMENT_MODE_INFO[measurementMode]
  const showModeBadge = measurementMode !== "standard"

  return (
    <div
      className="flex flex-col h-full bg-[var(--inst-bg)] text-[var(--inst-text)] font-mono select-none overflow-hidden"
      style={{ maxWidth: 600, margin: "0 auto" }}
    >
      {/* ===== HEADER BAR ===== */}
      <div className="flex-shrink-0 flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-alt)] border-b border-[var(--inst-border)]">
        {/* Left: Model name */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold tracking-widest text-[var(--inst-accent)]">UT-5000</span>
          <div className="h-3 w-px bg-[var(--inst-tag-bg)]" />
          {/* Mode indicator */}
          <div className="flex gap-0.5">
            <button
              onClick={() => setMode("THK")}
              className={`px-2 py-0.5 text-[10px] font-bold rounded-sm transition-colors ${
                mode === "THK"
                  ? "bg-[var(--inst-accent)] text-[var(--inst-bg)]"
                  : "bg-[var(--inst-badge-bg)] text-[var(--inst-text-dim)] hover:text-[var(--inst-text)]"
              }`}
            >
              THK
            </button>
            <button
              onClick={() => setMode("FD")}
              className={`px-2 py-0.5 text-[10px] font-bold rounded-sm transition-colors ${
                mode === "FD"
                  ? "bg-[var(--inst-accent)] text-[var(--inst-bg)]"
                  : "bg-[var(--inst-badge-bg)] text-[var(--inst-text-dim)] hover:text-[var(--inst-text)]"
              }`}
            >
              FD
            </button>
          </div>
          {/* Measurement mode badge */}
          {showModeBadge && (
            <>
              <div className="h-3 w-px bg-[var(--inst-tag-bg)]" />
              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded-sm bg-[var(--inst-tag-bg)] text-[var(--inst-accent)]">
                {currentModeInfo.shortName}
              </span>
            </>
          )}
        </div>

        {/* Right: Status icons */}
        <div className="flex items-center gap-2 text-[10px]">
          {frozen && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-error-bg)] text-[var(--inst-error)] font-bold animate-pulse">
              FREEZE
            </span>
          )}
          {peakHold && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold">
              PEAK
            </span>
          )}
          {(minMaxActive || measurementMode === "min-max") && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-blue-bg)] text-[var(--inst-blue)] font-bold">
              M/M
            </span>
          )}
          {measurementMode === "echo-echo" && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold">
              E-E
            </span>
          )}
          {measurementMode === "rate" && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-green-bg)] text-[var(--inst-green)] font-bold">
              RATE
            </span>
          )}
          {(measurementMode === "through-coat" || measurementMode === "thru-coat-plus") && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-purple-bg)] text-[var(--inst-purple)] font-bold">
              {measurementMode === "thru-coat-plus" ? "TC+" : "T-CT"}
            </span>
          )}
          {anyAlarm && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--inst-error-bg)] text-[var(--inst-error)] font-bold animate-pulse">
              {alarmState.lo ? "LO" : "HI"} ALARM
            </span>
          )}
          {/* Battery */}
          <div className="flex items-center gap-0.5">
            <div className="relative w-6 h-3 rounded-sm border border-[var(--inst-text-dim)] bg-[var(--inst-bg)]">
              <div
                className="absolute top-0.5 left-0.5 h-1.5 rounded-[1px] bg-[var(--inst-accent)]"
                style={{ width: `${(batteryLevel / 100) * 18}px` }}
              />
            </div>
            <span className="text-[9px] text-[var(--inst-text-muted)]">{batteryLevel}%</span>
          </div>
        </div>
      </div>

      {/* ===== MEASUREMENT READOUT BAR ===== */}
      <div
        className={`flex-shrink-0 px-3 py-2 border-b transition-colors ${
          anyAlarm
            ? "bg-[var(--inst-error-bg)] border-[var(--inst-error-bg)]"
            : "bg-[var(--inst-bg-panel)] border-[var(--inst-border)]"
        }`}
      >
        <div className="flex items-baseline justify-between">
          {/* Primary reading */}
          <div className="flex items-baseline gap-1.5">
            {viewMode === "digits" || mode === "THK" ? (
              <>
                <span
                  className={`text-3xl font-bold tabular-nums tracking-tight ${
                    thicknessMeas.stability === "STABLE"
                      ? "text-[var(--inst-accent-bright)]"
                      : thicknessMeas.stability === "UNSTABLE"
                        ? "text-[var(--inst-warning)]"
                        : "text-[var(--inst-readout-los)]"
                  }`}
                >
                  {thicknessMeas.stable
                    ? formatValue(toDisplay(displayedThickness), decimals)
                    : "---"}
                </span>
                <span className="text-sm text-[var(--inst-text-muted)]">{unitLabel}</span>
              </>
            ) : (
              <>
                <span className="text-3xl font-bold tabular-nums tracking-tight text-[var(--inst-accent-bright)]">
                  {gateAMeas.triggered
                    ? formatValue(gateAMeas.peakAmplitude, 1)
                    : "---"}
                </span>
                <span className="text-sm text-[var(--inst-text-muted)]">% FSH</span>
              </>
            )}
          </div>

          {/* Right side: mode-specific readings */}
          <div className="flex flex-col items-end gap-0.5">
            {/* Tolerance / stability indicator */}
            <div className="flex items-center gap-2 text-[10px]">
              <span className="text-[var(--inst-text-muted)]">
                {"\u00b1"}0.0{units === "mm" ? "1" : "001"}
              </span>
              <span
                className={`px-1.5 py-0 rounded-sm font-bold ${
                  thicknessMeas.stability === "STABLE"
                    ? "bg-[var(--inst-accent)]/15 text-[var(--inst-accent)]"
                    : thicknessMeas.stability === "UNSTABLE"
                      ? "bg-[var(--inst-unstable-bg)] text-[var(--inst-warning)]"
                      : "bg-[var(--inst-los-bg)] text-[var(--inst-readout-los)]"
                }`}
              >
                {thicknessMeas.stability}
              </span>
            </div>
            {/* Amp & gain */}
            <div className="flex items-center gap-3 text-[10px] text-[var(--inst-text-muted)]">
              <span>
                Amp: <span className="text-[var(--inst-text-secondary)]">{formatValue(thicknessMeas.amplitude, 0)}%</span> FSH
              </span>
              <span>
                Gain: <span className="text-[var(--inst-text-secondary)]">{formatValue(signal.gain, 1)}</span>dB
              </span>
            </div>
            {/* Mode-specific readout */}
            {renderModeSpecificReadout()}
          </div>
        </div>

        {/* Gate A/B quick readouts (flaw detector mode) */}
        {mode === "FD" && (
          <div className="flex gap-4 mt-1 text-[10px]">
            {gateA.enabled && (
              <span>
                <span className="text-[var(--inst-warning)]">GA:</span>{" "}
                {gateAMeas.triggered ? (
                  <>
                    <span className="text-[var(--inst-text-secondary)]">{formatValue(toDisplay(gateAMeas.thickness), decimals)}{unitLabel}</span>
                    {" "}
                    <span className="text-[var(--inst-text-muted)]">{formatValue(gateAMeas.peakAmplitude, 1)}%</span>
                  </>
                ) : (
                  <span className="text-[var(--inst-readout-los)]">---</span>
                )}
              </span>
            )}
            {gateB.enabled && (
              <span>
                <span className="text-[var(--inst-blue)]">GB:</span>{" "}
                {gateBMeas.triggered ? (
                  <>
                    <span className="text-[var(--inst-text-secondary)]">{formatValue(toDisplay(gateBMeas.thickness), decimals)}{unitLabel}</span>
                    {" "}
                    <span className="text-[var(--inst-text-muted)]">{formatValue(gateBMeas.peakAmplitude, 1)}%</span>
                  </>
                ) : (
                  <span className="text-[var(--inst-readout-los)]">---</span>
                )}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ===== A-SCAN / DISPLAY AREA (dominant) ===== */}
      <div className="flex-1 min-h-0 relative">
        {viewMode === "digits" ? (
          // DIGITS view: enormous thickness readout only
          <div className="flex items-center justify-center h-full bg-[var(--inst-bg)]">
            <div className="text-center">
              <span
                className={`text-[80px] leading-none font-bold tabular-nums ${
                  thicknessMeas.stability === "STABLE"
                    ? "text-[var(--inst-accent-bright)]"
                    : thicknessMeas.stability === "UNSTABLE"
                      ? "text-[var(--inst-warning)]"
                      : "text-[var(--inst-hint-text)]"
                }`}
              >
                {thicknessMeas.stable
                  ? formatValue(toDisplay(displayedThickness), decimals)
                  : "---"}
              </span>
              <div className="text-xl text-[var(--inst-text-muted)] mt-1">{unitLabel}</div>
              {/* Mode label in digits view */}
              {showModeBadge && (
                <div className="mt-2 text-sm text-[var(--inst-text-muted)]">
                  <span className="px-2 py-1 rounded bg-[var(--inst-tag-bg)] text-[var(--inst-accent)] font-bold">
                    {currentModeInfo.name} Mode
                  </span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-center gap-4 text-xs text-[var(--inst-text-muted)]">
                <span
                  className={`px-2 py-1 rounded ${
                    thicknessMeas.stability === "STABLE"
                      ? "bg-[var(--inst-accent)]/10 text-[var(--inst-accent)]"
                      : thicknessMeas.stability === "UNSTABLE"
                        ? "bg-[var(--inst-unstable-bg)] text-[var(--inst-warning)]"
                        : "bg-[var(--inst-los-bg)] text-[var(--inst-readout-los)]"
                  }`}
                >
                  {thicknessMeas.stability}
                </span>
                <span>Amp: {formatValue(thicknessMeas.amplitude, 0)}%</span>
              </div>
              {/* Min/Max in digits view */}
              {(minMaxActive || measurementMode === "min-max") && minThickness !== null && maxThickness !== null && (
                <div className="mt-4 flex justify-center gap-8 text-base">
                  <span>
                    <span className="text-[var(--inst-blue)]">MIN</span>{" "}
                    <span className="text-[var(--inst-accent-bright)]">{formatValue(toDisplay(minThickness), decimals)}</span>
                  </span>
                  <span>
                    <span className="text-[var(--inst-error)]">MAX</span>{" "}
                    <span className="text-[var(--inst-accent-bright)]">{formatValue(toDisplay(maxThickness), decimals)}</span>
                  </span>
                </div>
              )}
              {/* Differential in digits view */}
              {measurementMode === "differential" && differentialValue !== null && (
                <div className="mt-4 flex justify-center gap-6 text-base">
                  <span>
                    <span className="text-[var(--inst-text-muted)]">REF</span>{" "}
                    <span className="text-[var(--inst-text-secondary)]">
                      {referenceThickness !== null ? formatValue(toDisplay(referenceThickness), decimals) : "---"}
                    </span>
                  </span>
                  <span>
                    <span className="text-[var(--inst-text-muted)]">DIFF</span>{" "}
                    <span className={differentialValue >= 0 ? "text-[var(--inst-accent)]" : "text-[var(--inst-error)]"}>
                      {differentialValue >= 0 ? "+" : ""}{formatValue(toDisplay(differentialValue), decimals)}
                    </span>
                  </span>
                  {differentialPercent !== null && (
                    <span className={differentialPercent >= 0 ? "text-[var(--inst-accent)]" : "text-[var(--inst-error)]"}>
                      {differentialPercent >= 0 ? "+" : ""}{formatValue(differentialPercent, 1)}%
                    </span>
                  )}
                </div>
              )}
              {/* Rate in digits view */}
              {measurementMode === "rate" && (
                <div className="mt-4 flex justify-center gap-4 text-base">
                  <span className="text-[var(--inst-text-muted)]">RATE</span>
                  <span className={rateTrend === "up" ? "text-[var(--inst-accent)]" : rateTrend === "down" ? "text-[var(--inst-error)]" : "text-[var(--inst-warning)]"}>
                    {rateTrend === "up" ? "\u2191" : rateTrend === "down" ? "\u2193" : "\u2194"}
                    {" "}{formatValue(toDisplay(Math.abs(rateValue)), decimals)} {rateUnitLabel}
                  </span>
                </div>
              )}
              {/* Through-coat in digits view */}
              {(measurementMode === "through-coat" || measurementMode === "thru-coat-plus") && throughCoatMeas.valid && (
                <div className="mt-4 flex justify-center gap-6 text-base">
                  <span>
                    <span className="text-[var(--inst-text-muted)]">SUB</span>{" "}
                    <span className="text-[var(--inst-accent-bright)]">{formatValue(toDisplay(throughCoatMeas.substrate), decimals)}</span>
                  </span>
                  <span>
                    <span className="text-[var(--inst-text-muted)]">COAT</span>{" "}
                    <span className="text-[var(--inst-purple)]">{formatValue(toDisplay(throughCoatMeas.coating), decimals)}</span>
                  </span>
                  {measurementMode === "thru-coat-plus" && (
                    <span>
                      <span className="text-[var(--inst-text-muted)]">TOT</span>{" "}
                      <span className="text-[var(--inst-text-secondary)]">{formatValue(toDisplay(throughCoatMeas.total), decimals)}</span>
                    </span>
                  )}
                </div>
              )}
              {/* Echo-echo in digits view */}
              {measurementMode === "echo-echo" && echoEchoMeas.valid && (
                <div className="mt-4 flex justify-center gap-6 text-base">
                  <span>
                    <span className="text-[var(--inst-warning)]">E-E</span>{" "}
                    <span className="text-[var(--inst-accent-bright)]">{formatValue(toDisplay(echoEchoMeas.substrate), decimals)}</span>
                  </span>
                  <span className="text-sm text-[var(--inst-text-muted)]">
                    Gate Sep: {formatValue(echoEchoMeas.gateSeparation, 2)} {"\u00b5s"}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : viewMode === "a+b-scan" ? (
          // A+B split view
          <div className="flex flex-col h-full">
            <div className="flex-1 min-h-0">
              <AScanDisplay
                waveform={waveform}
                signal={signal}
                gateA={gateA.enabled ? gateA : undefined}
                gateB={(mode === "FD" || measurementMode === "echo-echo") && gateB.enabled ? gateB : undefined}
                frozen={frozen}
                peakHold={peakHold}
                rectification={signal.rectification}
                effectiveVelocity={effectiveVelocity}
                units={units}
                showPersistence={persistence}
              />
            </div>
            <div className="h-[120px] flex-shrink-0 border-t border-[var(--inst-border)]">
              <BScanDisplay
                waveform={waveform}
                signal={signal}
                effectiveVelocity={effectiveVelocity}
                units={units}
                gateA={gateA.enabled ? gateA : undefined}
                frozen={frozen}
                scanPosition={scanPosition}
                colorPalette={bScanPalette}
                thickness={thicknessMeas.thickness}
              />
            </div>
          </div>
        ) : viewMode === "b-scan" ? (
          // Full B-scan
          <div className="h-full">
            <BScanDisplay
              waveform={waveform}
              signal={signal}
              effectiveVelocity={effectiveVelocity}
              units={units}
              gateA={gateA.enabled ? gateA : undefined}
              frozen={frozen}
              scanPosition={scanPosition}
              colorPalette={bScanPalette}
              thickness={thicknessMeas.thickness}
            />
          </div>
        ) : (
          // Default: full A-scan
          <AScanDisplay
            waveform={waveform}
            signal={signal}
            gateA={gateA.enabled ? gateA : undefined}
            gateB={(mode === "FD" || measurementMode === "echo-echo") && gateB.enabled ? gateB : undefined}
            frozen={frozen}
            peakHold={peakHold}
            rectification={signal.rectification}
            effectiveVelocity={effectiveVelocity}
            units={units}
            rejectLevel={signal.reject}
            showPersistence={persistence}
          />
        )}
      </div>

      {/* ===== SOFTKEY BAR ===== */}
      <div className="flex-shrink-0 flex border-t border-[var(--inst-border)] bg-[var(--inst-bg-alt)]">
        {softkeyLabels.map((label, i) => (
          <button
            key={i}
            onClick={() => handleSoftkey(i)}
            disabled={!label}
            className={`flex-1 py-2 text-[11px] font-bold tracking-wide border-r last:border-r-0 border-[var(--inst-border)] transition-colors ${
              label
                ? "text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] active:bg-[var(--inst-accent)]/10"
                : "text-[var(--inst-hint-text)]"
            } ${
              // Highlight the currently active top menu
              !activeTopMenu && label === "MENU" ? "" :
              !activeTopMenu && label === "VIEW" ? "" :
              !activeTopMenu && label === "MEAS" ? "" :
              !activeTopMenu && label === "SETUP" ? "" :
              ""
            }`}
          >
            {label || "\u00a0"}
          </button>
        ))}
      </div>

      {/* ===== MENU/PARAMETER AREA ===== */}
      <div className="flex-shrink-0 bg-[var(--inst-bg-panel)] border-t border-[var(--inst-border)]" style={{ minHeight: 100 }}>
        {/* Breadcrumb */}
        {activeTopMenu && (
          <div className="flex items-center justify-between px-3 py-1 border-b border-[var(--inst-border)]/50">
            <span className="text-[10px] text-[var(--inst-text-muted)] tracking-wide">{breadcrumb}</span>
            <button
              onClick={() => {
                if (menuSubmenu || measSubmenu || setupSubmenu) {
                  setMenuSubmenu(null)
                  setMeasSubmenu(null)
                  setSetupSubmenu(null)
                  setActiveParamIndex(0)
                } else {
                  setActiveTopMenu(null)
                }
              }}
              className="text-[10px] text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-1.5 py-0.5 rounded-sm hover:bg-[var(--inst-hover)]"
            >
              {menuSubmenu || measSubmenu || setupSubmenu ? "\u2190 BACK" : "\u2715 CLOSE"}
            </button>
          </div>
        )}

        {/* Parameter list */}
        <div className="px-3 py-1.5">
          {!activeTopMenu ? (
            // No menu open: show quick status
            <div className="grid grid-cols-4 gap-2 text-center">
              <QuickParam label="Gain" value={`${formatValue(signal.gain, 1)} dB`} />
              <QuickParam label="Range" value={`${formatValue(signal.range, 0)} ${unitLabel}`} />
              <QuickParam label="Vel" value={`${formatValue(material.velocity, 0)}`} unit="m/s" />
              <QuickParam label="Mode" value={currentModeInfo.shortName} />
            </div>
          ) : (
            // Show menu parameters
            <div className="space-y-0.5">
              {menuParams.map((param, i) => (
                <div
                  key={param.label}
                  onClick={() => setActiveParamIndex(i)}
                  className={`flex items-center justify-between px-2 py-1 rounded-sm cursor-pointer transition-colors ${
                    i === activeParamIndex
                      ? "bg-[var(--inst-accent)]/10 text-[var(--inst-accent-bright)]"
                      : "text-[var(--inst-text-secondary)] hover:bg-[var(--inst-badge-bg)]"
                  }`}
                >
                  <span className="text-[11px] font-medium">{param.label}</span>
                  <div className="flex items-center gap-1">
                    {i === activeParamIndex && (
                      <span className="text-[9px] text-[var(--inst-text-muted)]">{"\u25c0 \u25b6"}</span>
                    )}
                    <span className="text-[11px] font-bold tabular-nums">{param.value}</span>
                    {param.unit && (
                      <span className="text-[9px] text-[var(--inst-text-muted)]">{param.unit}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Keyboard hints (bottom) */}
        <div className="flex items-center justify-between px-3 py-1 border-t border-[var(--inst-border)]/30 text-[9px] text-[var(--inst-hint-text)]">
          <span>Keys: 1-4 Softkeys | {"\u2191\u2193"} Select | {"\u2190\u2192"} Adjust | ESC Back | F Freeze</span>
          <span>
            {signal.rectification === "rf" ? "RF" : signal.rectification === "half-wave" ? "HALF+" : "FULL"}{" "}
            | {transducer.waveMode === "longitudinal" ? "L" : "S"}-wave
            | {currentModeInfo.shortName}
          </span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function QuickParam({
  label,
  value,
  unit,
}: {
  label: string
  value: string
  unit?: string
}) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[9px] text-[var(--inst-text-muted)] uppercase tracking-wider">{label}</span>
      <span className="text-[11px] text-[var(--inst-text)] font-bold tabular-nums">
        {value}
        {unit && <span className="text-[9px] text-[var(--inst-text-muted)] ml-0.5">{unit}</span>}
      </span>
    </div>
  )
}
