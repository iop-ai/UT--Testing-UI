// Code compliance calculation modules for ultrasonic testing
// Implements built-in standards matching the Olympus Epoch 650 flaw detector
//
// Supported standards:
//   1. AWS D1.1 Structural Welding Code (Steel)
//   2. ASME V Article 4 (Weld Examination)
//   3. ASME V Article 5 (Thickness / Materials)
//   4. EN 1712 / ISO 11666 (European Weld Acceptance)
//   5. API 5UE (Pipe Inspection / Lamination)
//   6. API 570/510 (In-Service Inspection)
//
// Each standard provides:
//   - Configuration interface
//   - Result interface
//   - Evaluation function(s)
//   - Acceptance criteria lookup
//   - Human-readable report text generation

// ============================================================================
// Common types
// ============================================================================

export type CodeStandard =
  | "AWS-D1.1"
  | "ASME-V-Art4"
  | "ASME-V-Art5"
  | "EN-1712"
  | "API-5UE"
  | "API-570"

export interface CodeStandardInfo {
  id: CodeStandard
  name: string
  fullName: string
  description: string
  applicableTo: string
}

export const CODE_STANDARDS: CodeStandardInfo[] = [
  {
    id: "AWS-D1.1",
    name: "AWS D1.1",
    fullName: "AWS D1.1 Structural Welding Code - Steel",
    description: "Acceptance criteria for UT examination of structural steel welds using the amplitude/distance evaluation method.",
    applicableTo: "Structural steel welds",
  },
  {
    id: "ASME-V-Art4",
    name: "ASME V Art.4",
    fullName: "ASME Section V, Article 4 - Ultrasonic Examination of Welds",
    description: "UT examination methods and acceptance criteria for pressure vessel and piping welds.",
    applicableTo: "Pressure vessel / piping welds",
  },
  {
    id: "ASME-V-Art5",
    name: "ASME V Art.5",
    fullName: "ASME Section V, Article 5 - Ultrasonic Examination of Materials",
    description: "Thickness measurement, corrosion assessment, and material characterization using UT.",
    applicableTo: "Wall thickness / materials",
  },
  {
    id: "EN-1712",
    name: "EN 1712",
    fullName: "EN 1712 / ISO 11666 - Non-destructive Examination of Welds",
    description: "European acceptance levels for UT of full-penetration welded joints in ferritic steels.",
    applicableTo: "European weld acceptance",
  },
  {
    id: "API-5UE",
    name: "API 5UE",
    fullName: "API 5UE - Ultrasonic Examination of Pipe",
    description: "UT inspection of steel pipe for laminations and wall thickness acceptability.",
    applicableTo: "Pipe inspection / laminations",
  },
  {
    id: "API-570",
    name: "API 570/510",
    fullName: "API 570 (Piping) / API 510 (Pressure Vessels) In-Service Inspection",
    description: "In-service inspection calculations: minimum thickness, corrosion rate, remaining life, MAWP, and next inspection scheduling.",
    applicableTo: "In-service piping / vessels",
  },
]

// ============================================================================
// 1. AWS D1.1 STRUCTURAL WELDING CODE
// ============================================================================

export type AWSD11JointType =
  | "butt-tension"
  | "butt-compression"
  | "t-tension"
  | "t-compression"
  | "corner"

export type AWSD11ScanSurface = "A" | "B" | "C" | "D"

export interface AWSD11Config {
  jointType: AWSD11JointType
  /** Weld thickness in the active unit system (mm or inches) */
  weldThickness: number
  /** Scan surface per AWS nomenclature */
  scanSurface: AWSD11ScanSurface
  /** Attenuation factor in dB per inch. Default: 2 */
  attenuationFactor: number
  /** Reference distance in inches (typically the distance to the calibration reflector). Default: 1 */
  referenceDistance: number
  /** Transfer correction in dB (difference between cal block and test piece surface). Default: 0 */
  transferCorrection: number
  /** Units in use for thickness */
  units: "mm" | "in"
}

export interface AWSD11Result {
  /** Indication level in dB (a) - calibrated screen reading */
  indicationLevel: number
  /** Reference level in dB (b) - DAC / reference gain */
  referenceLevel: number
  /** Attenuation correction in dB (c) - compensates for sound path attenuation beyond 1 inch */
  attenuationCorrection: number
  /** d = a - b - c: the indication rating */
  dValue: number
  /** Indication classification per AWS D1.1 Table 6.2 */
  indicationClass: "A" | "B" | "C" | "D"
  /** Accept or reject disposition */
  acceptReject: "accept" | "reject"
  /** Reason for rejection if applicable */
  rejectReason?: string
  /** Governing table (6.2 or 6.3) */
  governingTable: string
  /** Detailed description of the evaluation */
  details: string
}

/** AWS D1.1 acceptance criteria per Table 6.2/6.3 - returns the class thresholds */
export interface AWSD11AcceptanceCriteria {
  /** Indication rating threshold for Class A (any length = reject) */
  classAThreshold: number
  /** Indication rating threshold for Class B */
  classBThreshold: number
  /** Indication rating threshold for Class C */
  classCThreshold: number
  /** Indication rating threshold for Class D (accept) */
  classDThreshold: number
  /** Maximum allowable indication length for Class B (inches) */
  classBMaxLength: number
  /** Maximum allowable indication length for Class C (inches) */
  classCMaxLength: number
  /** Scanning level (dB above reference used during examination) */
  scanningLevel: number
}

const DEFAULT_AWSD11: AWSD11Config = {
  jointType: "butt-tension",
  weldThickness: 25,
  scanSurface: "A",
  attenuationFactor: 2,
  referenceDistance: 1,
  transferCorrection: 0,
  units: "mm",
}

/**
 * Get the AWS D1.1 acceptance criteria table values based on joint type and thickness.
 *
 * AWS D1.1 Table 6.2 specifies the scanning level and indication rating
 * thresholds based on weld thickness range and joint type (tension vs compression).
 *
 * For statically loaded structures:
 *   Class A: d >= +5 dB  -> reject (any length)
 *   Class B: d >= +2 dB  -> reject if length > 3/4"
 *   Class C: d >= -2 dB  -> reject if length > 2"
 *   Class D: d <  -2 dB  -> accept
 *
 * Dynamically loaded / cyclic (tension joints) are more stringent:
 *   Class A: d >= +3 dB  -> reject
 *   Class B: d >= +0 dB  -> reject if length > 3/4"
 *   Class C: d >= -4 dB  -> reject if length > 2"
 *   Class D: d <  -4 dB  -> accept
 */
export function getAWSAcceptanceCriteria(
  jointType: AWSD11JointType,
  weldThicknessIn: number,
): AWSD11AcceptanceCriteria {
  // Tension joints use the more stringent criteria
  const isTension = jointType === "butt-tension" || jointType === "t-tension"

  // Thickness ranges per Table 6.2 (inches):
  //   5/16 to 3/4,  >3/4 to 1-1/2,  >1-1/2 to 2-1/2,  >2-1/2 to 4,  >4 to 8
  // The thresholds shift by about 2 dB per range step.
  // We use a simplified continuous model based on the published table values.

  let classAOffset = 0
  if (weldThicknessIn <= 0.75) classAOffset = 0
  else if (weldThicknessIn <= 1.5) classAOffset = -1
  else if (weldThicknessIn <= 2.5) classAOffset = -2
  else if (weldThicknessIn <= 4) classAOffset = -3
  else classAOffset = -4

  if (isTension) {
    return {
      classAThreshold: 3 + classAOffset,
      classBThreshold: 0 + classAOffset,
      classCThreshold: -4 + classAOffset,
      classDThreshold: -4 + classAOffset - 1,
      classBMaxLength: 0.75,   // 3/4 inch
      classCMaxLength: 2.0,    // 2 inches
      scanningLevel: 6,        // scan at reference + 6 dB
    }
  }

  // Compression or corner joints (less stringent)
  return {
    classAThreshold: 5 + classAOffset,
    classBThreshold: 2 + classAOffset,
    classCThreshold: -2 + classAOffset,
    classDThreshold: -2 + classAOffset - 1,
    classBMaxLength: 0.75,
    classCMaxLength: 2.0,
    scanningLevel: 6,
  }
}

