"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import type {
  SignalConfig,
  MaterialConfig,
  TransducerConfig,
  GateConfig,
} from "@/lib/ut-signal"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ViewMode = "a-scan" | "a+b" | "a+c" | "b-scan" | "c-scan" | "digits"

export interface SoftkeyMenuProps {
  signal: SignalConfig
  onSignalChange: (s: SignalConfig) => void
  material: MaterialConfig
  onMaterialChange: (m: MaterialConfig) => void
  transducer: TransducerConfig
  onTransducerChange: (t: TransducerConfig) => void
  gateA: GateConfig
  onGateAChange: (g: GateConfig) => void
  gateB: GateConfig
  onGateBChange: (g: GateConfig) => void
  currentView: ViewMode
  onViewChange: (v: ViewMode) => void
  mode: "thickness" | "flaw-detector"
  onModeChange: (m: "thickness" | "flaw-detector") => void
  units: "mm" | "in"
  onUnitsChange: (u: "mm" | "in") => void
  frozen: boolean
  onFreezeToggle: () => void
  peakHold: boolean
  onPeakHoldToggle: () => void
}

// ---------------------------------------------------------------------------
// Parameter definition helpers
// ---------------------------------------------------------------------------

interface NumericParam {
  kind: "numeric"
  label: string
  unit: string
  get: () => number
  set: (v: number) => void
  min: number
  max: number
  step: number        // default step for Left/Right
  fineStep?: number   // holding Shift
  coarseStep?: number // holding Ctrl
  decimals: number
}

interface BooleanParam {
  kind: "boolean"
  label: string
  unit: ""
  get: () => boolean
  set: (v: boolean) => void
}

interface EnumParam<T extends string = string> {
  kind: "enum"
  label: string
  unit: ""
  options: { value: T; label: string }[]
  get: () => T
  set: (v: T) => void
}

type ParamDef = NumericParam | BooleanParam | EnumParam

// ---------------------------------------------------------------------------
// Menu node definition
// ---------------------------------------------------------------------------

interface MenuSubmenu {
  type: "submenu"
  label: string
  children: MenuNode[]
}

interface MenuAction {
  type: "action"
  label: string
  action: () => void
}

interface MenuParamList {
  type: "params"
  label: string
  params: ParamDef[]
}

