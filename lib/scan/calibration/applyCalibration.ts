import type { ReadingMode, ProbeKey, CalibrationState } from "@/lib/scan/types"

/**
 * Check whether a calibration state is applicable to the current scan context.
 */
export function isCalibrationApplicable(
  cal: CalibrationState,
  mode: ReadingMode,
  probeKey: ProbeKey,
  materialKey: string,
): boolean {
  if (!cal.valid) return false
  if (cal.probeKey !== probeKey) return false
  if (cal.materialKey !== materialKey) return false

  if (cal.mode === "pulse-echo") {
    return mode === "pulse-echo"
  }

  if (cal.mode === "echo-echo") {
    return mode === "auto-echo-echo" || mode === "manual-echo-echo" || mode === "thru-coat"
  }

  return false
}

/**
 * Apply calibration corrections to a raw measured interval.
 */
export function applyCalibratedInterval(
  rawIntervalUs: number,
  calibration: CalibrationState,
  mode: ReadingMode,
): { calibratedIntervalUs: number; calibratedVelocityMs: number; notes: string[] } {
  const notes: string[] = []

  const applicable = isCalibrationApplicable(
    calibration,
    mode,
    calibration.probeKey,
    calibration.materialKey,
  )

  if (!applicable) {
    notes.push(`Calibration (${calibration.mode}) not applicable to ${mode} mode; using raw interval.`)
    return { calibratedIntervalUs: rawIntervalUs, calibratedVelocityMs: calibration.calibratedVelocityMs, notes }
  }

  let calibratedIntervalUs: number

  if (calibration.mode === "pulse-echo" && mode === "pulse-echo") {
    calibratedIntervalUs = rawIntervalUs - calibration.probeDelayUs - calibration.zeroOffsetUs
    notes.push("Applied pulse-echo calibration: subtracted probe delay and zero offset.")
  } else {
    calibratedIntervalUs = rawIntervalUs - calibration.zeroOffsetUs
    notes.push("Applied echo-echo calibration: subtracted zero offset.")
  }

  if (calibratedIntervalUs < 0) {
    calibratedIntervalUs = 0
    notes.push("Calibrated interval clamped to 0.")
  }

  return {
    calibratedIntervalUs,
    calibratedVelocityMs: calibration.calibratedVelocityMs,
    notes,
  }
}

export function applyCoatingCompensationCal(displayedMm: number, deltaMm: number): number {
  return displayedMm - deltaMm
}