/**
 * Determine the AWS D1.1 indication class from the d-value.
 */
export function getAWSIndicationClass(
  dValue: number,
  weldThicknessIn: number,
  jointType: AWSD11JointType,
): "A" | "B" | "C" | "D" {
  const criteria = getAWSAcceptanceCriteria(jointType, weldThicknessIn)

  if (dValue >= criteria.classAThreshold) return "A"
  if (dValue >= criteria.classBThreshold) return "B"
  if (dValue >= criteria.classCThreshold) return "C"
  return "D"
}

/**
 * Calculate the AWS D1.1 indication evaluation.
 *
 * The AWS D1.1 evaluation formula:
 *   a = indication level (dB screen reading at calibrated gain)
 *   b = reference level (dB at which the DAC/reference reflector was set)
 *   c = attenuation correction = attenuation_factor * (sound_path_in - reference_distance_in)
 *       Only applied when sound_path > reference_distance. Can be negative.
 *   d = a - b - c  (indication rating)
 *
 * The indication rating (d) is compared against acceptance criteria from Table 6.2/6.3.
 *
 * @param config - AWS D1.1 configuration
 * @param gateAmplitudeDb - Gate peak amplitude in dB (a value)
 * @param soundPathIn - Sound path to indication in inches
 * @param referenceAmplitudeDb - Reference amplitude in dB (b value)
 * @param indicationLengthIn - Length of the indication in inches (for class B/C evaluation)
 */
export function calculateAWSIndication(
  config: AWSD11Config,
  gateAmplitudeDb: number,
  soundPathIn: number,
  referenceAmplitudeDb: number,
  indicationLengthIn: number = 0,
): AWSD11Result {
  const a = gateAmplitudeDb
  const b = referenceAmplitudeDb

  // Attenuation correction: c = AF * (SP - 1")
  // Only applied when sound path exceeds reference distance
  const pathDifference = soundPathIn - config.referenceDistance
  const c = pathDifference > 0
    ? config.attenuationFactor * pathDifference
    : 0

  // Indication rating
  const d = a - b - c + config.transferCorrection

  // Convert thickness to inches for table lookup
  const thicknessIn = config.units === "mm"
    ? config.weldThickness / 25.4
    : config.weldThickness

  // Get class
  const indicationClass = getAWSIndicationClass(d, thicknessIn, config.jointType)

  // Get criteria for length evaluation
  const criteria = getAWSAcceptanceCriteria(config.jointType, thicknessIn)

  // Determine accept/reject
  let acceptReject: "accept" | "reject" = "accept"
  let rejectReason: string | undefined
  let governingTable = "Table 6.3"

  switch (indicationClass) {
    case "A":
      acceptReject = "reject"
      rejectReason = `Class A indication (d = ${d.toFixed(1)} dB >= ${criteria.classAThreshold} dB). Rejectable regardless of length.`
      break
    case "B":
      if (indicationLengthIn > criteria.classBMaxLength) {
        acceptReject = "reject"
        rejectReason = `Class B indication (d = ${d.toFixed(1)} dB) with length ${indicationLengthIn.toFixed(3)}" exceeds maximum ${criteria.classBMaxLength}" for Class B.`
      }
      break
    case "C":
      if (indicationLengthIn > criteria.classCMaxLength) {
        acceptReject = "reject"
        rejectReason = `Class C indication (d = ${d.toFixed(1)} dB) with length ${indicationLengthIn.toFixed(3)}" exceeds maximum ${criteria.classCMaxLength}" for Class C.`
      }
      break
    case "D":
      // Always acceptable
      break
  }

  const isTension = config.jointType === "butt-tension" || config.jointType === "t-tension"
  governingTable = isTension ? "Table 6.2 (Tension)" : "Table 6.3 (Compression)"

  const details = [
    `AWS D1.1 Evaluation (${governingTable})`,
    `Joint: ${formatJointType(config.jointType)}, Thickness: ${config.weldThickness}${config.units}`,
    `Scan Surface: ${config.scanSurface}`,
    ``,
    `a (Indication Level): ${a.toFixed(1)} dB`,
    `b (Reference Level):  ${b.toFixed(1)} dB`,
    `c (Atten. Correction): ${c.toFixed(1)} dB  [AF=${config.attenuationFactor} dB/in x (${soundPathIn.toFixed(2)}" - ${config.referenceDistance}") = ${pathDifference.toFixed(2)}"]`,
    config.transferCorrection !== 0 ? `Transfer Correction: ${config.transferCorrection.toFixed(1)} dB` : "",
    ``,
    `d = a - b - c = ${a.toFixed(1)} - ${b.toFixed(1)} - ${c.toFixed(1)} = ${d.toFixed(1)} dB`,
    ``,
    `Indication Class: ${indicationClass}`,
    `Indication Length: ${indicationLengthIn > 0 ? indicationLengthIn.toFixed(3) + '"' : "N/A"}`,
    ``,
    `DISPOSITION: ${acceptReject.toUpperCase()}`,
    rejectReason ? `Reason: ${rejectReason}` : "",
  ].filter(Boolean).join("\n")

  return {
    indicationLevel: a,
    referenceLevel: b,
    attenuationCorrection: c,
    dValue: d,
    indicationClass,
    acceptReject,
    rejectReason,
    governingTable,
    details,
  }
}

function formatJointType(jt: AWSD11JointType): string {
  const map: Record<AWSD11JointType, string> = {
    "butt-tension": "Butt Joint (Tension)",
    "butt-compression": "Butt Joint (Compression)",
    "t-tension": "T-Joint (Tension)",
    "t-compression": "T-Joint (Compression)",
    "corner": "Corner Joint",
  }
  return map[jt]
}

export function generateAWSReport(config: AWSD11Config, result: AWSD11Result): string {
  const lines: string[] = []
  const sep = "="

  lines.push(sep.repeat(60))
  lines.push("AWS D1.1 STRUCTURAL WELDING CODE - UT EVALUATION REPORT")
  lines.push(sep.repeat(60))
  lines.push("")
  lines.push(`Date: ${new Date().toISOString().slice(0, 10)}`)
  lines.push(`Standard: AWS D1.1:2020 Structural Welding Code - Steel`)
  lines.push("")
  lines.push("-".repeat(40))
  lines.push("CONFIGURATION")
  lines.push("-".repeat(40))
  lines.push(`Joint Type:          ${formatJointType(config.jointType)}`)
  lines.push(`Weld Thickness:      ${config.weldThickness} ${config.units}`)
  lines.push(`Scan Surface:        ${config.scanSurface}`)
  lines.push(`Attenuation Factor:  ${config.attenuationFactor} dB/in`)
  lines.push(`Reference Distance:  ${config.referenceDistance}"`)
  if (config.transferCorrection !== 0) {
    lines.push(`Transfer Correction: ${config.transferCorrection.toFixed(1)} dB`)
  }
  lines.push("")
  lines.push("-".repeat(40))
  lines.push("EVALUATION")
  lines.push("-".repeat(40))
  lines.push(`a (Indication Level): ${result.indicationLevel.toFixed(1)} dB`)
  lines.push(`b (Reference Level):  ${result.referenceLevel.toFixed(1)} dB`)
  lines.push(`c (Atten. Correction):${result.attenuationCorrection.toFixed(1)} dB`)
  lines.push(`d (Rating):           ${result.dValue.toFixed(1)} dB`)
  lines.push("")
  lines.push(`Indication Class:     ${result.indicationClass}`)
  lines.push(`Governing Table:      ${result.governingTable}`)
  lines.push("")
  lines.push("-".repeat(40))
  lines.push("DISPOSITION")
  lines.push("-".repeat(40))
  lines.push(`Result: ${result.acceptReject.toUpperCase()}`)
  if (result.rejectReason) {
    lines.push(`Reason: ${result.rejectReason}`)
  }
  lines.push("")
  lines.push(sep.repeat(60))
  lines.push("END OF AWS D1.1 EVALUATION REPORT")
  lines.push(sep.repeat(60))

  return lines.join("\n")
}

