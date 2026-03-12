import type { SimulatedReadingResult } from "@/lib/scan/types"

export interface CoatingCompensationResult {
  pulseEchoThicknessMm: number
  echoEchoThicknessMm: number
  coatingDeltaMm: number
  notes: string[]
}

export interface CompensatedReadingResult {
  rawPulseEchoThicknessMm: number
  coatingDeltaMm: number
  compensatedMetalThicknessMm: number
  notes: string[]
}

export function computeCoatingDeltaMm(args: {
  pulseEcho: SimulatedReadingResult
  echoEcho: SimulatedReadingResult
}): CoatingCompensationResult {
  const { pulseEcho, echoEcho } = args
  const notes: string[] = []

  if (pulseEcho.mode !== "pulse-echo") {
    throw new Error(
      "computeCoatingDeltaMm requires a pulse-echo reading for pulseEcho.",
    )
  }

  if (
    echoEcho.mode !== "auto-echo-echo" &&
    echoEcho.mode !== "manual-echo-echo"
  ) {
    throw new Error(
      "computeCoatingDeltaMm requires an echo-to-echo reading for echoEcho.",
    )
  }

  const coatingDeltaMm = Math.max(
    0,
    pulseEcho.displayedThicknessMm - echoEcho.displayedThicknessMm,
  )

  notes.push(
    "Coating compensation delta derived from pulse-echo minus echo-to-echo.",
  )
  notes.push(
    "This delta represents apparent coating over-read in the TOF-based model.",
  )

  if (pulseEcho.apparentCoatingErrorMm > 0) {
    notes.push(
      `Pulse-echo apparent coating error reported as ${pulseEcho.apparentCoatingErrorMm.toFixed(4)} mm.`,
    )
  }

  if (coatingDeltaMm === 0) {
    notes.push(
      "Computed compensation delta is zero, which usually means no coating influence was present or both modes matched.",
    )
  }

  return {
    pulseEchoThicknessMm: pulseEcho.displayedThicknessMm,
    echoEchoThicknessMm: echoEcho.displayedThicknessMm,
    coatingDeltaMm,
    notes,
  }
}

export function applyCoatingCompensation(args: {
  pulseEcho: SimulatedReadingResult
  coatingDeltaMm: number
}): CompensatedReadingResult {
  const { pulseEcho, coatingDeltaMm } = args
  const notes: string[] = []

  if (pulseEcho.mode !== "pulse-echo") {
    throw new Error(
      "applyCoatingCompensation requires a pulse-echo reading.",
    )
  }

  const compensatedMetalThicknessMm = Math.max(
    0,
    pulseEcho.displayedThicknessMm - coatingDeltaMm,
  )

  notes.push(
    "Compensated metal thickness derived from pulse-echo minus stored coating compensation delta.",
  )

  const residualErrorMm =
    compensatedMetalThicknessMm - pulseEcho.effectiveMetalThicknessMm

  notes.push(
    `Residual difference vs footprint metal thickness: ${residualErrorMm.toFixed(6)} mm.`,
  )

  return {
    rawPulseEchoThicknessMm: pulseEcho.displayedThicknessMm,
    coatingDeltaMm,
    compensatedMetalThicknessMm,
    notes,
  }
}
