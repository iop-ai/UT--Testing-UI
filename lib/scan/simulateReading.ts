import type {
  Material,
  Probe,
  SpecimenMetadata,
  CalibrationState,
  ProbeFootprintResult,
  ReadingMode,
  SimulatedReadingResult,
} from "@/lib/scan/types"
import { computeMeasuredIntervalUs, getDefaultCoatingVelocityMs } from "./tofModel"

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function computeStability(confidence: number): "stable" | "unstable" {
  return confidence >= 0.75 ? "stable" : "unstable"
}

function intervalUsToThicknessMm(intervalUs: number, velocityMs: number): number {
  const intervalSeconds = intervalUs / 1_000_000
  const thicknessM = (velocityMs * intervalSeconds) / 2
  return thicknessM * 1000
}

function computeThicknessStdDev(result: ProbeFootprintResult): number {
  const cells = result.cells
  if (cells.length <= 1) return 0

  const mean =
    cells.reduce((sum, cell) => sum + cell.thicknessMm, 0) / cells.length

  const variance =
    cells.reduce((sum, cell) => {
      const diff = cell.thicknessMm - mean
      return sum + diff * diff
    }, 0) / cells.length

  return Math.sqrt(variance)
}

function computeUniformityScore(result: ProbeFootprintResult): number {
  const spread = result.maxThicknessMm - result.minThicknessMm
  const stdDev = computeThicknessStdDev(result)

  const spreadPenalty = clamp(spread / 2.0, 0, 1)
  const stdPenalty = clamp(stdDev / 0.75, 0, 1)

  const score = 1 - (0.65 * spreadPenalty + 0.35 * stdPenalty)
  return clamp(score, 0, 1)
}

function computeEdgeCoverageScore(_result: ProbeFootprintResult): number {
  return 1
}

function computeModeSupportScore(args: {
  mode: ReadingMode
  metadata: SpecimenMetadata
  result: ProbeFootprintResult
}): number {
  const { mode, metadata, result } = args
  const spread = result.maxThicknessMm - result.minThicknessMm

  let score = 1

  if (mode === "auto-echo-echo" || mode === "manual-echo-echo") {
    score -= clamp(spread / 1.25, 0, 0.45)
    if (mode === "manual-echo-echo") {
      score += 0.05
    }
  }

  if (mode === "thru-coat") {
    if (metadata.coated) {
      score += 0.05
    } else {
      score -= 0.05
    }
  }

  if (mode === "pulse-echo" && metadata.coated) {
    score -= 0.08
  }

  return clamp(score, 0, 1)
}

function computeConfidence(args: {
  result: ProbeFootprintResult
  mode: ReadingMode
  metadata: SpecimenMetadata
}): number {
  const { result, mode, metadata } = args

  const uniformityScore = computeUniformityScore(result)
  const edgeCoverageScore = computeEdgeCoverageScore(result)
  const modeSupportScore = computeModeSupportScore({ mode, metadata, result })

  const confidence =
    0.7 * uniformityScore +
    0.2 * edgeCoverageScore +
    0.1 * modeSupportScore

  return roundTo(clamp(confidence, 0, 1), 3)
}