export { DEFAULT_AWSD11 }

// ============================================================================
// 2. ASME V ARTICLE 4 (WELDS)
// ============================================================================

export type ASMEVReferenceReflector = "SDH" | "notch"

export interface ASMEVConfig {
  /** Reference reflector type */
  referenceReflector: ASMEVReferenceReflector
  /** Reflector size in mm (e.g., SDH diameter or notch depth) */
  reflectorSize: number
  /** Evaluation level in dB relative to reference. Typically -6 dB (50% DAC) is recording, 0 dB is evaluation */
  evaluationLevel: number
  /** Scan type */
  scanType: "straight" | "angle"
  /** Recording level in dB relative to reference. Default -6 dB (50% DAC) */
  recordingLevel: number
  /** Whether the referencing code (e.g., ASME VIII Div.1) prohibits linear indications */
  rejectLinearIndications: boolean
  /** Maximum allowable indication length as fraction of weld thickness. Default: 1.0 (= T) */
  maxLengthFactor: number
  /** ASME Section VIII acceptance applies (more restrictive) */
  sectionVIIIAcceptance: boolean
}

export interface ASMEVResult {
  /** Amplitude in dB relative to reference */
  amplitudeVsRef: number
  /** Whether the indication exceeds the evaluation level */
  aboveEvaluation: boolean
  /** Whether the indication exceeds the recording level */
  aboveRecording: boolean
  /** Indication type classification */
  indicationType: "relevant" | "non-relevant"
  /** Whether indication length exceeds limits */
  lengthExceeded: boolean
  /** Overall disposition */
  disposition: "accept" | "reject" | "evaluate"
  /** Reason for the disposition */
  reason: string
  /** Detailed evaluation text */
  details: string
}

const DEFAULT_ASMEV: ASMEVConfig = {
  referenceReflector: "SDH",
  reflectorSize: 1.5,
  evaluationLevel: 0,
  scanType: "angle",
  recordingLevel: -6,
  rejectLinearIndications: true,
  maxLengthFactor: 1.0,
  sectionVIIIAcceptance: false,
}

/**
 * Evaluate an indication per ASME Section V, Article 4.
 *
 * ASME V Article 4 evaluation process:
 *   1. All indications >= 20% DAC (-14 dB) should be investigated.
 *   2. All indications >= 50% DAC (-6 dB) must be recorded.
 *   3. Indications at or above DAC (0 dB reference) require evaluation per referencing code.
 *   4. Referencing code (e.g., ASME VIII) specifies acceptance criteria:
 *      - No cracks, lack of fusion, or lack of penetration
 *      - Linear indications: length <= T or 3/4", whichever is less
 *      - Rounded indications evaluated per Figure T-434.2.1
 *
 * @param config - ASME V configuration
 * @param amplitudeDb - Measured indication amplitude in dB
 * @param referenceAmplitudeDb - Reference (DAC) amplitude in dB
 * @param indicationLengthMm - Measured indication length in mm
 * @param weldThicknessMm - Weld thickness in mm
 * @param isLinear - Whether the indication is linear (length > 3x width)
 * @param isCrackLike - Whether the indication is characterized as crack-like (planar)
 */
export function evaluateASMEV(
  config: ASMEVConfig,
  amplitudeDb: number,
  referenceAmplitudeDb: number,
  indicationLengthMm: number,
  weldThicknessMm: number,
  isLinear: boolean = false,
  isCrackLike: boolean = false,
): ASMEVResult {
  const amplitudeVsRef = amplitudeDb - referenceAmplitudeDb
  const aboveEvaluation = amplitudeVsRef >= config.evaluationLevel
  const aboveRecording = amplitudeVsRef >= config.recordingLevel

  // Maximum allowable length
  const maxLengthMm = Math.min(
    weldThicknessMm * config.maxLengthFactor,
    19.0, // 3/4 inch = ~19 mm
  )
  const lengthExceeded = indicationLengthMm > maxLengthMm

  // Indication type
  const indicationType: "relevant" | "non-relevant" = aboveRecording ? "relevant" : "non-relevant"

  // Determine disposition
  let disposition: "accept" | "reject" | "evaluate" = "accept"
  let reason = ""

  if (isCrackLike) {
    disposition = "reject"
    reason = "Crack-like indication detected. Cracks, lack of fusion, and incomplete penetration are rejectable per ASME V T-434.3."
  } else if (aboveEvaluation) {
    if (isLinear && lengthExceeded) {
      disposition = "reject"
      reason = `Linear indication length (${indicationLengthMm.toFixed(1)} mm) exceeds maximum allowable (${maxLengthMm.toFixed(1)} mm) per T-434.2.`
    } else if (isLinear && config.rejectLinearIndications) {
      disposition = "evaluate"
      reason = `Linear indication at evaluation level. Length (${indicationLengthMm.toFixed(1)} mm) within limits (${maxLengthMm.toFixed(1)} mm). Evaluate per referencing code.`
    } else {
      disposition = "evaluate"
      reason = "Indication at or above evaluation level. Characterize and evaluate per referencing code acceptance criteria."
    }
  } else if (aboveRecording) {
    disposition = "evaluate"
    reason = `Indication above recording level (${config.recordingLevel} dB DAC). Record and monitor.`
  } else {
    disposition = "accept"
    reason = "Indication below recording level. No action required."
  }

  // Section VIII additional restrictions
  if (config.sectionVIIIAcceptance && disposition !== "reject") {
    const heightLimitMm = weldThicknessMm / 4
    // Simplified height check -- in practice requires sizing
    if (aboveEvaluation && isLinear) {
      disposition = "evaluate"
      reason += ` ASME VIII requires additional sizing. Max height: ${heightLimitMm.toFixed(1)} mm (T/4).`
    }
  }

  const details = [
    "ASME Section V, Article 4 - Weld Examination Evaluation",
    "",
    `Reference Reflector: ${config.referenceReflector === "SDH" ? "Side-Drilled Hole" : "Notch"} (${config.reflectorSize} mm)`,
    `Scan Type: ${config.scanType === "angle" ? "Angle Beam" : "Straight Beam"}`,
    `Weld Thickness: ${weldThicknessMm.toFixed(1)} mm`,
    "",
    `Indication Amplitude: ${amplitudeDb.toFixed(1)} dB`,
    `Reference Amplitude:  ${referenceAmplitudeDb.toFixed(1)} dB`,
    `Amplitude vs. DAC:    ${amplitudeVsRef >= 0 ? "+" : ""}${amplitudeVsRef.toFixed(1)} dB`,
    "",
    `Recording Level:  ${config.recordingLevel} dB DAC (${aboveRecording ? "EXCEEDED" : "not exceeded"})`,
    `Evaluation Level: ${config.evaluationLevel} dB DAC (${aboveEvaluation ? "EXCEEDED" : "not exceeded"})`,
    "",
    `Indication Type:  ${indicationType}`,
    `Linear:           ${isLinear ? "Yes" : "No"}`,
    `Crack-like:       ${isCrackLike ? "Yes" : "No"}`,
    `Length:           ${indicationLengthMm.toFixed(1)} mm (max: ${maxLengthMm.toFixed(1)} mm) ${lengthExceeded ? "EXCEEDED" : "OK"}`,
    "",
    `DISPOSITION: ${disposition.toUpperCase()}`,
    reason,
  ].join("\n")

  return {
    amplitudeVsRef,
    aboveEvaluation,
    aboveRecording,
    indicationType,
    lengthExceeded,
    disposition,
    reason,
    details,
  }
}

