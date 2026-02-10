// Ultrasonic Testing Calibration Engine
// Comprehensive calibration calculation library for UT instruments
//
// Calibration procedures modeled:
//   - Zero offset (probe delay) calibration (single-point and two-point)
//   - Velocity calibration (single-point and two-point)
//   - Range calibration from calibration block steps
//   - Sensitivity calibration: DAC setup, TCG computation, reference level
//   - Linearity verification (amplitude and time-base)
//   - Angle beam calibration (angle verification, index point, beam profile)
//   - Calibration validation / drift detection
//   - Calibration storage (save / load)
//
// All calculations use the same physics conventions as ut-signal.ts:
//   - Distances in mm, times in us, velocities in m/s, frequencies in MHz

import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  type WaveformPoint,
  type DACPoint,
  calculateTOF,
  calculateThickness,
  dbToLinear,
  linearToDb,
  getEffectiveVelocity,
  calculateBeamSpread,
  calculateNearField,
  MATERIAL_DATABASE,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Exported type definitions
// ---------------------------------------------------------------------------

/** Complete calibration setup - all parameters needed to reproduce a calibration */
export interface CalibrationSetup {
  id: string
  name: string
  createdAt: number                // epoch ms
  updatedAt: number                // epoch ms
  expiresAt: number                // epoch ms - calibration validity window
  operator: string
  standard: string                 // e.g. "ASME V", "EN 12668", "AWS D1.1"
  equipment: CalibrationEquipment
  zeroOffset: ZeroOffsetResult
  velocity: VelocityCalResult
  range: RangeCalResult
  sensitivity: SensitivitySetup
  angleBeam: AngleBeamResult | null
  linearityCheck: LinearityResult | null
  validation: CalibrationValidation
  notes: string
  transferCorrection: number       // dB - surface transfer correction
}

/** Equipment identification */
export interface CalibrationEquipment {
  instrumentModel: string
  instrumentSerial: string
  probeModel: string
  probeSerial: string
  probeType: "straight" | "angle" | "dual" | "delay-line" | "immersion"
  probeFrequency: number           // MHz
  probeSize: number                // mm
  wedgeAngle: number               // degrees (0 for straight beam)
  cableLength: number              // m
  couplant: string                 // e.g. "glycerin", "water", "gel"
  calibrationBlock: string         // e.g. "IIW V1", "IIW V2", "DSC", "AWS"
}

/** A single step in the calibration wizard */
export interface CalibrationStep {
  id: string
  stepNumber: number
  title: string
  description: string
  instruction: string
  status: "pending" | "in-progress" | "completed" | "skipped" | "failed"
  required: boolean
  /** The parameter category this step calibrates */
  parameter: "equipment" | "zero-offset" | "velocity" | "range" | "sensitivity" | "verification" | "save"
  /** Measured / computed values for this step */
  measurements: Record<string, number | string>
  /** Whether automatic validation passed */
  validationPassed: boolean
  /** Descriptive validation message */
  validationMessage: string
  /** Timestamp of completion */
  completedAt: number | null
}

/** Result of a calibration procedure */
export interface CalibrationResult {
  success: boolean
  parameter: string
  measuredValue: number
  expectedValue: number
  error: number                    // absolute difference
  errorPercent: number             // % of expected
  tolerancePercent: number         // acceptance tolerance
  withinTolerance: boolean
  message: string
  timestamp: number
}

/** DAC (Distance Amplitude Correction) setup */
export interface DACSetup {
  enabled: boolean
  referenceLevel: number           // dB - gain at which reference reflector is at DAC reference height
  referenceHeight: number          // % FSH - typically 80%
  referenceReflector: DACReflector
  points: DACPointRecord[]
  transferCorrection: number       // dB
  /** Calculated DAC curve for rendering */
  curve: DACCurvePoint[]
  /** +6dB and -6dB warning curves */
  warningCurves: {
    plus6: DACCurvePoint[]
    minus6: DACCurvePoint[]
    minus14: DACCurvePoint[]       // evaluation level
  }
}

/** A reference reflector type for DAC */
export interface DACReflector {
  type: "SDH" | "FBH" | "notch" | "backwall"
  size: number                     // mm - diameter for SDH/FBH, depth for notch
  description: string
}

/** A recorded DAC point from scanning a reference reflector */
export interface DACPointRecord {
  id: string
  distance: number                 // mm - sound path to reflector
  amplitude: number                // % FSH at reference gain
  gain: number                     // dB - instrument gain when recorded
  timeOfFlight: number             // us
  peakTime: number                 // us - actual peak time in gate
  recorded: boolean
  timestamp: number
}

/** A point on the computed DAC curve (for rendering) */
export interface DACCurvePoint {
  distance: number                 // mm
  timeUs: number                   // us
  amplitudePercent: number         // % FSH
  gainCorrection: number           // dB relative to reference
}

/** TCG (Time Corrected Gain) point */
export interface TCGPoint {
  time: number                     // us
  gain: number                     // dB correction
  distance: number                 // mm sound path
  source: "calculated" | "manual"  // whether derived from DAC or manually set
}

/** Zero offset calibration result */
export interface ZeroOffsetResult {
  method: "single-point" | "two-point"
  probeDelay: number               // us - total probe delay (zero offset)
  /** For two-point method */
  thickness1?: number              // mm - thin step
  tof1?: number                    // us - measured TOF on thin step
  thickness2?: number              // mm - thick step
  tof2?: number                    // us - measured TOF on thick step
  /** For single-point method */
  knownThickness?: number          // mm
  measuredTOF?: number             // us
  velocity?: number                // m/s
  calculatedAt: number
}

/** Velocity calibration result */
export interface VelocityCalResult {
  method: "single-point" | "two-point" | "known-material"
  velocity: number                 // m/s - calibrated velocity
  /** For two-point velocity */
  thickness1?: number
  tof1?: number
  thickness2?: number
  tof2?: number
  /** For single-point */
  knownThickness?: number
  measuredTOF?: number
  probeDelay?: number
  /** Material database lookup */
  materialKey?: string
  calculatedAt: number
}

/** Range calibration result */
export interface RangeCalResult {
  displayRange: number             // mm - full screen range
  delayStart: number               // us - display start delay
  screenResolution: number         // mm per division
  divisions: number                // number of screen divisions (typically 10)
  verifiedAt: number[]             // mm - depths verified on cal block
  calculatedAt: number
}

/** Sensitivity setup (DAC or TCG or simple reference) */
export interface SensitivitySetup {
  mode: "dac" | "tcg" | "reference" | "none"
  dac: DACSetup | null
  tcgPoints: TCGPoint[]
  referenceGain: number            // dB
  referenceDescription: string
  scanningGain: number             // dB - additional scanning gain above reference
  calculatedAt: number
}