export function simulateReading(args: {
  footprint: ProbeFootprintResult
  probe: Probe
  material: Material
  metadata: SpecimenMetadata
  mode: ReadingMode
  calibration?: CalibrationState
}): SimulatedReadingResult {
  const { footprint, probe, material, metadata, mode, calibration } = args

  const notes: string[] = []
  const effectiveMetalThicknessMm = footprint.weightedThicknessMm

  const coatingThicknessMm = metadata.coated
    ? (metadata.coating?.thicknessMm ?? 0)
    : 0

  const isEchoEcho =
    mode === "auto-echo-echo" || mode === "manual-echo-echo"

  if (isEchoEcho && !probe.supportsEchoEcho) {
    throw new Error(`${probe.key} does not support echo-to-echo mode.`)
  }
  if (mode === "pulse-echo" && !probe.supportsPulseEcho) {
    throw new Error(`${probe.key} does not support pulse-echo mode.`)
  }
  if (mode === "thru-coat" && !probe.supportsThruCoat) {
    throw new Error(`${probe.key} does not support THRU-COAT mode.`)
  }

  const tof = computeMeasuredIntervalUs({
    mode,
    probe,
    metadata,
    metalThicknessMm: effectiveMetalThicknessMm,
    metalVelocityMs: material.velocityMs,
    calibration,
  })

  const effectiveVelocityMs = tof.calibratedVelocityMs ?? material.velocityMs

  let displayedThicknessMm = intervalUsToThicknessMm(
    tof.measuredIntervalUs,
    effectiveVelocityMs,
  )

  const apparentCoatingErrorMm = Math.max(
    0,
    displayedThicknessMm - effectiveMetalThicknessMm,
  )

  let totalPathThicknessMm = displayedThicknessMm
  let derivedCoatingThicknessMm: number | null = null

  if (mode === "pulse-echo") {
    notes.push("Displayed thickness derived from pulse-echo measured interval.")
    if (metadata.coated) {
      notes.push("Pulse-echo includes coating transit time.")
      notes.push("Conventional coating over-read depends on coating velocity vs metal velocity.")
    }
  }

  if (mode === "auto-echo-echo") {
    totalPathThicknessMm = effectiveMetalThicknessMm
    notes.push("Displayed thickness derived from auto echo-to-echo interval.")
    notes.push("Coating excluded because the interval is measured within the substrate.")
  }

  if (mode === "manual-echo-echo") {
    totalPathThicknessMm = effectiveMetalThicknessMm
    notes.push("Displayed thickness derived from manual echo-to-echo interval.")
    notes.push("Manual blanking and threshold controls are not yet explicitly modeled.")
  }

  if (mode === "thru-coat") {
    totalPathThicknessMm = effectiveMetalThicknessMm + coatingThicknessMm
    notes.push("Displayed thickness derived from substrate-only THRU-COAT interval.")
    notes.push("THRU-COAT uses separated coating and substrate timing intervals.")

    if (tof.coatingIntervalUs > 0 && metadata.coated) {
      const coatingVelocityMs = getDefaultCoatingVelocityMs(
        metadata.coating?.materialKey,
      )
      derivedCoatingThicknessMm = intervalUsToThicknessMm(
        tof.coatingIntervalUs,
        coatingVelocityMs,
      )
      notes.push("Derived coating thickness computed from separated coating interval.")
    }
  }

  if (
    calibration &&
    calibration.valid &&
    calibration.coatingDeltaMm != null &&
    calibration.coatingDeltaMm > 0 &&
    mode === "pulse-echo" &&
    metadata.coated
  ) {
    displayedThicknessMm -= calibration.coatingDeltaMm
    notes.push(`Coating compensation applied: subtracted ${calibration.coatingDeltaMm.toFixed(3)} mm delta.`)
  }

  if (tof.calibratedVelocityMs) {
    notes.push(`Using calibrated velocity: ${tof.calibratedVelocityMs} m/s (catalog: ${material.velocityMs} m/s)`)
  }

  const confidence = computeConfidence({
    result: footprint,
    mode,
    metadata,
  })

  const stability = computeStability(confidence)

  return {
    mode,
    probeKey: probe.key,
    displayedThicknessMm,
    effectiveMetalThicknessMm,
    coatingThicknessMm,
    apparentCoatingErrorMm,
    measuredIntervalUs: tof.measuredIntervalUs,
    metalRoundTripUs: tof.metalRoundTripUs,
    coatingRoundTripUs: tof.coatingRoundTripUs,
    substrateIntervalUs: tof.substrateIntervalUs,
    coatingIntervalUs: tof.coatingIntervalUs,
    probeDelayUs: tof.probeDelayUs,
    derivedCoatingThicknessMm,
    totalPathThicknessMm,
    stability,
    confidence,
    notes: [...tof.notes, ...notes],
  }
}