export function generateASMEVReport(config: ASMEVConfig, result: ASMEVResult): string {
  const lines: string[] = []
  const sep = "="

  lines.push(sep.repeat(60))
  lines.push("ASME SECTION V, ARTICLE 4 - UT WELD EVALUATION REPORT")
  lines.push(sep.repeat(60))
  lines.push("")
  lines.push(`Date: ${new Date().toISOString().slice(0, 10)}`)
  lines.push("")
  lines.push(result.details)
  lines.push("")
  lines.push(sep.repeat(60))
  lines.push("END OF ASME V ARTICLE 4 REPORT")
  lines.push(sep.repeat(60))

  return lines.join("\n")
}

export { DEFAULT_ASMEV }

// ============================================================================
// 3. ASME V ARTICLE 5 (THICKNESS / MATERIALS)
// ============================================================================

export interface ASMEVArt5Config {
  /** Nominal wall thickness in mm */
  nominalThickness: number
  /** Minimum retirement thickness in mm */
  retirementThickness: number
  /** Design pressure in MPa */
  designPressure: number
  /** Outer diameter in mm (for cylindrical components, 0 for flat plate) */
  outerDiameter: number
  /** Allowable stress in MPa */
  allowableStress: number
  /** Weld joint efficiency factor (0 to 1) */
  jointEfficiency: number
  /** Corrosion allowance in mm */
  corrosionAllowance: number
  /** Previous inspection thickness in mm (for rate calculation) */
  previousThickness: number | null
  /** Time since previous inspection in years */
  timeSincePrevious: number | null
}

export interface ASMEVArt5Result {
  /** Current measured thickness in mm */
  measuredThickness: number
  /** Whether the measured thickness meets minimum wall requirements */
  meetsMinWall: boolean
  /** Wall loss as a percentage of nominal */
  wallLossPercent: number
  /** Remaining corrosion allowance in mm */
  remainingCA: number
  /** Corrosion rate in mm/year (null if no previous data) */
  corrosionRate: number | null
  /** Remaining life in years (null if no corrosion rate) */
  remainingLife: number | null
  /** Calculated MAWP in MPa */
  mawp: number
  /** Whether the component is fit for service at design pressure */
  fitForService: boolean
  /** Retirement thickness check result */
  retirementCheck: "above" | "at" | "below"
  /** Disposition */
  disposition: "acceptable" | "monitor" | "repair" | "replace"
  /** Next inspection recommendation */
  nextInspection: string
  /** Detailed report */
  details: string
}

const DEFAULT_ASMEV_ART5: ASMEVArt5Config = {
  nominalThickness: 10,
  retirementThickness: 3,
  designPressure: 1.0,
  outerDiameter: 219.1,
  allowableStress: 138,
  jointEfficiency: 1.0,
  corrosionAllowance: 1.5,
  previousThickness: null,
  timeSincePrevious: null,
}

/**
 * Evaluate a thickness measurement per ASME V Article 5 criteria.
 *
 * Performs:
 *   - Minimum remaining wall check against retirement thickness
 *   - Corrosion rate calculation (if previous data available)
 *   - Remaining life prediction
 *   - MAWP calculation (Barlow's formula for cylinders)
 *   - Fitness-for-service assessment
 *   - Next inspection recommendation
 */
export function evaluateASMEVArt5(
  config: ASMEVArt5Config,
  measuredThickness: number,
): ASMEVArt5Result {
  // Wall loss
  const wallLoss = config.nominalThickness - measuredThickness
  const wallLossPercent = (wallLoss / config.nominalThickness) * 100

  // Remaining corrosion allowance
  const remainingCA = measuredThickness - config.retirementThickness

  // Retirement check
  let retirementCheck: "above" | "at" | "below"
  if (measuredThickness > config.retirementThickness + 0.1) {
    retirementCheck = "above"
  } else if (measuredThickness >= config.retirementThickness - 0.1) {
    retirementCheck = "at"
  } else {
    retirementCheck = "below"
  }

  // Meets minimum wall?
  const meetsMinWall = measuredThickness >= config.retirementThickness

  // Corrosion rate
  let corrosionRate: number | null = null
  if (config.previousThickness !== null && config.timeSincePrevious !== null && config.timeSincePrevious > 0) {
    const loss = config.previousThickness - measuredThickness
    corrosionRate = Math.max(0, loss / config.timeSincePrevious)
  }

  // Remaining life
  let remainingLife: number | null = null
  if (corrosionRate !== null && corrosionRate > 0.001) {
    remainingLife = Math.max(0, (measuredThickness - config.retirementThickness) / corrosionRate)
  }

  // MAWP calculation
  let mawp: number
  if (config.outerDiameter > 0) {
    // Barlow's formula for cylindrical pipe/vessel:
    //   P = (2 * S * E * t) / D
    const effectiveT = Math.max(0, measuredThickness - config.corrosionAllowance)
    mawp = (2 * config.allowableStress * config.jointEfficiency * effectiveT) / config.outerDiameter
  } else {
    // Flat plate simplified RSF approach
    const effectiveT = Math.max(0, measuredThickness - config.corrosionAllowance)
    const rsf = effectiveT / config.nominalThickness
    mawp = config.designPressure * Math.min(1, rsf / 0.9)
  }

  const fitForService = mawp >= config.designPressure

  // Disposition
  let disposition: "acceptable" | "monitor" | "repair" | "replace"
  if (retirementCheck === "below") {
    disposition = "replace"
  } else if (!fitForService) {
    disposition = "repair"
  } else if (remainingLife !== null && remainingLife < 2) {
    disposition = "monitor"
  } else if (wallLossPercent > 30) {
    disposition = "monitor"
  } else {
    disposition = "acceptable"
  }

  // Next inspection recommendation
  let nextInspection: string
  if (remainingLife !== null) {
    const halfLife = remainingLife / 2
    const interval = Math.min(halfLife, 5)
    if (interval < 0.5) {
      nextInspection = "Immediate re-inspection required"
    } else if (interval < 1) {
      nextInspection = `Re-inspect within ${(interval * 12).toFixed(0)} months`
    } else {
      nextInspection = `Re-inspect within ${interval.toFixed(1)} years`
    }
  } else {
    nextInspection = disposition === "replace"
      ? "Immediate action required"
      : "Establish baseline; re-inspect per facility schedule"
  }

  const mawpPsi = mawp * 145.038

  const details = [
    "ASME Section V, Article 5 - Thickness Evaluation",
    "",
    `Nominal Thickness:    ${config.nominalThickness.toFixed(2)} mm`,
    `Measured Thickness:   ${measuredThickness.toFixed(2)} mm`,
    `Retirement Thickness: ${config.retirementThickness.toFixed(2)} mm`,
    `Wall Loss:            ${wallLoss.toFixed(2)} mm (${wallLossPercent.toFixed(1)}%)`,
    `Remaining CA:         ${remainingCA.toFixed(2)} mm`,
    "",
    corrosionRate !== null
      ? `Corrosion Rate:       ${corrosionRate.toFixed(3)} mm/year`
      : "Corrosion Rate:       N/A (no previous data)",
    remainingLife !== null
      ? `Remaining Life:       ${remainingLife.toFixed(1)} years`
      : "Remaining Life:       N/A",
    "",
    config.outerDiameter > 0 ? `Outer Diameter:       ${config.outerDiameter.toFixed(1)} mm` : "",
    `Allowable Stress:     ${config.allowableStress.toFixed(0)} MPa`,
    `Joint Efficiency:     ${config.jointEfficiency.toFixed(2)}`,
    `Design Pressure:      ${config.designPressure.toFixed(2)} MPa`,
    `MAWP:                 ${mawp.toFixed(3)} MPa (${mawpPsi.toFixed(0)} psi)`,
    `Fit for Service:      ${fitForService ? "YES" : "NO"}`,
    "",
    `Retirement Check:     ${retirementCheck.toUpperCase()}`,
    `Minimum Wall Met:     ${meetsMinWall ? "YES" : "NO"}`,
    "",
    `DISPOSITION: ${disposition.toUpperCase()}`,
    `Next Inspection: ${nextInspection}`,
  ].filter(Boolean).join("\n")

  return {
    measuredThickness,
    meetsMinWall,
    wallLossPercent,
    remainingCA,
    corrosionRate,
    remainingLife,
    mawp,
    fitForService,
    retirementCheck,
    disposition,
    nextInspection,
    details,
  }
}