/** Angle beam calibration result */
export interface AngleBeamResult {
  nominalAngle: number             // degrees - marked on probe
  measuredAngle: number            // degrees - verified on IIW block
  indexPoint: number               // mm - distance from probe front to beam exit point
  beamOffset: number               // mm - beam center offset from geometric center
  beamWidth6dB: number             // mm - beam width at -6dB at reference depth
  beamWidth20dB: number            // mm - beam width at -20dB at reference depth
  referenceDepth: number           // mm - depth at which beam profile was measured
  skipDistance: number              // mm - half skip distance (full V-path surface distance)
  calculatedAt: number
}

/** Linearity check results */
export interface LinearityResult {
  amplitudeLinearity: LinearityCheckData
  timeBaseLinearity: LinearityCheckData
  passed: boolean
  checkedAt: number
}

/** Individual linearity check data */
export interface LinearityCheckData {
  points: { input: number; measured: number; expected: number; error: number }[]
  maxError: number                 // % or us
  tolerance: number                // acceptance limit
  passed: boolean
}

/** Calibration validation / drift detection */
export interface CalibrationValidation {
  isValid: boolean
  lastCheckedAt: number
  driftDetected: boolean
  thicknessDrift: number           // mm - difference from reference
  sensitivityDrift: number         // dB - difference from reference
  tolerances: {
    thicknessMm: number            // acceptable thickness drift
    sensitivityDb: number          // acceptable sensitivity drift
    timeLimitHours: number         // hours before recalibration required
  }
  checks: CalibrationCheckRecord[]
}

/** A single validation check record */
export interface CalibrationCheckRecord {
  timestamp: number
  type: "thickness" | "sensitivity" | "periodic"
  expected: number
  measured: number
  drift: number
  passed: boolean
  notes: string
}

// ---------------------------------------------------------------------------
// Zero Offset Calibration
// ---------------------------------------------------------------------------

/**
 * Two-point zero offset calibration.
 *
 * Given two known thicknesses and their measured TOF values (uncorrected),
 * solve simultaneously for velocity and probe delay:
 *
 *   TOF1 = 2 * T1 / V + probeDelay
 *   TOF2 = 2 * T2 / V + probeDelay
 *
 * Subtracting:
 *   TOF2 - TOF1 = 2 * (T2 - T1) / V
 *   V = 2 * (T2 - T1) / (TOF2 - TOF1)
 *
 * Then:
 *   probeDelay = TOF1 - 2 * T1 / V
 */
export function calculateZeroOffsetTwoPoint(
  thickness1: number,    // mm - thinner step
  tof1: number,          // us - measured TOF on thin step (includes probe delay)
  thickness2: number,    // mm - thicker step
  tof2: number,          // us - measured TOF on thick step (includes probe delay)
): { probeDelay: number; velocity: number } {
  if (Math.abs(tof2 - tof1) < 0.001) {
    return { probeDelay: 0, velocity: 5900 }
  }

  // Ensure thickness1 < thickness2 for clarity
  const [t1, t2, tof_1, tof_2] =
    thickness1 < thickness2
      ? [thickness1, thickness2, tof1, tof2]
      : [thickness2, thickness1, tof2, tof1]

  // Solve for velocity (m/s)
  // V = 2 * (T2 - T1) / (TOF2 - TOF1) -- with T in mm and TOF in us
  // Need consistent units: mm -> m by /1000, us -> s by /1e6
  // V = 2 * (T2 - T1) * 1e-3 / ((TOF2 - TOF1) * 1e-6) = 2 * (T2 - T1) * 1000 / (TOF2 - TOF1)
  const velocity = (2 * (t2 - t1) * 1000) / (tof_2 - tof_1)

  // Solve for probe delay
  // probeDelay = TOF1 - 2 * T1 / V  (with T1 in mm, V in m/s, result in us)
  // probeDelay = TOF1 - (2 * T1 * 1000) / V  ... wait, let's be precise:
  // TOF_material = 2 * T1 / V  where T1 is in m and V in m/s, giving s
  // In our units: TOF_material_us = (2 * T1_mm) / (V_ms * 1e-3) = (2 * T1_mm * 1000) / V_ms ... no
  // calculateTOF uses: (2 * thickness * 1000) / velocity where thickness=mm, velocity=m/s, result=us
  const materialTOF1 = calculateTOF(t1, velocity)
  const probeDelay = tof_1 - materialTOF1

  return {
    probeDelay: Math.max(0, probeDelay),
    velocity: Math.max(500, Math.min(15000, velocity)),
  }
}

/**
 * Single-point zero offset calibration.
 *
 * Given a known thickness and velocity, calculate the probe delay from the
 * measured TOF:
 *   probeDelay = measuredTOF - expectedTOF
 *   expectedTOF = 2 * thickness / velocity
 */
export function calculateZeroOffsetSinglePoint(
  knownThickness: number,   // mm
  measuredTOF: number,       // us - includes probe delay
  velocity: number,          // m/s
): { probeDelay: number } {
  const expectedTOF = calculateTOF(knownThickness, velocity)
  const probeDelay = measuredTOF - expectedTOF
  return { probeDelay: Math.max(0, probeDelay) }
}

/**
 * Apply zero offset correction to a TOF measurement.
 */
export function applyZeroOffset(rawTOF: number, probeDelay: number): number {
  return Math.max(0, rawTOF - probeDelay)
}

// ---------------------------------------------------------------------------
// Velocity Calibration
// ---------------------------------------------------------------------------

/**
 * Two-point velocity calibration.
 *
 * Uses two known thicknesses to calculate velocity, eliminating probe delay:
 *   V = 2 * (T2 - T1) / (TOF2 - TOF1)
 *
 * This is mathematically identical to the zero offset two-point but returns
 * the velocity as the primary result for clarity.
 */
export function calculateVelocityTwoPoint(
  thickness1: number,    // mm
  tof1: number,          // us
  thickness2: number,    // mm
  tof2: number,          // us
): { velocity: number; probeDelay: number } {
  return calculateZeroOffsetTwoPoint(thickness1, tof1, thickness2, tof2)
}

/**
 * Single-point velocity calibration.
 *
 * Given a known thickness and the probe delay, adjust velocity so that:
 *   correctedTOF = measuredTOF - probeDelay
 *   velocity = 2 * thickness / correctedTOF
 */
export function calculateVelocitySinglePoint(
  knownThickness: number,   // mm
  measuredTOF: number,       // us
  probeDelay: number,        // us
): { velocity: number } {
  const correctedTOF = measuredTOF - probeDelay
  if (correctedTOF <= 0) {
    return { velocity: 5900 } // fallback
  }
  // velocity = 2 * thickness / TOF -- with thickness in mm, TOF in us, result in m/s
  // V = (2 * T_mm) / (TOF_us * 1e-6) * 1e-3 = (2 * T_mm * 1000) / TOF_us
  const velocity = (2 * knownThickness * 1000) / correctedTOF
  return { velocity: Math.max(500, Math.min(15000, velocity)) }
}

