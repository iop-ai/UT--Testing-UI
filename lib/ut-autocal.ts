// Flaw Detector-style Auto-Calibration Procedures
// One-touch and automated calibration functions modeled after the
// a flaw detector's AUTO-CAL feature set.
//
// Functions:
//   autoZeroCal          - Automatic probe zero offset from gate reading
//   autoVelocityCal      - Single-point velocity calibration
//   autoVelocityCalTwoPoint - Two-point velocity (eliminates probe delay)
//   autoRangeCal         - Set display range for N backwall echoes
//   autoGain             - Adjust gain to reach target % FSH
//   recordDACPoint       - Record a DAC reference echo at known distance
//   finalizeDACCurve     - Compute DAC + warning/reject curves
//   convertDACtoTCG      - Convert completed DAC curve to TCG gain points
//   runAutoCalSequence   - Full Flaw Detector one-touch calibration
//   verifyCal            - Check reading against known thickness
//   getIIWBlockReferences - Standard IIW V1 block reference data
//
// All calculations use the same conventions as ut-signal.ts:
//   distances in mm, times in us, velocities in m/s, frequencies in MHz

import {
  type WaveformPoint,
  type GateConfig,
  type DACSetup as SignalDACSetup,
  type DACPoint,
  type TCGSetup,
  calculateTOF,
  calculateThickness,
  dbToLinear,
  linearToDb,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------------

/** Result from auto zero calibration */
export interface AutoZeroResult {
  /** Probe zero offset in microseconds */
  zeroOffset: number
  /** Whether calibration succeeded */
  success: boolean
  /** Error message if calibration failed */
  error?: string
  /** Measured peak time in gate (us) */
  measuredTOF?: number
  /** Expected TOF for the known thickness (us) */
  expectedTOF?: number
}

/** Result from auto velocity calibration */
export interface AutoVelocityResult {
  /** Calibrated velocity in m/s */
  velocity: number
  /** Whether calibration succeeded */
  success: boolean
  /** Error message if calibration failed */
  error?: string
  /** Measured TOF used in calculation (us) */
  measuredTOF?: number
}

/** Result from two-point velocity calibration */
export interface AutoVelocityTwoPointResult {
  /** Calibrated velocity in m/s */
  velocity: number
  /** Calculated probe zero offset in us */
  zeroOffset: number
  /** Whether calibration succeeded */
  success: boolean
  /** Error message if calibration failed */
  error?: string
}

/** Result from auto range calibration */
export interface AutoRangeResult {
  /** Display range in mm */
  range: number
  /** Display delay in us */
  delay: number
}

/** Result from auto gain adjustment */
export interface AutoGainResult {
  /** New gain value in dB */
  gain: number
}

/** Result from full auto-cal sequence */
export interface AutoCalSequenceResult {
  /** Whether the full sequence succeeded */
  success: boolean
  /** Calculated probe zero offset in us */
  zeroOffset: number
  /** Calibrated velocity in m/s */
  velocity: number
  /** Display range in mm */
  range: number
  /** Display delay in us */
  delay: number
  /** Gain in dB (adjusted to 80% FSH) */
  gain: number
  /** Per-step details */
  steps: {
    zero: AutoZeroResult
    velocity: AutoVelocityResult
    range: AutoRangeResult
    gain: AutoGainResult
  }
  /** Overall error message if any step failed */
  error?: string
}

/** Result from calibration verification */
export interface CalVerificationResult {
  /** Absolute error in mm */
  error: number
  /** Error as a percentage of known thickness */
  errorPercent: number
  /** Whether the reading is within tolerance */
  pass: boolean
}

/** IIW V1 block reference point */
export interface IIWReferencePoint {
  /** Descriptive name of the reference feature */
  name: string
  /** Feature type */
  type: "radius" | "step" | "hole" | "notch" | "slot"
  /** Sound path distance in mm */
  distance: number
  /** Expected beam angle for maximum echo (degrees, 0 = straight beam) */
  angle: number
  /** Purpose of this reference */
  purpose: string
  /** Nominal dimension in mm */
  dimension: number
  /** Units for the dimension */
  dimensionLabel: string
}

/** Auto-cal DAC setup used during the recording and finalization workflow */
export interface AutoCalDACSetup {
  /** Whether DAC is enabled */
  enabled: boolean
  /** Recorded reference points */
  points: AutoCalDACPoint[]
  /** Interpolated DAC curve (populated after finalization) */
  curve: { time: number; amplitude: number }[]
  /** Warning offset in dB below DAC (typically -6) */
  warningOffset: number
  /** Reject offset in dB below DAC (typically -14) */
  rejectOffset: number
  /** Warning curve (populated after finalization) */
  warningCurve: { time: number; amplitude: number }[]
  /** Reject curve (populated after finalization) */
  rejectCurve: { time: number; amplitude: number }[]
  /** Gain at which DAC was recorded (dB) */
  referenceGain: number
}

/** A single recorded DAC reference point */
export interface AutoCalDACPoint {
  /** Sound path distance in mm */
  distance: number
  /** Time of flight in us */
  timeUs: number
  /** Peak amplitude at this point (0-1 linear) */
  amplitude: number
  /** Gain correction in dB relative to first point */
  gainDb: number
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Find the peak amplitude and its time position within a gate region
 * of a waveform. Works for both RF and rectified signals.
 */
function findGatePeak(
  waveform: WaveformPoint[],
  gate: GateConfig,
): { peakAmplitude: number; peakTime: number; found: boolean } {
  const gateStart = gate.start
  const gateEnd = gate.start + gate.width
  const thresholdLinear = gate.threshold / 100

  let peakAmplitude = 0
  let peakTime = 0
  let found = false

  for (const p of waveform) {
    if (p.time < gateStart || p.time > gateEnd) continue

    const absAmp = Math.abs(p.amplitude)

    if (gate.mode === "first-crossing") {
      // Return the first sample that crosses the threshold
      if (absAmp >= thresholdLinear && !found) {
        peakAmplitude = absAmp
        peakTime = p.time
        found = true
        break
      }
    } else {
      // "peak" or "max-peak" -- find maximum
      if (absAmp > peakAmplitude) {
        peakAmplitude = absAmp
        peakTime = p.time
        found = true
      }
    }
  }

  // Check against threshold for peak modes
  if (gate.mode !== "first-crossing" && found) {
    found = peakAmplitude >= thresholdLinear
  }

  return { peakAmplitude, peakTime, found }
}

/**
 * Clamp a velocity to the physically reasonable range 500..15000 m/s.
 */
function clampVelocity(v: number): number {
  return Math.max(500, Math.min(15000, v))
}

// ---------------------------------------------------------------------------
// 1. Auto Zero Cal
// ---------------------------------------------------------------------------

/**
 * Automatic probe zero offset calibration (Flaw Detector AUTO-CAL style).
 *
 * How it works:
 *   1. The operator couples on a known-thickness calibration block.
 *   2. Gate A is positioned over the first backwall echo.
 *   3. This function finds the peak in Gate A, computes the expected TOF
 *      from the known thickness and velocity, and derives the zero offset
 *      (probe delay) as the difference.
 *
 *   zeroOffset = measuredTOF - expectedTOF
 *   expectedTOF = (2 * thickness * 1000) / velocity
 *
 * @param waveform    - Current A-scan waveform data
 * @param gateA       - Gate A configuration (must be over the backwall echo)
 * @param knownThickness - Known thickness of calibration block step (mm)
 * @param velocity    - Current material velocity (m/s)
 * @returns AutoZeroResult with calculated zero offset
 */
export function autoZeroCal(
  waveform: WaveformPoint[],
  gateA: GateConfig,
  knownThickness: number,
  velocity: number,
): AutoZeroResult {
  // Validate inputs
  if (!gateA.enabled) {
    return { zeroOffset: 0, success: false, error: "Gate A is not enabled" }
  }
  if (knownThickness <= 0) {
    return { zeroOffset: 0, success: false, error: "Known thickness must be greater than zero" }
  }
  if (velocity <= 0) {
    return { zeroOffset: 0, success: false, error: "Velocity must be greater than zero" }
  }
  if (waveform.length === 0) {
    return { zeroOffset: 0, success: false, error: "No waveform data available" }
  }

  // Find peak in gate
  const peak = findGatePeak(waveform, gateA)
  if (!peak.found) {
    return {
      zeroOffset: 0,
      success: false,
      error: "No echo detected in Gate A above threshold. Ensure the probe is coupled and Gate A covers the backwall echo.",
    }
  }

  // Calculate expected round-trip TOF for the known thickness
  const expectedTOF = calculateTOF(knownThickness, velocity)

  // Zero offset = measured - expected
  // If the measured TOF is greater than expected, the difference is the
  // probe delay (sound travels through the delay line / wear plate / couplant
  // before entering the material).
  const zeroOffset = peak.peakTime - expectedTOF

  if (zeroOffset < -0.5) {
    return {
      zeroOffset: 0,
      success: false,
      error: `Calculated zero offset is negative (${zeroOffset.toFixed(3)} us). Check that the velocity and thickness are correct, and that Gate A is on the first backwall echo.`,
      measuredTOF: peak.peakTime,
      expectedTOF,
    }
  }

  return {
    zeroOffset: Math.max(0, zeroOffset),
    success: true,
    measuredTOF: peak.peakTime,
    expectedTOF,
  }
}

// ---------------------------------------------------------------------------
// 2. Auto Velocity Cal (single-point)
// ---------------------------------------------------------------------------

/**
 * Single-point automatic velocity calibration.
 *
 * The operator couples on a known-thickness block. The function measures the
 * peak TOF in Gate A, subtracts the zero offset, and calculates the velocity
 * that would produce the correct thickness reading.
 *
 *   correctedTOF = measuredTOF - zeroOffset
 *   velocity = (2 * thickness * 1000) / correctedTOF
 *
 * @param waveform       - Current A-scan waveform data
 * @param gateA          - Gate A configuration (over backwall echo)
 * @param knownThickness - Known thickness (mm)
 * @param currentVelocity - Current velocity setting (m/s) -- used only for reference
 * @param zeroOffset     - Probe zero offset (us), should be calibrated first
 * @returns AutoVelocityResult with calculated velocity
 */
export function autoVelocityCal(
  waveform: WaveformPoint[],
  gateA: GateConfig,
  knownThickness: number,
  currentVelocity: number,
  zeroOffset: number,
): AutoVelocityResult {
  if (!gateA.enabled) {
    return { velocity: currentVelocity, success: false, error: "Gate A is not enabled" }
  }
  if (knownThickness <= 0) {
    return { velocity: currentVelocity, success: false, error: "Known thickness must be greater than zero" }
  }
  if (waveform.length === 0) {
    return { velocity: currentVelocity, success: false, error: "No waveform data available" }
  }

  const peak = findGatePeak(waveform, gateA)
  if (!peak.found) {
    return {
      velocity: currentVelocity,
      success: false,
      error: "No echo detected in Gate A above threshold.",
    }
  }

  const correctedTOF = peak.peakTime - zeroOffset
  if (correctedTOF <= 0) {
    return {
      velocity: currentVelocity,
      success: false,
      error: "Corrected TOF is zero or negative. Check zero offset calibration.",
      measuredTOF: peak.peakTime,
    }
  }

  // velocity = 2 * thickness_mm / TOF_us  ... but need consistent units:
  // thickness in m = thickness_mm * 1e-3
  // TOF in s = TOF_us * 1e-6
  // v = 2 * (T * 1e-3) / (TOF * 1e-6) = 2 * T * 1000 / TOF
  const velocity = clampVelocity((2 * knownThickness * 1000) / correctedTOF)

  return {
    velocity,
    success: true,
    measuredTOF: peak.peakTime,
  }
}

// ---------------------------------------------------------------------------
// 2b. Auto Velocity Cal (two-point)
// ---------------------------------------------------------------------------

/**
 * Two-point velocity calibration.
 *
 * Eliminates the need for a pre-calibrated zero offset by using two known
 * thicknesses. Solves the system of equations:
 *
 *   TOF1 = 2 * T1 / V + zeroOffset
 *   TOF2 = 2 * T2 / V + zeroOffset
 *
 * Subtracting to eliminate zeroOffset:
 *   V = 2 * (T2 - T1) * 1000 / (TOF2 - TOF1)
 *
 * Then back-substituting:
 *   zeroOffset = TOF1 - (2 * T1 * 1000) / V
 *
 * @param tof1       - Measured TOF on first thickness (us)
 * @param thickness1 - First known thickness (mm)
 * @param tof2       - Measured TOF on second thickness (us)
 * @param thickness2 - Second known thickness (mm)
 * @returns Velocity and zero offset
 */
export function autoVelocityCalTwoPoint(
  tof1: number,
  thickness1: number,
  tof2: number,
  thickness2: number,
): AutoVelocityTwoPointResult {
  // Validate
  if (thickness1 <= 0 || thickness2 <= 0) {
    return { velocity: 5900, zeroOffset: 0, success: false, error: "Thicknesses must be greater than zero" }
  }
  if (Math.abs(thickness2 - thickness1) < 0.1) {
    return { velocity: 5900, zeroOffset: 0, success: false, error: "Thicknesses must differ by at least 0.1 mm" }
  }

  const dTOF = tof2 - tof1
  if (Math.abs(dTOF) < 0.001) {
    return { velocity: 5900, zeroOffset: 0, success: false, error: "TOF values are too close; cannot determine velocity" }
  }

  // Ensure t1 corresponds to the thinner step
  let t1 = thickness1, t2 = thickness2, tof_1 = tof1, tof_2 = tof2
  if (t1 > t2) {
    t1 = thickness2; t2 = thickness1
    tof_1 = tof2; tof_2 = tof1
  }

  // V = 2 * (T2 - T1) * 1000 / (TOF2 - TOF1)  [mm -> m conversion via *1000]
  const velocity = clampVelocity((2 * (t2 - t1) * 1000) / (tof_2 - tof_1))

  // zeroOffset = TOF1 - expectedTOF1
  const expectedTOF1 = calculateTOF(t1, velocity)
  const zeroOffset = Math.max(0, tof_1 - expectedTOF1)

  return { velocity, zeroOffset, success: true }
}

// ---------------------------------------------------------------------------
// 3. Auto Range Cal
// ---------------------------------------------------------------------------

/**
 * Calculate display range to show a specified number of backwall echoes.
 *
 * This is the Flaw Detector "Auto-Range" function that sets the time base so
 * the operator can see the desired number of multiples.
 *
 * range = thickness * numEchoes * 1.1  (10% margin)
 * delay = 0 (typically)
 *
 * @param velocity   - Calibrated velocity (m/s)
 * @param thickness  - Material thickness (mm)
 * @param numEchoes  - Number of backwall echoes to display (1-10)
 * @returns Range and delay settings
 */
export function autoRangeCal(
  velocity: number,
  thickness: number,
  numEchoes: number = 3,
): AutoRangeResult {
  const echoes = Math.max(1, Math.min(10, Math.round(numEchoes)))
  // The sound path for N echoes is N * thickness (one-way equivalent)
  // Add 10% margin so the last echo is not at the very edge of the screen
  const range = thickness * echoes * 1.1

  // Delay is typically 0 for straight beam; in a real instrument you might
  // set it to show from slightly before the first echo.
  const delay = 0

  return { range, delay }
}

// ---------------------------------------------------------------------------
// 4. Auto Gain (80% FSH)
// ---------------------------------------------------------------------------

/**
 * Automatically calculate the gain needed to bring the peak signal in the
 * gate to the target % FSH (default 80%).
 *
 * This is the Flaw Detector "Auto-xx%" function.
 *
 *   gainAdjustment = 20 * log10(targetFSH / currentPeakAmplitude)
 *   newGain = currentGain + gainAdjustment
 *
 * @param currentPeakAmplitude - Current peak amplitude in the gate (% FSH, 0-100)
 * @param currentGain          - Current instrument gain (dB)
 * @param targetFSH            - Target screen height (% FSH, default 80)
 * @returns New gain setting
 */
export function autoGain(
  currentPeakAmplitude: number,
  currentGain: number,
  targetFSH: number = 80,
): AutoGainResult {
  if (currentPeakAmplitude <= 0) {
    // Cannot compute -- no signal
    return { gain: currentGain }
  }

  // Gain adjustment in dB to move from current amplitude to target
  const gainAdjustment = 20 * Math.log10(targetFSH / currentPeakAmplitude)
  const gain = currentGain + gainAdjustment

  // Clamp to realistic instrument range (0 to 110 dB)
  return { gain: Math.max(0, Math.min(110, gain)) }
}

// ---------------------------------------------------------------------------
// 5. DAC Calibration Procedure
// ---------------------------------------------------------------------------

/**
 * Create an empty AutoCalDACSetup ready for recording points.
 */
export function createAutoCalDACSetup(referenceGain: number = 0): AutoCalDACSetup {
  return {
    enabled: false,
    points: [],
    curve: [],
    warningOffset: -6,
    rejectOffset: -14,
    warningCurve: [],
    rejectCurve: [],
    referenceGain,
  }
}

/**
 * Record a DAC reference point from the current waveform and gate reading.
 *
 * The operator positions the probe to maximize the echo from a reference
 * reflector at a known distance, then calls this function to capture the
 * amplitude and time-of-flight.
 *
 * Points are kept sorted by distance. The function returns a new copy of the
 * DACSetup with the added point. Call finalizeDACCurve() after all points
 * are recorded to generate the interpolated curve.
 *
 * @param dacSetup  - Current DAC setup
 * @param waveform  - Current waveform
 * @param gate      - Gate positioned over the reference echo
 * @param distance  - Known sound path distance to the reflector (mm)
 * @returns Updated AutoCalDACSetup with the new point appended
 */
export function recordAutoCalDACPoint(
  dacSetup: AutoCalDACSetup,
  waveform: WaveformPoint[],
  gate: GateConfig,
  distance: number,
): AutoCalDACSetup {
  const peak = findGatePeak(waveform, gate)
  if (!peak.found) {
    // No echo in gate -- return unchanged
    return dacSetup
  }

  const newPoint: AutoCalDACPoint = {
    distance,
    timeUs: peak.peakTime,
    amplitude: peak.peakAmplitude, // 0-1 linear
    gainDb: 0, // will be computed during finalization
  }

  const updatedPoints = [...dacSetup.points, newPoint].sort((a, b) => a.distance - b.distance)

  return {
    ...dacSetup,
    points: updatedPoints,
  }
}

/**
 * Finalize the DAC curve after all reference points have been recorded.
 *
 * Computes the gain correction for each point relative to the first (nearest)
 * point, then generates a densely interpolated DAC curve plus warning and
 * reject curves at the configured offsets.
 *
 * Interpolation is performed in the dB domain (linear in dB vs. time) which
 * matches the Flaw Detector behavior.
 *
 * @param dacSetup - DAC setup with recorded points
 * @returns Finalized AutoCalDACSetup with interpolated curves
 */
export function finalizeDACCurve(dacSetup: AutoCalDACSetup): AutoCalDACSetup {
  const pts = dacSetup.points
  if (pts.length === 0) {
    return { ...dacSetup, curve: [], warningCurve: [], rejectCurve: [], enabled: false }
  }

  // Use the first point as the 0 dB reference
  const refAmplitude = pts[0].amplitude
  if (refAmplitude <= 0) {
    return { ...dacSetup, curve: [], warningCurve: [], rejectCurve: [], enabled: false }
  }

  // Compute gainDb for each point relative to the first
  const calibratedPoints: AutoCalDACPoint[] = pts.map((pt) => ({
    ...pt,
    gainDb: linearToDb(pt.amplitude) - linearToDb(refAmplitude),
  }))

  // Build dense interpolated curve
  const tStart = calibratedPoints[0].timeUs
  const tEnd = calibratedPoints[calibratedPoints.length - 1].timeUs
  // Extend 20% beyond last point for extrapolation
  const tExtend = tEnd + (tEnd - tStart) * 0.2
  const step = 0.1 // us per sample

  const curve: { time: number; amplitude: number }[] = []
  const warningCurve: { time: number; amplitude: number }[] = []
  const rejectCurve: { time: number; amplitude: number }[] = []

  for (let t = tStart; t <= tExtend + step * 0.5; t += step) {
    const ampDb = interpolateDACDb(calibratedPoints, t, refAmplitude)
    const ampLinear = dbToLinear(ampDb)

    curve.push({ time: t, amplitude: Math.max(0, Math.min(1, ampLinear)) })
    warningCurve.push({
      time: t,
      amplitude: Math.max(0, Math.min(1, dbToLinear(ampDb + dacSetup.warningOffset))),
    })
    rejectCurve.push({
      time: t,
      amplitude: Math.max(0, Math.min(1, dbToLinear(ampDb + dacSetup.rejectOffset))),
    })
  }

  return {
    ...dacSetup,
    points: calibratedPoints,
    curve,
    warningCurve,
    rejectCurve,
    enabled: true,
  }
}

/**
 * Interpolate the DAC amplitude in dB at a given time position.
 * Between points: linear interpolation in dB.
 * Before first point: hold at first point level.
 * After last point: extrapolate using the slope of the last two points.
 */
function interpolateDACDb(
  points: AutoCalDACPoint[],
  time: number,
  refAmplitude: number,
): number {
  const refDb = linearToDb(refAmplitude)

  if (points.length === 1) {
    return refDb + points[0].gainDb
  }

  // Before first point
  if (time <= points[0].timeUs) {
    return refDb + points[0].gainDb
  }

  // After last point -- extrapolate
  if (time >= points[points.length - 1].timeUs) {
    if (points.length >= 2) {
      const p1 = points[points.length - 2]
      const p2 = points[points.length - 1]
      const slopeDbPerUs =
        (p2.gainDb - p1.gainDb) / (p2.timeUs - p1.timeUs)
      const extraDb = slopeDbPerUs * (time - p2.timeUs)
      return refDb + p2.gainDb + extraDb
    }
    return refDb + points[points.length - 1].gainDb
  }

  // Between points -- linear interpolation in dB
  for (let i = 0; i < points.length - 1; i++) {
    if (time >= points[i].timeUs && time <= points[i + 1].timeUs) {
      const frac =
        (time - points[i].timeUs) / (points[i + 1].timeUs - points[i].timeUs)
      const interpDb =
        points[i].gainDb + frac * (points[i + 1].gainDb - points[i].gainDb)
      return refDb + interpDb
    }
  }

  return refDb
}

// ---------------------------------------------------------------------------
// 6. TCG from DAC
// ---------------------------------------------------------------------------

/**
 * Convert a finalized DAC curve to TCG (Time Corrected Gain) points.
 *
 * DAC draws a reference curve on the display; TCG modifies the receiver
 * gain vs. time so the A-scan itself is corrected. They achieve the same
 * goal (equal-sized reflectors at equal screen height).
 *
 * Each DAC point's gainDb (the amount by which the echo is below reference)
 * is inverted to become a positive TCG gain boost at that time position.
 *
 * @param dacSetup - Finalized AutoCalDACSetup
 * @param maxGain  - Maximum allowed TCG gain in dB (typically 40-50 dB)
 * @returns TCGSetup compatible with ut-signal's TCG functions
 */
export function convertDACtoTCG(
  dacSetup: AutoCalDACSetup,
  maxGain: number = 50,
): TCGSetup {
  if (!dacSetup.enabled || dacSetup.points.length === 0) {
    return { enabled: false, points: [] }
  }

  const tcgPoints = dacSetup.points.map((pt) => ({
    time: pt.timeUs,
    // Invert: DAC gainDb is negative (amplitude drops), TCG applies
    // a positive gain to compensate.
    gain: Math.min(maxGain, Math.max(0, -pt.gainDb)),
  }))

  return {
    enabled: true,
    points: tcgPoints,
  }
}

// ---------------------------------------------------------------------------
// 7. Flaw Detector One-Touch Cal Sequence
// ---------------------------------------------------------------------------

/**
 * Run the full Flaw Detector-style automatic calibration sequence.
 *
 * This is the "one-touch" AUTO-CAL procedure:
 *   Step 1: Auto-zero on the thin step of a calibration block
 *   Step 2: Auto-velocity on the thick step (using the zero offset from step 1)
 *   Step 3: Auto-range (set display for 3 backwall echoes on thick step)
 *   Step 4: Auto-gain to 80% FSH on the thick step backwall
 *
 * The function requires two waveforms: one captured on the thin step and one
 * on the thick step. Gate A must be positioned over the first backwall echo
 * in each waveform.
 *
 * @param waveforms      - Object with `thin` and `thick` waveforms
 * @param gateA          - Gate A configuration (should cover backwall in both)
 * @param thinThickness  - Known thickness of the thin step (mm)
 * @param thickThickness - Known thickness of the thick step (mm)
 * @param currentGain    - Current instrument gain (dB)
 * @param initialVelocity - Starting velocity estimate (m/s, default 5900)
 * @returns Full CalibrationResult with all computed values
 */
export function runAutoCalSequence(
  waveforms: { thin: WaveformPoint[]; thick: WaveformPoint[] },
  gateA: GateConfig,
  thinThickness: number,
  thickThickness: number,
  currentGain: number = 40,
  initialVelocity: number = 5900,
): AutoCalSequenceResult {
  // Step 1: Auto-zero on thin step
  const zeroResult = autoZeroCal(
    waveforms.thin,
    gateA,
    thinThickness,
    initialVelocity,
  )

  if (!zeroResult.success) {
    return {
      success: false,
      zeroOffset: 0,
      velocity: initialVelocity,
      range: 100,
      delay: 0,
      gain: currentGain,
      steps: {
        zero: zeroResult,
        velocity: { velocity: initialVelocity, success: false, error: "Skipped: zero cal failed" },
        range: { range: 100, delay: 0 },
        gain: { gain: currentGain },
      },
      error: `Auto-zero failed: ${zeroResult.error}`,
    }
  }

  // Step 2: Auto-velocity on thick step using the zero offset from step 1
  const velocityResult = autoVelocityCal(
    waveforms.thick,
    gateA,
    thickThickness,
    initialVelocity,
    zeroResult.zeroOffset,
  )

  // If velocity cal fails, we can still proceed with the initial velocity
  const calibratedVelocity = velocityResult.success
    ? velocityResult.velocity
    : initialVelocity

  // After getting velocity, re-derive zero offset more precisely using
  // the two-point method if we have both TOFs
  let finalZeroOffset = zeroResult.zeroOffset
  if (velocityResult.success && zeroResult.measuredTOF && velocityResult.measuredTOF) {
    const twoPoint = autoVelocityCalTwoPoint(
      zeroResult.measuredTOF, thinThickness,
      velocityResult.measuredTOF, thickThickness,
    )
    if (twoPoint.success) {
      finalZeroOffset = twoPoint.zeroOffset
    }
  }

  // Step 3: Auto-range
  const rangeResult = autoRangeCal(calibratedVelocity, thickThickness, 3)

  // Step 4: Auto-gain on thick step backwall
  const thickPeak = findGatePeak(waveforms.thick, gateA)
  const peakFSH = thickPeak.found ? thickPeak.peakAmplitude * 100 : 0
  const gainResult = autoGain(peakFSH, currentGain, 80)

  return {
    success: zeroResult.success && velocityResult.success,
    zeroOffset: finalZeroOffset,
    velocity: calibratedVelocity,
    range: rangeResult.range,
    delay: rangeResult.delay,
    gain: gainResult.gain,
    steps: {
      zero: { ...zeroResult, zeroOffset: finalZeroOffset },
      velocity: velocityResult,
      range: rangeResult,
      gain: gainResult,
    },
    error: !velocityResult.success
      ? `Velocity cal warning: ${velocityResult.error}`
      : undefined,
  }
}

// ---------------------------------------------------------------------------
// 8. Calibration Verification
// ---------------------------------------------------------------------------

/**
 * Verify calibration accuracy by comparing a measured thickness to a known
 * reference.
 *
 * This is the standard post-calibration verification check required by most
 * UT procedures and codes (ASME V, EN 12668, etc.).
 *
 * @param measuredThickness - Thickness reading from the instrument (mm)
 * @param knownThickness    - Certified reference thickness (mm)
 * @param tolerancePercent  - Acceptance tolerance as a percentage of known (default 1%)
 * @returns Verification result with error and pass/fail
 */
export function verifyCal(
  measuredThickness: number,
  knownThickness: number,
  tolerancePercent: number = 1,
): CalVerificationResult {
  const error = Math.abs(measuredThickness - knownThickness)
  const errorPercent = knownThickness > 0 ? (error / knownThickness) * 100 : 100
  const pass = errorPercent <= tolerancePercent

  return { error, errorPercent, pass }
}

// ---------------------------------------------------------------------------
// 9. IIW Block Reference Points
// ---------------------------------------------------------------------------

/**
 * Return the standard reference features of an IIW V1 (Type 1) calibration
 * block per BS EN ISO 2400 / BS EN ISO 7963.
 *
 * The IIW V1 block is 300mm x 75mm x 50mm, made from low-carbon steel
 * (V_L = 5920 m/s, V_S = 3250 m/s). Key features:
 *
 *   - 25mm radius:  Angle verification (beam angle check)
 *   - 50mm radius:  Alternative angle check for steep angles
 *   - 91mm radius:  Range calibration for angle probes (91mm sound path
 *                   corresponds to 100mm on the scale when using the 25mm
 *                   radius reference)
 *   - 100mm radius: Primary range reference for angle probes
 *   - 1.5mm SDH:   Side-drilled hole for sensitivity reference
 *   - 50mm step:    Straight-beam zero offset and range check
 *   - 25mm step:    Straight-beam calibration step
 *   - Perspex insert: Time-base linearity check (different velocity)
 *
 * @returns Array of IIW block reference features with expected values
 */
export function getIIWBlockReferences(): IIWReferencePoint[] {
  return [
    {
      name: "25mm Radius (angle check)",
      type: "radius",
      distance: 25,
      angle: 0,
      purpose: "Angle probe verification. Maximize echo from 25mm radius; measure probe-to-reference distance to calculate actual refracted angle. sin(angle) = offset / radius.",
      dimension: 25,
      dimensionLabel: "mm radius",
    },
    {
      name: "50mm Radius (steep angle check)",
      type: "radius",
      distance: 50,
      angle: 0,
      purpose: "Angle verification for probes > 60 degrees where 25mm radius geometry does not give a clear reflection.",
      dimension: 50,
      dimensionLabel: "mm radius",
    },
    {
      name: "91mm Quadrant (range cal)",
      type: "radius",
      distance: 91,
      angle: 0,
      purpose: "Range calibration for angle beam probes. The 91mm sound path from the quadrant edge sets the first reference for time-base calibration.",
      dimension: 91,
      dimensionLabel: "mm sound path",
    },
    {
      name: "100mm Radius (primary range)",
      type: "radius",
      distance: 100,
      angle: 0,
      purpose: "Primary range reference for angle probes. 100mm sound path used as the main calibration point for setting screen range.",
      dimension: 100,
      dimensionLabel: "mm sound path",
    },
    {
      name: "1.5mm SDH (sensitivity reference)",
      type: "hole",
      distance: 0,
      angle: 0,
      purpose: "1.5mm diameter side-drilled hole at 19mm depth. Used to set sensitivity (DAC) reference level for angle beam inspection per many codes.",
      dimension: 1.5,
      dimensionLabel: "mm diameter SDH",
    },
    {
      name: "50mm Thickness (straight beam range)",
      type: "step",
      distance: 50,
      angle: 0,
      purpose: "50mm thick section for straight beam range calibration, zero offset, and velocity calibration.",
      dimension: 50,
      dimensionLabel: "mm thickness",
    },
    {
      name: "25mm Step (straight beam thin step)",
      type: "step",
      distance: 25,
      angle: 0,
      purpose: "25mm step for two-point zero offset calibration. Use with the 50mm section for probe delay calculation.",
      dimension: 25,
      dimensionLabel: "mm thickness",
    },
    {
      name: "Notch (resolution check)",
      type: "notch",
      distance: 0,
      angle: 0,
      purpose: "Surface notch for near-surface resolution check and angle probe index point measurement.",
      dimension: 2,
      dimensionLabel: "mm deep notch",
    },
    {
      name: "Perspex Insert (linearity check)",
      type: "slot",
      distance: 0,
      angle: 0,
      purpose: "Perspex insert with different acoustic velocity (2730 m/s) for checking time-base linearity. Echoes from perspex-steel interface arrive at different intervals.",
      dimension: 0,
      dimensionLabel: "",
    },
  ]
}