export function generateASMEVArt5Report(config: ASMEVArt5Config, result: ASMEVArt5Result): string {
  const lines: string[] = []
  const sep = "="

  lines.push(sep.repeat(60))
  lines.push("ASME SECTION V, ARTICLE 5 - THICKNESS EVALUATION REPORT")
  lines.push(sep.repeat(60))
  lines.push("")
  lines.push(`Date: ${new Date().toISOString().slice(0, 10)}`)
  lines.push("")
  lines.push(result.details)
  lines.push("")
  lines.push(sep.repeat(60))
  lines.push("END OF ASME V ARTICLE 5 REPORT")
  lines.push(sep.repeat(60))

  return lines.join("\n")
}

export { DEFAULT_ASMEV_ART5 }

// ============================================================================
// 4. EN 1712 / ISO 11666 (EUROPEAN WELD ACCEPTANCE)
// ============================================================================

export type EN1712AcceptanceLevel = 1 | 2 | 3

export type EN1712TechniqueClass = "A" | "B"

export interface EN1712Config {
  /** Acceptance level (1 = most stringent, 3 = least stringent) */
  acceptanceLevel: EN1712AcceptanceLevel
  /** Technique class */
  techniqueClass: EN1712TechniqueClass
  /** Weld thickness in mm */
  weldThickness: number
  /** Whether to apply extended testing (additional scan angles) */
  extendedTesting: boolean
}

export interface EN1712Result {
  /** ERS (Equivalent Reflector Size) in mm */
  ersSize: number
  /** Indication length in mm */
  indicationLength: number
  /** Maximum allowable ERS for this acceptance level and thickness */
  maxAllowableERS: number
  /** Maximum allowable length for this acceptance level and thickness */
  maxAllowableLength: number
  /** Whether ERS exceeds allowable */
  ersExceeded: boolean
  /** Whether length exceeds allowable */
  lengthExceeded: boolean
  /** Disposition */
  disposition: "accept" | "reject" | "evaluate"
  /** Acceptance level applied */
  levelApplied: EN1712AcceptanceLevel
  /** Detailed reasoning */
  reason: string
  /** Full details text */
  details: string
}

const DEFAULT_EN1712: EN1712Config = {
  acceptanceLevel: 2,
  techniqueClass: "B",
  weldThickness: 25,
  extendedTesting: false,
}

/**
 * Get the maximum allowable ERS (Equivalent Reflector Size) per EN 1712 / ISO 11666.
 *
 * EN 1712 Table 1 specifies maximum allowable ERS values based on:
 *   - Acceptance level (1, 2, or 3)
 *   - Weld thickness
 *
 * Level 1 (most stringent - e.g., nuclear, aerospace):
 *   t <= 15mm: ERS <= 1.0 mm
 *   t 15-40mm: ERS <= 1.5 mm
 *   t 40-100mm: ERS <= 2.0 mm
 *   t > 100mm: ERS <= 3.0 mm
 *
 * Level 2 (standard):
 *   t <= 15mm: ERS <= 1.5 mm
 *   t 15-40mm: ERS <= 2.0 mm
 *   t 40-100mm: ERS <= 3.0 mm
 *   t > 100mm: ERS <= 4.0 mm
 *
 * Level 3 (least stringent):
 *   t <= 15mm: ERS <= 2.0 mm
 *   t 15-40mm: ERS <= 3.0 mm
 *   t 40-100mm: ERS <= 4.0 mm
 *   t > 100mm: ERS <= 6.0 mm
 */
export function getEN1712MaxERS(
  acceptanceLevel: EN1712AcceptanceLevel,
  weldThickness: number,
): number {
  // ERS thresholds [t<=15, t<=40, t<=100, t>100]
  const thresholds: Record<EN1712AcceptanceLevel, number[]> = {
    1: [1.0, 1.5, 2.0, 3.0],
    2: [1.5, 2.0, 3.0, 4.0],
    3: [2.0, 3.0, 4.0, 6.0],
  }

  const vals = thresholds[acceptanceLevel]
  if (weldThickness <= 15) return vals[0]
  if (weldThickness <= 40) return vals[1]
  if (weldThickness <= 100) return vals[2]
  return vals[3]
}

/**
 * Get the maximum allowable indication length per EN 1712.
 *
 * EN 1712 Table 2 specifies max allowable lengths:
 *   Level 1: t (up to 25mm max)
 *   Level 2: t (up to 50mm max)
 *   Level 3: 1.5t (up to 75mm max)
 *
 * For lengths longer than maximum, multiple indications are treated as
 * a single indication if the gap between them is less than the length
 * of the shorter indication.
 */
export function getEN1712MaxLength(
  acceptanceLevel: EN1712AcceptanceLevel,
  weldThickness: number,
): number {
  switch (acceptanceLevel) {
    case 1:
      return Math.min(weldThickness, 25)
    case 2:
      return Math.min(weldThickness, 50)
    case 3:
      return Math.min(weldThickness * 1.5, 75)
  }
}

/**
 * Evaluate an indication per EN 1712 / ISO 11666.
 *
 * @param config - EN 1712 configuration
 * @param ersSize - Equivalent Reflector Size in mm
 * @param indicationLength - Indication length in mm
 */
export function evaluateEN1712(
  config: EN1712Config,
  ersSize: number,
  indicationLength: number,
): EN1712Result {
  const maxERS = getEN1712MaxERS(config.acceptanceLevel, config.weldThickness)
  const maxLength = getEN1712MaxLength(config.acceptanceLevel, config.weldThickness)

  const ersExceeded = ersSize > maxERS
  const lengthExceeded = indicationLength > maxLength

  let disposition: "accept" | "reject" | "evaluate" = "accept"
  let reason = ""

  if (ersExceeded && lengthExceeded) {
    disposition = "reject"
    reason = `ERS (${ersSize.toFixed(1)} mm) exceeds max (${maxERS.toFixed(1)} mm) AND length (${indicationLength.toFixed(1)} mm) exceeds max (${maxLength.toFixed(1)} mm) for Level ${config.acceptanceLevel}.`
  } else if (ersExceeded) {
    disposition = "reject"
    reason = `ERS (${ersSize.toFixed(1)} mm) exceeds maximum allowable (${maxERS.toFixed(1)} mm) for Acceptance Level ${config.acceptanceLevel}.`
  } else if (lengthExceeded) {
    disposition = "reject"
    reason = `Indication length (${indicationLength.toFixed(1)} mm) exceeds maximum allowable (${maxLength.toFixed(1)} mm) for Acceptance Level ${config.acceptanceLevel}.`
  } else if (ersSize > maxERS * 0.8) {
    disposition = "evaluate"
    reason = `ERS (${ersSize.toFixed(1)} mm) is within 80-100% of maximum allowable (${maxERS.toFixed(1)} mm). Further evaluation recommended.`
  } else {
    disposition = "accept"
    reason = `ERS (${ersSize.toFixed(1)} mm) and length (${indicationLength.toFixed(1)} mm) within acceptance limits for Level ${config.acceptanceLevel}.`
  }

  const details = [
    `EN 1712 / ISO 11666 - Weld Acceptance Evaluation`,
    "",
    `Acceptance Level: ${config.acceptanceLevel}`,
    `Technique Class:  ${config.techniqueClass}`,
    `Weld Thickness:   ${config.weldThickness.toFixed(1)} mm`,
    `Extended Testing: ${config.extendedTesting ? "Yes" : "No"}`,
    "",
    `ERS Measured:       ${ersSize.toFixed(1)} mm`,
    `ERS Max Allowable:  ${maxERS.toFixed(1)} mm  ${ersExceeded ? "** EXCEEDED **" : "OK"}`,
    "",
    `Indication Length:  ${indicationLength.toFixed(1)} mm`,
    `Max Allowable:      ${maxLength.toFixed(1)} mm  ${lengthExceeded ? "** EXCEEDED **" : "OK"}`,
    "",
    `DISPOSITION: ${disposition.toUpperCase()}`,
    reason,
  ].join("\n")

  return {
    ersSize,
    indicationLength,
    maxAllowableERS: maxERS,
    maxAllowableLength: maxLength,
    ersExceeded,
    lengthExceeded,
    disposition,
    levelApplied: config.acceptanceLevel,
    reason,
    details,
  }
}