/**
 * Calculate thickness from corrected TOF.
 */
export function calculateCorrectedThickness(
  measuredTOF: number,      // us
  probeDelay: number,        // us
  velocity: number,          // m/s
): number {
  const correctedTOF = applyZeroOffset(measuredTOF, probeDelay)
  return calculateThickness(correctedTOF, velocity)
}

// ---------------------------------------------------------------------------
// Range Calibration
// ---------------------------------------------------------------------------

/**
 * Calculate display range parameters.
 *
 * Sets the time base so that the full screen displays the desired distance range.
 * Also computes the per-division resolution.
 */
export function calculateRangeSetup(
  desiredRange: number,      // mm - full screen range
  velocity: number,          // m/s
  probeDelay: number,        // us
  divisions: number = 10,
): RangeCalResult {
  // Total time for full screen (round trip)
  const totalTimeUs = calculateTOF(desiredRange, velocity)
  const delayStart = probeDelay

  return {
    displayRange: desiredRange,
    delayStart,
    screenResolution: desiredRange / divisions,
    divisions,
    verifiedAt: [],
    calculatedAt: Date.now(),
  }
}

/**
 * Verify range calibration against known calibration block steps.
 *
 * Returns verification results for each step thickness.
 */
export function verifyRange(
  blockSteps: number[],      // mm - known thicknesses on calibration block
  measuredTOFs: number[],    // us - measured TOF at each step
  velocity: number,
  probeDelay: number,
  toleranceMm: number = 0.1,
): CalibrationResult[] {
  return blockSteps.map((expected, i) => {
    const measured = calculateCorrectedThickness(measuredTOFs[i], probeDelay, velocity)
    const error = Math.abs(measured - expected)
    const errorPercent = (error / expected) * 100

    return {
      success: error <= toleranceMm,
      parameter: `range-step-${i + 1}`,
      measuredValue: measured,
      expectedValue: expected,
      error,
      errorPercent,
      tolerancePercent: (toleranceMm / expected) * 100,
      withinTolerance: error <= toleranceMm,
      message: error <= toleranceMm
        ? `Step ${expected}mm: ${measured.toFixed(2)}mm (PASS)`
        : `Step ${expected}mm: ${measured.toFixed(2)}mm - ERROR ${error.toFixed(2)}mm (FAIL)`,
      timestamp: Date.now(),
    }
  })
}

// ---------------------------------------------------------------------------
// Sensitivity Calibration - DAC
// ---------------------------------------------------------------------------

/**
 * Create a new empty DAC setup with default reference reflector.
 */
export function createDACSetup(
  reflectorType: DACReflector["type"] = "SDH",
  reflectorSize: number = 1.5,
  referenceHeight: number = 80,
): DACSetup {
  return {
    enabled: false,
    referenceLevel: 0,
    referenceHeight,
    referenceReflector: {
      type: reflectorType,
      size: reflectorSize,
      description: `${reflectorSize}mm ${reflectorType}`,
    },
    points: [],
    transferCorrection: 0,
    curve: [],
    warningCurves: {
      plus6: [],
      minus6: [],
      minus14: [],
    },
  }
}

/**
 * Record a DAC point from a reference reflector measurement.
 */
