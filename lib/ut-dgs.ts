// DGS (Distance-Gain-Size) / AVG (Abstand-Verstarkung-Grosse) Calculation Engine
// for ultrasonic testing flaw sizing
//
// Implements the DGS method for evaluating reflector equivalent sizes based on
// amplitude and distance measurements. The DGS diagram relates:
//   - Distance (D): sound path to reflector, normalized to near-field length N
//   - Gain (G): echo amplitude relative to backwall echo or reference, in dB
//   - Size (S): equivalent reflector size (FBH or SDH diameter)
//
// Physics models:
//   - Flat-bottom hole (FBH) reflectors (disc reflector model)
//   - Side-drilled hole (SDH) reflectors (cylindrical reflector model)
//   - Backwall (BW) echo reference curve (infinite plane reflector)
//   - Near-field amplitude corrections using Lommel diffraction integrals
//   - Far-field 1/distance amplitude decay with material attenuation
//   - Transfer correction for coupling and surface differences
//   - Evaluation levels per EN 1712 and ASME V standards
//
// References:
//   - DIN EN 583-2: Ultrasonic examination - Sensitivity and range setting
//   - EN 1712: NDT of welds - UT of welded joints - Acceptance levels
//   - J. Krautkramer & H. Krautkramer, "Ultrasonic Testing of Materials"
//   - ASME Boiler and Pressure Vessel Code, Section V, Article 5