type MenuNode = MenuSubmenu | MenuAction | MenuParamList

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SoftkeyMenu({
  signal,
  onSignalChange,
  material,
  onMaterialChange,
  transducer,
  onTransducerChange,
  gateA,
  onGateAChange,
  gateB,
  onGateBChange,
  currentView,
  onViewChange,
  mode,
  onModeChange,
  units,
  onUnitsChange,
  frozen,
  onFreezeToggle,
  peakHold,
  onPeakHoldToggle,
}: SoftkeyMenuProps) {
  // ---------------------------------------------------
  // State: navigation stack
  // ---------------------------------------------------
  // Each entry is { node, selectedIndex }
  // Empty stack = top-level "main bar" shown

  const [menuStack, setMenuStack] = useState<
    { node: MenuSubmenu | MenuParamList; selectedIndex: number }[]
  >([])
  const [selectedSoftkey, setSelectedSoftkey] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // ---------------------------------------------------
  // Helpers to update configs immutably
  // ---------------------------------------------------
  const updateSignal = useCallback(
    (patch: Partial<SignalConfig>) => onSignalChange({ ...signal, ...patch }),
    [signal, onSignalChange],
  )
  const updateMaterial = useCallback(
    (patch: Partial<MaterialConfig>) => onMaterialChange({ ...material, ...patch }),
    [material, onMaterialChange],
  )
  const updateTransducer = useCallback(
    (patch: Partial<TransducerConfig>) => onTransducerChange({ ...transducer, ...patch }),
    [transducer, onTransducerChange],
  )
  const updateGateA = useCallback(
    (patch: Partial<GateConfig>) => onGateAChange({ ...gateA, ...patch }),
    [gateA, onGateAChange],
  )
  const updateGateB = useCallback(
    (patch: Partial<GateConfig>) => onGateBChange({ ...gateB, ...patch }),
    [gateB, onGateBChange],
  )

  // ---------------------------------------------------
  // Build the full menu tree (rebuilt on every render
  // because param getters close over current state)
  // ---------------------------------------------------

  const basicParams: ParamDef[] = [
    {
      kind: "numeric",
      label: "GAIN",
      unit: "dB",
      get: () => signal.gain,
      set: (v) => updateSignal({ gain: v }),
      min: 0,
      max: 110,
      step: 1,
      fineStep: 0.1,
      coarseStep: 6,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "RANGE",
      unit: units,
      get: () => (units === "in" ? signal.range / 25.4 : signal.range),
      set: (v) => updateSignal({ range: units === "in" ? v * 25.4 : v }),
      min: 1,
      max: units === "in" ? 20 : 500,
      step: units === "in" ? 0.1 : 1,
      fineStep: units === "in" ? 0.01 : 0.5,
      coarseStep: units === "in" ? 1 : 10,
      decimals: units === "in" ? 2 : 1,
    },
    {
      kind: "numeric",
      label: "DELAY",
      unit: "\u00B5s",
      get: () => signal.delay,
      set: (v) => updateSignal({ delay: v }),
      min: 0,
      max: 100,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 5,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "VELOCITY",
      unit: "m/s",
      get: () => material.velocity,
      set: (v) => updateMaterial({ velocity: v }),
      min: 1000,
      max: 12000,
      step: 10,
      fineStep: 1,
      coarseStep: 100,
      decimals: 0,
    },
  ]

  const pulserParams: ParamDef[] = [
    {
      kind: "enum",
      label: "ENERGY",
      unit: "",
      options: [
        { value: "low", label: "LOW" },
        { value: "medium", label: "MEDIUM" },
        { value: "high", label: "HIGH" },
      ],
      get: () => signal.pulserEnergy,
      set: (v) => updateSignal({ pulserEnergy: v as "low" | "medium" | "high" }),
    },
    {
      kind: "numeric",
      label: "PRF",
      unit: "Hz",
      get: () => signal.prf,
      set: (v) => updateSignal({ prf: v }),
      min: 50,
      max: 5000,
      step: 50,
      fineStep: 10,
      coarseStep: 500,
      decimals: 0,
    },
  ]

  const receiverParams: ParamDef[] = [
    {
      kind: "enum",
      label: "RECTIFY",
      unit: "",
      options: [
        { value: "rf", label: "RF" },
        { value: "half-wave", label: "HALF+" },
        { value: "full-wave", label: "FULL" },
      ],
      get: () => signal.rectification,
      set: (v) => updateSignal({ rectification: v as "rf" | "half-wave" | "full-wave" }),
    },
    {
      kind: "numeric",
      label: "NOISE FLR",
      unit: "%",
      get: () => signal.noiseFloor * 100,
      set: (v) => updateSignal({ noiseFloor: v / 100 }),
      min: 0,
      max: 10,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 1,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "REJECT",
      unit: "% FSH",
      get: () => signal.reject ?? 0,
      set: (v) => updateSignal({ reject: v }),
      min: 0,
      max: 80,
      step: 1,
      fineStep: 1,
      coarseStep: 5,
      decimals: 0,
    },
  ]

  const makeGateParams = (
    gate: GateConfig,
    updateGate: (patch: Partial<GateConfig>) => void,
    label: string,
  ): ParamDef[] => [
    {
      kind: "boolean",
      label: "ENABLE",
      unit: "",
      get: () => gate.enabled,
      set: (v) => updateGate({ enabled: v }),
    },
    {
      kind: "numeric",
      label: "START",
      unit: "\u00B5s",
      get: () => gate.start,
      set: (v) => updateGate({ start: v }),
      min: 0,
      max: 200,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 5,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "WIDTH",
      unit: "\u00B5s",
      get: () => gate.width,
      set: (v) => updateGate({ width: v }),
      min: 0.5,
      max: 100,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 5,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "THRESHOLD",
      unit: "% FSH",
      get: () => gate.threshold,
      set: (v) => updateGate({ threshold: v }),
      min: 1,
      max: 99,
      step: 1,
      fineStep: 1,
      coarseStep: 5,
      decimals: 0,
    },
    {
      kind: "enum",
      label: "MODE",
      unit: "",
      options: [
        { value: "peak", label: "PEAK" },
        { value: "first-crossing", label: "EDGE" },
        { value: "max-peak", label: "MAX" },
      ],
      get: () => gate.mode,
      set: (v) => updateGate({ mode: v as GateConfig["mode"] }),
    },
  ]

  // ---------------------------------------------------------------------------
  // Material velocity lookup table (Thickness Gauge style)
  // Velocities in m/s for longitudinal wave mode at 20 deg C
  // ---------------------------------------------------------------------------
  const materialVelocityTable: Record<string, number> = {
    steel: 5900,
    aluminum: 6320,
    copper: 4700,
    titanium: 6100,
    "stainless-steel": 5800,
    "cast-iron": 4600,
    plastic: 2400,
    glass: 5640,
    water: 1480,
    custom: material.velocity,
  }

  // Infer current material type from velocity (best-match)
  const inferMaterialType = (): string => {
    let best = "custom"
    let bestDiff = Infinity
    for (const [key, vel] of Object.entries(materialVelocityTable)) {
      if (key === "custom") continue
      const diff = Math.abs(vel - material.velocity)
      if (diff < bestDiff) {
        bestDiff = diff
        best = key
      }
    }
    // If velocity doesn't closely match any preset, call it custom
    return bestDiff < 50 ? best : "custom"
  }

  // ---------------------------------------------------------------------------
  // SETUP > MATERIAL (Thickness Gauge style)
  // ---------------------------------------------------------------------------
  const materialParams: ParamDef[] = [
    {
      kind: "enum",
      label: "MATL TYPE",
      unit: "",
      options: [
        { value: "steel", label: "STEEL" },
        { value: "aluminum", label: "ALUMINUM" },
        { value: "copper", label: "COPPER" },
        { value: "titanium", label: "TITANIUM" },
        { value: "stainless-steel", label: "STAINLESS" },
        { value: "cast-iron", label: "CAST IRON" },
        { value: "plastic", label: "PLASTIC" },
        { value: "glass", label: "GLASS" },
        { value: "water", label: "WATER" },
        { value: "custom", label: "CUSTOM" },
      ],
      get: () => inferMaterialType(),
      set: (v) => {
        const vel = materialVelocityTable[v]
        if (vel !== undefined && v !== "custom") {
          updateMaterial({ velocity: vel })
        }
      },
    },
    {
      kind: "numeric",
      label: "VELOCITY",
      unit: units === "in" ? "in/\u00B5s" : "m/s",
      get: () => (units === "in" ? material.velocity / 25400 : material.velocity),
      set: (v) => updateMaterial({ velocity: units === "in" ? v * 25400 : v }),
      min: units === "in" ? 0.0394 : 1000,
      max: units === "in" ? 0.472 : 12000,
      step: units === "in" ? 0.0001 : 10,
      fineStep: units === "in" ? 0.00001 : 1,
      coarseStep: units === "in" ? 0.001 : 100,
      decimals: units === "in" ? 5 : 0,
    },
    {
      kind: "numeric",
      label: "NOMINAL THK",
      unit: units,
      get: () => (units === "in" ? material.thickness / 25.4 : material.thickness),
      set: (v) => updateMaterial({ thickness: units === "in" ? v * 25.4 : v }),
      min: 0.1,
      max: units === "in" ? 20 : 500,
      step: units === "in" ? 0.001 : 0.1,
      fineStep: units === "in" ? 0.0001 : 0.01,
      coarseStep: units === "in" ? 0.01 : 1,
      decimals: units === "in" ? 4 : 2,
    },
    {
      kind: "numeric",
      label: "ATTEN",
      unit: units === "in" ? "dB/in" : "dB/mm",
      get: () => (units === "in" ? material.attenuation * 25.4 : material.attenuation),
      set: (v) => updateMaterial({ attenuation: units === "in" ? v / 25.4 : v }),
      min: 0,
      max: units === "in" ? 12.7 : 0.5,
      step: units === "in" ? 0.01 : 0.001,
      fineStep: units === "in" ? 0.001 : 0.0001,
      coarseStep: units === "in" ? 0.1 : 0.01,
      decimals: units === "in" ? 3 : 4,
    },
    {
      kind: "numeric",
      label: "TEMP",
      unit: "\u00B0C",
      get: () => material.temperature ?? 20,
      set: (v) => {
        // Auto-correct velocity for temperature change
        const tempCoeff = material.temperatureCoefficient ?? -0.55
        const oldTemp = material.temperature ?? 20
        const deltaV = tempCoeff * (v - oldTemp)
        updateMaterial({
          temperature: v,
          velocity: material.velocity + deltaV,
        })
      },
      min: -40,
      max: 400,
      step: 1,
      fineStep: 0.5,
      coarseStep: 10,
      decimals: 1,
    },
    {
      kind: "boolean",
      label: "V-PATH COR",
      unit: "",
      get: () => signal.curvedSurface?.enabled ?? false,
      set: (v) =>
        updateSignal({
          curvedSurface: {
            enabled: v,
            outerDiameter: signal.curvedSurface?.outerDiameter ?? 100,
            direction: signal.curvedSurface?.direction ?? "convex",
          },
        }),
    },
  ]

  // ---------------------------------------------------------------------------
  // SETUP > PROBE (Thickness Gauge style)
  // ---------------------------------------------------------------------------

  // Infer probe type from transducer config
  const inferProbeType = (): string => {
    if (signal.angleCorrection && signal.angleCorrection > 0) return "angle-beam"
    if (signal.receiverMode === "dual") return "dual-element"
    if (transducer.wearPlateThickness && transducer.wearPlateThickness > 0) return "delay-line"
    if (signal.receiverMode === "thru") return "immersion"
    return "contact"
  }

  // Calculate refracted angle using Snell's law
  // wedge velocity (perspex) ~ 2730 m/s, material velocity from current material
  const calcRefractedAngle = (wedgeAngleDeg: number): number => {
    const wedgeVelocity = 2730 // perspex m/s
    const matVelocity = material.velocity
    const sinRefracted = (matVelocity / wedgeVelocity) * Math.sin((wedgeAngleDeg * Math.PI) / 180)
    if (sinRefracted >= 1) return 90 // total internal reflection
    return Math.round((Math.asin(sinRefracted) * 180) / Math.PI * 10) / 10
  }

  const probeParams: ParamDef[] = [
    {
      kind: "enum",
      label: "PROBE TYPE",
      unit: "",
      options: [
        { value: "contact", label: "CONTACT" },
        { value: "delay-line", label: "DELAY LINE" },
        { value: "dual-element", label: "DUAL ELEM" },
        { value: "immersion", label: "IMMERSION" },
        { value: "angle-beam", label: "ANGLE BEAM" },
      ],
      get: () => inferProbeType(),
      set: (v) => {
        switch (v) {
          case "contact":
            updateSignal({ receiverMode: "pe", angleCorrection: 0 })
            updateTransducer({ wearPlateThickness: 0 })
            break
          case "delay-line":
            updateSignal({ receiverMode: "pe", angleCorrection: 0 })
            updateTransducer({ wearPlateThickness: transducer.wearPlateThickness || 5, wearPlateVelocity: transducer.wearPlateVelocity || 2730 })
            break
          case "dual-element":
            updateSignal({ receiverMode: "dual", angleCorrection: 0 })
            break
          case "immersion":
            updateSignal({ receiverMode: "thru", angleCorrection: 0 })
            break
          case "angle-beam":
            updateSignal({ receiverMode: "pe", angleCorrection: signal.angleCorrection || 45 })
            break
        }
      },
    },
    {
      kind: "numeric",
      label: "FREQUENCY",
      unit: "MHz",
      get: () => transducer.frequency,
      set: (v) => updateTransducer({ frequency: v }),
      min: 0.5,
      max: 25,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 1,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "ELEM SIZE",
      unit: units === "in" ? "in" : "mm",
      get: () => (units === "in" ? transducer.elementSize / 25.4 : transducer.elementSize),
      set: (v) => updateTransducer({ elementSize: units === "in" ? v * 25.4 : v }),
      min: units === "in" ? 0.04 : 1,
      max: units === "in" ? 2 : 50,
      step: units === "in" ? 0.01 : 0.5,
      fineStep: units === "in" ? 0.001 : 0.1,
      coarseStep: units === "in" ? 0.1 : 5,
      decimals: units === "in" ? 3 : 1,
    },
    {
      kind: "numeric",
      label: "DAMPING",
      unit: "\u03A9",
      get: () => transducer.damping,
      set: (v) => updateTransducer({ damping: v }),
      min: 0,
      max: 1,
      step: 0.05,
      fineStep: 0.01,
      coarseStep: 0.1,
      decimals: 2,
    },
    {
      kind: "enum",
      label: "WAVE MODE",
      unit: "",
      options: [
        { value: "longitudinal", label: "LONG" },
        { value: "shear", label: "SHEAR" },
      ],
      get: () => transducer.waveMode,
      set: (v) => updateTransducer({ waveMode: v as "longitudinal" | "shear" }),
    },
    {
      kind: "enum",
      label: "BANDWIDTH",
      unit: "",
      options: [
        { value: "narrow", label: "NARROW" },
        { value: "medium", label: "MEDIUM" },
        { value: "wide", label: "WIDE" },
      ],
      get: () => transducer.bandwidth,
      set: (v) => updateTransducer({ bandwidth: v as "narrow" | "medium" | "wide" }),
    },
    {
      kind: "numeric",
      label: "WEDGE ANGL",
      unit: "\u00B0",
      get: () => {
        // Reverse-calculate wedge angle from refracted angle
        const refAngle = signal.angleCorrection ?? 0
        if (refAngle <= 0) return 0
        const wedgeVelocity = 2730
        const sinWedge = (wedgeVelocity / material.velocity) * Math.sin((refAngle * Math.PI) / 180)
        if (sinWedge >= 1) return 90
        return Math.round((Math.asin(sinWedge) * 180) / Math.PI * 10) / 10
      },
      set: (v) => {
        const refracted = calcRefractedAngle(v)
        updateSignal({ angleCorrection: refracted })
      },
      min: 0,
      max: 90,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 5,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "REFR ANGLE",
      unit: "\u00B0",
      get: () => signal.angleCorrection ?? 0,
      set: (v) => updateSignal({ angleCorrection: v }),
      min: 0,
      max: 90,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 5,
      decimals: 1,
    },
    {
      kind: "numeric",
      label: "ZERO OFFST",
      unit: "\u00B5s",
      get: () => signal.zeroOffset ?? 0,
      set: (v) => updateSignal({ zeroOffset: v }),
      min: 0,
      max: 99.999,
      step: 0.01,
      fineStep: 0.001,
      coarseStep: 0.1,
      decimals: 3,
    },
  ]

  // ---------------------------------------------------------------------------
  // SETUP > CALIBRATION (Flaw Detector style)
  // ---------------------------------------------------------------------------
  const calibrationParams: ParamDef[] = [
    {
      kind: "numeric",
      label: "ZERO CAL",
      unit: "\u00B5s",
      get: () => signal.zeroOffset ?? 0,
      set: (v) => updateSignal({ zeroOffset: v }),
      min: 0,
      max: 99.999,
      step: 0.001,
      fineStep: 0.001,
      coarseStep: 0.01,
      decimals: 3,
    },
    {
      kind: "numeric",
      label: "VEL CAL",
      unit: units === "in" ? "in/\u00B5s" : "m/s",
      get: () => (units === "in" ? material.velocity / 25400 : material.velocity),
      set: (v) => updateMaterial({ velocity: units === "in" ? v * 25400 : v }),
      min: units === "in" ? 0.0394 : 1000,
      max: units === "in" ? 0.472 : 12000,
      step: units === "in" ? 0.0001 : 1,
      fineStep: units === "in" ? 0.00001 : 1,
      coarseStep: units === "in" ? 0.001 : 100,
      decimals: units === "in" ? 5 : 0,
    },
    {
      kind: "numeric",
      label: "SENS CAL",
      unit: "dB",
      get: () => signal.dbRef ?? 0,
      set: (v) => updateSignal({ dbRef: v }),
      min: -20,
      max: 80,
      step: 0.1,
      fineStep: 0.1,
      coarseStep: 6,
      decimals: 1,
    },
    {
      kind: "boolean",
      label: "DAC MODE",
      unit: "",
      get: () => signal.dacEnabled ?? false,
      set: (v) => updateSignal({ dacEnabled: v }),
    },
    {
      kind: "boolean",
      label: "TCG MODE",
      unit: "",
      get: () => false, // TCG state managed externally
      set: () => { /* TCG toggle placeholder - requires TCG setup flow */ },
    },
    {
      kind: "enum",
      label: "AUTO-CAL",
      unit: "",
      options: [
        { value: "off", label: "OFF" },
        { value: "run", label: "RUN" },
      ],
      get: () => "off" as string,
      set: () => { /* Auto-cal procedure placeholder */ },
    },
  ]

  // ---------------------------------------------------------------------------
  // SETUP > DISPLAY (Flaw Detector style)
  // ---------------------------------------------------------------------------
  const displayParams: ParamDef[] = [
    {
      kind: "enum",
      label: "RECTIFY",
      unit: "",
      options: [
        { value: "rf", label: "RF" },
        { value: "half-pos", label: "HALF+" },
        { value: "half-neg", label: "HALF\u2212" },
        { value: "full-wave", label: "FULL" },
      ],
      get: () => {
        // Map internal to display values
        if (signal.rectification === "rf") return "rf"
        if (signal.rectification === "half-wave") return "half-pos"
        return signal.rectification
      },
      set: (v) => {
        const map: Record<string, "rf" | "half-wave" | "full-wave"> = {
          rf: "rf",
          "half-pos": "half-wave",
          "half-neg": "half-wave", // half-neg uses same engine, UI differentiation
          "full-wave": "full-wave",
        }
        updateSignal({ rectification: map[v] ?? "full-wave" })
      },
    },
    {
      kind: "numeric",
      label: "REJECT",
      unit: "% FSH",
      get: () => signal.reject ?? 0,
      set: (v) => updateSignal({ reject: v }),
      min: 0,
      max: 80,
      step: 1,
      fineStep: 1,
      coarseStep: 5,
      decimals: 0,
    },
    {
      kind: "enum",
      label: "DISP MODE",
      unit: "",
      options: [
        { value: "normal", label: "NORMAL" },
        { value: "peak-memory", label: "PEAK MEM" },
        { value: "peak-envelope", label: "PEAK ENV" },
        { value: "fill", label: "FILL" },
      ],
      get: () => signal.displayMode ?? "normal",
      set: (v) => updateSignal({ displayMode: v as "normal" | "peak-memory" | "peak-envelope" | "fill" }),
    },
    {
      kind: "enum",
      label: "GRID",
      unit: "",
      options: [
        { value: "dots", label: "DOTS" },
        { value: "lines", label: "LINES" },
        { value: "off", label: "OFF" },
      ],
      get: () => "lines" as string, // default grid mode
      set: () => { /* Grid mode stored in display preferences */ },
    },
    {
      kind: "boolean",
      label: "PERSIST",
      unit: "",
      get: () => signal.displayMode === "peak-envelope",
      set: (v) => {
        if (v) updateSignal({ displayMode: "peak-envelope" })
        else updateSignal({ displayMode: "normal" })
      },
    },
    {
      kind: "enum",
      label: "COLORS",
      unit: "",
      options: [
        { value: "green", label: "GREEN" },
        { value: "yellow", label: "YELLOW" },
        { value: "white", label: "WHITE" },
        { value: "blue", label: "BLUE" },
      ],
      get: () => "green" as string,
      set: () => { /* Color theme stored in display preferences */ },
    },
    {
      kind: "numeric",
      label: "BRIGHT",
      unit: "%",
      get: () => 75,
      set: () => { /* Brightness stored in display preferences */ },
      min: 0,
      max: 100,
      step: 5,
      fineStep: 1,
      coarseStep: 10,
      decimals: 0,
    },
  ]

  // ---------------------------------------------------------------------------
  // SETUP > ALARM (Flaw Detector style)
  // ---------------------------------------------------------------------------
  const alarmParams: ParamDef[] = [
    {
      kind: "boolean",
      label: "GATE A ALM",
      unit: "",
      get: () => gateA.alarm ?? false,
      set: (v) => updateGateA({ alarm: v }),
    },
    {
      kind: "enum",
      label: "GATE A LGC",
      unit: "",
      options: [
        { value: "positive", label: "POSITIVE" },
        { value: "negative", label: "NEGATIVE" },
      ],
      get: () => gateA.alarmLogic ?? "positive",
      set: (v) => updateGateA({ alarmLogic: v as "positive" | "negative" }),
    },
    {
      kind: "boolean",
      label: "GATE B ALM",
      unit: "",
      get: () => gateB.alarm ?? false,
      set: (v) => updateGateB({ alarm: v }),
    },
    {
      kind: "enum",
      label: "GATE B LGC",
      unit: "",
      options: [
        { value: "positive", label: "POSITIVE" },
        { value: "negative", label: "NEGATIVE" },
      ],
      get: () => gateB.alarmLogic ?? "positive",
      set: (v) => updateGateB({ alarmLogic: v as "positive" | "negative" }),
    },
    {
      kind: "enum",
      label: "ALM OUTPUT",
      unit: "",
      options: [
        { value: "visual", label: "VISUAL" },
        { value: "audio", label: "AUDIO" },
        { value: "both", label: "BOTH" },
      ],
      get: () => "both" as string,
      set: () => { /* Alarm output mode stored in system preferences */ },
    },
    {
      kind: "numeric",
      label: "MIN HOLD",
      unit: "ms",
      get: () => gateA.holdTime ?? 0,
      set: (v) => {
        updateGateA({ holdTime: v })
        updateGateB({ holdTime: v })
      },
      min: 0,
      max: 5000,
      step: 10,
      fineStep: 1,
      coarseStep: 100,
      decimals: 0,
    },
  ]

  // ---------------------------------------------------------------------------
  // SETUP > MEASUREMENTS (Flaw Detector MEAS style)
  // ---------------------------------------------------------------------------
  const measurementParams: ParamDef[] = [
    {
      kind: "enum",
      label: "READING 1",
      unit: "",
      options: [
        { value: "depth", label: "DEPTH" },
        { value: "soundpath", label: "SOUND PATH" },
        { value: "tof", label: "TOF" },
        { value: "amplitude", label: "AMPLITUDE" },
        { value: "none", label: "NONE" },
      ],
      get: () => gateA.measMode ?? "depth",
      set: (v) => updateGateA({ measMode: v as "depth" | "soundpath" | "tof" }),
    },
    {
      kind: "enum",
      label: "READING 2",
      unit: "",
      options: [
        { value: "depth", label: "DEPTH" },
        { value: "soundpath", label: "SOUND PATH" },
        { value: "tof", label: "TOF" },
        { value: "amplitude", label: "AMPLITUDE" },
        { value: "none", label: "NONE" },
      ],
      get: () => gateB.measMode ?? "soundpath",
      set: (v) => updateGateB({ measMode: v as "depth" | "soundpath" | "tof" }),
    },
    {
      kind: "enum",
      label: "READING 3",
      unit: "",
      options: [
        { value: "dac", label: "dB > DAC" },
        { value: "ers", label: "ERS" },
        { value: "none", label: "NONE" },
      ],
      get: () => "none" as string,
      set: () => { /* Reading 3 stored in measurement config */ },
    },
    {
      kind: "enum",
      label: "READING 4",
      unit: "",
      options: [
        { value: "none", label: "NONE" },
      ],
      get: () => "none" as string,
      set: () => { /* Reading 4 reserved */ },
    },
    {
      kind: "enum",
      label: "UNITS",
      unit: "",
      options: [
        { value: "mm", label: "mm" },
        { value: "in", label: "in" },
      ],
      get: () => units,
      set: (v) => onUnitsChange(v as "mm" | "in"),
    },
    {
      kind: "enum",
      label: "VEL UNITS",
      unit: "",
      options: [
        { value: "m/s", label: "m/s" },
        { value: "in/us", label: "in/\u00B5s" },
      ],
      get: () => signal.velocityUnits ?? "m/s",
      set: (v) => updateSignal({ velocityUnits: v as "m/s" | "in/us" }),
    },
    {
      kind: "numeric",
      label: "ANGLE COR",
      unit: "\u00B0",
      get: () => signal.angleCorrection ?? 0,
      set: (v) => updateSignal({ angleCorrection: v }),
      min: 0,
      max: 85,
      step: 0.5,
      fineStep: 0.1,
      coarseStep: 5,
      decimals: 1,
    },
  ]

  // ---------------------------------------------------------------------------
  // SETUP > SYSTEM
  // ---------------------------------------------------------------------------
  const systemParams: ParamDef[] = [
    {
      kind: "enum",
      label: "LANGUAGE",
      unit: "",
      options: [
        { value: "english", label: "ENGLISH" },
      ],
      get: () => "english" as string,
      set: () => { /* Single language support */ },
    },
    {
      kind: "enum",
      label: "DATE/TIME",
      unit: "",
      options: [
        { value: "display", label: new Date().toLocaleDateString() },
      ],
      get: () => "display" as string,
      set: () => { /* Display only */ },
    },
    {
      kind: "enum",
      label: "AUTO-OFF",
      unit: "",
      options: [
        { value: "off", label: "OFF" },
        { value: "5", label: "5 MIN" },
        { value: "10", label: "10 MIN" },
        { value: "30", label: "30 MIN" },
      ],
      get: () => "off" as string,
      set: () => { /* Auto-off timer stored in system preferences */ },
    },
    {
      kind: "boolean",
      label: "KEY CLICK",
      unit: "",
      get: () => true,
      set: () => { /* Key click preference */ },
    },
    {
      kind: "enum",
      label: "ABOUT",
      unit: "",
      options: [
        { value: "info", label: "FW v2.10" },
      ],
      get: () => "info" as string,
      set: () => { /* Display only */ },
    },
    {
      kind: "enum",
      label: "FACTORY RST",
      unit: "",
      options: [
        { value: "no", label: "NO" },
        { value: "confirm", label: "CONFIRM?" },
        { value: "yes", label: "RESET" },
      ],
      get: () => "no" as string,
      set: (v) => {
        if (v === "yes") {
          // Reset to steel defaults
          updateMaterial({ velocity: 5900, thickness: 25, attenuation: 0.04, temperature: 20 })
          updateTransducer({ frequency: 5, elementSize: 10, waveMode: "longitudinal", damping: 0.5, bandwidth: "medium" })
          updateSignal({
            gain: 40, range: 100, delay: 0, noiseFloor: 0.02, rectification: "full-wave",
            prf: 1000, pulserEnergy: "medium", reject: 0, zeroOffset: 0, angleCorrection: 0,
            displayMode: "normal", dacEnabled: false,
          })
          updateGateA({ enabled: false, alarm: false })
          updateGateB({ enabled: false, alarm: false })
        }
      },
    },
  ]

  // ------ MENU tree ------

  const gateSubmenu: MenuSubmenu = {
    type: "submenu",
    label: "GATE",
    children: [
      { type: "params", label: "GATE A", params: makeGateParams(gateA, updateGateA, "A") },
      { type: "params", label: "GATE B", params: makeGateParams(gateB, updateGateB, "B") },
      { type: "params", label: "IF GTE", params: [] }, // placeholder
    ],
  }

  const menuSubmenu: MenuSubmenu = {
    type: "submenu",
    label: "MENU",
    children: [
      { type: "params", label: "BASIC", params: basicParams },
      gateSubmenu,
      { type: "params", label: "PULSER", params: pulserParams },
      { type: "params", label: "RCVR", params: receiverParams },
    ],
  }

  // VIEW pages
  const viewPage1: MenuNode[] = [
    { type: "action", label: "A-SCAN", action: () => { onViewChange("a-scan"); goBack() } },
    { type: "action", label: "A+B", action: () => { onViewChange("a+b"); goBack() } },
    { type: "action", label: "A+C", action: () => { onViewChange("a+c"); goBack() } },
  ]

  const viewPage2: MenuNode[] = [
    { type: "action", label: "B-SCAN", action: () => { onViewChange("b-scan"); goBack() } },
    { type: "action", label: "C-SCAN", action: () => { onViewChange("c-scan"); goBack() } },
    { type: "action", label: "DIGITS", action: () => { onViewChange("digits"); goBack() } },
  ]

  const [viewPage, setViewPage] = useState(0)

  // MEAS pages
  const measPage1: MenuNode[] = [
    {
      type: "action",
      label: "THK",
      action: () => { onModeChange("thickness"); goBack() },
    },
    {
      type: "action",
      label: "MIN/MAX",
      action: () => { /* placeholder */ },
    },
    {
      type: "action",
      label: "DIFF",
      action: () => { /* placeholder */ },
    },
  ]

  const measPage2: MenuNode[] = [
    { type: "action", label: "LOG", action: () => { /* placeholder */ } },
    { type: "action", label: "ALARM", action: () => { /* placeholder */ } },
    { type: "action", label: "CLEAR", action: () => { /* placeholder */ } },
  ]

  const [measPage, setMeasPage] = useState(0)

  // SETUP pages (3 pages of 3 softkeys each, covering 7 submenus + 2 extras)
  const setupPage1: MenuNode[] = [
    { type: "params", label: "MATL", params: materialParams },
    { type: "params", label: "PROBE", params: probeParams },
    { type: "params", label: "CAL", params: calibrationParams },
  ]

  const setupPage2: MenuNode[] = [
    { type: "params", label: "DISPLAY", params: displayParams },
    { type: "params", label: "ALARM", params: alarmParams },
    { type: "params", label: "MEAS", params: measurementParams },
  ]

  const setupPage3: MenuNode[] = [
    { type: "params", label: "SYSTEM", params: systemParams },
    {
      type: "action",
      label: "UNITS",
      action: () => { onUnitsChange(units === "mm" ? "in" : "mm") },
    },
    {
      type: "action",
      label: "\u25C4 FIRST",
      action: () => { setSetupPage(0) },
    },
  ]

  const [setupPage, setSetupPage] = useState(0)

  // ---------------------------------------------------
  // Active softkeys depending on current state
  // ---------------------------------------------------

  type SoftkeyDef = { label: string; action: () => void; active?: boolean }

  const goBack = useCallback(() => {
    setMenuStack((prev) => {
      if (prev.length === 0) return prev
      return prev.slice(0, -1)
    })
    setSelectedSoftkey(null)
  }, [])

  const goBackToRoot = useCallback(() => {
    setMenuStack([])
    setSelectedSoftkey(null)
    setViewPage(0)
    setMeasPage(0)
    setSetupPage(0)
  }, [])

  const pushNode = useCallback((node: MenuSubmenu | MenuParamList) => {
    setMenuStack((prev) => [...prev, { node, selectedIndex: 0 }])
    setSelectedSoftkey(null)
  }, [])

  const setSelectedParam = useCallback((index: number) => {
    setMenuStack((prev) => {
      if (prev.length === 0) return prev
      const copy = [...prev]
      copy[copy.length - 1] = { ...copy[copy.length - 1], selectedIndex: index }
      return copy
    })
  }, [])

  // Current stack head
  const current = menuStack.length > 0 ? menuStack[menuStack.length - 1] : null

  // Determine which "mode" we are in:
  //   - "main" = top-level bar (MENU, VIEW, MEAS, SETUP)
  //   - "view" = view picker
  //   - "meas" = measurement picker
  //   - "setup" = setup picker
  //   - "submenu" = inside a submenu with children softkeys
  //   - "params" = inside a param list with navigation softkeys
  const [topMode, setTopMode] = useState<"main" | "view" | "meas" | "setup">("main")

  // When menuStack is non-empty, we override topMode display
  const isInMenu = menuStack.length > 0

  const softkeys: SoftkeyDef[] = (() => {
    // If we are inside a param list or submenu from the stack
    if (current) {
      const node = current.node

      if (node.type === "params") {
        // Navigation softkeys for parameter list
        return [
          {
            label: "\u25C4 BACK",
            action: goBack,
          },
          {
            label: "\u25B2 UP",
            action: () => {
              const params = node.params
              if (params.length === 0) return
              setSelectedParam(Math.max(0, current.selectedIndex - 1))
            },
          },
          {
            label: "\u25BC DOWN",
            action: () => {
              const params = node.params
              if (params.length === 0) return
              setSelectedParam(Math.min(params.length - 1, current.selectedIndex + 1))
            },
          },
          {
            label: "ENTER",
            action: () => {
              // Toggle booleans, cycle enums on enter
              const params = node.params
              if (params.length === 0) return
              const p = params[current.selectedIndex]
              if (!p) return
              if (p.kind === "boolean") {
                p.set(!p.get())
              } else if (p.kind === "enum") {
                const opts = p.options
                const cur = p.get()
                const idx = opts.findIndex((o) => o.value === cur)
                const next = (idx + 1) % opts.length
                p.set(opts[next].value)
              }
            },
          },
        ]
      }

      if (node.type === "submenu") {
        // Show children as softkeys (max 3) + back
        const children = node.children
        const keys: SoftkeyDef[] = children.slice(0, 3).map((child) => ({
          label: child.type === "submenu" ? child.label : child.type === "params" ? child.label : child.label,
          action: () => {
            if (child.type === "submenu" || child.type === "params") {
              pushNode(child)
            } else if (child.type === "action") {
              child.action()
            }
          },
        }))
        keys.push({ label: "\u25C4 BACK", action: goBack })
        return keys
      }
    }

    // Top-level modes
    if (topMode === "view") {
      const page = viewPage === 0 ? viewPage1 : viewPage2
      const keys: SoftkeyDef[] = page.map((item) => ({
        label: item.type === "action" ? item.label : item.label,
        action: () => {
          if (item.type === "action") {
            item.action()
            setTopMode("main")
          } else if (item.type === "params" || item.type === "submenu") {
            pushNode(item as MenuSubmenu | MenuParamList)
          }
        },
        active: item.type === "action" && (() => {
          const viewMap: Record<string, ViewMode> = {
            "A-SCAN": "a-scan",
            "A+B": "a+b",
            "A+C": "a+c",
            "B-SCAN": "b-scan",
            "C-SCAN": "c-scan",
            "DIGITS": "digits",
          }
          return viewMap[item.label] === currentView
        })(),
      }))
      if (viewPage === 0) {
        keys.push({ label: "MORE \u25BA", action: () => setViewPage(1) })
      } else {
        keys.push({ label: "\u25C4 BACK", action: () => { setViewPage(0); setTopMode("main") } })
      }
      return keys
    }

    if (topMode === "meas") {
      const page = measPage === 0 ? measPage1 : measPage2
      const keys: SoftkeyDef[] = page.map((item) => ({
        label: item.label,
        action: () => {
          if (item.type === "action") {
            item.action()
            setTopMode("main")
          }
        },
      }))
      if (measPage === 0) {
        keys.push({ label: "MORE \u25BA", action: () => setMeasPage(1) })
      } else {
        keys.push({ label: "\u25C4 BACK", action: () => { setMeasPage(0); setTopMode("main") } })
      }
      return keys
    }

    if (topMode === "setup") {
      const setupPages = [setupPage1, setupPage2, setupPage3]
      const page = setupPages[setupPage] ?? setupPage1
      const keys: SoftkeyDef[] = page.map((item) => ({
        label: item.label,
        action: () => {
          if (item.type === "action") {
            item.action()
            // Stay in setup for UNITS toggle and navigation actions
            if (item.label !== "UNITS" && !item.label.includes("FIRST")) setTopMode("main")
          } else if (item.type === "params" || item.type === "submenu") {
            pushNode(item as MenuSubmenu | MenuParamList)
          }
        },
      }))
      if (setupPage < setupPages.length - 1) {
        keys.push({ label: "MORE \u25BA", action: () => setSetupPage(setupPage + 1) })
      } else {
        keys.push({ label: "\u25C4 BACK", action: () => { setSetupPage(0); setTopMode("main") } })
      }
      return keys
    }

    // Default: main bar
    return [
      {
        label: "MENU",
        action: () => {
          setTopMode("main")
          pushNode(menuSubmenu)
        },
      },
      {
        label: "VIEW",
        action: () => {
          setViewPage(0)
          setTopMode("view")
        },
      },
      {
        label: "MEAS",
        action: () => {
          setMeasPage(0)
          setTopMode("meas")
        },
      },
      {
        label: "SETUP",
        action: () => {
          setSetupPage(0)
          setTopMode("setup")
        },
      },
    ]
  })()

  // ---------------------------------------------------
  // Parameter value adjustment
  // ---------------------------------------------------
  const adjustParam = useCallback(
    (direction: 1 | -1, modifiers: { shift?: boolean; ctrl?: boolean } = {}) => {
      if (!current || current.node.type !== "params") return
      const params = current.node.params
      if (params.length === 0) return
      const p = params[current.selectedIndex]
      if (!p) return

      if (p.kind === "numeric") {
        const step = modifiers.ctrl
          ? (p.coarseStep ?? p.step * 10)
          : modifiers.shift
            ? (p.fineStep ?? p.step / 10)
            : p.step
        const raw = p.get() + direction * step
        const clamped = Math.min(p.max, Math.max(p.min, raw))
        p.set(Number(clamped.toFixed(p.decimals + 2))) // avoid float drift
      } else if (p.kind === "boolean") {
        p.set(!p.get())
      } else if (p.kind === "enum") {
        const opts = p.options
        const cur = p.get()
        const idx = opts.findIndex((o) => o.value === cur)
        const next = (idx + direction + opts.length) % opts.length
        p.set(opts[next].value)
      }
    },
    [current],
  )

  // ---------------------------------------------------
  // Keyboard handler
  // ---------------------------------------------------
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // F1-F4 for softkeys
      if (e.key === "F1" || e.key === "F2" || e.key === "F3" || e.key === "F4") {
        e.preventDefault()
        const idx = parseInt(e.key[1]) - 1
        if (softkeys[idx]) {
          setSelectedSoftkey(idx)
          softkeys[idx].action()
          setTimeout(() => setSelectedSoftkey(null), 150)
        }
        return
      }

      // Escape = go back
      if (e.key === "Escape") {
        e.preventDefault()
        if (isInMenu) {
          goBack()
        } else if (topMode !== "main") {
          setTopMode("main")
        }
        return
      }

      // Arrow keys when in param list
      if (current?.node.type === "params") {
        const params = current.node.params
        if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedParam(Math.max(0, current.selectedIndex - 1))
          return
        }
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedParam(Math.min(params.length - 1, current.selectedIndex + 1))
          return
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault()
          adjustParam(-1, { shift: e.shiftKey, ctrl: e.ctrlKey })
          return
        }
        if (e.key === "ArrowRight") {
          e.preventDefault()
          adjustParam(1, { shift: e.shiftKey, ctrl: e.ctrlKey })
          return
        }
        if (e.key === "Enter") {
          e.preventDefault()
          if (params.length === 0) return
          const p = params[current.selectedIndex]
          if (!p) return
          if (p.kind === "boolean") {
            p.set(!p.get())
          } else if (p.kind === "enum") {
            const opts = p.options
            const cur = p.get()
            const idx = opts.findIndex((o) => o.value === cur)
            const next = (idx + 1) % opts.length
            p.set(opts[next].value)
          }
          return
        }
      }
    }

    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [softkeys, current, isInMenu, topMode, goBack, adjustParam, setSelectedParam])

  // ---------------------------------------------------
  // Current param info for the parameter area
  // ---------------------------------------------------
  const currentParams =
    current?.node.type === "params" ? current.node.params : null
  const currentParamIndex = current?.selectedIndex ?? 0
  const activeParam = currentParams && currentParams.length > 0
    ? currentParams[currentParamIndex]
    : null

  // ---------------------------------------------------
  // Breadcrumb trail
  // ---------------------------------------------------
  const breadcrumb = menuStack.map((entry) => entry.node.label).join(" \u203A ")

  // ---------------------------------------------------
  // Render helpers
  // ---------------------------------------------------

  function formatParamValue(p: ParamDef): string {
    if (p.kind === "boolean") return p.get() ? "ON" : "OFF"
    if (p.kind === "enum") {
      const cur = p.get()
      const opt = p.options.find((o) => o.value === cur)
      return opt?.label ?? cur
    }
    if (p.kind === "numeric") {
      return p.get().toFixed(p.decimals)
    }
    return ""
  }

  function formatParamUnit(p: ParamDef): string {
    if (p.kind === "numeric") return p.unit
    return ""
  }

  // ---------------------------------------------------
  // Render
  // ---------------------------------------------------

  const showParamArea = currentParams !== null && currentParams.length > 0

  return (
    <div
      ref={containerRef}
      className="flex flex-col select-none"
      style={{ fontFamily: "var(--font-mono)" }}
    >
      {/* Parameter area (shown above softkeys when browsing params) */}
      {showParamArea && (
        <div
          className="border border-border rounded-t-md overflow-hidden transition-all duration-200"
          style={{
            background: "var(--ut-display-bg)",
            boxShadow: "var(--ut-inset-shadow)",
          }}
        >
          {/* Breadcrumb */}
          <div
            className="flex items-center gap-2 px-3 py-1 border-b border-border/50"
            style={{ background: "var(--ut-bezel)" }}
          >
            <span
              className="text-[10px] font-mono tracking-wider uppercase"
              style={{ color: "var(--primary)" }}
            >
              {breadcrumb}
            </span>
          </div>

          {/* Parameter list */}
          <div className="max-h-[220px] overflow-y-auto">
            {currentParams!.map((p, i) => {
              const isSelected = i === currentParamIndex
              return (
                <button
                  key={`${p.label}-${i}`}
                  className={
                    "w-full flex items-center justify-between px-3 py-1.5 text-left transition-colors duration-100 " +
                    "border-l-2 " +
                    (isSelected
                      ? "border-l-primary bg-primary/10"
                      : "border-l-transparent hover:bg-secondary/40")
                  }
                  onClick={() => setSelectedParam(i)}
                  onDoubleClick={() => {
                    setSelectedParam(i)
                    // Toggle on double-click for booleans/enums
                    if (p.kind === "boolean") p.set(!p.get())
                    else if (p.kind === "enum") {
                      const opts = p.options
                      const cur = p.get()
                      const idx = opts.findIndex((o) => o.value === cur)
                      p.set(opts[(idx + 1) % opts.length].value)
                    }
                  }}
                >
                  <span
                    className={
                      "text-xs font-mono font-medium tracking-wide " +
                      (isSelected ? "text-primary" : "text-muted-foreground")
                    }
                  >
                    {p.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {/* Inline adjustment arrows for selected numeric param */}
                    {isSelected && p.kind === "numeric" && (
                      <button
                        className="w-5 h-5 flex items-center justify-center rounded text-[10px] text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                        onClick={(e) => {
                          e.stopPropagation()
                          adjustParam(-1)
                        }}
                        title="Decrease (Left Arrow)"
                      >
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                          <path d="M7 1L3 5L7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    )}
                    <span
                      className={
                        "text-xs font-mono tabular-nums " +
                        (isSelected ? "text-foreground font-semibold" : "text-foreground/70")
                      }
                    >
                      {formatParamValue(p)}
                    </span>
                    {formatParamUnit(p) && (
                      <span className="text-[10px] font-mono text-muted-foreground min-w-[32px]">
                        {formatParamUnit(p)}
                      </span>
                    )}
                    {isSelected && p.kind === "numeric" && (
                      <button
                        className="w-5 h-5 flex items-center justify-center rounded text-[10px] text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                        onClick={(e) => {
                          e.stopPropagation()
                          adjustParam(1)
                        }}
                        title="Increase (Right Arrow)"
                      >
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                          <path d="M3 1L7 5L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    )}
                    {/* Boolean toggle indicator */}
                    {p.kind === "boolean" && (
                      <span
                        className={
                          "inline-block w-2 h-2 rounded-full " +
                          (p.get()
                            ? "bg-[var(--ut-led-on)] shadow-[0_0_4px_var(--ut-led-on-glow)]"
                            : "bg-[var(--ut-led-off)]")
                        }
                      />
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Active param detail bar */}
          {activeParam && activeParam.kind === "numeric" && (
            <div
              className="flex items-center gap-2 px-3 py-1.5 border-t border-border/50"
              style={{ background: "var(--ut-bezel)" }}
            >
              {/* Mini slider */}
              <span className="text-[10px] font-mono text-muted-foreground w-10 text-right tabular-nums">
                {activeParam.min.toFixed(activeParam.decimals > 1 ? 1 : 0)}
              </span>
              <div className="flex-1 relative h-3 group">
                <div
                  className="absolute inset-y-0 left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full"
                  style={{ background: "var(--secondary)" }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 h-[3px] rounded-full"
                  style={{
                    background: "var(--primary)",
                    left: 0,
                    width: `${((activeParam.get() - activeParam.min) / (activeParam.max - activeParam.min)) * 100}%`,
                  }}
                />
                <input
                  type="range"
                  min={activeParam.min}
                  max={activeParam.max}
                  step={activeParam.fineStep ?? activeParam.step}
                  value={activeParam.get()}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value)
                    activeParam.set(Number(v.toFixed(activeParam.decimals + 2)))
                  }}
                  className="absolute inset-0 w-full opacity-0 cursor-pointer"
                  style={{ height: "100%" }}
                />
                {/* Thumb indicator */}
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-primary pointer-events-none"
                  style={{
                    background: "var(--primary)",
                    left: `calc(${((activeParam.get() - activeParam.min) / (activeParam.max - activeParam.min)) * 100}% - 5px)`,
                    boxShadow: "0 0 6px rgba(0, 180, 216, 0.4)",
                  }}
                />
              </div>
              <span className="text-[10px] font-mono text-muted-foreground w-10 tabular-nums">
                {activeParam.max.toFixed(activeParam.decimals > 1 ? 1 : 0)}
              </span>
              {/* Step indicator */}
              <span className="text-[9px] font-mono text-muted-foreground/60 ml-1">
                step: {activeParam.step}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Softkey bar */}
      <div
        className={
          "grid grid-cols-4 gap-px " +
          (showParamArea ? "rounded-b-md" : "rounded-md")
        }
        style={{
          background: "var(--ut-bezel)",
          boxShadow: "var(--ut-bezel-shadow)",
          border: "1px solid var(--border)",
          borderTop: showParamArea ? "none" : undefined,
        }}
      >
        {softkeys.map((sk, i) => {
          const isPressed = selectedSoftkey === i
          const isActive = sk.active === true

          return (
            <button
              key={`${sk.label}-${i}`}
              className={
                "relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 transition-all duration-75 " +
                "font-mono text-[11px] font-semibold tracking-wider uppercase " +
                "select-none outline-none " +
                (i === 0 ? (showParamArea ? "" : "rounded-bl-md") + " rounded-bl-md" : "") +
                (i === 3 ? (showParamArea ? "" : "rounded-br-md") + " rounded-br-md" : "") +
                " " +
                (isPressed
                  ? "text-primary-foreground"
                  : isActive
                    ? "text-primary"
                    : "text-secondary-foreground hover:text-foreground")
              }
              style={{
                background: isPressed
                  ? "linear-gradient(180deg, var(--primary-dim) 0%, var(--primary) 100%)"
                  : isActive
                    ? "linear-gradient(180deg, rgba(0, 180, 216, 0.15) 0%, rgba(0, 180, 216, 0.05) 100%)"
                    : "linear-gradient(180deg, var(--ut-surface-light) 0%, var(--ut-surface) 100%)",
                boxShadow: isPressed
                  ? "inset 0 1px 3px rgba(0,0,0,0.4)"
                  : "0 1px 2px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.04)",
                transform: isPressed ? "translateY(1px)" : "none",
              }}
              onClick={() => {
                setSelectedSoftkey(i)
                sk.action()
                setTimeout(() => setSelectedSoftkey(null), 120)
              }}
              title={`${sk.label} (F${i + 1})`}
            >
              {/* Function key indicator */}
              <span className="text-[8px] text-muted-foreground/40 leading-none">
                F{i + 1}
              </span>
              <span className="leading-none whitespace-nowrap">
                {sk.label}
              </span>
              {/* Active indicator dot */}
              {isActive && (
                <span
                  className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
                  style={{
                    background: "var(--primary)",
                    boxShadow: "0 0 4px var(--primary)",
                  }}
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Keyboard hint bar */}
      {showParamArea && (
        <div className="flex items-center justify-center gap-4 py-1 text-[9px] font-mono text-muted-foreground/50">
          <span>\u2190\u2192 adjust</span>
          <span>\u2191\u2193 select</span>
          <span>Shift=fine</span>
          <span>Ctrl=coarse</span>
          <span>Esc=back</span>
        </div>
      )}
    </div>
  )
}