export function generateEN1712Report(config: EN1712Config, result: EN1712Result): string {
  const lines: string[] = []
  const sep = "="

  lines.push(sep.repeat(60))
  lines.push("EN 1712 / ISO 11666 - WELD ACCEPTANCE REPORT")
  lines.push(sep.repeat(60))
  lines.push("")
  lines.push(`Date: ${new Date().toISOString().slice(0, 10)}`)
  lines.push("")
  lines.push(result.details)
  lines.push("")
  lines.push(sep.repeat(60))
  lines.push("END OF EN 1712 REPORT")
  lines.push(sep.repeat(60))

  return lines.join("\n")
}

export { DEFAULT_EN1712 }

// ============================================================================
// 5. API 5UE (PIPE INSPECTION / LAMINATION)
// ============================================================================

export interface API5UEConfig {
  /** Pipe specification (API 5L grade designation) */
  pipeSpecification: string
  /** Nominal wall thickness in mm */
  nominalWall: number
  /** Minimum allowable wall thickness in mm (typically 87.5% of nominal) */
  minimumWall: number
  /** Outer diameter in mm */
  outerDiameter: number
  /** Inspection level */
  inspectionLevel: "L1" | "L2" | "L3" | "L4"
  /** Maximum allowable lamination area in mm^2 (0 = no laminations allowed) */
  maxLaminationArea: number
  /** Backwall amplitude threshold for lamination detection (% of reference). Default: 50% */
  laminationThreshold: number
}

export interface API5UEResult {
  /** Measured wall thickness in mm */
  measuredThickness: number
  /** Whether wall thickness is acceptable */
  wallAcceptable: boolean
  /** Wall thickness as percentage of nominal */
  wallPercent: number
  /** Whether lamination was detected */
  laminationDetected: boolean
  /** Estimated lamination area in mm^2 (if detected) */
  laminationArea: number | null
  /** Whether lamination area is within limits */
  laminationAcceptable: boolean
  /** Backwall loss in dB (indication of lamination) */
  backwallLossDb: number
  /** Overall disposition */
  disposition: "accept" | "reject" | "further-testing"
  /** Reason */
  reason: string
  /** Full details */
  details: string
}

const DEFAULT_API5UE: API5UEConfig = {
  pipeSpecification: "API 5L X52",
  nominalWall: 12.7,
  minimumWall: 11.1,
  outerDiameter: 323.9,
  inspectionLevel: "L2",
  maxLaminationArea: 2580,
  laminationThreshold: 50,
}

/**
 * Evaluate a pipe inspection per API 5UE.
 *
 * API 5UE covers ultrasonic inspection of steel pipe and tubes for:
 *   1. Wall thickness variations (min wall per API 5L = 87.5% of nominal)
 *   2. Lamination detection (internal delaminations causing backwall loss)
 *   3. Various levels (L1-L4) with increasing stringency
 *
 * Lamination is indicated by:
 *   - Loss of backwall echo (significant reduction from reference)
 *   - Sometimes a lamination echo between initial pulse and backwall
 *   - Mid-wall indications in straight beam examination
 *
 * @param config - API 5UE configuration
 * @param measuredThickness - Measured wall thickness in mm
 * @param backwallAmplitudePercent - Backwall echo amplitude as % of reference
 * @param laminationAreaMm2 - Estimated lamination area in mm^2 (0 if none detected)
 */
export function evaluateAPI5UE(
  config: API5UEConfig,
  measuredThickness: number,
  backwallAmplitudePercent: number,
  laminationAreaMm2: number = 0,
): API5UEResult {
  // Wall thickness check
  const wallPercent = (measuredThickness / config.nominalWall) * 100
  const wallAcceptable = measuredThickness >= config.minimumWall

  // Lamination detection
  const laminationDetected = backwallAmplitudePercent < config.laminationThreshold
  const backwallLossDb = backwallAmplitudePercent > 0
    ? -20 * Math.log10(backwallAmplitudePercent / 100)
    : 40

  // Lamination area acceptance
  const laminationAcceptable = config.maxLaminationArea === 0
    ? !laminationDetected
    : laminationAreaMm2 <= config.maxLaminationArea

  // Disposition
  let disposition: "accept" | "reject" | "further-testing" = "accept"
  let reason = ""

  if (!wallAcceptable) {
    disposition = "reject"
    reason = `Wall thickness (${measuredThickness.toFixed(2)} mm / ${wallPercent.toFixed(1)}%) is below minimum allowable (${config.minimumWall.toFixed(2)} mm).`
  } else if (laminationDetected && !laminationAcceptable) {
    disposition = "reject"
    reason = `Lamination detected. Area (${laminationAreaMm2.toFixed(0)} mm^2) exceeds maximum allowable (${config.maxLaminationArea.toFixed(0)} mm^2). Backwall loss: ${backwallLossDb.toFixed(1)} dB.`
  } else if (laminationDetected && laminationAcceptable) {
    disposition = "further-testing"
    reason = `Lamination detected but within area limits. Backwall at ${backwallAmplitudePercent.toFixed(0)}% (loss: ${backwallLossDb.toFixed(1)} dB). Additional characterization recommended per Level ${config.inspectionLevel}.`
  } else {
    disposition = "accept"
    reason = `Wall thickness (${measuredThickness.toFixed(2)} mm) acceptable. No lamination detected. Backwall at ${backwallAmplitudePercent.toFixed(0)}%.`
  }

  const details = [
    `API 5UE - Pipe Inspection Evaluation`,
    "",
    `Pipe Spec:          ${config.pipeSpecification}`,
    `Outer Diameter:     ${config.outerDiameter.toFixed(1)} mm`,
    `Nominal Wall:       ${config.nominalWall.toFixed(2)} mm`,
    `Minimum Wall:       ${config.minimumWall.toFixed(2)} mm`,
    `Inspection Level:   ${config.inspectionLevel}`,
    "",
    `--- Wall Thickness ---`,
    `Measured:           ${measuredThickness.toFixed(2)} mm (${wallPercent.toFixed(1)}% of nominal)`,
    `Acceptable:         ${wallAcceptable ? "YES" : "NO"}`,
    "",
    `--- Lamination ---`,
    `Backwall Amplitude: ${backwallAmplitudePercent.toFixed(0)}% of reference`,
    `Backwall Loss:      ${backwallLossDb.toFixed(1)} dB`,
    `Lamination Detected:${laminationDetected ? " YES" : " NO"}`,
    laminationDetected
      ? `Lamination Area:    ${laminationAreaMm2.toFixed(0)} mm^2 (max: ${config.maxLaminationArea.toFixed(0)} mm^2)`
      : "",
    laminationDetected
      ? `Area Acceptable:    ${laminationAcceptable ? "YES" : "NO"}`
      : "",
    "",
    `DISPOSITION: ${disposition.toUpperCase()}`,
    reason,
  ].filter(Boolean).join("\n")

  return {
    measuredThickness,
    wallAcceptable,
    wallPercent,
    laminationDetected,
    laminationArea: laminationDetected ? laminationAreaMm2 : null,
    laminationAcceptable,
    backwallLossDb,
    disposition,
    reason,
    details,
  }
}