import {
  calculateNearField,
  calculateBeamSpread,
  dbToLinear,
  linearToDb,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Configuration for DGS diagram generation */
export interface DGSConfig {
  /** Transducer frequency in MHz */
  frequency: number
  /** Element diameter in mm (circular transducer) */
  elementDiameter: number
  /** Sound velocity in the test material in m/s */
  velocity: number
  /** Material attenuation coefficient in dB/mm (one-way, at test frequency) */
  attenuation: number
  /** Transducer element shape */
  elementShape: "circular" | "square"
  /** Near-field length override in mm (calculated if not provided) */
  nearFieldLength?: number
  /** Transfer correction in dB (accounts for coupling/surface differences) */
  transferCorrection: number
  /** Material thickness in mm (for backwall reference) */
  materialThickness: number
  /** Reference standard for evaluation */
  standard: "EN_1712" | "ASME_V" | "CUSTOM"
}

/** A single point on a DGS curve */
export interface DGSPoint {
  /** Sound path distance in mm */
  distance: number
  /** Normalized distance d/N (distance divided by near-field length) */
  normalizedDistance: number
  /** Amplitude in dB relative to the reference (backwall at near-field distance) */
  amplitudeDb: number
  /** Linear amplitude (0 to 1 scale, relative to reference) */
  amplitudeLinear: number
}

/** A complete DGS curve for a specific reflector size */
export interface DGSCurve {
  /** Type of reflector */
  type: "FBH" | "SDH" | "BW"
  /** Reflector diameter in mm (Infinity for backwall) */
  diameter: number
  /** Display label for the curve */
  label: string
  /** Array of points defining the curve */
  points: DGSPoint[]
  /** CSS color for rendering */
  color: string
}

/** Evaluation levels for acceptance criteria */
export interface EvaluationLevels {
  /** Standard used */
  standard: "EN_1712" | "ASME_V" | "CUSTOM"
  /** Recording level: indications above this must be documented */
  recordingLevel: EvaluationCurve
  /** Evaluation level: indications above this require engineering assessment */
  evaluationLevel: EvaluationCurve
  /** Rejection level: indications above this are not acceptable */
  rejectionLevel: EvaluationCurve
}

/** A single evaluation curve (amplitude vs distance) */
export interface EvaluationCurve {
  /** Label for the curve */
  label: string
  /** Offset in dB relative to the DAC/reference curve */
  offsetDb: number
  /** Array of points */
  points: DGSPoint[]
  /** CSS color */
  color: string
  /** Line dash pattern [dash, gap] in pixels, solid if empty */
  dashPattern: number[]
}

/** DAC (Distance-Amplitude Correction) setup for reference reflectors */
export interface DACSetup {
  /** Type of reference reflector */
  reflectorType: "FBH" | "SDH" | "notch"
  /** Diameter of reference reflector in mm */
  reflectorDiameter: number
  /** Reference points: measured amplitude at known distances */
  referencePoints: { distance: number; amplitudePercent: number }[]
  /** Generated DAC curve points */
  dacCurve: DGSPoint[]
  /** Transfer correction applied in dB */
  transferCorrection: number
}

/** Result of ERS (Equivalent Reflector Size) calculation */
export interface ERSResult {
  /** Equivalent flat-bottom hole diameter in mm */
  fbhDiameter: number
  /** Equivalent side-drilled hole diameter in mm */
  sdhDiameter: number
  /** Sound path distance in mm */
  distance: number
  /** Measured amplitude in dB relative to reference */
  amplitudeDb: number
  /** Normalized distance d/N */
  normalizedDistance: number
}

/** DGS report data for export */
export interface DGSReportData {
  /** Probe/transducer information */
  probeInfo: {
    frequency: number
    elementDiameter: number
    nearFieldLength: number
    beamSpread: number
  }
  /** Material information */
  materialInfo: {
    velocity: number
    attenuation: number
    thickness: number
  }
  /** Transfer correction applied */
  transferCorrection: number
  /** Standard used */
  standard: string
  /** Current measurement */
  measurement?: {
    distance: number
    amplitudeDb: number
    amplitudePercent: number
    ers: ERSResult
  }
  /** Evaluation result */
  evaluationResult?: "RECORD" | "EVALUATE" | "REJECT" | "ACCEPT"
  /** Timestamp */
  timestamp: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Standard FBH diameters in mm for DGS curves */
const STANDARD_FBH_SIZES = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 12]

/** Standard SDH diameters in mm for DGS curves */
const STANDARD_SDH_SIZES = [1, 1.5, 2, 3, 4, 5, 6]

/** Colors for DGS curves (matched to dark theme) */
const FBH_CURVE_COLORS: Record<number, string> = {
  0.5: "rgba(100, 180, 255, 0.6)",
  1:   "rgba(100, 180, 255, 0.7)",
  1.5: "rgba(120, 200, 255, 0.7)",
  2:   "rgba(80, 200, 180, 0.8)",
  3:   "rgba(100, 220, 140, 0.8)",
  4:   "rgba(180, 220, 80, 0.8)",
  6:   "rgba(220, 200, 60, 0.85)",
  8:   "rgba(240, 160, 60, 0.85)",
  10:  "rgba(240, 120, 60, 0.85)",
  12:  "rgba(240, 80, 80, 0.85)",
}

const SDH_CURVE_COLORS: Record<number, string> = {
  1:   "rgba(180, 120, 255, 0.7)",
  1.5: "rgba(160, 140, 255, 0.7)",
  2:   "rgba(140, 160, 255, 0.75)",
  3:   "rgba(120, 180, 255, 0.8)",
  4:   "rgba(100, 200, 240, 0.8)",
  5:   "rgba(80, 220, 220, 0.8)",
  6:   "rgba(60, 240, 200, 0.85)",
}

const BW_CURVE_COLOR = "rgba(255, 255, 255, 0.9)"

// ---------------------------------------------------------------------------
// Near-field length calculation
// ---------------------------------------------------------------------------

/**
 * Calculate the near-field length N for a circular transducer.
 *   N = D^2 / (4 * lambda) = D^2 * f / (4 * v)
 *
 * For a square element with side a, the effective diameter is:
 *   D_eff = a * 2 / sqrt(pi)  (equal area circle)
 */
export function calculateNearFieldLength(config: DGSConfig): number {
  if (config.nearFieldLength !== undefined && config.nearFieldLength > 0) {
    return config.nearFieldLength
  }

  let effectiveDiameter = config.elementDiameter
  if (config.elementShape === "square") {
    // Equal area circle: pi * (D/2)^2 = a^2 -> D = 2*a/sqrt(pi)
    effectiveDiameter = (config.elementDiameter * 2) / Math.sqrt(Math.PI)
  }

  return calculateNearField(effectiveDiameter, config.frequency, config.velocity)
}

// ---------------------------------------------------------------------------
// Lommel diffraction integral approximation for near-field
// ---------------------------------------------------------------------------

/**
 * Approximate the on-axis pressure amplitude in the near field of a circular
 * piston transducer using a Lommel-integral-based model.
 *
 * The exact on-axis pressure for a circular piston source is:
 *   p(z) / p0 = 2 * sin(pi/(4*N) * (sqrt(z^2 + a^2) - z) * (2*N/a))
 *
 * Simplified to:
 *   p(d) / p0 = |2 * sin(pi*N / (2*d) * (1 - d/sqrt(d^2 + a^2)))|
 *
 * where a = D/2 (element radius), N = near-field length, d = distance.
 *
 * For the DGS diagram, we normalize to the amplitude at d = N (last axial max).
 *
 * Returns the amplitude ratio relative to the maximum at the near-field boundary.
 */
export function lommelNearFieldAmplitude(
  distance: number,       // mm
  nearFieldLength: number, // mm
  elementDiameter: number, // mm
): number {
  if (distance <= 0) return 0
  if (nearFieldLength <= 0) return 1

  const a = elementDiameter / 2 // radius in mm
  const d = distance
  const N = nearFieldLength

  // Normalized distance
  const s = d / N

  if (s >= 1) {
    // Far field: amplitude drops as 1/s (relative to N)
    // p(d)/p(N) = N/d = 1/s
    return 1 / s
  }

  // Near field: oscillating pressure field
  // Exact on-axis formula for a piston source:
  //   p(z)/p0 = 2*|sin(pi*a^2 / (2*lambda*z))|
  //           = 2*|sin(pi*N*a^2 / (2*a^2*z/4))|    [using N = a^2/(lambda)]
  //           = 2*|sin(pi*N / (2*z) * ... )|
  //
  // We use the simplified form:
  //   p(z)/p0 = 2*|sin(pi/(4*s))|   where s = z/N
  //
  // Normalized to p(N)/p0 = 2*|sin(pi/4)| = 2 * sqrt(2)/2 = sqrt(2)
  // So the normalized amplitude is:
  //   A(s) = |sin(pi/(4*s))| / sin(pi/4) = |sin(pi/(4*s))| / (sqrt(2)/2)

  const sinArg = Math.PI / (4 * s)
  const pNormalized = Math.abs(Math.sin(sinArg))
  const pAtN = Math.sin(Math.PI / 4) // sin(pi/4) = sqrt(2)/2

  // Clamp: the on-axis max in near field can exceed the far-field value
  // but we normalize to the last axial maximum at d = N
  return pNormalized / pAtN
}

// ---------------------------------------------------------------------------
// DGS amplitude calculation for different reflector types
// ---------------------------------------------------------------------------

/**
 * Calculate the amplitude of a flat-bottom hole (FBH) reflector echo
 * at a given distance, relative to the backwall echo at the same probe.
 *
 * The FBH acts as a disc reflector. In the far field:
 *   p_FBH / p_BW = (D_FBH / D_beam)^2 * (2*d_BW / d_FBH)
 *
 * More precisely, the DGS relationship for a disc reflector is:
 *   V_FBH = V_BW * (pi * D_FBH^2 * N) / (4 * lambda * d^2)   for d >> N
 *
 * Normalized to near-field reference:
 *   G_FBH(s) = (D_FBH / D_transducer)^2 * H_FBH(s)
 *
 * where s = d/N and H_FBH(s) is the distance-dependent function.
 *
 * Returns amplitude in dB relative to the backwall reference.
 */
export function calculateFBHAmplitude(
  distance: number,       // mm
  fbhDiameter: number,    // mm
  config: DGSConfig,
): number {
  const N = calculateNearFieldLength(config)
  if (N <= 0 || distance <= 0) return -100

  const s = distance / N // normalized distance
  const lambda = (config.velocity / (config.frequency * 1e6)) * 1000 // wavelength in mm
  const D = config.elementDiameter // transducer diameter

  // Reflector area ratio
  const sizeRatio = fbhDiameter / D

  if (s < 0.1) {
    // Very close to transducer: use near-field oscillation model
    // FBH echo is modulated by the near-field pattern
    const nfAmp = lommelNearFieldAmplitude(distance, N, D)
    // Scale by reflector size: (D_FBH/D)^2 if FBH < beam, else ~ 1
    const sizeScale = Math.min(1, sizeRatio * sizeRatio)
    return linearToDb(nfAmp * sizeScale)
  }

  if (s <= 1) {
    // Near field: combined Lommel near-field response and FBH diffraction
    const nfAmp = lommelNearFieldAmplitude(distance, N, D)

    // In the near field, the beam hasn't diverged much, so the FBH response
    // depends on whether the FBH is smaller or larger than the beam.
    // Beam diameter in near field ~ D (approximately)
    // FBH area / beam area = (D_FBH/D)^2
    const sizeScale = Math.min(1, sizeRatio * sizeRatio)

    // The FBH echo also has a range-dependent component from the diffraction
    // integral. For a disc reflector in the near field of the transducer:
    const rangeFactor = nfAmp
    return linearToDb(rangeFactor * sizeScale)
  }

  // Far field (s > 1):
  // The standard DGS formula for a disc (FBH) reflector:
  //   V_FBH / V_ref = (pi * D_FBH^2) / (4 * lambda * d)
  //
  // Normalized to the backwall amplitude at d = N:
  //   G_FBH = (D_FBH^2 * N) / (D^2 * d)  * correction
  //
  // The exact far-field expression:
  //   p_FBH(d) / p_BW(N) = (D_FBH / D)^2 * (1/s)
  //
  // But for very small FBH relative to beam, the reflector is in the
  // geometric optics regime when D_FBH < beam_diameter:
  //   p ~ (D_FBH^2 * N) / (lambda * d^2)
  //
  // Unified formula:
  //   amplitude_ratio = (pi * D_FBH^2 * N) / (4 * lambda * d^2)
  //
  // In dB:
  //   G = 20*log10(pi * D_FBH^2 * N / (4 * lambda * d^2))

  const amplitudeLinear = (Math.PI * fbhDiameter * fbhDiameter * N) /
    (4 * lambda * distance * distance)

  return linearToDb(Math.min(amplitudeLinear, 10)) // cap at +20 dB
}

/**
 * Calculate the amplitude of a side-drilled hole (SDH) reflector echo.
 *
 * An SDH is a cylindrical reflector (infinite length perpendicular to beam).
 * The echo amplitude differs from FBH because the SDH reflects sound
 * cylindrically rather than as a disc.
 *
 * For a cylindrical reflector in the far field:
 *   p_SDH / p_BW = sqrt(pi * D_SDH * N / (2 * lambda)) * (1/d)
 *
 * The SDH reflects in one plane but not the other, so the amplitude
 * drops as 1/sqrt(d) instead of 1/d for the unfocused dimension.
 *
 * Combined far-field SDH amplitude:
 *   V_SDH / V_ref = sqrt(D_SDH * lambda * N / 2) / d
 *
 * Returns amplitude in dB relative to the backwall reference at N.
 */
export function calculateSDHAmplitude(
  distance: number,       // mm
  sdhDiameter: number,    // mm
  config: DGSConfig,
): number {
  const N = calculateNearFieldLength(config)
  if (N <= 0 || distance <= 0) return -100

  const s = distance / N
  const lambda = (config.velocity / (config.frequency * 1e6)) * 1000 // wavelength in mm
  const D = config.elementDiameter

  if (s < 0.1) {
    const nfAmp = lommelNearFieldAmplitude(distance, N, D)
    const sizeScale = Math.min(1, Math.sqrt(sdhDiameter / D))
    return linearToDb(nfAmp * sizeScale)
  }

  if (s <= 1) {
    // Near field: SDH response with near-field modulation
    const nfAmp = lommelNearFieldAmplitude(distance, N, D)

    // In the near field, the cylindrical reflector intercepts the beam
    // width in one dimension. Size scaling uses sqrt for cylindrical geometry.
    const sizeScale = Math.min(1, Math.sqrt(sdhDiameter / D))
    return linearToDb(nfAmp * sizeScale)
  }

  // Far field:
  // The SDH produces a cylindrical wave reflection. The geometric correction
  // for a cylindrical reflector compared to a flat reflector involves:
  //
  //   p_SDH(d) / p_ref = sqrt(pi * D_SDH / (2 * lambda)) * sqrt(N) / d
  //
  // This accounts for:
  // - The curvature of the SDH (focusing in one plane)
  // - The beam divergence in the perpendicular plane
  // - The 1/d far-field drop

  const amplitudeLinear = Math.sqrt(
    (Math.PI * sdhDiameter * N) / (2 * lambda)
  ) / distance * N // multiply by N to normalize to BW at N

  return linearToDb(Math.min(amplitudeLinear, 10))
}

/**
 * Calculate the backwall (BW) echo amplitude at a given distance.
 *
 * The backwall acts as an infinite flat reflector. Its echo amplitude
 * is the reference for the DGS diagram.
 *
 * In the near field: amplitude follows the Lommel integral oscillations.
 * In the far field: amplitude drops as 1/d (or 1/s in normalized units).
 *
 * The BW is affected by material attenuation (round trip).
 *
 * Returns amplitude in dB relative to the maximum (at d = N).
 */
export function calculateBWAmplitude(
  distance: number, // mm
  config: DGSConfig,
): number {
  const N = calculateNearFieldLength(config)
  if (N <= 0 || distance <= 0) return -100

  // Near-field / far-field amplitude envelope
  const nfAmplitude = lommelNearFieldAmplitude(distance, N, config.elementDiameter)

  return linearToDb(Math.min(nfAmplitude, 2)) // cap at +6 dB
}

// ---------------------------------------------------------------------------
// Attenuation correction
// ---------------------------------------------------------------------------

/**
 * Calculate round-trip attenuation loss for a given distance.
 * Returns loss in dB (positive value = signal reduction).
 */
export function calculateRoundTripAttenuation(
  distance: number,      // mm one-way
  attenuation: number,   // dB/mm one-way
): number {
  return 2 * distance * attenuation
}

// ---------------------------------------------------------------------------
// DGS curve generation
// ---------------------------------------------------------------------------

/**
 * Generate a complete set of DGS curves for the given probe configuration.
 * Returns BW curve, FBH curves for standard sizes, and optionally SDH curves.
 */
export function generateDGSCurves(
  config: DGSConfig,
  options?: {
    fbhSizes?: number[]
    sdhSizes?: number[]
    includeBW?: boolean
    includeSDH?: boolean
    distanceRange?: { min: number; max: number }
    numPoints?: number
  },
): DGSCurve[] {
  const N = calculateNearFieldLength(config)
  const curves: DGSCurve[] = []

  const fbhSizes = options?.fbhSizes ?? STANDARD_FBH_SIZES
  const sdhSizes = options?.sdhSizes ?? STANDARD_SDH_SIZES
  const includeBW = options?.includeBW ?? true
  const includeSDH = options?.includeSDH ?? false
  const numPoints = options?.numPoints ?? 200

  // Distance range: from 0.1*N to 10*N (or custom)
  const minDist = options?.distanceRange?.min ?? Math.max(1, N * 0.1)
  const maxDist = options?.distanceRange?.max ?? Math.max(N * 10, config.materialThickness * 3)

  // Generate logarithmically spaced distances
  const distances = generateLogSpacedDistances(minDist, maxDist, numPoints)

  // Backwall curve
  if (includeBW) {
    const bwPoints: DGSPoint[] = distances.map((d) => {
      const ampDb = calculateBWAmplitude(d, config)
        - calculateRoundTripAttenuation(d, config.attenuation)
        - config.transferCorrection

      return {
        distance: d,
        normalizedDistance: d / N,
        amplitudeDb: ampDb,
        amplitudeLinear: dbToLinear(ampDb),
      }
    })

    curves.push({
      type: "BW",
      diameter: Infinity,
      label: "BW",
      points: bwPoints,
      color: BW_CURVE_COLOR,
    })
  }

  // FBH curves
  for (const size of fbhSizes) {
    const fbhPoints: DGSPoint[] = distances.map((d) => {
      const ampDb = calculateFBHAmplitude(d, size, config)
        - calculateRoundTripAttenuation(d, config.attenuation)
        - config.transferCorrection

      return {
        distance: d,
        normalizedDistance: d / N,
        amplitudeDb: ampDb,
        amplitudeLinear: dbToLinear(ampDb),
      }
    })

    curves.push({
      type: "FBH",
      diameter: size,
      label: `FBH ${size}`,
      points: fbhPoints,
      color: FBH_CURVE_COLORS[size] ?? "rgba(150, 180, 220, 0.7)",
    })
  }

  // SDH curves
  if (includeSDH) {
    for (const size of sdhSizes) {
      const sdhPoints: DGSPoint[] = distances.map((d) => {
        const ampDb = calculateSDHAmplitude(d, size, config)
          - calculateRoundTripAttenuation(d, config.attenuation)
          - config.transferCorrection

        return {
          distance: d,
          normalizedDistance: d / N,
          amplitudeDb: ampDb,
          amplitudeLinear: dbToLinear(ampDb),
        }
      })

      curves.push({
        type: "SDH",
        diameter: size,
        label: `SDH ${size}`,
        points: sdhPoints,
        color: SDH_CURVE_COLORS[size] ?? "rgba(160, 140, 240, 0.7)",
      })
    }
  }

  return curves
}

// ---------------------------------------------------------------------------
// ERS calculation
// ---------------------------------------------------------------------------

/**
 * Calculate the Equivalent Reflector Size (ERS) for a measured echo.
 *
 * Given the amplitude of an echo (in dB relative to reference) and the
 * sound path distance, this function determines the equivalent FBH and SDH
 * diameters that would produce the same echo at that distance.
 *
 * Uses numerical inversion of the DGS amplitude functions.
 */
export function calculateERS(
  distance: number,         // mm sound path
  amplitudeDb: number,      // dB relative to reference (BW at N)
  config: DGSConfig,
): ERSResult {
  const N = calculateNearFieldLength(config)

  // Account for attenuation correction: the raw amplitude is reduced by
  // attenuation, so the "intrinsic" reflector amplitude is higher
  const attenuationCorrection = calculateRoundTripAttenuation(distance, config.attenuation)
  const correctedAmplitudeDb = amplitudeDb + attenuationCorrection + config.transferCorrection

  // --- Find equivalent FBH diameter ---
  // Binary search: find D_FBH such that calculateFBHAmplitude(distance, D_FBH) = correctedAmplitudeDb
  let fbhDiameter = findERSDiameter(
    (diameter) => calculateFBHAmplitude(distance, diameter, config),
    correctedAmplitudeDb,
    0.1,  // min diameter mm
    100,  // max diameter mm
  )

  // --- Find equivalent SDH diameter ---
  let sdhDiameter = findERSDiameter(
    (diameter) => calculateSDHAmplitude(distance, diameter, config),
    correctedAmplitudeDb,
    0.1,
    100,
  )

  return {
    fbhDiameter: Math.round(fbhDiameter * 100) / 100,
    sdhDiameter: Math.round(sdhDiameter * 100) / 100,
    distance,
    amplitudeDb,
    normalizedDistance: distance / N,
  }
}

/**
 * Binary search to find the reflector diameter that produces a given amplitude.
 */
function findERSDiameter(
  amplitudeFunction: (diameter: number) => number,
  targetAmplitudeDb: number,
  minDiameter: number,
  maxDiameter: number,
  tolerance: number = 0.1, // dB
): number {
  let lo = minDiameter
  let hi = maxDiameter

  // Check boundaries
  const ampAtMin = amplitudeFunction(lo)
  const ampAtMax = amplitudeFunction(hi)

  if (targetAmplitudeDb <= ampAtMin) return lo
  if (targetAmplitudeDb >= ampAtMax) return hi

  // Binary search (amplitude increases with diameter)
  for (let iter = 0; iter < 50; iter++) {
    const mid = (lo + hi) / 2
    const ampAtMid = amplitudeFunction(mid)

    if (Math.abs(ampAtMid - targetAmplitudeDb) < tolerance) {
      return mid
    }

    if (ampAtMid < targetAmplitudeDb) {
      lo = mid
    } else {
      hi = mid
    }
  }

  return (lo + hi) / 2
}

// ---------------------------------------------------------------------------
// Evaluation levels (EN 1712, ASME V)
// ---------------------------------------------------------------------------

/**
 * Generate evaluation level curves based on the selected standard.
 *
 * EN 1712 defines acceptance levels based on equivalent reflector sizes:
 *   - Level 1 (most stringent): small ERS threshold
 *   - Level 2 (standard): medium ERS threshold
 *   - Level 3 (least stringent): large ERS threshold
 *
 * The evaluation levels are expressed as amplitude thresholds relative
 * to a reference reflector at various distances.
 *
 * ASME V uses DAC-based evaluation:
 *   - Recording level: DAC - 6 dB (50% DAC)
 *   - Evaluation level: DAC (100% DAC)
 *   - Rejection level: DAC + 6 dB (200% DAC)
 */
export function generateEvaluationLevels(
  config: DGSConfig,
  evaluationLevel?: number, // EN 1712 level (1, 2, or 3), or ASME reference
): EvaluationLevels {
  const N = calculateNearFieldLength(config)
  const minDist = Math.max(1, N * 0.1)
  const maxDist = Math.max(N * 10, config.materialThickness * 3)
  const distances = generateLogSpacedDistances(minDist, maxDist, 150)

  if (config.standard === "EN_1712") {
    return generateEN1712Levels(config, distances, evaluationLevel ?? 2)
  } else if (config.standard === "ASME_V") {
    return generateASMELevels(config, distances)
  }

  // Custom: return default levels based on ERS
  return generateEN1712Levels(config, distances, 2)
}

function generateEN1712Levels(
  config: DGSConfig,
  distances: number[],
  level: number,
): EvaluationLevels {
  const N = calculateNearFieldLength(config)

  // EN 1712 equivalent reflector size thresholds per acceptance level (mm FBH)
  // These depend on wall thickness; we use simplified representative values
  const thickness = config.materialThickness
  let recordingERS: number
  let evaluationERS: number
  let rejectionERS: number

  if (level === 1) {
    // Level 1 - most stringent
    recordingERS = Math.max(1.0, thickness * 0.02)
    evaluationERS = Math.max(1.5, thickness * 0.03)
    rejectionERS = Math.max(2.0, thickness * 0.04)
  } else if (level === 3) {
    // Level 3 - least stringent
    recordingERS = Math.max(2.0, thickness * 0.04)
    evaluationERS = Math.max(3.0, thickness * 0.06)
    rejectionERS = Math.max(4.0, thickness * 0.08)
  } else {
    // Level 2 - standard
    recordingERS = Math.max(1.5, thickness * 0.03)
    evaluationERS = Math.max(2.0, thickness * 0.04)
    rejectionERS = Math.max(3.0, thickness * 0.06)
  }

  const makeEvalCurve = (
    ersDiameter: number,
    label: string,
    color: string,
    dash: number[],
  ): EvaluationCurve => {
    const points: DGSPoint[] = distances.map((d) => {
      const ampDb = calculateFBHAmplitude(d, ersDiameter, config)
        - calculateRoundTripAttenuation(d, config.attenuation)
        - config.transferCorrection
      return {
        distance: d,
        normalizedDistance: d / N,
        amplitudeDb: ampDb,
        amplitudeLinear: dbToLinear(ampDb),
      }
    })
    return { label, offsetDb: 0, points, color, dashPattern: dash }
  }

  return {
    standard: "EN_1712",
    recordingLevel: makeEvalCurve(
      recordingERS,
      `Recording (FBH ${recordingERS.toFixed(1)}mm)`,
      "rgba(80, 200, 255, 0.7)",
      [8, 4],
    ),
    evaluationLevel: makeEvalCurve(
      evaluationERS,
      `Evaluation (FBH ${evaluationERS.toFixed(1)}mm)`,
      "rgba(255, 200, 60, 0.8)",
      [6, 3],
    ),
    rejectionLevel: makeEvalCurve(
      rejectionERS,
      `Rejection (FBH ${rejectionERS.toFixed(1)}mm)`,
      "rgba(255, 80, 80, 0.9)",
      [],
    ),
  }
}

function generateASMELevels(
  config: DGSConfig,
  distances: number[],
): EvaluationLevels {
  const N = calculateNearFieldLength(config)

  // ASME V uses DAC-based levels with a reference reflector
  // Default reference: SDH or FBH depending on application
  // We use a 3mm FBH as the DAC reference
  const refSize = 3.0 // mm FBH

  const makeDAClevel = (
    offsetDb: number,
    label: string,
    color: string,
    dash: number[],
  ): EvaluationCurve => {
    const points: DGSPoint[] = distances.map((d) => {
      const baseAmpDb = calculateFBHAmplitude(d, refSize, config)
        - calculateRoundTripAttenuation(d, config.attenuation)
        - config.transferCorrection
        + offsetDb
      return {
        distance: d,
        normalizedDistance: d / N,
        amplitudeDb: baseAmpDb,
        amplitudeLinear: dbToLinear(baseAmpDb),
      }
    })
    return { label, offsetDb, points, color, dashPattern: dash }
  }

  return {
    standard: "ASME_V",
    recordingLevel: makeDAClevel(
      -6,
      "Recording (DAC -6dB / 50%)",
      "rgba(80, 200, 255, 0.7)",
      [8, 4],
    ),
    evaluationLevel: makeDAClevel(
      0,
      "Evaluation (DAC / 100%)",
      "rgba(255, 200, 60, 0.8)",
      [6, 3],
    ),
    rejectionLevel: makeDAClevel(
      6,
      "Rejection (DAC +6dB / 200%)",
      "rgba(255, 80, 80, 0.9)",
      [],
    ),
  }
}

// ---------------------------------------------------------------------------
// DAC curve generation from reference reflectors
// ---------------------------------------------------------------------------

/**
 * Generate a DAC (Distance-Amplitude Correction) curve from reference
 * measurements on a calibration block.
 *
 * The DAC curve connects measured amplitude values from a reference reflector
 * (e.g., SDH or FBH) at multiple distances. Indications are evaluated against
 * this curve.
 */
export function generateDACFromReferences(
  config: DGSConfig,
  setup: Omit<DACSetup, "dacCurve">,
): DACSetup {
  const N = calculateNearFieldLength(config)
  const refs = setup.referencePoints.sort((a, b) => a.distance - b.distance)

  if (refs.length === 0) {
    return { ...setup, dacCurve: [] }
  }

  // Convert reference amplitudes to dB
  const refPointsDb = refs.map((r) => ({
    distance: r.distance,
    amplitudeDb: linearToDb(r.amplitudePercent / 100),
  }))

  // Generate smooth DAC curve by interpolating between reference points
  // and extrapolating using the DGS physics model
  const minDist = Math.max(1, refs[0].distance * 0.5)
  const maxDist = Math.max(refs[refs.length - 1].distance * 2, config.materialThickness)
  const distances = generateLogSpacedDistances(minDist, maxDist, 200)

  const dacCurve: DGSPoint[] = distances.map((d) => {
    let ampDb: number

    if (d <= refs[0].distance) {
      // Extrapolate before first reference using DGS model
      const modelAtRef = setup.reflectorType === "SDH"
        ? calculateSDHAmplitude(refs[0].distance, setup.reflectorDiameter, config)
        : calculateFBHAmplitude(refs[0].distance, setup.reflectorDiameter, config)
      const modelAtD = setup.reflectorType === "SDH"
        ? calculateSDHAmplitude(d, setup.reflectorDiameter, config)
        : calculateFBHAmplitude(d, setup.reflectorDiameter, config)

      const modelDelta = modelAtD - modelAtRef
      ampDb = refPointsDb[0].amplitudeDb + modelDelta
    } else if (d >= refs[refs.length - 1].distance) {
      // Extrapolate after last reference using DGS model
      const lastRef = refs[refs.length - 1]
      const lastRefDb = refPointsDb[refPointsDb.length - 1].amplitudeDb
      const modelAtRef = setup.reflectorType === "SDH"
        ? calculateSDHAmplitude(lastRef.distance, setup.reflectorDiameter, config)
        : calculateFBHAmplitude(lastRef.distance, setup.reflectorDiameter, config)
      const modelAtD = setup.reflectorType === "SDH"
        ? calculateSDHAmplitude(d, setup.reflectorDiameter, config)
        : calculateFBHAmplitude(d, setup.reflectorDiameter, config)

      const modelDelta = modelAtD - modelAtRef
      ampDb = lastRefDb + modelDelta
    } else {
      // Interpolate between reference points
      let i = 0
      while (i < refs.length - 1 && refs[i + 1].distance < d) i++

      const d1 = refs[i].distance
      const d2 = refs[i + 1].distance
      const a1 = refPointsDb[i].amplitudeDb
      const a2 = refPointsDb[i + 1].amplitudeDb

      // Linear interpolation in log-distance / dB space
      const frac = (Math.log(d) - Math.log(d1)) / (Math.log(d2) - Math.log(d1))
      ampDb = a1 + frac * (a2 - a1)
    }

    // Apply transfer correction
    ampDb -= setup.transferCorrection

    return {
      distance: d,
      normalizedDistance: d / N,
      amplitudeDb: ampDb,
      amplitudeLinear: dbToLinear(ampDb),
    }
  })

  return { ...setup, dacCurve }
}

// ---------------------------------------------------------------------------
// Evaluation: classify a measurement against evaluation levels
// ---------------------------------------------------------------------------

/**
 * Evaluate a measurement point against the current evaluation levels.
 * Returns the classification: ACCEPT, RECORD, EVALUATE, or REJECT.
 */
export function evaluateMeasurement(
  distance: number,         // mm
  amplitudeDb: number,      // dB relative to reference
  levels: EvaluationLevels,
): "ACCEPT" | "RECORD" | "EVALUATE" | "REJECT" {
  // Interpolate each evaluation curve at the given distance
  const recordingAmp = interpolateCurveAtDistance(levels.recordingLevel.points, distance)
  const evaluationAmp = interpolateCurveAtDistance(levels.evaluationLevel.points, distance)
  const rejectionAmp = interpolateCurveAtDistance(levels.rejectionLevel.points, distance)

  if (amplitudeDb >= rejectionAmp) return "REJECT"
  if (amplitudeDb >= evaluationAmp) return "EVALUATE"
  if (amplitudeDb >= recordingAmp) return "RECORD"
  return "ACCEPT"
}

/**
 * Interpolate a DGS curve to find the amplitude at a specific distance.
 */
function interpolateCurveAtDistance(points: DGSPoint[], distance: number): number {
  if (points.length === 0) return -100
  if (distance <= points[0].distance) return points[0].amplitudeDb
  if (distance >= points[points.length - 1].distance) {
    return points[points.length - 1].amplitudeDb
  }

  // Binary search for surrounding points
  let lo = 0
  let hi = points.length - 1
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (points[mid].distance <= distance) {
      lo = mid
    } else {
      hi = mid
    }
  }

  // Linear interpolation in log-distance space
  const d1 = points[lo].distance
  const d2 = points[hi].distance
  const a1 = points[lo].amplitudeDb
  const a2 = points[hi].amplitudeDb

  if (d2 === d1) return a1
  const frac = (Math.log(distance) - Math.log(d1)) / (Math.log(d2) - Math.log(d1))
  return a1 + frac * (a2 - a1)
}

