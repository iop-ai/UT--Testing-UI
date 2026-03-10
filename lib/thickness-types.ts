// ---------------------------------------------------------------------------
// thickness-types.ts — Shared types, constants, and helpers for the
// thickness gauge instrument UI. Extracted from page.tsx to enable
// composition across instrument sub-components.
// ---------------------------------------------------------------------------

// ---- Measurement mode --------------------------------------------------

export type MeasMode = "pe" | "auto-ee" | "manual-ee"

export const MEAS_MODE_LABELS: Record<MeasMode, string> = {
  pe: "P-E",
  "auto-ee": "A-E-E",
  "manual-ee": "M-E-E",
}

// ---- Menu system -------------------------------------------------------

export type TopMenu = null | "GAIN" | "RANGE" | "PULSER" | "RCVR" | "BEAM" | "SETUP" | "MEAS"
export type SetupSub = null | "material" | "calibration" | "units" | "display"

// NEW: replaces activeMenu + calActive with a unified state
export type ActiveFunction =
  | null          // measurement screen (no function active)
  | "GAIN"        // gain adjustment mode
  | "RANGE"       // range parameters
  | "PULSER"      // pulser parameters
  | "RCVR"        // receiver parameters
  | "BEAM"        // beam parameters
  | "SETUP"       // setup menu
  | "MEAS"        // measurement mode selection
  | "WAVE_ADJ"    // wave adjustment parameters
  | "DISPLAY"     // display parameters
  | "ALARM"       // alarm configuration
  | "XDCR_RECALL" // transducer recall list
  | "CAL_SELECT_BLOCK" // calibration: block selection
  | "CAL_DO_ZERO"      // calibration: two-point zero
  | "CAL_VEL"          // calibration: velocity cal
  | "CAL_ZERO"         // calibration: zero offset
  | "CAL_DONE"         // calibration: review/apply

// ---- Material presets --------------------------------------------------
// Velocity in m/s, attenuation in dB/mm.
// These are commonly encountered materials in NDT thickness gauging.
// Velocity is the longitudinal wave speed used for TOF-to-thickness calculation.

export const MATERIAL_PRESETS = [
  { key: "steel", name: "Carbon Steel", velocity: 5900, attenuation: 0.04 },
  { key: "stainless", name: "Stainless 304", velocity: 5800, attenuation: 0.06 },
  { key: "aluminum", name: "Aluminum", velocity: 6320, attenuation: 0.02 },
  { key: "copper", name: "Copper", velocity: 4700, attenuation: 0.08 },
  { key: "titanium", name: "Titanium", velocity: 6100, attenuation: 0.03 },
  { key: "cast-iron", name: "Cast Iron", velocity: 4600, attenuation: 0.15 },
  { key: "plastic", name: "HDPE", velocity: 2400, attenuation: 0.50 },
  { key: "glass", name: "Glass", velocity: 5640, attenuation: 0.01 },
]

// ---- Transducer presets ------------------------------------------------
// Frequency in MHz, elementSize in mm.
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

export const TRANSDUCER_PRESETS = [
  { name: "D790-SM", isDual: true, config: { frequency: 5, elementSize: 10, bandwidth: "medium" as const } },   // General-purpose dual
  { name: "D791", isDual: true, config: { frequency: 10, elementSize: 6, bandwidth: "wide" as const } },         // High-resolution dual
  { name: "D797-SM", isDual: true, config: { frequency: 7.5, elementSize: 6, bandwidth: "wide" as const } },     // Thin-wall dual
  { name: "M2017", isDual: false, config: { frequency: 2.25, elementSize: 13, bandwidth: "medium" as const } },  // Low-freq contact
  { name: "M1036", isDual: false, config: { frequency: 4, elementSize: 10, bandwidth: "medium" as const } },     // Mid-freq contact
  { name: "V260-SM", isDual: false, config: { frequency: 15, elementSize: 3, bandwidth: "wide" as const } },     // Ultra-high-res
  { name: "M1020", isDual: false, config: { frequency: 1, elementSize: 25, bandwidth: "narrow" as const } },     // Max penetration
]

// ---- K-Value constants for beam spread ---------------------------------
// sin(theta) = K * lambda / D
//
// Each K defines the beam edge at a specific dB drop from on-axis maximum:
//   0.44 = -3 dB  (half-power edge)
//   0.51 = -6 dB  (common industry standard)
//   0.88 = -12 dB (extended beam edge)
//   1.22 = -20 dB (null-to-null, full beam — default)
//
// User selects via a slider in the Beam Info panel.

export const K_VALUES = [0.44, 0.51, 0.88, 1.22] as const
export const K_VALUE_LABELS = ["-3 dB", "-6 dB", "-12 dB", "-20 dB"] as const