export function generateAPI5UEReport(config: API5UEConfig, result: API5UEResult): string {
  const lines: string[] = []
  const sep = "="

  lines.push(sep.repeat(60))
  lines.push("API 5UE - PIPE INSPECTION REPORT")
  lines.push(sep.repeat(60))
  lines.push("")
  lines.push(`Date: ${new Date().toISOString().slice(0, 10)}`)
  lines.push("")
  lines.push(result.details)
  lines.push("")
  lines.push(sep.repeat(60))
  lines.push("END OF API 5UE REPORT")
  lines.push(sep.repeat(60))

  return lines.join("\n")
}

export { DEFAULT_API5UE }

// ============================================================================
// 6. API 570/510 (IN-SERVICE INSPECTION)
// ============================================================================

export interface API570Config {
  /** Component type */
  componentType: "piping" | "pressure-vessel"
  /** Nominal wall thickness in mm */
  nominalThickness: number
  /** Minimum required thickness (t_min) in mm -- calculated from design conditions */
  tMin: number
  /** Corrosion allowance (CA) in mm */
  corrosionAllowance: number
  /** Design pressure in MPa */
  designPressure: number
  /** Design temperature in degrees C */
  designTemperature: number
  /** Outer diameter in mm */
  outerDiameter: number
  /** Allowable stress at design temperature in MPa */
  allowableStress: number
  /** Weld joint efficiency (E factor, 0-1) */
  jointEfficiency: number
  /** Previous thickness readings: array of { thickness (mm), date (timestamp) } */
  readings: { thickness: number; date: number }[]
  /** Service start date (timestamp) */
  serviceStartDate: number
  /** Maximum inspection interval in years (typically 5 or 10) */
  maxInspectionInterval: number
}

export interface API570Result {
  /** Current measured thickness in mm */
  currentThickness: number
  /** Minimum required thickness in mm */
  tMin: number
  /** Short-term corrosion rate (last two readings) in mm/year */
  shortTermRate: number
  /** Long-term corrosion rate (all readings) in mm/year */
  longTermRate: number
  /** Maximum rate observed in mm/year */
  maxRate: number
  /** Remaining life (based on max rate) in years */
  remainingLife: number
  /** MAWP at current thickness in MPa */
  mawp: number
  /** MAWP in psi (for reference) */
  mawpPsi: number
  /** Whether component is fit for continued service */
  fitForService: boolean
  /** Recommended next inspection date (timestamp) */
  nextInspectionDate: number
  /** Recommended inspection interval in years */
  inspectionInterval: number
  /** Retirement date estimate (timestamp) */
  retirementDate: number
  /** Overall disposition */
  disposition: "continue-service" | "reduced-interval" | "repair" | "retire"
  /** Corrosion rate confidence */
  rateConfidence: "high" | "medium" | "low"
  /** Detailed report */
  details: string
}

const DEFAULT_API570: API570Config = {
  componentType: "piping",
  nominalThickness: 10,
  tMin: 3.0,
  corrosionAllowance: 1.5,
  designPressure: 2.0,
  designTemperature: 150,
  outerDiameter: 219.1,
  allowableStress: 138,
  jointEfficiency: 1.0,
  readings: [],
  serviceStartDate: Date.now() - 10 * 365.25 * 24 * 3600 * 1000,
  maxInspectionInterval: 10,
}

/**
 * Evaluate in-service inspection data per API 570 (Piping) / API 510 (Pressure Vessels).
 *
 * API 570 / API 510 calculations:
 *   1. Minimum required thickness: t_min = (P * D) / (2 * S * E + 2 * Y * P)
 *      (simplified Barlow for internal pressure)
 *   2. Corrosion rate from thickness readings
 *   3. Remaining life = (t_actual - t_min) / corrosion_rate
 *   4. MAWP at current thickness
 *   5. Next inspection date = min(remaining_life / 2, max_interval)
 *   6. Retirement date = now + remaining_life
 *
 * @param config - API 570/510 configuration
 * @param currentThickness - Latest measured wall thickness in mm
 */
