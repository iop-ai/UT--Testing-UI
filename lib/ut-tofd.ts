// TOFD (Time of Flight Diffraction) physics engine
// Comprehensive simulation of TOFD ultrasonic inspection technique
//
// TOFD Principle:
//   Two angled probes face each other across a weld/inspection area.
//   The transmitter sends a broad beam that interacts with defect tips.
//   Diffracted waves from crack tips are received along with:
//     - Lateral wave (direct surface wave, first arrival)
//     - Backwall echo (V-path reflection from back surface)
//     - Tip-diffracted signals (upper and lower crack tips)
//
// Key physics:
//   - Diffraction occurs at crack tips regardless of orientation
//   - Tip-diffracted signals have phase reversal relative to lateral wave
//   - Depth is calculated from time-of-flight using TOFD geometry
//   - SAFT (Synthetic Aperture Focusing Technique) enhances resolution
//
// References:
//   - BS EN ISO 10863: Non-destructive testing of welds - TOFD technique
//   - Charlesworth & Temple: "Engineering Applications of Ultrasonic TOFD"

import {
  type MaterialConfig,
  MATERIAL_DATABASE,
  dbToLinear,
  calculateFrequencyDependentAttenuation,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Type definitions
// ---------------------------------------------------------------------------

/** TOFD probe configuration (single probe, TX or RX) */
export interface TOFDProbeSetup {
  /** Centre frequency in MHz */
  frequency: number
  /** Element diameter in mm */
  elementSize: number
  /** Beam angle in material (degrees from normal) */
  beamAngle: number
  /** Wedge angle (degrees) -- refraction angle in wedge material */
  wedgeAngle: number
  /** Wedge velocity (m/s) in wedge material, e.g. perspex ~2730 */
  wedgeVelocity: number
  /** Damping factor 0-1 */
  damping: number
  /** Bandwidth setting */
  bandwidth: "narrow" | "medium" | "wide"
}

/** Overall TOFD configuration */
export interface TOFDConfig {
  /** Probe Center Spacing in mm (distance between TX and RX probe index points) */
  pcs: number
  /** Transmitter probe setup */
  txProbe: TOFDProbeSetup
  /** Receiver probe setup */
  rxProbe: TOFDProbeSetup
  /** Material being inspected */
  material: MaterialConfig
  /** Material key for database lookup */
  materialKey: string
  /** Weld cap width in mm (affects lateral wave shadowing) */
  weldCapWidth: number
  /** Display time window start (us) */
  timeStart: number
  /** Display time window end (us) */
  timeEnd: number
  /** Number of samples per A-scan (RF waveform resolution) */
  samplesPerScan: number
  /** Gain in dB */
  gain: number
  /** Whether to apply SAFT processing */
  saftEnabled: boolean
  /** SAFT aperture in number of scan lines */
  saftAperture: number
  /** Noise floor (0-1) */
  noiseFloor: number
}

/** A single TOFD B-scan line (one position along the scan axis) */
export interface TOFDScanLine {
  /** Scan position in mm along the weld */
  position: number
  /** RF amplitude data (-1 to +1 range), one value per time sample */
  rfData: Float32Array
  /** Time axis values in microseconds corresponding to rfData indices */
  timeAxis: Float32Array
  /** Lateral wave arrival time (us) */
  lateralWaveTime: number
  /** Backwall echo arrival time (us) */
  backwallTime: number
  /** Detected diffraction signals */
  diffractionSignals: TOFDDiffractionSignal[]
}

/** A detected diffraction signal within a scan line */
export interface TOFDDiffractionSignal {
  /** Arrival time in us */
  time: number
  /** Amplitude (-1 to +1, sign indicates phase) */
  amplitude: number
  /** Phase relative to lateral wave: "same" or "reversed" */
  phase: "same" | "reversed"
  /** Calculated depth in mm */
  depth: number
  /** Whether this is an upper or lower crack tip */
  tipType: "upper" | "lower" | "unknown"
}

/** Result of a TOFD measurement (cursor-based) */
export interface TOFDMeasurement {
  /** Depth of upper tip in mm */
  upperTipDepth: number
  /** Depth of lower tip in mm */
  lowerTipDepth: number
  /** Through-wall extent (crack height) in mm */
  crackHeight: number
  /** Ligament (remaining wall below crack) in mm */
  ligament: number
  /** Scan position of measurement in mm */
  scanPosition: number
  /** Time of upper tip signal (us) */
  upperTipTime: number
  /** Time of lower tip signal (us) */
  lowerTipTime: number
  /** Confidence in measurement (0-1) */
  confidence: number
}

/** Defect definition for TOFD simulation */
export interface TOFDDefect {
  /** Defect ID */
  id: string
  /** Position along scan axis in mm */
  scanPosition: number
  /** Length along scan axis in mm */
  scanLength: number
  /** Depth of upper tip from surface in mm */
  upperTipDepth: number
  /** Depth of lower tip from surface in mm */
  lowerTipDepth: number
  /** Tilt angle of defect from vertical (degrees, 0 = vertical crack) */
  tiltAngle: number
  /** Skew angle from scan axis (degrees, 0 = perpendicular to weld) */
  skewAngle: number
  /** Diffraction efficiency factor (0-1, 1 = ideal point diffractor) */
  diffractionEfficiency: number
  /** Defect type description */
  type: "crack" | "lack-of-fusion" | "porosity" | "slag" | "incomplete-penetration"
}

/** TOFD scan dataset (collection of scan lines forming a B-scan) */
export interface TOFDScanData {
  /** Array of scan lines */
  scanLines: TOFDScanLine[]
  /** Scan step size in mm */
  scanStep: number
  /** Total scan length in mm */
  scanLength: number
  /** Configuration used for this scan */
  config: TOFDConfig
  /** Defects present in the scan */
  defects: TOFDDefect[]
}

/** Hyperbolic cursor parameters for defect sizing */
export interface HyperbolicCursor {
  /** Centre position along scan axis (mm) */
  centerPosition: number
  /** Depth of the diffraction point (mm) */
  depth: number
  /** Velocity used for cursor calculation (m/s) */
  velocity: number
  /** PCS used for cursor calculation (mm) */
  pcs: number
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Speed of sound in perspex wedge material (m/s) */
const PERSPEX_VELOCITY = 2730

/** Typical TOFD beam angles for various wall thickness ranges */
export const RECOMMENDED_TOFD_ANGLES: { thicknessRange: [number, number]; angle: number; frequency: number }[] = [
  { thicknessRange: [6, 12], angle: 60, frequency: 10 },
  { thicknessRange: [12, 35], angle: 60, frequency: 5 },
  { thicknessRange: [35, 50], angle: 60, frequency: 5 },
  { thicknessRange: [50, 100], angle: 45, frequency: 5 },
  { thicknessRange: [100, 300], angle: 45, frequency: 2 },
]

// ---------------------------------------------------------------------------
// Seeded PRNG for deterministic noise
// ---------------------------------------------------------------------------

function seededRandom(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s * 1664525 + 1013904223) | 0
    return (s >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------------------
// Core TOFD geometry calculations
// ---------------------------------------------------------------------------

/**
 * Calculate the lateral wave arrival time.
 * The lateral wave travels along the surface directly from TX to RX.
 * For TOFD with angled probes, the lateral wave path includes:
 *   - Refraction at the wedge-material interface
 *   - Travel along the surface as a creeping/lateral wave
 *
 * Simplified model: lateral wave time = PCS / material_velocity
 * (In practice, wedge delay is added but often calibrated out.)
 *
 * @param pcs - Probe Center Spacing in mm
 * @param velocity - Longitudinal velocity in material (m/s)
 * @param wedgeDelay - Total wedge delay for TX+RX path (us), default 0
 * @returns Lateral wave arrival time in microseconds
 */
export function calculateLateralWaveTime(
  pcs: number,
  velocity: number,
  wedgeDelay: number = 0,
): number {
  // Lateral wave travels directly along the surface between probes
  // Time = distance / velocity, convert mm -> m and result to us
  const surfaceTime = (pcs / 1000) / velocity * 1e6  // us
  return surfaceTime + wedgeDelay
}

/**
 * Calculate the backwall echo arrival time.
 * The backwall echo follows a V-path: TX -> backwall reflection point -> RX
 *
 * For symmetric probe arrangement:
 *   The beam hits the backwall at the midpoint between the probes.
 *   Path length = 2 * sqrt((PCS/2)^2 + thickness^2)
 *
 * For asymmetric angles, the reflection point shifts, but we use the
 * symmetric model as the primary approximation.
 *
 * @param pcs - Probe Center Spacing in mm
 * @param thickness - Material thickness in mm
 * @param velocity - Longitudinal velocity in material (m/s)
 * @param wedgeDelay - Total wedge delay (us), default 0
 * @returns Backwall echo arrival time in microseconds
 */
export function calculateBackwallTime(
  pcs: number,
  thickness: number,
  velocity: number,
  wedgeDelay: number = 0,
): number {
  const halfPCS = pcs / 2
  // V-path: each leg travels from probe to backwall reflection point
  const legLength = Math.sqrt(halfPCS * halfPCS + thickness * thickness) // mm
  const totalPath = 2 * legLength // mm, total V-path
  const time = (totalPath / 1000) / velocity * 1e6 // us
  return time + wedgeDelay
}

/**
 * Calculate the arrival time of a diffracted wave from a point at a given depth.
 *
 * For a point diffractor at depth d, the wave travels:
 *   TX -> diffractor -> RX
 * Path = sqrt((PCS/2)^2 + d^2) * 2  (for symmetric arrangement)
 *
 * More precisely, the diffractor acts as a point source (Huygens' principle),
 * so the path from TX probe index to diffractor + diffractor to RX probe index:
 *   path_TX = sqrt((PCS/2)^2 + d^2)
 *   path_RX = sqrt((PCS/2)^2 + d^2)
 *   total = path_TX + path_RX
 *
 * For symmetric arrangement these are equal, giving:
 *   total = 2 * sqrt((PCS/2)^2 + d^2)
 *
 * @param pcs - Probe Center Spacing in mm
 * @param depth - Depth of diffraction point from surface in mm
 * @param velocity - Longitudinal velocity in material (m/s)
 * @param wedgeDelay - Total wedge delay (us), default 0
 * @returns Diffracted wave arrival time in microseconds
 */
export function calculateDiffractionTime(
  pcs: number,
  depth: number,
  velocity: number,
  wedgeDelay: number = 0,
): number {
  const halfPCS = pcs / 2
  // Each leg: probe to diffraction point
  const legLength = Math.sqrt(halfPCS * halfPCS + depth * depth) // mm
  const totalPath = 2 * legLength // mm
  const time = (totalPath / 1000) / velocity * 1e6 // us
  return time + wedgeDelay
}

/**
 * Calculate depth from time of flight using TOFD geometry.
 * This is the inverse of calculateDiffractionTime -- the fundamental
 * TOFD depth measurement equation:
 *
 *   d = sqrt((t * v / 2)^2 - (PCS/2)^2)
 *
 * where:
 *   t = measured time of flight (us)
 *   v = material velocity (m/s)
 *   PCS = probe center spacing (mm)
 *   d = depth (mm)
 *
 * This is the linearization equation used to convert the non-linear
 * time axis of raw TOFD data into a linear depth axis.
 *
 * @param tof - Time of flight in microseconds
 * @param velocity - Longitudinal velocity in material (m/s)
 * @param pcs - Probe Center Spacing in mm
 * @param wedgeDelay - Total wedge delay to subtract (us), default 0
 * @returns Depth in mm, or 0 if the geometry yields an imaginary result
 */
export function calculateDepthFromTOF(
  tof: number,
  velocity: number,
  pcs: number,
  wedgeDelay: number = 0,
): number {
  const effectiveTof = tof - wedgeDelay
  if (effectiveTof <= 0) return 0

  // Half the total path length in mm
  const halfPath = (effectiveTof * 1e-6 * velocity * 1000) / 2 // (us -> s) * (m/s) * 1000 = mm
  const halfPCS = pcs / 2

  // d = sqrt(halfPath^2 - halfPCS^2)
  const discriminant = halfPath * halfPath - halfPCS * halfPCS
  if (discriminant <= 0) return 0

  return Math.sqrt(discriminant)
}

/**
 * Calculate the PCS (Probe Center Spacing) for a given material thickness.
 *
 * The optimal PCS ensures that:
 *   - The beam crossing point is at 2/3 of the wall thickness
 *   - Both probes are far enough apart to separate lateral wave from diffraction signals
 *
 * Rule of thumb: PCS = 2 * (2/3 * thickness) * tan(beam_angle)
 *
 * @param thickness - Material thickness in mm
 * @param beamAngle - Beam angle in degrees from surface normal
 * @returns Recommended PCS in mm
 */
export function calculateRecommendedPCS(
  thickness: number,
  beamAngle: number,
): number {
  // Beam crossing at 2/3 depth
  const crossingDepth = (2 / 3) * thickness
  const angleRad = beamAngle * Math.PI / 180
  return 2 * crossingDepth * Math.tan(angleRad)
}

/**
 * Generate the linearized depth scale for a TOFD display.
 * Converts each time sample position to its corresponding depth,
 * accounting for the non-linear relationship between time and depth
 * in the TOFD geometry.
 *
 * @param timeStart - Start of time window (us)
 * @param timeEnd - End of time window (us)
 * @param numSamples - Number of samples in the time window
 * @param velocity - Material velocity (m/s)
 * @param pcs - Probe Center Spacing (mm)
 * @param wedgeDelay - Wedge delay (us)
 * @returns Array of depth values in mm corresponding to each time sample
 */
export function generateLinearizedDepthScale(
  timeStart: number,
  timeEnd: number,
  numSamples: number,
  velocity: number,
  pcs: number,
  wedgeDelay: number = 0,
): Float32Array {
  const depths = new Float32Array(numSamples)
  const dt = (timeEnd - timeStart) / (numSamples - 1)

  for (let i = 0; i < numSamples; i++) {
    const t = timeStart + i * dt
    depths[i] = calculateDepthFromTOF(t, velocity, pcs, wedgeDelay)
  }

  return depths
}

/**
 * Calculate the time corresponding to a given depth for cursor positioning.
 * Inverse of calculateDepthFromTOF.
 *
 * @param depth - Target depth in mm
 * @param velocity - Material velocity (m/s)
 * @param pcs - Probe Center Spacing (mm)
 * @param wedgeDelay - Wedge delay (us)
 * @returns Time in microseconds
 */
export function calculateTimeFromDepth(
  depth: number,
  velocity: number,
  pcs: number,
  wedgeDelay: number = 0,
): number {
  const halfPCS = pcs / 2
  // halfPath = sqrt(d^2 + (PCS/2)^2)
  const halfPath = Math.sqrt(depth * depth + halfPCS * halfPCS) // mm
  // time = 2 * halfPath / velocity
  const time = (2 * halfPath / 1000) / velocity * 1e6 // us
  return time + wedgeDelay
}

// ---------------------------------------------------------------------------
// Diffracted wave amplitude model
// ---------------------------------------------------------------------------

/**
 * Calculate the amplitude of a diffracted signal from a crack tip.
 *
 * The diffraction coefficient depends on:
 *   - Wavelength (frequency and velocity)
 *   - Distance from tip to probes
 *   - Angle of incidence relative to crack face
 *   - Crack tip geometry (sharp vs. rounded)
 *
 * Using a simplified GTD (Geometrical Theory of Diffraction) model:
 *   Amplitude ~ 1/sqrt(k * r) where k = wavenumber, r = distance
 *
 * @param depth - Depth of crack tip (mm)
 * @param pcs - PCS (mm)
 * @param frequency - Probe frequency (MHz)
 * @param velocity - Material velocity (m/s)
 * @param efficiency - Diffraction efficiency factor (0-1)
 * @param thickness - Material thickness (mm), for proximity to backwall effects
 * @returns Amplitude factor (0-1)
 */
export function calculateDiffractionAmplitude(
  depth: number,
  pcs: number,
  frequency: number,
  velocity: number,
  efficiency: number = 1.0,
  thickness: number = 100,
): number {
  const halfPCS = pcs / 2
  const wavelength = (velocity / (frequency * 1e6)) * 1000 // mm
  const k = (2 * Math.PI) / wavelength

  // Distance from probe to tip (one leg)
  const r = Math.sqrt(halfPCS * halfPCS + depth * depth) // mm

  // GTD diffraction coefficient (simplified)
  // Amplitude of diffracted wave ~ 1/sqrt(k*r) relative to incident wave
  const kr = k * r
  let diffAmplitude = kr > 0.1 ? 1 / Math.sqrt(kr) : 1.0

  // Efficiency factor (crack tip sharpness, defect type)
  diffAmplitude *= efficiency

  // Depth-dependent amplitude correction
  // Signals from shallow defects are stronger (shorter path, less attenuation)
  // Signals very close to surface or backwall may be masked
  const normalizedDepth = depth / thickness
  if (normalizedDepth < 0.05) {
    // Very near surface -- masked by lateral wave
    diffAmplitude *= normalizedDepth / 0.05
  } else if (normalizedDepth > 0.95) {
    // Very near backwall -- masked by backwall echo
    diffAmplitude *= (1 - normalizedDepth) / 0.05
  }

  // Attenuation along the path (simplified)
  const totalPath = 2 * r // mm round trip
  const attenuation = 0.02 // dB/mm approximate
  const attenuationLoss = dbToLinear(-attenuation * totalPath)
  diffAmplitude *= attenuationLoss

  // Beam spread loss for diffracted wave (cylindrical spreading)
  const beamSpreadLoss = 1 / Math.sqrt(Math.max(1, totalPath / 10))
  diffAmplitude *= beamSpreadLoss

  return Math.min(1, Math.max(0, diffAmplitude))
}

/**
 * Determine the phase of a diffracted signal relative to the lateral wave.
 *
 * In TOFD, tip-diffracted signals exhibit a characteristic phase relationship:
 *   - The UPPER tip of a crack produces a signal with OPPOSITE phase to the lateral wave
 *   - The LOWER tip of a crack produces a signal with the SAME phase as the lateral wave
 *
 * This phase reversal is a fundamental feature of TOFD and is used to:
 *   1. Identify whether a signal is from an upper or lower tip
 *   2. Distinguish tip diffraction from geometric reflections
 *   3. Size defects by pairing upper and lower tip signals
 *
 * Physical basis: The lateral wave and backwall echo both undergo the same
 * type of boundary interaction (compression-compression). An upper tip
 * diffracts the wave with a phase inversion due to the free-surface-like
 * boundary condition at the crack face, while a lower tip maintains phase.
 *
 * @param tipType - Whether this is an upper or lower crack tip
 * @returns Phase multiplier: +1 for same phase as lateral wave, -1 for reversed
 */
export function getDiffractionPhase(tipType: "upper" | "lower"): number {
  // Upper tip: phase reversed relative to lateral wave
  // Lower tip: same phase as lateral wave
  return tipType === "upper" ? -1 : 1
}

// ---------------------------------------------------------------------------
// Pulse generation for TOFD (Gabor wavelet, RF mode)
// ---------------------------------------------------------------------------

/**
 * Generate an RF pulse (Gabor wavelet) for TOFD simulation.
 * TOFD always operates in RF mode (unrectified) to preserve phase information.
 *
 * @param frequency - Centre frequency (MHz)
 * @param bandwidth - Bandwidth setting
 * @param damping - Damping factor (0-1)
 * @param amplitude - Peak amplitude
 * @param centerTime - Centre time of pulse (us)
 * @param phaseMultiplier - +1 or -1 for phase control
 * @returns Function that returns amplitude at time t
 */
function generateTOFDPulse(
  frequency: number,
  bandwidth: "narrow" | "medium" | "wide",
  damping: number,
  amplitude: number,
  centerTime: number,
  phaseMultiplier: number = 1,
): (t: number) => number {
  const f0 = frequency * 1e6 // Hz
  const period = (1 / f0) * 1e6 // us

  const bwMap = { narrow: 0.30, medium: 0.60, wide: 1.00 }
  const fractionalBW = bwMap[bandwidth] ?? 0.60
  const sigma = 1 / (Math.PI * frequency * fractionalBW)
  const dampingTau = period * (1 + (1 - damping) * 4)
  const windowHalfWidth = Math.max(sigma * 4, period * 6)

  return (t: number) => {
    const dt = t - centerTime
    if (Math.abs(dt) > windowHalfWidth) return 0

    const gaussianEnvelope = Math.exp(-0.5 * (dt / sigma) * (dt / sigma))
    const dampingEnvelope = dt > 0 ? Math.exp(-dt / dampingTau) : 1.0
    const carrier = Math.sin(2 * Math.PI * dt / period)

    return amplitude * phaseMultiplier * gaussianEnvelope * dampingEnvelope * carrier
  }
}

// ---------------------------------------------------------------------------
// TOFD scan line generation
// ---------------------------------------------------------------------------

/**
 * Generate a single TOFD A-scan (RF waveform) for a given scan position.
 *
 * The waveform contains contributions from:
 *   1. Lateral wave (first arrival, surface wave)
 *   2. Backwall echo (V-path reflection)
 *   3. Diffracted waves from any defect tips in range
 *   4. Structural noise (grain scattering)
 *   5. Electronic noise
 *
 * @param config - TOFD configuration
 * @param scanPosition - Position along the scan axis (mm)
 * @param defects - Array of defects in the scan zone
 * @param noiseSeed - Seed for reproducible noise
 * @returns TOFDScanLine containing RF data and metadata
 */
export function generateTOFDScanLine(
  config: TOFDConfig,
  scanPosition: number,
  defects: TOFDDefect[],
  noiseSeed: number = 0,
): TOFDScanLine {
  const { pcs, txProbe, material, samplesPerScan, gain, noiseFloor } = config
  const velocity = material.velocity
  const thickness = material.thickness
  const timeStart = config.timeStart
  const timeEnd = config.timeEnd
  const dt = (timeEnd - timeStart) / (samplesPerScan - 1)

  const rfData = new Float32Array(samplesPerScan)
  const timeAxis = new Float32Array(samplesPerScan)
  const rng = seededRandom(noiseSeed + Math.floor(scanPosition * 1000))
  const gainFactor = dbToLinear(gain)

  // Fill time axis
  for (let i = 0; i < samplesPerScan; i++) {
    timeAxis[i] = timeStart + i * dt
  }

  // --- Lateral wave ---
  const lateralWaveTime = calculateLateralWaveTime(pcs, velocity)
  const lateralAmplitude = 0.85 // Strong surface wave, slightly less than full scale
  const lateralPulse = generateTOFDPulse(
    txProbe.frequency,
    txProbe.bandwidth,
    txProbe.damping,
    lateralAmplitude,
    lateralWaveTime,
    +1, // Reference phase
  )

  // --- Backwall echo ---
  const backwallTime = calculateBackwallTime(pcs, thickness, velocity)
  // Backwall amplitude depends on path length and material attenuation
  const bwPathLength = 2 * Math.sqrt((pcs / 2) ** 2 + thickness ** 2)
  const bwAttenuationDb = calculateFrequencyDependentAttenuation(
    bwPathLength / 2, // one-way for the function (it doubles internally)
    material.attenuation,
    txProbe.frequency,
    txProbe.frequency, // reference freq = probe freq
    1.0, // exponent
  )
  const bwAmplitude = 0.7 * dbToLinear(-bwAttenuationDb / 2) // Backwall is generally strong
  const backwallPulse = generateTOFDPulse(
    txProbe.frequency,
    txProbe.bandwidth,
    txProbe.damping,
    bwAmplitude,
    backwallTime,
    +1, // Same phase as lateral wave
  )

  // --- Diffracted signals from defects ---
  const diffractionSignals: TOFDDiffractionSignal[] = []
  const diffractionPulses: ((t: number) => number)[] = []

  for (const defect of defects) {
    // Check if this defect is within the beam footprint at this scan position
    const defectStart = defect.scanPosition - defect.scanLength / 2
    const defectEnd = defect.scanPosition + defect.scanLength / 2

    // Beam width at depth (simplified: broader beam = wider coverage)
    const beamFootprint = pcs * 0.3 + 5 // approximate lateral coverage in mm
    const probeCenter = scanPosition

    // Check overlap between beam footprint and defect extent
    const beamStart = probeCenter - beamFootprint / 2
    const beamEnd = probeCenter + beamFootprint / 2
    const overlap = Math.min(beamEnd, defectEnd) - Math.max(beamStart, defectStart)

    if (overlap <= 0) continue

    // Overlap factor affects amplitude (partial coverage reduces signal)
    const overlapFactor = Math.min(1, overlap / defect.scanLength)

    // Distance from beam center to defect center affects amplitude (off-axis drop)
    const distFromCenter = Math.abs(probeCenter - defect.scanPosition)
    const offAxisFactor = Math.exp(-0.5 * (distFromCenter / (beamFootprint / 3)) ** 2)

    // --- Upper tip diffraction ---
    if (defect.upperTipDepth > 0 && defect.upperTipDepth < thickness) {
      const upperTime = calculateDiffractionTime(pcs, defect.upperTipDepth, velocity)
      const upperAmplitude = calculateDiffractionAmplitude(
        defect.upperTipDepth, pcs, txProbe.frequency, velocity,
        defect.diffractionEfficiency, thickness,
      ) * overlapFactor * offAxisFactor

      const upperPhase = getDiffractionPhase("upper")

      if (upperAmplitude > 0.001) {
        const upperPulse = generateTOFDPulse(
          txProbe.frequency, txProbe.bandwidth, txProbe.damping,
          upperAmplitude, upperTime, upperPhase,
        )
        diffractionPulses.push(upperPulse)

        diffractionSignals.push({
          time: upperTime,
          amplitude: upperAmplitude * upperPhase,
          phase: "reversed", // Upper tip always phase-reversed relative to lateral
          depth: defect.upperTipDepth,
          tipType: "upper",
        })
      }
    }

    // --- Lower tip diffraction ---
    if (defect.lowerTipDepth > 0 && defect.lowerTipDepth <= thickness) {
      const lowerTime = calculateDiffractionTime(pcs, defect.lowerTipDepth, velocity)
      const lowerAmplitude = calculateDiffractionAmplitude(
        defect.lowerTipDepth, pcs, txProbe.frequency, velocity,
        defect.diffractionEfficiency, thickness,
      ) * overlapFactor * offAxisFactor

      const lowerPhase = getDiffractionPhase("lower")

      if (lowerAmplitude > 0.001) {
        const lowerPulse = generateTOFDPulse(
          txProbe.frequency, txProbe.bandwidth, txProbe.damping,
          lowerAmplitude, lowerTime, lowerPhase,
        )
        diffractionPulses.push(lowerPulse)

        diffractionSignals.push({
          time: lowerTime,
          amplitude: lowerAmplitude * lowerPhase,
          phase: "same", // Lower tip same phase as lateral
          depth: defect.lowerTipDepth,
          tipType: "lower",
        })
      }
    }

    // --- Mode-converted and creeping wave signals for porosity/slag ---
    if (defect.type === "porosity" || defect.type === "slag") {
      // Volumetric defects produce scattered signals at multiple depths
      const numScatterers = defect.type === "porosity" ? 4 : 2
      const rngDefect = seededRandom(noiseSeed + Math.floor(defect.scanPosition * 100))

      for (let s = 0; s < numScatterers; s++) {
        const scatterDepth = defect.upperTipDepth +
          rngDefect() * (defect.lowerTipDepth - defect.upperTipDepth)
        const scatterTime = calculateDiffractionTime(pcs, scatterDepth, velocity)
        const scatterAmplitude = calculateDiffractionAmplitude(
          scatterDepth, pcs, txProbe.frequency, velocity,
          defect.diffractionEfficiency * 0.3, thickness,
        ) * overlapFactor * offAxisFactor * (0.2 + rngDefect() * 0.3)

        const scatterPhase = rngDefect() > 0.5 ? 1 : -1

        const scatterPulse = generateTOFDPulse(
          txProbe.frequency, txProbe.bandwidth, txProbe.damping,
          scatterAmplitude, scatterTime, scatterPhase,
        )
        diffractionPulses.push(scatterPulse)
      }
    }
  }

  // --- Compose the RF waveform ---
  for (let i = 0; i < samplesPerScan; i++) {
    const t = timeAxis[i]
    let amplitude = 0

    // Lateral wave
    amplitude += lateralPulse(t)

    // Backwall echo
    amplitude += backwallPulse(t)

    // Diffraction signals
    for (const pulse of diffractionPulses) {
      amplitude += pulse(t)
    }

    // Structural (grain) noise -- frequency-dependent
    const grainNoise = (rng() - 0.5) * 2 * noiseFloor * 0.3
    amplitude += grainNoise

    // Electronic noise
    const electronicNoise = (rng() - 0.5) * 2 * noiseFloor * 0.05
    amplitude += electronicNoise

    // Apply gain
    amplitude *= gainFactor

    // Clip to +/-1
    rfData[i] = Math.max(-1, Math.min(1, amplitude))
  }

  return {
    position: scanPosition,
    rfData,
    timeAxis,
    lateralWaveTime,
    backwallTime,
    diffractionSignals,
  }
}

// ---------------------------------------------------------------------------
// Complete B-scan generation
// ---------------------------------------------------------------------------

/**
 * Generate a complete TOFD B-scan dataset.
 *
 * Simulates scanning along the weld with the probe pair, generating
 * one A-scan (RF waveform) per scan position.
 *
 * @param config - TOFD configuration
 * @param defects - Defects to simulate
 * @param scanStart - Start position along scan axis (mm)
 * @param scanEnd - End position along scan axis (mm)
 * @param scanStep - Step between scan lines (mm)
 * @returns Complete TOFDScanData
 */
export function generateTOFDBScan(
  config: TOFDConfig,
  defects: TOFDDefect[],
  scanStart: number,
  scanEnd: number,
  scanStep: number = 1,
): TOFDScanData {
  const scanLines: TOFDScanLine[] = []
  const numLines = Math.ceil((scanEnd - scanStart) / scanStep) + 1

  for (let i = 0; i < numLines; i++) {
    const position = scanStart + i * scanStep
    const scanLine = generateTOFDScanLine(config, position, defects, i * 7919)
    scanLines.push(scanLine)
  }

  return {
    scanLines,
    scanStep,
    scanLength: scanEnd - scanStart,
    config,
    defects,
  }
}

// ---------------------------------------------------------------------------
// SAFT (Synthetic Aperture Focusing Technique)
// ---------------------------------------------------------------------------

/**
 * Apply Synthetic Aperture Focusing Technique (SAFT) to TOFD B-scan data.
 *
 * SAFT improves lateral resolution by coherently summing signals along
 * hyperbolic migration curves. For each point in the image:
 *   1. Calculate the expected arrival time at each scan position
 *      using the diffraction time formula
 *   2. Sum the RF amplitudes at those times from surrounding scan lines
 *   3. Constructive interference from real reflectors enhances signal
 *   4. Random noise is suppressed by the averaging
 *
 * The aperture size controls how many neighboring scan lines contribute.
 * Larger aperture = better focusing but more computation.
 *
 * @param scanData - Input B-scan data
 * @param aperture - Number of scan lines in the synthetic aperture (odd number)
 * @returns New TOFDScanData with SAFT-processed RF data
 */
export function applySAFT(
  scanData: TOFDScanData,
  aperture: number = 15,
): TOFDScanData {
  const { scanLines, config } = scanData
  const { pcs, material } = config
  const velocity = material.velocity
  const numLines = scanLines.length
  const numSamples = config.samplesPerScan
  const halfAperture = Math.floor(aperture / 2)

  const processedLines: TOFDScanLine[] = []

  for (let lineIdx = 0; lineIdx < numLines; lineIdx++) {
    const currentLine = scanLines[lineIdx]
    const processedRF = new Float32Array(numSamples)

    for (let sampleIdx = 0; sampleIdx < numSamples; sampleIdx++) {
      const t = currentLine.timeAxis[sampleIdx]

      // Calculate depth at this time position
      const depth = calculateDepthFromTOF(t, velocity, pcs)
      if (depth <= 0) {
        processedRF[sampleIdx] = currentLine.rfData[sampleIdx]
        continue
      }

      // Sum contributions from neighboring scan lines along the hyperbolic curve
      let sum = 0
      let count = 0

      for (let offset = -halfAperture; offset <= halfAperture; offset++) {
        const neighborIdx = lineIdx + offset
        if (neighborIdx < 0 || neighborIdx >= numLines) continue

        const neighborLine = scanLines[neighborIdx]
        const lateralOffset = offset * scanData.scanStep // mm

        // Calculate expected time at the neighbor position for the same
        // diffraction point using modified geometry
        // The diffractor is at (currentLine.position, depth), viewed from
        // the neighbor's probe pair position
        const txToPoint = Math.sqrt(
          (pcs / 2) * (pcs / 2) + depth * depth + lateralOffset * lateralOffset
        )
        const rxToPoint = Math.sqrt(
          (pcs / 2) * (pcs / 2) + depth * depth + lateralOffset * lateralOffset
        )
        const expectedTime = ((txToPoint + rxToPoint) / 1000) / velocity * 1e6

        // Find the sample index closest to the expected time
        const sampleTime = neighborLine.timeAxis[0]
        const dtSample = (config.timeEnd - config.timeStart) / (numSamples - 1)
        const expectedIdx = Math.round((expectedTime - sampleTime) / dtSample)

        if (expectedIdx >= 0 && expectedIdx < numSamples) {
          // Weight by distance from center of aperture (Hamming window)
          const weight = 0.54 + 0.46 * Math.cos(Math.PI * offset / halfAperture)
          sum += neighborLine.rfData[expectedIdx] * weight
          count += weight
        }
      }

      processedRF[sampleIdx] = count > 0 ? sum / count : currentLine.rfData[sampleIdx]
    }

    processedLines.push({
      ...currentLine,
      rfData: processedRF,
    })
  }

  return {
    ...scanData,
    scanLines: processedLines,
  }
}

// ---------------------------------------------------------------------------
// Hyperbolic cursor calculation
// ---------------------------------------------------------------------------

/**
 * Generate a hyperbolic cursor for defect sizing.
 *
 * In TOFD, a point diffractor produces a hyperbolic arc in the B-scan
 * because the travel time varies as the probes move past the defect.
 * The shape of this arc depends on depth, velocity, and PCS.
 *
 * The hyperbolic cursor is fitted to the arc to determine the depth
 * of the diffraction point.
 *
 * For a point at depth d directly below scan position x0:
 *   t(x) = (2 / v) * sqrt((PCS/2)^2 + d^2 + (x - x0)^2)
 *
 * (Simplified, assuming the lateral offset affects both TX and RX paths equally.)
 *
 * @param cursor - Hyperbolic cursor parameters
 * @param scanPositions - Array of scan positions (mm) to evaluate
 * @returns Array of {position, time} points defining the hyperbolic curve
 */
export function generateHyperbolicCursor(
  cursor: HyperbolicCursor,
  scanPositions: number[],
): { position: number; time: number }[] {
  const { centerPosition, depth, velocity, pcs } = cursor
  const halfPCS = pcs / 2

  return scanPositions.map((x) => {
    const lateralOffset = x - centerPosition
    // Each leg: sqrt((PCS/2)^2 + depth^2 + lateralOffset^2)
    const legLength = Math.sqrt(
      halfPCS * halfPCS + depth * depth + lateralOffset * lateralOffset,
    )
    const totalPath = 2 * legLength
    const time = (totalPath / 1000) / velocity * 1e6

    return { position: x, time }
  })
}

// ---------------------------------------------------------------------------
// Cursor-based depth measurement
// ---------------------------------------------------------------------------

/**
 * Perform a TOFD depth measurement using cursor positions.
 *
 * The user places cursors on the upper and lower tip signals in the
 * B-scan. This function converts the cursor time positions to depths
 * and calculates the crack geometry.
 *
 * @param upperTipTime - Time of upper tip signal (us)
 * @param lowerTipTime - Time of lower tip signal (us)
 * @param config - TOFD configuration
 * @param scanPosition - Position along the scan axis (mm)
 * @returns TOFDMeasurement with depths and crack sizing
 */
export function measureCrackFromCursors(
  upperTipTime: number,
  lowerTipTime: number,
  config: TOFDConfig,
  scanPosition: number,
): TOFDMeasurement {
  const { pcs, material } = config
  const velocity = material.velocity
  const thickness = material.thickness

  const upperTipDepth = calculateDepthFromTOF(upperTipTime, velocity, pcs)
  const lowerTipDepth = calculateDepthFromTOF(lowerTipTime, velocity, pcs)

  // Crack height is the difference between lower and upper tip depths
  const crackHeight = Math.abs(lowerTipDepth - upperTipDepth)

  // Ligament is the remaining wall thickness below the lower tip
  const ligament = thickness - Math.max(upperTipDepth, lowerTipDepth)

  // Confidence based on signal separation and geometry validity
  let confidence = 1.0
  if (crackHeight < 0.5) confidence *= 0.5 // Very small crack, uncertain sizing
  if (upperTipDepth <= 0) confidence *= 0.3 // Upper tip at or above surface
  if (lowerTipDepth >= thickness) confidence *= 0.5 // Lower tip at or beyond backwall
  if (ligament < 0) confidence *= 0.2 // Lower tip beyond backwall

  return {
    upperTipDepth: Math.max(0, upperTipDepth),
    lowerTipDepth: Math.min(thickness, Math.max(0, lowerTipDepth)),
    crackHeight: Math.max(0, crackHeight),
    ligament: Math.max(0, ligament),
    scanPosition,
    upperTipTime,
    lowerTipTime,
    confidence: Math.max(0, Math.min(1, confidence)),
  }
}

// ---------------------------------------------------------------------------
// Phase analysis
// ---------------------------------------------------------------------------

/**
 * Detect the phase of a signal at a given time position in an RF waveform.
 *
 * Examines the RF waveform around the target time to determine whether
 * the first half-cycle is positive or negative, which indicates the phase
 * relative to the lateral wave.
 *
 * @param rfData - RF waveform data
 * @param timeAxis - Corresponding time values
 * @param targetTime - Time to analyze (us)
 * @param frequency - Probe frequency (MHz) for cycle estimation
 * @returns "positive" if first half-cycle is positive, "negative" if negative
 */
export function detectSignalPhase(
  rfData: Float32Array,
  timeAxis: Float32Array,
  targetTime: number,
  frequency: number,
): "positive" | "negative" {
  const halfPeriod = (1 / (frequency * 1e6)) * 1e6 / 2 // half period in us

  // Find the sample index closest to targetTime
  let closestIdx = 0
  let closestDist = Infinity
  for (let i = 0; i < timeAxis.length; i++) {
    const dist = Math.abs(timeAxis[i] - targetTime)
    if (dist < closestDist) {
      closestDist = dist
      closestIdx = i
    }
  }

  // Examine the first half-cycle around the target
  const searchRange = Math.ceil(halfPeriod / ((timeAxis[1] - timeAxis[0]) || 0.01))
  let maxPositive = 0
  let maxNegative = 0

  for (let i = Math.max(0, closestIdx - searchRange); i <= Math.min(rfData.length - 1, closestIdx + searchRange); i++) {
    if (rfData[i] > maxPositive) maxPositive = rfData[i]
    if (rfData[i] < maxNegative) maxNegative = rfData[i]
  }

  // The phase is determined by which half-cycle (positive or negative) comes first
  // We look at the peak closest to the target time
  let firstPeakPositive = true
  for (let i = Math.max(0, closestIdx - searchRange); i <= Math.min(rfData.length - 1, closestIdx + searchRange); i++) {
    if (Math.abs(rfData[i]) > 0.3 * Math.max(maxPositive, -maxNegative)) {
      firstPeakPositive = rfData[i] > 0
      break
    }
  }

  return firstPeakPositive ? "positive" : "negative"
}

/**
 * Compare the phase of a signal to the lateral wave phase.
 *
 * @param signalPhase - Phase of the signal under test
 * @param lateralPhase - Phase of the lateral wave reference
 * @returns true if phases are reversed (opposite polarity)
 */
export function isPhaseReversed(
  signalPhase: "positive" | "negative",
  lateralPhase: "positive" | "negative",
): boolean {
  return signalPhase !== lateralPhase
}

// ---------------------------------------------------------------------------
// D-scan extraction
// ---------------------------------------------------------------------------

/**
 * Extract a D-scan (depth slice) from TOFD B-scan data.
 *
 * A D-scan shows amplitude variation along the scan axis at a constant
 * depth (or time). This is useful for mapping the lateral extent of defects.
 *
 * @param scanData - TOFD B-scan dataset
 * @param targetDepth - Depth for the slice (mm)
 * @returns Array of {position, amplitude} pairs
 */
export function extractDScan(
  scanData: TOFDScanData,
  targetDepth: number,
): { position: number; amplitude: number }[] {
  const { config, scanLines } = scanData
  const velocity = config.material.velocity
  const pcs = config.pcs

  // Convert depth to time
  const targetTime = calculateTimeFromDepth(targetDepth, velocity, pcs)

  return scanLines.map((line) => {
    // Find closest sample to target time
    let closestIdx = 0
    let closestDist = Infinity
    for (let i = 0; i < line.timeAxis.length; i++) {
      const dist = Math.abs(line.timeAxis[i] - targetTime)
      if (dist < closestDist) {
        closestDist = dist
        closestIdx = i
      }
    }

    return {
      position: line.position,
      amplitude: line.rfData[closestIdx],
    }
  })
}

// ---------------------------------------------------------------------------
// Default configuration factory
// ---------------------------------------------------------------------------

/**
 * Create a default TOFD configuration for a given material thickness.
 *
 * Applies standard TOFD setup rules:
 *   - Beam angle typically 60 degrees for wall thickness < 50mm, 45 degrees above
 *   - Frequency selected for adequate beam coverage
 *   - PCS calculated from beam crossing at 2/3 depth
 *   - Time window set to include lateral wave through 1st backwall
 *
 * @param thickness - Material thickness in mm
 * @param materialKey - Key into MATERIAL_DATABASE (default "steel")
 * @returns TOFDConfig with sensible defaults
 */
export function createDefaultTOFDConfig(
  thickness: number,
  materialKey: string = "steel",
): TOFDConfig {
  const matDB = MATERIAL_DATABASE[materialKey]
  const velocity = matDB?.longitudinalVelocity ?? 5900

  // Select angle and frequency based on thickness
  let beamAngle = 60
  let frequency = 5
  for (const rec of RECOMMENDED_TOFD_ANGLES) {
    if (thickness >= rec.thicknessRange[0] && thickness <= rec.thicknessRange[1]) {
      beamAngle = rec.angle
      frequency = rec.frequency
      break
    }
  }

  const pcs = calculateRecommendedPCS(thickness, beamAngle)

  // Time window: start slightly before lateral wave, end slightly after backwall
  const lateralTime = calculateLateralWaveTime(pcs, velocity)
  const backwallTime = calculateBackwallTime(pcs, thickness, velocity)
  const timeMargin = 2 // us margin
  const timeStart = Math.max(0, lateralTime - timeMargin)
  const timeEnd = backwallTime + timeMargin

  const material: MaterialConfig = {
    velocity,
    thickness,
    attenuation: matDB?.attenuationCoeff ?? 0.02,
  }

  const probeSetup: TOFDProbeSetup = {
    frequency,
    elementSize: frequency >= 10 ? 6 : frequency >= 5 ? 6 : 10,
    beamAngle,
    wedgeAngle: beamAngle,
    wedgeVelocity: PERSPEX_VELOCITY,
    damping: 0.7,
    bandwidth: "wide",
  }

  return {
    pcs: Math.round(pcs * 10) / 10,
    txProbe: { ...probeSetup },
    rxProbe: { ...probeSetup },
    material,
    materialKey,
    weldCapWidth: 20,
    timeStart,
    timeEnd,
    samplesPerScan: 512,
    gain: 40,
    saftEnabled: false,
    saftAperture: 15,
    noiseFloor: 0.03,
  }
}

// ---------------------------------------------------------------------------
// Sample defect sets for demonstration
// ---------------------------------------------------------------------------

/**
 * Create a set of sample defects for TOFD demonstration.
 *
 * @param thickness - Material thickness (mm)
 * @param scanLength - Total scan length (mm)
 * @returns Array of sample defects
 */
export function createSampleDefects(
  thickness: number,
  scanLength: number,
): TOFDDefect[] {
  return [
    {
      id: "crack-1",
      scanPosition: scanLength * 0.3,
      scanLength: 15,
      upperTipDepth: thickness * 0.25,
      lowerTipDepth: thickness * 0.6,
      tiltAngle: 5,
      skewAngle: 0,
      diffractionEfficiency: 0.85,
      type: "crack",
    },
    {
      id: "lof-1",
      scanPosition: scanLength * 0.55,
      scanLength: 20,
      upperTipDepth: thickness * 0.35,
      lowerTipDepth: thickness * 0.5,
      tiltAngle: 15,
      skewAngle: 0,
      diffractionEfficiency: 0.7,
      type: "lack-of-fusion",
    },
    {
      id: "porosity-1",
      scanPosition: scanLength * 0.75,
      scanLength: 25,
      upperTipDepth: thickness * 0.3,
      lowerTipDepth: thickness * 0.55,
      tiltAngle: 0,
      skewAngle: 0,
      diffractionEfficiency: 0.4,
      type: "porosity",
    },
    {
      id: "ip-1",
      scanPosition: scanLength * 0.15,
      scanLength: 10,
      upperTipDepth: thickness * 0.85,
      lowerTipDepth: thickness,
      tiltAngle: 0,
      skewAngle: 0,
      diffractionEfficiency: 0.9,
      type: "incomplete-penetration",
    },
  ]
}
