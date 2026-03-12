/**
 * Consolidated type definitions for the scan domain.
 *
 * Merged from:
 * - domain/types.ts (Material, Probe, Specimen, etc.)
 * - domain/scan/types.ts (ScanPosition, FootprintSampleCell, etc.)
 * - domain/scan/readingTypes.ts (ReadingMode, SimulatedReadingResult)
 * - domain/scan/tofTypes.ts (TimeOfFlightInputs, LayerTransitTimes, etc.)
 * - domain/calibration/calibrationTypes.ts (CalibrationState, etc.)
 */

// ── Enums / Unions ──

export type FlawClass =
  | "corrosion"
  | "erosion"
  | "pitting"
  | "pitted-corrosion"
  | "general-wall-loss"
  | "lamination"
  | "no-damage"

export type ProbeKey = "D790" | "D7908" | "D7906" | "C109-RM"

export type CalibrationMode = "pulse-echo" | "echo-echo"

export type GeometryType = "plate" | "pipe"

export type InputUnits = "in" | "mm"

export type ProbeElementMode = "single" | "dual"

export type ProbeBeamMode = "straight"

export type ProbeFamily =
  | "straight-beam-single"
  | "dual-element-corrosion"
  | "dual-element-thru-coat"

export type ReadingMode =
  | "pulse-echo"
  | "auto-echo-echo"
  | "manual-echo-echo"
  | "thru-coat"

// ── Thickness Maps ──

export interface ThicknessMap {
  rows: number
  cols: number
  valuesMm: number[][]
  sourceResolutionMm: number
  sourceWidthMm: number
  sourceHeightMm: number
}

export interface NormalizedThicknessMap {
  rows: number
  cols: number
  valuesMm: number[][]
  resolutionMm: number
  widthMm: number
  heightMm: number
}

// ── Materials ──

export interface Material {
  key: string
  name: string
  velocityMs: number
  densityKgPerM3?: number
  attenuationDbPerMm?: number
  examEligible: boolean
  notes?: string[]
}

export interface CoatingMaterial {
  key: string
  name: string
  velocityMs?: number
  densityKgPerM3?: number
  notes?: string[]
}

// ── Probes ──

export interface Probe {
  key: ProbeKey
  name: string
  family: ProbeFamily
  elementMode: ProbeElementMode
  beamMode: ProbeBeamMode
  frequencyMHz: number

  elementSizeMm?: number
  elementHeightMm?: number
  elementWidthMm?: number
  centerSeparationMm?: number
  elementGapMm?: number

  roofAngleDeg?: number
  standoffFromWearFaceMm?: number
  wearFaceRadiusMm?: number

  supportsPulseEcho: boolean
  supportsEchoEcho: boolean
  supportsThruCoat: boolean

  receiverDelayUs?: number
  nominalNearFieldMm?: number
  preferredThicknessRangeMm?: {
    min: number
    max: number
  }

  notes?: string[]
}

// ── Specimen Metadata ──

export interface CoatingDefinitionFile {
  materialKey: string
  thickness: number
}

export interface CoatingDefinition {
  materialKey: string
  thicknessMm: number
}

export interface SpecimenGeometryFile {
  type: GeometryType
  outsideDiameter?: number
  scheduleLabel?: string
}

export interface SpecimenGeometry {
  type: GeometryType
  outsideDiameterMm?: number
  scheduleLabel?: string
}

export interface SpecimenMetadataFile {
  title: string
  units: InputUnits
  nominalThickness: number
  flawClass: FlawClass
  materialKey: string
  coated: boolean
  coating?: CoatingDefinitionFile
  geometry: SpecimenGeometryFile
}

export interface SpecimenMetadata {
  title: string
  inputUnits: InputUnits
  nominalThicknessMm: number
  flawClass: FlawClass
  materialKey: string
  coated: boolean
  coating?: CoatingDefinition
  geometry: SpecimenGeometry
}

export interface Specimen {
  id: string
  sourceCsvPath: string
  metadata: SpecimenMetadata
  rawMap: ThicknessMap
  normalizedMap: NormalizedThicknessMap
}

// ── Scan Position & Footprint ──

export interface ScanPosition {
  xMm: number
  yMm: number
}

export interface ProbeFootprintDefinition {
  probeKey: ProbeKey
  radiusMm: number
}

export interface FootprintSampleCell {
  row: number
  col: number
  xMm: number
  yMm: number
  thicknessMm: number
  distanceFromCenterMm: number
  weight: number
}

export interface ProbeFootprintResult {
  probeKey: ProbeKey
  center: ScanPosition
  radiusMm: number
  sampledCellCount: number
  weightedThicknessMm: number
  minThicknessMm: number
  maxThicknessMm: number
  cells: FootprintSampleCell[]
}

// ── TOF Types ──

export interface TimeOfFlightInputs {
  metalThicknessMm: number
  coatingThicknessMm: number
  metalVelocityMs: number
  coatingVelocityMs?: number
}

export interface LayerTransitTimes {
  coatingRoundTripUs: number
  metalRoundTripUs: number
}

export interface ProbeTimingModel {
  probeDelayUs: number
  dualElementPathFactor: number
  notes: string[]
}

export interface MeasuredIntervalResult {
  mode: ReadingMode
  measuredIntervalUs: number
  coatingRoundTripUs: number
  metalRoundTripUs: number
  probeDelayUs: number
  dualElementPathFactor: number
  substrateIntervalUs: number
  coatingIntervalUs: number
  calibratedVelocityMs?: number
  notes: string[]
}

// ── Simulated Reading ──

export interface SimulatedReadingResult {
  mode: ReadingMode
  probeKey: ProbeKey
  displayedThicknessMm: number
  effectiveMetalThicknessMm: number
  coatingThicknessMm: number
  apparentCoatingErrorMm: number
  measuredIntervalUs: number
  metalRoundTripUs: number
  coatingRoundTripUs: number
  substrateIntervalUs: number
  coatingIntervalUs: number
  probeDelayUs: number
  derivedCoatingThicknessMm: number | null
  totalPathThicknessMm: number
  stability: "stable" | "unstable"
  confidence: number
  notes: string[]
}

// ── Calibration ──

export interface CalibrationState {
  mode: CalibrationMode
  probeKey: ProbeKey
  materialKey: string
  calibratedVelocityMs: number
  probeDelayUs: number
  zeroOffsetUs: number
  coatingDeltaMm: number | null
  blockId: string
  stepLabel: string
  valid: boolean
}

export interface CalibrationSolveInput {
  mode: CalibrationMode
  probe: { key: ProbeKey; elementMode: "single" | "dual" }
  materialKey: string
  catalogVelocityMs: number
  referenceThicknessMm: number
  measuredIntervalUs: number
}

export interface CalibrationSolveResult {
  calibratedVelocityMs: number
  probeDelayUs: number
  zeroOffsetUs: number
  residualErrorMm: number
  notes: string[]
}

export interface CalibrationValidationError {
  code: "NO_ECHO" | "PROBE_RANGE" | "MODE_MISMATCH" | "VELOCITY_RANGE" | "DELAY_RANGE"
  message: string
}

export interface CalibrationBlock {
  id: string
  name: string
  type: "step-wedge" | "flat-block" | "custom"
  units: "in" | "mm"
  materialKey: string
  steps: CalibrationBlockStep[]
  notes?: string[]
}

export interface CalibrationBlockStep {
  label: string
  thicknessMm: number
  faceWidthMm?: number
  faceHeightMm?: number
}

export interface CoatingCompensationCalResult {
  coatingDeltaMm: number
  valid: boolean
  notes: string[]
}