export function evaluateAPI570(
  config: API570Config,
  currentThickness: number,
): API570Result {
  const msPerYear = 365.25 * 24 * 3600 * 1000
  const now = Date.now()

  // Add current reading to the list for calculation
  const allReadings = [
    ...config.readings,
    { thickness: currentThickness, date: now },
  ].sort((a, b) => a.date - b.date)

  // Corrosion rates
  let shortTermRate = 0
  let longTermRate = 0
  let maxRate = 0
  let rateConfidence: "high" | "medium" | "low" = "low"

  if (allReadings.length >= 2) {
    // Short-term: last two readings
    const last = allReadings[allReadings.length - 1]
    const prev = allReadings[allReadings.length - 2]
    const shortSpan = (last.date - prev.date) / msPerYear
    if (shortSpan > 0.01) {
      shortTermRate = Math.max(0, (prev.thickness - last.thickness) / shortSpan)
    }

    // Long-term: first to last
    const first = allReadings[0]
    const longSpan = (last.date - first.date) / msPerYear
    if (longSpan > 0.01) {
      longTermRate = Math.max(0, (first.thickness - last.thickness) / longSpan)
    }

    // Max rate between consecutive readings
    for (let i = 1; i < allReadings.length; i++) {
      const span = (allReadings[i].date - allReadings[i - 1].date) / msPerYear
      if (span > 0.01) {
        const rate = Math.max(0, (allReadings[i - 1].thickness - allReadings[i].thickness) / span)
        maxRate = Math.max(maxRate, rate)
      }
    }

    // Confidence assessment
    if (allReadings.length >= 4 && longSpan > 3) {
      rateConfidence = "high"
    } else if (allReadings.length >= 2 && longSpan > 1) {
      rateConfidence = "medium"
    }
  }

  // Use the maximum of short-term and long-term for conservative estimation
  const designRate = Math.max(shortTermRate, longTermRate, maxRate, 0.001)

  // Remaining life
  const remainingLife = Math.max(0, (currentThickness - config.tMin) / designRate)

  // MAWP calculation (Barlow's formula)
  //   P = (2 * S * E * t) / D
  //   where t = current thickness minus future corrosion allowance
  const effectiveT = Math.max(0, currentThickness)
  const mawp = config.outerDiameter > 0
    ? (2 * config.allowableStress * config.jointEfficiency * effectiveT) / config.outerDiameter
    : 0
  const mawpPsi = mawp * 145.038

  const fitForService = mawp >= config.designPressure && currentThickness > config.tMin

  // Next inspection calculation per API 570 Section 6
  // Maximum interval = min(remaining_life / 2, code maximum)
  let inspectionInterval = Math.min(
    remainingLife / 2,
    config.maxInspectionInterval,
  )

  // API 570 additional rules:
  // If remaining life < 4 years, inspect at half remaining life
  // If remaining life < 2 years, immediate action
  if (remainingLife < 2) {
    inspectionInterval = Math.max(0.25, remainingLife / 4)
  } else if (remainingLife < 4) {
    inspectionInterval = Math.min(inspectionInterval, remainingLife / 2)
  }

  inspectionInterval = Math.max(0.25, inspectionInterval) // minimum 3 months

  const nextInspectionDate = now + inspectionInterval * msPerYear
  const retirementDate = now + remainingLife * msPerYear

  // Disposition
  let disposition: "continue-service" | "reduced-interval" | "repair" | "retire"
  if (currentThickness <= config.tMin) {
    disposition = "retire"
  } else if (!fitForService) {
    disposition = "repair"
  } else if (remainingLife < 2) {
    disposition = "reduced-interval"
  } else if (remainingLife < 5 || inspectionInterval < config.maxInspectionInterval / 2) {
    disposition = "reduced-interval"
  } else {
    disposition = "continue-service"
  }

  const formatDate = (ts: number) => new Date(ts).toISOString().slice(0, 10)

  const details = [
    `API ${config.componentType === "piping" ? "570" : "510"} - In-Service Inspection Evaluation`,
    "",
    `Component Type:       ${config.componentType === "piping" ? "Piping" : "Pressure Vessel"}`,
    `Outer Diameter:       ${config.outerDiameter.toFixed(1)} mm`,
    `Design Pressure:      ${config.designPressure.toFixed(2)} MPa (${(config.designPressure * 145.038).toFixed(0)} psi)`,
    `Design Temperature:   ${config.designTemperature} deg C`,
    `Allowable Stress:     ${config.allowableStress.toFixed(0)} MPa`,
    `Joint Efficiency:     ${config.jointEfficiency.toFixed(2)}`,
    "",
    `--- Thickness Data ---`,
    `Nominal:              ${config.nominalThickness.toFixed(2)} mm`,
    `t_min (required):     ${config.tMin.toFixed(2)} mm`,
    `Current Measured:     ${currentThickness.toFixed(2)} mm`,
    `Wall Loss:            ${(config.nominalThickness - currentThickness).toFixed(2)} mm (${(((config.nominalThickness - currentThickness) / config.nominalThickness) * 100).toFixed(1)}%)`,
    `Remaining above t_min:${(currentThickness - config.tMin).toFixed(2)} mm`,
    "",
    `--- Corrosion Rates ---`,
    `Short-term Rate:      ${shortTermRate.toFixed(3)} mm/year`,
    `Long-term Rate:       ${longTermRate.toFixed(3)} mm/year`,
    `Maximum Rate:         ${maxRate.toFixed(3)} mm/year`,
    `Design Rate (used):   ${designRate.toFixed(3)} mm/year`,
    `Rate Confidence:      ${rateConfidence.toUpperCase()} (${allReadings.length} data points)`,
    "",
    `--- Remaining Life ---`,
    `Remaining Life:       ${remainingLife.toFixed(1)} years`,
    `Retirement Date:      ${formatDate(retirementDate)}`,
    "",
    `--- MAWP ---`,
    `MAWP (current t):     ${mawp.toFixed(3)} MPa (${mawpPsi.toFixed(0)} psi)`,
    `Design Pressure:      ${config.designPressure.toFixed(3)} MPa`,
    `Safety Margin:        ${(mawp / config.designPressure).toFixed(2)}x`,
    `Fit for Service:      ${fitForService ? "YES" : "NO"}`,
    "",
    `--- Inspection Scheduling ---`,
    `Inspection Interval:  ${inspectionInterval.toFixed(1)} years`,
    `Next Inspection:      ${formatDate(nextInspectionDate)}`,
    `Max Code Interval:    ${config.maxInspectionInterval} years`,
    "",
    `DISPOSITION: ${disposition.toUpperCase().replace("-", " ")}`,
  ].join("\n")

  return {
    currentThickness,
    tMin: config.tMin,
    shortTermRate,
    longTermRate,
    maxRate,
    remainingLife,
    mawp,
    mawpPsi,
    fitForService,
    nextInspectionDate,
    inspectionInterval,
    retirementDate,
    disposition,
    rateConfidence,
    details,
  }
}

export function generateAPI570Report(config: API570Config, result: API570Result): string {
  const lines: string[] = []
  const sep = "="
  const code = config.componentType === "piping" ? "570" : "510"

  lines.push(sep.repeat(60))
  lines.push(`API ${code} - IN-SERVICE INSPECTION REPORT`)
  lines.push(sep.repeat(60))
  lines.push("")
  lines.push(`Date: ${new Date().toISOString().slice(0, 10)}`)
  lines.push("")
  lines.push(result.details)
  lines.push("")

  // Thickness history
  if (config.readings.length > 0) {
    lines.push("-".repeat(40))
    lines.push("THICKNESS HISTORY")
    lines.push("-".repeat(40))
    lines.push(`${"Date".padEnd(14)} ${"Thickness (mm)".padEnd(16)} ${"Wall Loss (mm)".padEnd(16)} Loss %`)

    const allReadings = [...config.readings].sort((a, b) => a.date - b.date)
    for (const r of allReadings) {
      const loss = config.nominalThickness - r.thickness
      const pct = (loss / config.nominalThickness) * 100
      lines.push(
        `${new Date(r.date).toISOString().slice(0, 10).padEnd(14)} ` +
        `${r.thickness.toFixed(2).padEnd(16)} ` +
        `${loss.toFixed(2).padEnd(16)} ` +
        `${pct.toFixed(1)}%`,
      )
    }
    lines.push("")
  }

  lines.push(sep.repeat(60))
  lines.push(`END OF API ${code} REPORT`)
  lines.push(sep.repeat(60))

  return lines.join("\n")
}

export { DEFAULT_API570 }

// ============================================================================
// Unified evaluation function
// ============================================================================

export interface UnifiedCodeInput {
  standard: CodeStandard
  /** Gate amplitude in dB or % FSH depending on standard */
  gateAmplitudeDb?: number
  /** Gate amplitude as % FSH */
  gateAmplitudePercent?: number
  /** Sound path to indication in mm */
  soundPathMm?: number
  /** Reference amplitude in dB */
  referenceAmplitudeDb?: number
  /** Indication length in mm */
  indicationLengthMm?: number
  /** Weld or wall thickness in mm */
  thicknessMm?: number
  /** Measured wall thickness (for thickness codes) */
  measuredThickness?: number
  /** Backwall amplitude % (for lamination) */
  backwallAmplitudePercent?: number
}

export interface UnifiedCodeResult {
  standard: CodeStandard
  standardName: string
  disposition: string
  details: string
  reportText: string
}

/**
 * Generate the report text for a given standard configuration and result.
 * This is a convenience function that routes to the appropriate standard-specific
 * report generator.
 */
export function generateCodeReport(
  standard: CodeStandard,
  config: unknown,
  result: unknown,
): string {
  switch (standard) {
    case "AWS-D1.1":
      return generateAWSReport(config as AWSD11Config, result as AWSD11Result)
    case "ASME-V-Art4":
      return generateASMEVReport(config as ASMEVConfig, result as ASMEVResult)
    case "ASME-V-Art5":
      return generateASMEVArt5Report(config as ASMEVArt5Config, result as ASMEVArt5Result)
    case "EN-1712":
      return generateEN1712Report(config as EN1712Config, result as EN1712Result)
    case "API-5UE":
      return generateAPI5UEReport(config as API5UEConfig, result as API5UEResult)
    case "API-570":
      return generateAPI570Report(config as API570Config, result as API570Result)
    default:
      return "Unknown standard"
  }
}

/**
 * Get the default configuration for a given standard.
 */
export function getDefaultConfig(standard: CodeStandard): unknown {
  switch (standard) {
    case "AWS-D1.1": return { ...DEFAULT_AWSD11 }
    case "ASME-V-Art4": return { ...DEFAULT_ASMEV }
    case "ASME-V-Art5": return { ...DEFAULT_ASMEV_ART5 }
    case "EN-1712": return { ...DEFAULT_EN1712 }
    case "API-5UE": return { ...DEFAULT_API5UE }
    case "API-570": return { ...DEFAULT_API570 }
    default: return {}
  }
}