// ---------------------------------------------------------------------------
// DGS Report generation
// ---------------------------------------------------------------------------

/**
 * Generate a DGS report data structure for export.
 */
export function generateDGSReport(
  config: DGSConfig,
  measurement?: { distance: number; amplitudeDb: number; amplitudePercent: number },
  levels?: EvaluationLevels,
): DGSReportData {
  const N = calculateNearFieldLength(config)
  const beamSpread = calculateBeamSpread(
    config.elementDiameter,
    config.frequency,
    config.velocity,
  )

  const report: DGSReportData = {
    probeInfo: {
      frequency: config.frequency,
      elementDiameter: config.elementDiameter,
      nearFieldLength: Math.round(N * 100) / 100,
      beamSpread: Math.round(beamSpread * 100) / 100,
    },
    materialInfo: {
      velocity: config.velocity,
      attenuation: config.attenuation,
      thickness: config.materialThickness,
    },
    transferCorrection: config.transferCorrection,
    standard: config.standard,
    timestamp: new Date().toISOString(),
  }

  if (measurement) {
    const ers = calculateERS(measurement.distance, measurement.amplitudeDb, config)
    report.measurement = {
      distance: measurement.distance,
      amplitudeDb: measurement.amplitudeDb,
      amplitudePercent: measurement.amplitudePercent,
      ers,
    }

    if (levels) {
      report.evaluationResult = evaluateMeasurement(
        measurement.distance,
        measurement.amplitudeDb,
        levels,
      )
    }
  }

  return report
}

// ---------------------------------------------------------------------------
// Utility: logarithmically spaced distance array
// ---------------------------------------------------------------------------

function generateLogSpacedDistances(
  minDist: number,
  maxDist: number,
  numPoints: number,
): number[] {
  const logMin = Math.log10(Math.max(0.1, minDist))
  const logMax = Math.log10(Math.max(1, maxDist))
  const distances: number[] = []

  for (let i = 0; i < numPoints; i++) {
    const logVal = logMin + (i / (numPoints - 1)) * (logMax - logMin)
    distances.push(Math.pow(10, logVal))
  }

  return distances
}

// ---------------------------------------------------------------------------
// Exported constants for use in components
// ---------------------------------------------------------------------------

export { STANDARD_FBH_SIZES, STANDARD_SDH_SIZES }