export function recordDACPoint(
  dac: DACSetup,
  distance: number,          // mm - sound path to reflector
  amplitude: number,         // % FSH
  gain: number,              // dB - current instrument gain
  timeOfFlight: number,      // us
  peakTime: number,          // us
): DACSetup {
  const point: DACPointRecord = {
    id: `dac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    distance,
    amplitude,
    gain,
    timeOfFlight,
    peakTime,
    recorded: true,
    timestamp: Date.now(),
  }

  const newPoints = [...dac.points, point].sort((a, b) => a.distance - b.distance)

  // Recalculate the DAC curve
  const updatedDac = { ...dac, points: newPoints }
  return recalculateDACCurve(updatedDac)
}

/**
 * Remove a DAC point and recalculate.
 */
export function removeDACPoint(dac: DACSetup, pointId: string): DACSetup {
  const newPoints = dac.points.filter((p) => p.id !== pointId)
  const updatedDac = { ...dac, points: newPoints }
  return recalculateDACCurve(updatedDac)
}

/**
 * Recalculate the DAC curve from recorded points.
 *
 * The DAC curve represents the expected amplitude of an equal-size reference
 * reflector at any distance. Between recorded points, the curve is interpolated.
 * Beyond the last point, it is extrapolated based on the last two points.
 *
 * The curve is generated in screen coordinates (distance vs % FSH).
 */
export function recalculateDACCurve(dac: DACSetup): DACSetup {
  if (dac.points.length === 0) {
    return {
      ...dac,
      curve: [],
      warningCurves: { plus6: [], minus6: [], minus14: [] },
    }
  }

  const recorded = dac.points.filter((p) => p.recorded)
  if (recorded.length === 0) {
    return {
      ...dac,
      curve: [],
      warningCurves: { plus6: [], minus6: [], minus14: [] },
    }
  }

  // If only one point, use it as the reference level
  if (recorded.length === 1) {
    const p = recorded[0]
    const referenceLevel = p.gain + linearToDb(dac.referenceHeight / 100) - linearToDb(p.amplitude / 100)

    return {
      ...dac,
      referenceLevel: p.gain,
      curve: [{
        distance: p.distance,
        timeUs: p.timeOfFlight,
        amplitudePercent: p.amplitude,
        gainCorrection: 0,
      }],
      warningCurves: {
        plus6: [{
          distance: p.distance,
          timeUs: p.timeOfFlight,
          amplitudePercent: Math.min(100, p.amplitude * dbToLinear(6)),
          gainCorrection: 6,
        }],
        minus6: [{
          distance: p.distance,
          timeUs: p.timeOfFlight,
          amplitudePercent: p.amplitude * dbToLinear(-6),
          gainCorrection: -6,
        }],
        minus14: [{
          distance: p.distance,
          timeUs: p.timeOfFlight,
          amplitudePercent: p.amplitude * dbToLinear(-14),
          gainCorrection: -14,
        }],
      },
    }
  }

  // Normalize all points to the same gain level
  // Use the first point as the reference gain
  const refGain = recorded[0].gain
  const normalizedPoints = recorded.map((p) => {
    const gainDiff = p.gain - refGain
    const normalizedAmplitude = p.amplitude * dbToLinear(-gainDiff)
    return { ...p, amplitude: normalizedAmplitude }
  })

  // Generate curve with fine interpolation
  const minDist = normalizedPoints[0].distance
  const maxDist = normalizedPoints[normalizedPoints.length - 1].distance
  const extrapolateEnd = maxDist * 1.5 // extrapolate 50% beyond last point
  const numSteps = 100
  const stepSize = (extrapolateEnd - minDist * 0.8) / numSteps

  const curve: DACCurvePoint[] = []
  const plus6: DACCurvePoint[] = []
  const minus6: DACCurvePoint[] = []
  const minus14: DACCurvePoint[] = []

  for (let i = 0; i <= numSteps; i++) {
    const dist = minDist * 0.8 + i * stepSize
    if (dist <= 0) continue

    const amplitude = interpolateDACAmplitude(normalizedPoints, dist)
    const timeUs = dist > 0 ? (dist * 2) / 5.9 : 0 // approximate (actual depends on velocity)

    const gainCorr = normalizedPoints[0].amplitude > 0
      ? linearToDb(normalizedPoints[0].amplitude / amplitude)
      : 0

    curve.push({
      distance: dist,
      timeUs,
      amplitudePercent: amplitude,
      gainCorrection: gainCorr,
    })

    plus6.push({
      distance: dist,
      timeUs,
      amplitudePercent: Math.min(110, amplitude * dbToLinear(6)),
      gainCorrection: gainCorr + 6,
    })

    minus6.push({
      distance: dist,
      timeUs,
      amplitudePercent: amplitude * dbToLinear(-6),
      gainCorrection: gainCorr - 6,
    })

    minus14.push({
      distance: dist,
      timeUs,
      amplitudePercent: amplitude * dbToLinear(-14),
      gainCorrection: gainCorr - 14,
    })
  }

  return {
    ...dac,
    enabled: true,
    referenceLevel: refGain,
    curve,
    warningCurves: { plus6, minus6, minus14 },
  }
}

/**
 * Interpolate DAC amplitude at a given distance using recorded points.
 * Uses log-linear interpolation (linear in dB vs distance).
 */
function interpolateDACAmplitude(
  points: DACPointRecord[],
  distance: number,
): number {
  if (points.length === 0) return 0
  if (points.length === 1) return points[0].amplitude

  // Before first point - extrapolate
  if (distance <= points[0].distance) {
    if (points.length >= 2) {
      const db1 = linearToDb(points[0].amplitude / 100)
      const db2 = linearToDb(points[1].amplitude / 100)
      const slope = (db2 - db1) / (points[1].distance - points[0].distance)
      const dbAtDist = db1 + slope * (distance - points[0].distance)
      return Math.max(0.1, dbToLinear(dbAtDist) * 100)
    }
    return points[0].amplitude
  }

  // After last point - extrapolate
  if (distance >= points[points.length - 1].distance) {
    const n = points.length
    if (n >= 2) {
      const db1 = linearToDb(points[n - 2].amplitude / 100)
      const db2 = linearToDb(points[n - 1].amplitude / 100)
      const slope = (db2 - db1) / (points[n - 1].distance - points[n - 2].distance)
      const dbAtDist = db2 + slope * (distance - points[n - 1].distance)
      return Math.max(0.1, dbToLinear(dbAtDist) * 100)
    }
    return points[n - 1].amplitude
  }

  // Between points - interpolate in dB domain
  for (let i = 0; i < points.length - 1; i++) {
    if (distance >= points[i].distance && distance <= points[i + 1].distance) {
      const frac = (distance - points[i].distance) / (points[i + 1].distance - points[i].distance)
      const db1 = linearToDb(points[i].amplitude / 100)
      const db2 = linearToDb(points[i + 1].amplitude / 100)
      const dbInterp = db1 + frac * (db2 - db1)
      return Math.max(0.1, dbToLinear(dbInterp) * 100)
    }
  }

  return points[0].amplitude
}

// ---------------------------------------------------------------------------
// Sensitivity Calibration - TCG
// ---------------------------------------------------------------------------

/**
 * Calculate TCG (Time Corrected Gain) points from a DAC setup.
 *
 * TCG is the inverse of DAC: instead of drawing a curve on the screen,
 * TCG adjusts the receiver gain as a function of time so that equal
 * reflectors at different distances produce equal screen heights.
 *
 * TCG gain at time t = DAC gain correction at the corresponding distance.
 */
export function calculateTCGFromDAC(
  dac: DACSetup,
  velocity: number,
  probeDelay: number = 0,
): TCGPoint[] {
  if (dac.curve.length === 0) return []

  return dac.curve
    .filter((_, i) => i % 5 === 0 || i === dac.curve.length - 1) // sample every 5th point
    .map((cp) => {
      const timeUs = calculateTOF(cp.distance, velocity) + probeDelay
      return {
        time: timeUs,
        gain: cp.gainCorrection,
        distance: cp.distance,
        source: "calculated" as const,
      }
    })
}

/**
 * Manually create a TCG point.
 */
export function createTCGPoint(
  time: number,
  gain: number,
  velocity: number,
  probeDelay: number = 0,
): TCGPoint {
  const correctedTime = Math.max(0, time - probeDelay)
  const distance = calculateThickness(correctedTime, velocity)
  return {
    time,
    gain,
    distance,
    source: "manual",
  }
}

/**
 * Interpolate TCG gain at a given time.
 */
export function interpolateTCGGain(tcgPoints: TCGPoint[], time: number): number {
  if (tcgPoints.length === 0) return 0
  if (tcgPoints.length === 1) return tcgPoints[0].gain

  const sorted = [...tcgPoints].sort((a, b) => a.time - b.time)

  if (time <= sorted[0].time) return sorted[0].gain
  if (time >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].gain

  for (let i = 0; i < sorted.length - 1; i++) {
    if (time >= sorted[i].time && time <= sorted[i + 1].time) {
      const frac = (time - sorted[i].time) / (sorted[i + 1].time - sorted[i].time)
      return sorted[i].gain + frac * (sorted[i + 1].gain - sorted[i].gain)
    }
  }

  return 0
}

/**
 * Set reference level from a known reflector.
 *
 * The operator adjusts gain until the reflector echo reaches the desired % FSH,
 * then records that gain as the reference level.
 */
export function setReferenceLevel(
  measuredAmplitude: number,     // % FSH of reflector echo
  currentGain: number,           // dB - instrument gain
  targetFSH: number = 80,       // % FSH desired reference height
): { referenceGain: number; gainAdjustment: number } {
  // How much gain change is needed to bring measuredAmplitude to targetFSH?
  const gainAdjustment = linearToDb(targetFSH / 100) - linearToDb(measuredAmplitude / 100)
  const referenceGain = currentGain + gainAdjustment

  return { referenceGain, gainAdjustment }
}

// ---------------------------------------------------------------------------
// Linearity Checks
// ---------------------------------------------------------------------------

/**
 * Check amplitude linearity.
 *
 * Amplitude linearity is verified by measuring a series of echo amplitudes
 * at known dB relationships. Typically done by adjusting gain in fixed steps
 * and checking that the screen height changes proportionally.
 *
 * Input: pairs of (gain_dB, measured_amplitude_percent)
 * Expected: amplitude doubles for every 6dB increase.
 */
export function checkAmplitudeLinearity(
  measurements: { gain: number; amplitude: number }[],
  tolerancePercent: number = 5,
): LinearityCheckData {
  if (measurements.length < 2) {
    return {
      points: [],
      maxError: 0,
      tolerance: tolerancePercent,
      passed: true,
    }
  }

  // Sort by gain
  const sorted = [...measurements].sort((a, b) => a.gain - b.gain)

  // Use lowest gain point as reference
  const refGain = sorted[0].gain
  const refAmplitude = sorted[0].amplitude

  const points = sorted.map((m) => {
    const gainDiff = m.gain - refGain
    const expectedAmplitude = refAmplitude * dbToLinear(gainDiff)
    const error = Math.abs(m.amplitude - expectedAmplitude)
    const errorPercent = refAmplitude > 0 ? (error / expectedAmplitude) * 100 : 0

    return {
      input: m.gain,
      measured: m.amplitude,
      expected: Math.min(100, expectedAmplitude),
      error: errorPercent,
    }
  })

  const maxError = Math.max(...points.map((p) => p.error))

  return {
    points,
    maxError,
    tolerance: tolerancePercent,
    passed: maxError <= tolerancePercent,
  }
}

/**
 * Check time-base linearity.
 *
 * Time-base linearity is verified by measuring multiple backwall echoes
 * from a calibration block (1st, 2nd, 3rd, 4th echoes) and checking that
 * they are evenly spaced.
 *
 * Input: measured TOF values of successive backwall echoes
 * Expected: each echo is exactly one interval apart
 */
export function checkTimeBaseLinearity(
  measuredTOFs: number[],        // us - TOF of 1st, 2nd, 3rd... backwall echoes
  toleranceUs: number = 0.1,
): LinearityCheckData {
  if (measuredTOFs.length < 2) {
    return {
      points: [],
      maxError: 0,
      tolerance: toleranceUs,
      passed: true,
    }
  }

  // Calculate the fundamental interval (should be TOF of first echo)
  const baseInterval = measuredTOFs[0]

  const points = measuredTOFs.map((tof, i) => {
    const expected = baseInterval * (i + 1)
    const error = Math.abs(tof - expected)

    return {
      input: i + 1,          // echo number
      measured: tof,
      expected,
      error,
    }
  })

  const maxError = Math.max(...points.map((p) => p.error))

  return {
    points,
    maxError,
    tolerance: toleranceUs,
    passed: maxError <= toleranceUs,
  }
}

// ---------------------------------------------------------------------------
// Angle Beam Calibration
// ---------------------------------------------------------------------------

/**
 * Verify probe angle on IIW V1 block.
 *
 * The IIW block has a 100mm radius curved surface. The angle is verified by
 * finding the maximum echo from the curved surface and comparing to the
 * expected beam path based on the marked angle.
 *
 * actualAngle = arctan(surfaceDistance / depth) for simple estimation,
 * or more precisely from the IIW block geometry:
 *   The beam hits the 100mm radius at the point where the refracted angle
 *   gives maximum echo. The true angle is derived from the position of
 *   maximum signal relative to the block reference point.
 */
export function verifyAngle(
  nominalAngle: number,          // degrees - marked on probe
  indexToRadius: number,         // mm - measured distance from index point to radius center on IIW block
  blockRadius: number = 100,     // mm - IIW block radius (100mm for V1, 50mm for V2)
): { measuredAngle: number; deviation: number } {
  // For IIW block: sin(angle) = indexToRadius / blockRadius
  // This is valid when maximising the echo from the curved surface
  const sinAngle = Math.min(1, Math.max(-1, indexToRadius / blockRadius))
  const measuredAngle = Math.asin(sinAngle) * (180 / Math.PI)
  const deviation = measuredAngle - nominalAngle

  return { measuredAngle, deviation }
}

/**
 * Calculate the index point (beam exit point) of an angle probe.
 *
 * The index point is found by scanning over the reference radius on the
 * IIW block and noting the probe position at maximum echo. The distance
 * from the probe front face to the block reference line gives the index point.
 */
export function calculateIndexPoint(
  probeFrontToBlockReference: number,  // mm - distance from probe front to block reference line
): { indexPoint: number } {
  return { indexPoint: probeFrontToBlockReference }
}

/**
 * Calculate beam profile from scan data.
 *
 * The beam width is measured by scanning across a reflector (typically SDH)
 * and recording the probe position when the echo drops to -6dB and -20dB
 * from the maximum.
 */
export function calculateBeamProfile(
  scanPositions: number[],       // mm - probe surface positions
  amplitudes: number[],          // % FSH at each position
): {
  beamWidth6dB: number
  beamWidth20dB: number
  peakPosition: number
  peakAmplitude: number
} {
  if (scanPositions.length === 0 || amplitudes.length === 0) {
    return { beamWidth6dB: 0, beamWidth20dB: 0, peakPosition: 0, peakAmplitude: 0 }
  }

  // Find peak
  let peakIdx = 0
  let peakAmp = 0
  amplitudes.forEach((a, i) => {
    if (a > peakAmp) {
      peakAmp = a
      peakIdx = i
    }
  })

  const peakPosition = scanPositions[peakIdx]
  const peakAmplitude = peakAmp

  // -6dB level (50% of peak in amplitude, or -6dB)
  const level6dB = peakAmp * dbToLinear(-6)
  const level20dB = peakAmp * dbToLinear(-20)

  // Find edges at -6dB
  let left6 = scanPositions[0]
  let right6 = scanPositions[scanPositions.length - 1]
  let left20 = scanPositions[0]
  let right20 = scanPositions[scanPositions.length - 1]

  // Scan left from peak
  for (let i = peakIdx; i >= 0; i--) {
    if (amplitudes[i] < level6dB) {
      left6 = scanPositions[i]
      break
    }
  }
  for (let i = peakIdx; i >= 0; i--) {
    if (amplitudes[i] < level20dB) {
      left20 = scanPositions[i]
      break
    }
  }

  // Scan right from peak
  for (let i = peakIdx; i < amplitudes.length; i++) {
    if (amplitudes[i] < level6dB) {
      right6 = scanPositions[i]
      break
    }
  }
  for (let i = peakIdx; i < amplitudes.length; i++) {
    if (amplitudes[i] < level20dB) {
      right20 = scanPositions[i]
      break
    }
  }

  return {
    beamWidth6dB: Math.abs(right6 - left6),
    beamWidth20dB: Math.abs(right20 - left20),
    peakPosition,
    peakAmplitude,
  }
}

/**
 * Calculate the skip distance for angle beam inspection.
 *
 * The skip distance is the surface distance for a full V-path (beam
 * enters surface, reflects off backwall, returns to surface).
 *
 * halfSkip = thickness * tan(angle)
 * fullSkip = 2 * halfSkip
 */
export function calculateSkipDistance(
  angle: number,                 // degrees - refracted angle
  thickness: number,             // mm
): { halfSkip: number; fullSkip: number; beamPathLength: number } {
  const angleRad = angle * (Math.PI / 180)
  const halfSkip = thickness * Math.tan(angleRad)
  const fullSkip = 2 * halfSkip
  const beamPathLength = thickness / Math.cos(angleRad)

  return { halfSkip, fullSkip, beamPathLength }
}

/**
 * Calculate the refracted angle from Snell's law.
 *
 * sin(incidentAngle) / V_wedge = sin(refractedAngle) / V_material
 */
export function calculateRefractedAngle(
  incidentAngle: number,         // degrees
  wedgeVelocity: number,         // m/s (e.g., perspex longitudinal)
  materialVelocity: number,      // m/s (e.g., steel shear)
): { refractedAngle: number; totalReflection: boolean } {
  const incidentRad = incidentAngle * (Math.PI / 180)
  const sinRefracted = (materialVelocity / wedgeVelocity) * Math.sin(incidentRad)

  if (sinRefracted >= 1) {
    return { refractedAngle: 90, totalReflection: true }
  }

  const refractedAngle = Math.asin(sinRefracted) * (180 / Math.PI)
  return { refractedAngle, totalReflection: false }
}

// ---------------------------------------------------------------------------
// Calibration Validation / Drift Detection
// ---------------------------------------------------------------------------

/**
 * Create a new calibration validation tracker.
 */
export function createCalibrationValidation(
  thicknessToleranceMm: number = 0.1,
  sensitivityToleranceDb: number = 2,
  timeLimitHours: number = 8,
): CalibrationValidation {
  return {
    isValid: true,
    lastCheckedAt: Date.now(),
    driftDetected: false,
    thicknessDrift: 0,
    sensitivityDrift: 0,
    tolerances: {
      thicknessMm: thicknessToleranceMm,
      sensitivityDb: sensitivityToleranceDb,
      timeLimitHours,
    },
    checks: [],
  }
}

/**
 * Check calibration validity.
 *
 * Compares current measurement against reference value and checks if the
 * calibration has drifted beyond tolerance. Also checks elapsed time since
 * calibration.
 */
export function validateCalibration(
  validation: CalibrationValidation,
  checkType: "thickness" | "sensitivity" | "periodic",
  expectedValue: number,
  measuredValue: number,
  notes: string = "",
): CalibrationValidation {
  const drift = measuredValue - expectedValue
  const absDrift = Math.abs(drift)

  let tolerance: number
  if (checkType === "thickness") {
    tolerance = validation.tolerances.thicknessMm
  } else if (checkType === "sensitivity") {
    tolerance = validation.tolerances.sensitivityDb
  } else {
    tolerance = validation.tolerances.thicknessMm
  }

  const passed = absDrift <= tolerance

  const check: CalibrationCheckRecord = {
    timestamp: Date.now(),
    type: checkType,
    expected: expectedValue,
    measured: measuredValue,
    drift,
    passed,
    notes,
  }

  // Check time limit
  const hoursSinceLastCal = (Date.now() - validation.lastCheckedAt) / (1000 * 60 * 60)
  const timeExpired = hoursSinceLastCal > validation.tolerances.timeLimitHours

  const updatedChecks = [...validation.checks, check]
  const driftDetected = !passed || timeExpired

  return {
    ...validation,
    isValid: passed && !timeExpired,
    lastCheckedAt: Date.now(),
    driftDetected,
    thicknessDrift: checkType === "thickness" ? drift : validation.thicknessDrift,
    sensitivityDrift: checkType === "sensitivity" ? drift : validation.sensitivityDrift,
    checks: updatedChecks,
  }
}

/**
 * Check if calibration has expired based on time limit.
 */
export function isCalibrationExpired(
  calibratedAt: number,
  timeLimitHours: number = 8,
): { expired: boolean; hoursElapsed: number; hoursRemaining: number } {
  const hoursElapsed = (Date.now() - calibratedAt) / (1000 * 60 * 60)
  const hoursRemaining = Math.max(0, timeLimitHours - hoursElapsed)
  return {
    expired: hoursElapsed > timeLimitHours,
    hoursElapsed,
    hoursRemaining,
  }
}

/**
 * Format time remaining as a human-readable string.
 */
export function formatCalibrationTimer(calibratedAt: number, timeLimitHours: number = 8): string {
  const { expired, hoursRemaining } = isCalibrationExpired(calibratedAt, timeLimitHours)
  if (expired) return "EXPIRED"

  const hours = Math.floor(hoursRemaining)
  const minutes = Math.floor((hoursRemaining - hours) * 60)

  if (hours > 0) {
    return `${hours}h ${minutes}m remaining`
  }
  return `${minutes}m remaining`
}

// ---------------------------------------------------------------------------
// Calibration Storage
// ---------------------------------------------------------------------------

/**
 * Create a new calibration setup with defaults.
 */
export function createCalibrationSetup(name: string = "New Calibration"): CalibrationSetup {
  const now = Date.now()
  return {
    id: `cal-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + 8 * 60 * 60 * 1000, // 8 hours default
    operator: "",
    standard: "",
    equipment: {
      instrumentModel: "",
      instrumentSerial: "",
      probeModel: "",
      probeSerial: "",
      probeType: "straight",
      probeFrequency: 5,
      probeSize: 10,
      wedgeAngle: 0,
      cableLength: 1.5,
      couplant: "glycerin",
      calibrationBlock: "IIW V1",
    },
    zeroOffset: {
      method: "single-point",
      probeDelay: 0,
      calculatedAt: 0,
    },
    velocity: {
      method: "known-material",
      velocity: 5900,
      calculatedAt: 0,
    },
    range: {
      displayRange: 100,
      delayStart: 0,
      screenResolution: 10,
      divisions: 10,
      verifiedAt: [],
      calculatedAt: 0,
    },
    sensitivity: {
      mode: "none",
      dac: null,
      tcgPoints: [],
      referenceGain: 0,
      referenceDescription: "",
      scanningGain: 0,
      calculatedAt: 0,
    },
    angleBeam: null,
    linearityCheck: null,
    validation: createCalibrationValidation(),
    notes: "",
    transferCorrection: 0,
  }
}

