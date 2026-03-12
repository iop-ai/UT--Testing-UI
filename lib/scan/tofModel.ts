import type {
  Probe,
  SpecimenMetadata,
  CalibrationState,
  ReadingMode,
  LayerTransitTimes,
  MeasuredIntervalResult,
  ProbeTimingModel,
  TimeOfFlightInputs,
} from "@/lib/scan/types"
import { isCalibrationApplicable } from "@/lib/scan/calibration/applyCalibration"

/**
 * Round-trip time through one layer.
 * thickness in mm, velocity in m/s, result in microseconds.
 */
export function computeRoundTripTimeUs(
  thicknessMm: number,
  velocityMs: number,
): number {
  if (thicknessMm <= 0) return 0
  if (velocityMs <= 0) {
    throw new Error("Velocity must be greater than zero.")
  }

  const thicknessM = thicknessMm / 1000
  const roundTripSeconds = (2 * thicknessM) / velocityMs
  return roundTripSeconds * 1_000_000
}

export function getDefaultCoatingVelocityMs(materialKey?: string): number {
  if (materialKey === "epoxy") return 1800
  if (materialKey === "polyurethane") return 1600
  return 1700
}

export function computeLayerTransitTimes(
  args: TimeOfFlightInputs,
): LayerTransitTimes {
  const {
    metalThicknessMm,
    coatingThicknessMm,
    metalVelocityMs,
    coatingVelocityMs,
  } = args

  return {
    coatingRoundTripUs:
      coatingThicknessMm > 0 && coatingVelocityMs
        ? computeRoundTripTimeUs(coatingThicknessMm, coatingVelocityMs)
        : 0,
    metalRoundTripUs: computeRoundTripTimeUs(metalThicknessMm, metalVelocityMs),
  }
}

/**
 * First-pass probe timing model.
 * Dual: 0.35us delay, Single: 0.15us delay.
 */
export function getProbeTimingModel(probe: Probe): ProbeTimingModel {
  const notes: string[] = []

  let probeDelayUs = 0
  let dualElementPathFactor = 1

  if (probe.elementMode === "dual") {
    probeDelayUs = 0.35
    dualElementPathFactor = 1.0
    notes.push("Dual-element probe delay placeholder applied.")
    notes.push("Dual-element path geometry factor reserved for future refinement.")
  } else {
    probeDelayUs = 0.15
    dualElementPathFactor = 1.0
    notes.push("Single-element probe delay placeholder applied.")
  }

  return {
    probeDelayUs,
    dualElementPathFactor,
    notes,
  }
}

export function computeMeasuredIntervalUs(args: {
  mode: ReadingMode
  probe: Probe
  metadata: SpecimenMetadata
  metalThicknessMm: number
  metalVelocityMs: number
  calibration?: CalibrationState
}): MeasuredIntervalResult {
  const { mode, probe, metadata, metalThicknessMm, metalVelocityMs, calibration } = args

  const coatingThicknessMm = metadata.coated
    ? (metadata.coating?.thicknessMm ?? 0)
    : 0

  const coatingVelocityMs = metadata.coated
    ? getDefaultCoatingVelocityMs(metadata.coating?.materialKey)
    : undefined

  const layerTimes = computeLayerTransitTimes({
    metalThicknessMm,
    coatingThicknessMm,
    metalVelocityMs,
    coatingVelocityMs,
  })

  const probeTiming = getProbeTimingModel(probe)
  const notes = [...probeTiming.notes]

  const substrateIntervalUs =
    layerTimes.metalRoundTripUs * probeTiming.dualElementPathFactor

  const coatingIntervalUs = layerTimes.coatingRoundTripUs

  let measuredIntervalUs = 0

  if (mode === "pulse-echo") {
    measuredIntervalUs =
      coatingIntervalUs +
      substrateIntervalUs +
      probeTiming.probeDelayUs
    notes.push("Pulse-echo interval includes coating, substrate, and probe delay.")
  }

  if (mode === "auto-echo-echo") {
    measuredIntervalUs = substrateIntervalUs
    notes.push("Auto echo-to-echo interval uses substrate-only backwall spacing.")
  }

  if (mode === "manual-echo-echo") {
    measuredIntervalUs = substrateIntervalUs
    notes.push("Manual echo-to-echo interval uses substrate-only backwall spacing.")
    notes.push("Manual blanking and threshold do not yet shift interval picks.")
  }

  if (mode === "thru-coat") {
    measuredIntervalUs = substrateIntervalUs
    notes.push("THRU-COAT separates coating interval from substrate interval.")
    notes.push("Displayed thickness uses substrate-only interval.")
    notes.push("Current implementation assumes coating interval is successfully identified.")
  }

  let calibratedVelocityMs: number | undefined
  let effectiveProbeDelayUs = probeTiming.probeDelayUs

  if (calibration && calibration.valid && isCalibrationApplicable(calibration, mode, probe.key, metadata.materialKey)) {
    calibratedVelocityMs = calibration.calibratedVelocityMs

    if (mode === "pulse-echo" && calibration.mode === "pulse-echo") {
      measuredIntervalUs = measuredIntervalUs - probeTiming.probeDelayUs + calibration.probeDelayUs
      effectiveProbeDelayUs = calibration.probeDelayUs
      notes.push("Calibration: replaced placeholder probe delay with calibrated value.")
    }

    measuredIntervalUs -= calibration.zeroOffsetUs
    notes.push(`Calibration applied: velocity=${calibration.calibratedVelocityMs} m/s, zeroOffset=${calibration.zeroOffsetUs} us`)
  }

  return {
    mode,
    measuredIntervalUs,
    coatingRoundTripUs: layerTimes.coatingRoundTripUs,
    metalRoundTripUs: layerTimes.metalRoundTripUs,
    probeDelayUs: effectiveProbeDelayUs,
    dualElementPathFactor: probeTiming.dualElementPathFactor,
    substrateIntervalUs,
    coatingIntervalUs,
    calibratedVelocityMs,
    notes,
  }
}
