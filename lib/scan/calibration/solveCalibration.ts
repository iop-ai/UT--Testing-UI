import { computeRoundTripTimeUs } from "@/lib/scan/tofModel"
import type {
  CalibrationSolveInput,
  CalibrationSolveResult,
  CalibrationValidationError,
  CoatingCompensationCalResult,
  Probe,
} from "@/lib/scan/types"

/**
 * Solve calibration values from a single reference measurement.
 */
export function solveCalibration(input: CalibrationSolveInput): CalibrationSolveResult {
  const {
    mode,
    catalogVelocityMs,
    referenceThicknessMm,
    measuredIntervalUs,
  } = input

  const notes: string[] = []
  let calibratedVelocityMs: number
  let probeDelayUs: number
  let zeroOffsetUs = 0

  if (mode === "echo-echo") {
    probeDelayUs = 0
    const intervalS = measuredIntervalUs / 1_000_000
    const thicknessM = referenceThicknessMm / 1000
    calibratedVelocityMs = (2 * thicknessM) / intervalS
    notes.push("Echo-echo solve: probe delay is 0, velocity solved directly.")
  } else {
    const expectedRoundTripUs = computeRoundTripTimeUs(referenceThicknessMm, catalogVelocityMs)
    probeDelayUs = measuredIntervalUs - expectedRoundTripUs

    if (probeDelayUs < 0) {
      probeDelayUs = 0
      notes.push("Computed probe delay was negative; clamped to 0.")
    }

    const correctedIntervalUs = measuredIntervalUs - probeDelayUs
    const correctedIntervalS = correctedIntervalUs / 1_000_000
    const thicknessM = referenceThicknessMm / 1000
    calibratedVelocityMs = (2 * thicknessM) / correctedIntervalS

    notes.push("Pulse-echo solve: probe delay derived from catalog velocity, then velocity refined.")
  }

  const calibratedIntervalUs = mode === "echo-echo"
    ? measuredIntervalUs
    : measuredIntervalUs - probeDelayUs - zeroOffsetUs
  const calibratedIntervalS = calibratedIntervalUs / 1_000_000
  const displayedThicknessM = (calibratedVelocityMs * calibratedIntervalS) / 2
  const displayedThicknessMm = displayedThicknessM * 1000
  const residualErrorMm = Math.abs(displayedThicknessMm - referenceThicknessMm)

  return {
    calibratedVelocityMs,
    probeDelayUs,
    zeroOffsetUs,
    residualErrorMm,
    notes,
  }
}

export function solveCoatingCompensation(
  peThicknessMm: number,
  eeThicknessMm: number,
): CoatingCompensationCalResult {
  const notes: string[] = []
  const delta = peThicknessMm - eeThicknessMm

  if (delta < 0) {
    notes.push("P-E reading is less than E-E reading; delta clamped to 0.")
    return { coatingDeltaMm: 0, valid: false, notes }
  }

  if (delta === 0) {
    notes.push("No coating influence detected (delta = 0).")
  } else {
    notes.push(`Coating delta: ${delta.toFixed(3)} mm`)
  }

  return { coatingDeltaMm: delta, valid: true, notes }
}

export function validateCalibrationInputs(
  input: CalibrationSolveInput,
  probe: Probe,
): CalibrationValidationError[] {
  const errors: CalibrationValidationError[] = []

  if (input.measuredIntervalUs <= 0) {
    errors.push({
      code: "NO_ECHO",
      message: "Measured interval must be > 0 (no echo detected).",
    })
  }

  if (probe.preferredThicknessRangeMm) {
    const { min, max } = probe.preferredThicknessRangeMm
    if (input.referenceThicknessMm < min || input.referenceThicknessMm > max) {
      errors.push({
        code: "PROBE_RANGE",
        message: `Reference thickness ${input.referenceThicknessMm} mm is outside probe range [${min}, ${max}] mm.`,
      })
    }
  }

  if (input.mode === "echo-echo" && !probe.supportsEchoEcho) {
    errors.push({
      code: "MODE_MISMATCH",
      message: `Probe ${probe.key} does not support echo-echo mode.`,
    })
  }

  if (input.mode === "pulse-echo" && !probe.supportsPulseEcho) {
    errors.push({
      code: "MODE_MISMATCH",
      message: `Probe ${probe.key} does not support pulse-echo mode.`,
    })
  }

  if (input.measuredIntervalUs > 0) {
    const intervalS = input.measuredIntervalUs / 1_000_000
    const thicknessM = input.referenceThicknessMm / 1000
    const tentativeVelocity = (2 * thicknessM) / intervalS

    if (tentativeVelocity < 1000 || tentativeVelocity > 15000) {
      errors.push({
        code: "VELOCITY_RANGE",
        message: `Solved velocity ${tentativeVelocity.toFixed(0)} m/s is outside sane range [1000, 15000] m/s.`,
      })
    }

    if (input.mode === "pulse-echo") {
      const expectedRoundTrip = computeRoundTripTimeUs(input.referenceThicknessMm, input.catalogVelocityMs)
      const tentativeDelay = input.measuredIntervalUs - expectedRoundTrip
      if (tentativeDelay >= 5) {
        errors.push({
          code: "DELAY_RANGE",
          message: `Computed probe delay ${tentativeDelay.toFixed(3)} us exceeds 5 us limit.`,
        })
      }
    }
  }

  return errors
}