/**
 * Save calibration to localStorage.
 */
export function saveCalibration(cal: CalibrationSetup): void {
  const key = `ut-cal-${cal.id}`
  const updated = { ...cal, updatedAt: Date.now() }

  try {
    localStorage.setItem(key, JSON.stringify(updated))

    // Update index of saved calibrations
    const indexKey = "ut-cal-index"
    const existingIndex = JSON.parse(localStorage.getItem(indexKey) ?? "[]") as string[]
    if (!existingIndex.includes(cal.id)) {
      existingIndex.push(cal.id)
      localStorage.setItem(indexKey, JSON.stringify(existingIndex))
    }
  } catch {
    console.error("Failed to save calibration to localStorage")
  }
}

/**
 * Load a calibration from localStorage.
 */
export function loadCalibration(id: string): CalibrationSetup | null {
  try {
    const key = `ut-cal-${id}`
    const data = localStorage.getItem(key)
    if (!data) return null
    return JSON.parse(data) as CalibrationSetup
  } catch {
    console.error("Failed to load calibration from localStorage")
    return null
  }
}

/**
 * List all saved calibrations (id + name + date).
 */
export function listSavedCalibrations(): { id: string; name: string; updatedAt: number }[] {
  try {
    const indexKey = "ut-cal-index"
    const index = JSON.parse(localStorage.getItem(indexKey) ?? "[]") as string[]

    return index
      .map((id) => {
        const cal = loadCalibration(id)
        if (!cal) return null
        return { id: cal.id, name: cal.name, updatedAt: cal.updatedAt }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

/**
 * Delete a calibration from localStorage.
 */
export function deleteCalibration(id: string): void {
  try {
    localStorage.removeItem(`ut-cal-${id}`)
    const indexKey = "ut-cal-index"
    const index = JSON.parse(localStorage.getItem(indexKey) ?? "[]") as string[]
    localStorage.setItem(indexKey, JSON.stringify(index.filter((i) => i !== id)))
  } catch {
    console.error("Failed to delete calibration from localStorage")
  }
}

/**
 * Export calibration as JSON string (for printing / sharing).
 */
export function exportCalibrationJSON(cal: CalibrationSetup): string {
  return JSON.stringify(cal, null, 2)
}

/**
 * Import calibration from JSON string.
 */
export function importCalibrationJSON(json: string): CalibrationSetup | null {
  try {
    const cal = JSON.parse(json) as CalibrationSetup
    if (!cal.id || !cal.name) return null
    return cal
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Wizard Step Factory
// ---------------------------------------------------------------------------

/**
 * Generate the complete set of calibration wizard steps.
 */
export function createWizardSteps(): CalibrationStep[] {
  return [
    {
      id: "step-equipment",
      stepNumber: 1,
      title: "Equipment Setup",
      description: "Select and verify probe, instrument, and calibration block",
      instruction:
        "Select the probe type, frequency, and element size. Enter the cable length " +
        "and couplant type. Choose the calibration block to be used.",
      status: "pending",
      required: true,
      parameter: "equipment",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
    {
      id: "step-zero-offset",
      stepNumber: 2,
      title: "Zero Offset",
      description: "Compensate for probe delay (shoe / wear plate / couplant)",
      instruction:
        "Couple the probe on the thin step of the calibration block. Set Gate A " +
        "over the first backwall echo and capture the reading. Then move to the " +
        "thick step and repeat. The wizard will calculate the probe delay automatically.",
      status: "pending",
      required: true,
      parameter: "zero-offset",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
    {
      id: "step-velocity",
      stepNumber: 3,
      title: "Velocity",
      description: "Set the correct sound velocity for the test material",
      instruction:
        "Couple on a known thickness section. Adjust velocity until the displayed " +
        "thickness matches the known value. For better accuracy, use the two-point " +
        "method with two different thicknesses.",
      status: "pending",
      required: true,
      parameter: "velocity",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
    {
      id: "step-range",
      stepNumber: 4,
      title: "Range",
      description: "Set the display range appropriate for the inspection task",
      instruction:
        "Set the display range to cover the full inspection depth plus some margin. " +
        "Typically 1.5x to 2x the maximum expected thickness. Verify the range by " +
        "checking that calibration block echoes appear at the correct screen positions.",
      status: "pending",
      required: true,
      parameter: "range",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
    {
      id: "step-sensitivity",
      stepNumber: 5,
      title: "Sensitivity (DAC/TCG)",
      description: "Set reference sensitivity using DAC curve or TCG",
      instruction:
        "Scan the reference reflectors at each distance on the calibration block. " +
        "At each reflector, maximize the echo and click Record to capture the DAC point. " +
        "After recording all points, the DAC curve will be calculated automatically. " +
        "You may also add a transfer correction for surface condition.",
      status: "pending",
      required: false,
      parameter: "sensitivity",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
    {
      id: "step-verification",
      stepNumber: 6,
      title: "Verification",
      description: "Verify calibration accuracy on known references",
      instruction:
        "Measure a known thickness on the calibration block to verify the " +
        "calibration is accurate. The reading should match within +/-0.1mm for " +
        "thickness and +/-2dB for sensitivity.",
      status: "pending",
      required: true,
      parameter: "verification",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
    {
      id: "step-save",
      stepNumber: 7,
      title: "Save Calibration",
      description: "Name and store the calibration setup",
      instruction:
        "Enter a descriptive name for this calibration. Add operator name and " +
        "applicable standard. The calibration will be saved with all parameters " +
        "and can be recalled later or printed as a calibration record.",
      status: "pending",
      required: true,
      parameter: "save",
      measurements: {},
      validationPassed: false,
      validationMessage: "",
      completedAt: null,
    },
  ]
}

// ---------------------------------------------------------------------------
// Transfer Correction
// ---------------------------------------------------------------------------

/**
 * Calculate surface transfer correction.
 *
 * Transfer correction accounts for the difference in surface condition
 * between the calibration block and the actual test piece. It is measured
 * by comparing the backwall echo amplitude from both surfaces at the
 * same thickness.
 *
 * transferCorrection = amplitude_on_cal_block - amplitude_on_test_piece (dB)
 */
export function calculateTransferCorrection(
  amplitudeOnCalBlock: number,   // % FSH
  amplitudeOnTestPiece: number,  // % FSH
): { transferCorrection: number } {
  if (amplitudeOnCalBlock <= 0 || amplitudeOnTestPiece <= 0) {
    return { transferCorrection: 0 }
  }

  const transferCorrection = linearToDb(amplitudeOnCalBlock / 100) - linearToDb(amplitudeOnTestPiece / 100)
  return { transferCorrection: Math.max(0, transferCorrection) }
}

// ---------------------------------------------------------------------------
// Auto-detection helpers (for smart wizard prompts)
// ---------------------------------------------------------------------------

/**
 * Detect if a gate has captured a stable echo.
 *
 * Returns true if the gate measurement is above threshold and has been
 * stable (not fluctuating wildly) for a few readings.
 */
export function isEchoCaptured(
  recentAmplitudes: number[],      // last N amplitude readings in % FSH
  threshold: number = 20,          // minimum % FSH to consider captured
  stabilityWindow: number = 5,     // number of recent readings to check
  maxVariation: number = 10,       // maximum % variation allowed
): { captured: boolean; stable: boolean; averageAmplitude: number } {
  if (recentAmplitudes.length < stabilityWindow) {
    return { captured: false, stable: false, averageAmplitude: 0 }
  }

  const recent = recentAmplitudes.slice(-stabilityWindow)
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length
  const maxDev = Math.max(...recent.map((a) => Math.abs(a - avg)))
  const variation = avg > 0 ? (maxDev / avg) * 100 : 100

  const captured = avg >= threshold
  const stable = variation <= maxVariation

  return { captured, stable, averageAmplitude: avg }
}

/**
 * Suggest optimal gate position for backwall echo detection.
 *
 * Based on expected thickness and velocity, calculates where the backwall
 * echo should appear and suggests gate start/width.
 */
export function suggestGatePosition(
  expectedThickness: number,     // mm
  velocity: number,              // m/s
  probeDelay: number = 0,        // us
): { start: number; width: number } {
  const expectedTOF = calculateTOF(expectedThickness, velocity) + probeDelay
  // Gate starts slightly before expected echo, wide enough to capture it
  const margin = expectedTOF * 0.15 // 15% margin
  return {
    start: Math.max(0.5, expectedTOF - margin),
    width: margin * 2.5,
  }
}

// ---------------------------------------------------------------------------
// Calibration report generation
// ---------------------------------------------------------------------------

/**
 * Generate a text-based calibration report suitable for printing.
 */
export function generateCalibrationReport(cal: CalibrationSetup): string {
  const divider = "=".repeat(60)
  const thinDivider = "-".repeat(60)
  const dateStr = new Date(cal.createdAt).toLocaleString()
  const expiryStr = new Date(cal.expiresAt).toLocaleString()

  let report = `${divider}
  ULTRASONIC TESTING CALIBRATION RECORD
${divider}

Calibration ID:    ${cal.id}
Name:              ${cal.name}
Date:              ${dateStr}
Valid Until:       ${expiryStr}
Operator:          ${cal.operator || "N/A"}
Standard:          ${cal.standard || "N/A"}
Notes:             ${cal.notes || "None"}

${thinDivider}
EQUIPMENT
${thinDivider}
Instrument:        ${cal.equipment.instrumentModel} (S/N: ${cal.equipment.instrumentSerial || "N/A"})
Probe:             ${cal.equipment.probeModel} (S/N: ${cal.equipment.probeSerial || "N/A"})
Probe Type:        ${cal.equipment.probeType}
Frequency:         ${cal.equipment.probeFrequency} MHz
Element Size:      ${cal.equipment.probeSize} mm
Wedge Angle:       ${cal.equipment.wedgeAngle} deg
Cable Length:       ${cal.equipment.cableLength} m
Couplant:          ${cal.equipment.couplant}
Cal. Block:        ${cal.equipment.calibrationBlock}

${thinDivider}
ZERO OFFSET
${thinDivider}
Method:            ${cal.zeroOffset.method}
Probe Delay:       ${cal.zeroOffset.probeDelay.toFixed(3)} us
`

  if (cal.zeroOffset.method === "two-point") {
    report += `Thickness 1:       ${cal.zeroOffset.thickness1?.toFixed(2) ?? "N/A"} mm  (TOF: ${cal.zeroOffset.tof1?.toFixed(3) ?? "N/A"} us)
Thickness 2:       ${cal.zeroOffset.thickness2?.toFixed(2) ?? "N/A"} mm  (TOF: ${cal.zeroOffset.tof2?.toFixed(3) ?? "N/A"} us)
`
  }

  report += `
${thinDivider}
VELOCITY
${thinDivider}
Method:            ${cal.velocity.method}
Velocity:          ${cal.velocity.velocity.toFixed(0)} m/s

${thinDivider}
RANGE
${thinDivider}
Display Range:     ${cal.range.displayRange.toFixed(1)} mm
Resolution:        ${cal.range.screenResolution.toFixed(1)} mm/div
Divisions:         ${cal.range.divisions}

${thinDivider}
SENSITIVITY
${thinDivider}
Mode:              ${cal.sensitivity.mode}
Reference Gain:    ${cal.sensitivity.referenceGain.toFixed(1)} dB
Scanning Gain:     ${cal.sensitivity.scanningGain.toFixed(1)} dB
Transfer Corr.:    ${cal.transferCorrection.toFixed(1)} dB
`

  if (cal.sensitivity.dac && cal.sensitivity.dac.points.length > 0) {
    report += `\nDAC Reference: ${cal.sensitivity.dac.referenceReflector.description}\n`
    report += `DAC Points:\n`
    cal.sensitivity.dac.points.forEach((p, i) => {
      report += `  ${i + 1}. Distance: ${p.distance.toFixed(1)}mm  Amplitude: ${p.amplitude.toFixed(1)}% FSH  Gain: ${p.gain.toFixed(1)}dB\n`
    })
  }

  if (cal.angleBeam) {
    report += `
${thinDivider}
ANGLE BEAM
${thinDivider}
Nominal Angle:     ${cal.angleBeam.nominalAngle.toFixed(1)} deg
Measured Angle:    ${cal.angleBeam.measuredAngle.toFixed(1)} deg
Index Point:       ${cal.angleBeam.indexPoint.toFixed(1)} mm
Beam Width (-6dB): ${cal.angleBeam.beamWidth6dB.toFixed(1)} mm
`
  }

  if (cal.linearityCheck) {
    report += `
${thinDivider}
LINEARITY CHECK
${thinDivider}
Amplitude Linearity: ${cal.linearityCheck.amplitudeLinearity.passed ? "PASS" : "FAIL"} (max error: ${cal.linearityCheck.amplitudeLinearity.maxError.toFixed(1)}%)
Time-base Linearity: ${cal.linearityCheck.timeBaseLinearity.passed ? "PASS" : "FAIL"} (max error: ${cal.linearityCheck.timeBaseLinearity.maxError.toFixed(3)} us)
`
  }

  report += `
${divider}
Calibration ${cal.validation.isValid ? "VALID" : "INVALID / EXPIRED"}
${divider}
`

  return report
}