// ---- Calibration block definitions -------------------------------------
// Three physical reference blocks used for instrument calibration:
//   5-Step Wedge: 0.100"–0.500" (5 ascending steps)
//   4-Step Block: 0.250"–1.000" (4 ascending steps)
//   Tipsey Block: 8 steps — 4 imperial (in) + 4 metric (mm), split with divider
//
// Each step stores both mm and inch values. During calibration, the user
// couples the probe on known-thickness steps to derive probe delay, velocity,
// and zero offset corrections.

export interface CalBlockStep {
  label: string
  thicknessMm: number
  thicknessIn: number
}

export interface CalBlock {
  id: string
  name: string
  steps: CalBlockStep[]
}

export const CAL_BLOCKS: CalBlock[] = [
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

// ---- Calibration state types -------------------------------------------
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

export type CalMode = "select-block" | "do-zero" | "cal-vel" | "cal-zero" | "done" | null
export type CaptureTarget = "thin" | "thick" | "vel" | "zero"

export interface CalState {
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

export interface Param {
  label: string
  value: string
  unit?: string
}

// ---- Helper functions --------------------------------------------------

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

export function fmt(val: number, dec: number): string {
  return val.toFixed(dec)
}

export function initialCalState(): CalState {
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

// ---- Instrument button definitions -------------------------------------

export type ButtonGroup = "power" | "calibration" | "navigation" | "measurement" | "display" | "modifier"

export interface InstrumentButtonDef {
  id: string
  label: string
  secondFLabel?: string
  group: ButtonGroup
  primary?: boolean  // uses instrument-btn-primary style
}

export const INSTRUMENT_BUTTONS: InstrumentButtonDef[] = [
  // Power + Return
  { id: "on-off", label: "ON/OFF", group: "power" },
  { id: "meas", label: "MEAS", group: "power" },
  // Calibration + Instrument
  { id: "cal-zero", label: "CAL ZERO", secondFLabel: "DO ZERO", group: "calibration" },
  { id: "cal-vel", label: "CAL VEL", secondFLabel: "VEL", group: "calibration" },
  { id: "gain", label: "GAIN", group: "calibration" },
  { id: "xdcr-recall", label: "XDCR RECALL", secondFLabel: "REF", group: "calibration" },
  // Navigation (D-pad)
  { id: "arrow-up", label: "\u25B2", group: "navigation" },
  { id: "arrow-down", label: "\u25BC", group: "navigation" },
  { id: "arrow-left", label: "\u25C4", group: "navigation" },
  { id: "arrow-right", label: "\u25BA", group: "navigation" },
  { id: "enter", label: "ENTER", group: "navigation", primary: true },
  // Measurement
  { id: "freeze", label: "FREEZE", group: "measurement" },
  { id: "wave-adj", label: "WAVE ADJ", group: "measurement" },
  { id: "alarm", label: "ALARM", group: "measurement" },
  // Display
  { id: "display", label: "DISPLAY", group: "display" },
  { id: "range", label: "RANGE", secondFLabel: "DELAY", group: "display" },
  { id: "zoom", label: "ZOOM", secondFLabel: "EtoE", group: "display" },
  { id: "setup-menu", label: "SETUP MENU", secondFLabel: "SP MENU", group: "display" },
  // Modifier
  { id: "second-f", label: "2nd F", group: "modifier" },
]

// ---- 4-softkey context labels ------------------------------------------

export type SoftkeyLabels = [string, string, string, string]

export function getSoftkeys(activeFunction: ActiveFunction, setupSub: SetupSub): SoftkeyLabels {
  switch (activeFunction) {
    case null:
      return ["", "", "", ""]  // no softkeys in measurement mode
    case "GAIN":
      return ["AUTO", "MANUAL", "", "EXIT"]
    case "CAL_SELECT_BLOCK":
      return ["5-STEP", "4-STEP", "TIPSEY", "EXIT"]
    case "CAL_DO_ZERO":
      return ["CAPTURE", "ACCEPT", "BACK", "EXIT"]
    case "CAL_VEL":
      return ["CAPTURE", "ACCEPT", "BACK", "EXIT"]
    case "CAL_ZERO":
      return ["CAPTURE", "ACCEPT", "BACK", "EXIT"]
    case "CAL_DONE":
      return ["APPLY", "REDO", "", "EXIT"]
    case "XDCR_RECALL":
      return ["DEFAULT", "CUSTOM", "", "EXIT"]
    case "WAVE_ADJ":
      return ["", "", "", "EXIT"]
    case "DISPLAY":
      return ["", "", "", "EXIT"]
    case "ALARM":
      return ["", "", "", "EXIT"]
    case "SETUP":
      if (setupSub) return ["", "", "BACK", "EXIT"]
      return ["MEAS", "SYSTEM", "ALARM", "EXIT"]
    case "MEAS":
      return ["P-E", "A-E-E", "M-E-E", "EXIT"]
    default:
      return ["", "", "", "EXIT"]
  }
}
