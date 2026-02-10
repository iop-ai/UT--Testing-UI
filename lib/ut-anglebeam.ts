// Angle Beam Calculation Module for Flaw Detector UT Simulator
// Comprehensive angle beam physics, trigonometric readouts, and code calculations
//
// Features modeled:
//   - Snell's Law: refracted angle, critical angles, reverse wedge angle
//   - Skip distance: half-skip, full-skip, multi-leg skip tables
//   - Depth and distance from gate readings (Flaw Detector trigonometric readouts)
//   - Leg identification with reduced depth and surface offset
//   - Curved surface correction (CSC) for convex/concave geometries
//   - AWS D1.1: indication rating, accept/reject per Table 6.2, attenuation factor
//   - API 5UE: acceptance criteria and lamination detection
//   - Beam path visualization: path points and beam cone envelope
//   - Flaw Detector display readouts: SA, DA, S^, V(A), %, dB
//
// All calculations use the same conventions as ut-signal.ts:
//   Distances in mm, times in us, velocities in m/s, frequencies in MHz,
//   angles in degrees.

import {
  type GateMeasurement,
  MATERIAL_DATABASE,
  linearToDb,
  dbToLinear,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEG_TO_RAD = Math.PI / 180
const RAD_TO_DEG = 180 / Math.PI

// ---------------------------------------------------------------------------
// Type Definitions
// ---------------------------------------------------------------------------

/** Result from Snell's Law refracted angle calculation */
export interface RefractedAngleResult {
  /** Refracted angle in degrees */
  refractedAngle: number
  /** Whether the angle exceeds the critical angle (total internal reflection) */
  isTotalReflection: boolean
  /** The sine of the refracted angle (useful for diagnostics) */
  sinRefracted: number
}

/** Critical angle calculation results */
export interface CriticalAngles {
  /** First critical angle: longitudinal wave in medium 2 becomes 90 degrees */
  firstCriticalAngle: number
  /** Second critical angle: shear wave in medium 2 becomes 90 degrees */
  secondCriticalAngle: number
  /** Whether a first critical angle exists (requires v2Long > v1) */
  firstCriticalExists: boolean
  /** Whether a second critical angle exists (requires v2Shear > v1) */
  secondCriticalExists: boolean
  /** Incident angle range for shear-only mode (between 1st and 2nd critical) */
  shearOnlyRange: { min: number; max: number } | null
}

/** Wedge angle result from reverse Snell's law */
export interface WedgeAngleResult {
  /** Required wedge (incident) angle in degrees */
  wedgeAngle: number
  /** Whether the desired refracted angle is achievable */
  isAchievable: boolean
  /** The sine of the required incident angle */
  sinIncident: number
}

/** Skip distance table entry for a single leg */
export interface SkipTableEntry {
  /** Leg number (1-based) */
  leg: number
  /** Surface distance from probe index point to this skip point (mm) */
  surfaceDistance: number
  /** Total sound path from probe to this skip point (mm) */
  soundPath: number
  /** Depth at the end of this leg (mm) */
  depth: number
  /** Which surface: "scanning" (top) or "opposite" (bottom) */
  surface: "scanning" | "opposite"
}

/** Leg information for a given sound path */
export interface LegInfo {
  /** Which leg the beam is on (1-based) */
  leg: number
  /** True depth from scanning surface (mm) */
  trueDepth: number
  /** Reduced (volume-corrected) depth for 2nd leg and beyond (mm) */
  reducedDepth: number
  /** Surface distance from probe entry point (mm) */
  surfaceOffset: number
  /** Whether the beam is traveling downward (odd leg) or upward (even leg) */
  direction: "downward" | "upward"
  /** Sound path consumed within the current leg (mm) */
  pathInCurrentLeg: number
  /** Total sound path (mm) */
  totalSoundPath: number
}

/** Curved surface correction result */
export interface CurvedSurfaceCorrectionResult {
  /** Corrected true depth from outer surface (mm) */
  correctedDepth: number
  /** Corrected surface distance (arc length on surface) (mm) */
  correctedSurfaceDistance: number
  /** Effective refracted angle at the depth of interest (degrees) */
  effectiveAngle: number
  /** Uncorrected (flat-plate) depth for comparison (mm) */
  uncorrectedDepth: number
  /** Uncorrected (flat-plate) surface distance for comparison (mm) */
  uncorrectedSurfaceDistance: number
  /** Depth error if CSC is not applied (mm) */
  depthError: number
  /** Surface distance error if CSC is not applied (mm) */
  surfaceDistanceError: number
}

/** AWS D1.1 indication rating result */
export interface AWSIndicationRating {
  /** Indication level (a) in dB -- amplitude of the indication */
  indicationLevel: number
  /** Reference level (b) in dB -- amplitude of the reference reflector */
  referenceLevel: number
  /** Attenuation factor (c) in dB -- 2dB per inch of sound path beyond 1 inch */
  attenuationFactor: number
  /** D value = a - b - c (dB) */
  dValue: number
  /** Sound path used for calculation (mm) */
  soundPath: number
}

/** AWS D1.1 accept/reject result */
export interface AWSAcceptRejectResult {
  /** Overall disposition */
  disposition: "accept" | "reject"
  /** Indication class per AWS D1.1 Table 6.2 */
  indicationClass: "A" | "B" | "C" | "D"
  /** D-value threshold for this class and thickness */
  dValueThreshold: number
  /** The D value that was evaluated */
  dValue: number
  /** Weld thickness used (mm) */
  weldThickness: number
  /** Joint type used */
  jointType: string
  /** Explanation of the ruling */
  reasoning: string
}

/** API 5UE acceptance result */
export interface API5UEAcceptanceResult {
  /** Overall disposition */
  disposition: "accept" | "reject" | "evaluate"
  /** Whether a lamination was detected */
  laminationDetected: boolean
  /** Amplitude relative to DAC level (dB) */
  amplitudeRelativeToDAC: number
  /** Wall thickness (mm) */
  wallThickness: number
  /** Governing acceptance criterion */
  criterion: string
  /** Explanation */
  reasoning: string
}

/** A 2D point for beam path visualization */
export interface BeamPathPoint {
  /** Horizontal distance from probe index (mm) */
  x: number
  /** Depth from scanning surface (mm), positive downward */
  y: number
}

/** Beam cone / envelope polygon */
export interface BeamConeResult {
  /** Center beam path points */
  centerPath: BeamPathPoint[]
  /** Left edge of beam envelope */
  leftEdge: BeamPathPoint[]
  /** Right edge of beam envelope */
  rightEdge: BeamPathPoint[]
  /** Beam spread half-angle used (degrees) */
  beamSpreadHalfAngle: number
}

/** Flaw Detector trigonometric display readout values */
export interface EpochReadings {
  /** SA: Sound path / beam path length (mm or inches) */
  SA: number
  /** DA: Depth, angle-corrected (mm or inches) */
  DA: number
  /** S^: Surface distance from probe index (mm or inches) */
  surfaceDistance: number
  /** V(A): Volume-corrected depth (for 2nd leg, equals thickness - reduced depth) */
  VA: number
  /** Amplitude as percentage of full screen height */
  percentFSH: number
  /** Amplitude in dB relative to full screen height (100% = 0 dB) */
  dBFSH: number
  /** Which leg the indication is on */
  leg: number
  /** Units used */
  units: "mm" | "inches"
}

/** Standard wedge material velocities for common probe configurations */
export const WEDGE_MATERIALS: Record<string, { name: string; longitudinalVelocity: number; shearVelocity: number }> = {
  perspex: { name: "Perspex / Acrylic", longitudinalVelocity: 2730, shearVelocity: 1430 },
  rexolite: { name: "Rexolite 1422", longitudinalVelocity: 2330, shearVelocity: 1160 },
  ultem: { name: "Ultem (PEI)", longitudinalVelocity: 2440, shearVelocity: 1100 },
  peek: { name: "PEEK", longitudinalVelocity: 2530, shearVelocity: 1130 },
  "abs-plastic": { name: "ABS Plastic", longitudinalVelocity: 2230, shearVelocity: 1100 },
  water: { name: "Water (Immersion)", longitudinalVelocity: 1480, shearVelocity: 0 },
}

// ---------------------------------------------------------------------------
// 1. Snell's Law Calculations
// ---------------------------------------------------------------------------

/**
 * Calculate the refracted angle using Snell's Law.
 *
 *   sin(theta_refracted) / sin(theta_incident) = v2 / v1
 *
 * @param incidentAngle - Angle of incidence in degrees (measured from normal)
 * @param v1 - Velocity in medium 1 (incident medium, e.g. wedge) in m/s
 * @param v2 - Velocity in medium 2 (refracted medium, e.g. test piece) in m/s
 * @returns RefractedAngleResult with the refracted angle or total reflection indication
 */
export function calculateRefractedAngle(
  incidentAngle: number,
  v1: number,
  v2: number,
): RefractedAngleResult {
  const sinIncident = Math.sin(incidentAngle * DEG_TO_RAD)
  const sinRefracted = (v2 / v1) * sinIncident

  if (Math.abs(sinRefracted) >= 1.0) {
    return {
      refractedAngle: 90,
      isTotalReflection: true,
      sinRefracted: Math.min(1, sinRefracted),
    }
  }

  return {
    refractedAngle: Math.asin(sinRefracted) * RAD_TO_DEG,
    isTotalReflection: false,
    sinRefracted,
  }
}

/**
 * Calculate the first and second critical angles for a given material pair.
 *
 * First critical angle:  sin(theta_c1) = v1 / v2_longitudinal
 *   -> longitudinal wave in medium 2 is refracted to 90 degrees
 *
 * Second critical angle: sin(theta_c2) = v1 / v2_shear
 *   -> shear wave in medium 2 is refracted to 90 degrees
 *
 * Between the first and second critical angles, only shear waves propagate in
 * the test material -- this is the angle beam inspection range.
 *
 * @param v1Long - Longitudinal velocity in medium 1 (wedge), m/s
 * @param v1Shear - Shear velocity in medium 1 (not used directly in standard Snell's, included for completeness)
 * @param v2Long - Longitudinal velocity in medium 2 (test piece), m/s
 * @param v2Shear - Shear velocity in medium 2 (test piece), m/s
 * @returns CriticalAngles with first and second critical angles
 */
export function calculateCriticalAngles(
  v1Long: number,
  _v1Shear: number,
  v2Long: number,
  v2Shear: number,
): CriticalAngles {
  // First critical angle: longitudinal in medium 1 -> longitudinal in medium 2 at 90 deg
  // sin(theta_c1) = v1Long / v2Long
  const sinFirst = v1Long / v2Long
  const firstCriticalExists = sinFirst < 1.0
  const firstCriticalAngle = firstCriticalExists
    ? Math.asin(sinFirst) * RAD_TO_DEG
    : 90

  // Second critical angle: longitudinal in medium 1 -> shear in medium 2 at 90 deg
  // sin(theta_c2) = v1Long / v2Shear
  const sinSecond = v1Long / v2Shear
  const secondCriticalExists = sinSecond < 1.0
  const secondCriticalAngle = secondCriticalExists
    ? Math.asin(sinSecond) * RAD_TO_DEG
    : 90

  // Shear-only range exists when both critical angles exist
  const shearOnlyRange = (firstCriticalExists && secondCriticalExists)
    ? { min: firstCriticalAngle, max: secondCriticalAngle }
    : null

  return {
    firstCriticalAngle,
    secondCriticalAngle,
    firstCriticalExists,
    secondCriticalExists,
    shearOnlyRange,
  }
}

/**
 * Reverse Snell's Law: calculate the wedge (incident) angle needed to produce
 * a desired refracted angle in the test material.
 *
 *   sin(theta_incident) = (v_wedge / v_material) * sin(theta_refracted)
 *
 * @param desiredRefractedAngle - Target refracted angle in degrees
 * @param wedgeVelocity - Longitudinal velocity in wedge material (m/s)
 * @param materialVelocity - Velocity in test material for the desired wave mode (m/s)
 * @returns WedgeAngleResult
 */
export function calculateWedgeAngle(
  desiredRefractedAngle: number,
  wedgeVelocity: number,
  materialVelocity: number,
): WedgeAngleResult {
  const sinRefracted = Math.sin(desiredRefractedAngle * DEG_TO_RAD)
  const sinIncident = (wedgeVelocity / materialVelocity) * sinRefracted

  if (Math.abs(sinIncident) >= 1.0) {
    return {
      wedgeAngle: 90,
      isAchievable: false,
      sinIncident: Math.min(1, sinIncident),
    }
  }

  return {
    wedgeAngle: Math.asin(sinIncident) * RAD_TO_DEG,
    isAchievable: true,
    sinIncident,
  }
}

// ---------------------------------------------------------------------------
// 2. Skip Distance Calculations
// ---------------------------------------------------------------------------

/**
 * Calculate the half-skip distance (surface distance for the first leg).
 *
 * The half-skip is the horizontal distance on the scanning surface from the
 * probe's beam entry point to where the beam first hits the opposite surface.
 *
 *   halfSkip = thickness * tan(refractedAngle)
 *
 * @param thickness - Material thickness in mm
 * @param angle - Refracted angle in the test material in degrees
 * @returns Half-skip distance in mm
 */
export function calculateHalfSkip(thickness: number, angle: number): number {
  return thickness * Math.tan(angle * DEG_TO_RAD)
}

/**
 * Calculate the full-skip distance (surface distance for a complete V-path).
 *
 * The full skip is the horizontal distance for the beam to travel from the
 * entry point, reflect off the opposite surface, and return to the scanning
 * surface -- forming a complete "V" path.
 *
 *   fullSkip = 2 * thickness * tan(refractedAngle)
 *
 * @param thickness - Material thickness in mm
 * @param angle - Refracted angle in the test material in degrees
 * @returns Full-skip distance in mm
 */
export function calculateFullSkip(thickness: number, angle: number): number {
  return 2 * thickness * Math.tan(angle * DEG_TO_RAD)
}

/**
 * Generate a table of skip distances for legs 1 through N.
 *
 * Each entry gives the cumulative surface distance, sound path, depth, and
 * which surface the beam touches at the end of that leg. The Flaw Detector
 * displays this information for beam path planning.
 *
 * @param thickness - Material thickness in mm
 * @param angle - Refracted angle in the test material in degrees
 * @param numSkips - Number of legs to calculate (default 4)
 * @returns Array of SkipTableEntry
 */
export function calculateSkipTable(
  thickness: number,
  angle: number,
  numSkips: number = 4,
): SkipTableEntry[] {
  const tanAngle = Math.tan(angle * DEG_TO_RAD)
  const cosAngle = Math.cos(angle * DEG_TO_RAD)

  // Sound path for one leg (surface to surface)
  const legPath = thickness / cosAngle
  // Surface distance for one leg
  const legSurface = thickness * tanAngle

  const table: SkipTableEntry[] = []

  for (let i = 1; i <= numSkips; i++) {
    const cumulativeSurfaceDistance = i * legSurface
    const cumulativeSoundPath = i * legPath

    // Odd legs end at the opposite surface; even legs end at the scanning surface
    const surface: "scanning" | "opposite" = (i % 2 === 1) ? "opposite" : "scanning"

    // Depth at end of leg:
    //   Odd leg (downward): depth = thickness
    //   Even leg (upward): depth = 0 (back at scanning surface)
    const depth = (i % 2 === 1) ? thickness : 0

    table.push({
      leg: i,
      surfaceDistance: cumulativeSurfaceDistance,
      soundPath: cumulativeSoundPath,
      depth,
      surface,
    })
  }

  return table
}

// ---------------------------------------------------------------------------
// 3. Depth and Distance from Gate Reading
// ---------------------------------------------------------------------------

/**
 * Calculate the true depth from scanning surface for a given sound path.
 *
 * On the Flaw Detector, this is the DA (Depth Angle-corrected) readout:
 *   trueDepth = soundPath * cos(refractedAngle)
 *
 * This gives the perpendicular depth from the scanning surface.
 *
 * @param soundPath - Sound path (beam path length) in mm
 * @param angle - Refracted angle in degrees
 * @returns True depth in mm
 */
export function calculateDepth(soundPath: number, angle: number): number {
  return soundPath * Math.cos(angle * DEG_TO_RAD)
}

/**
 * Calculate the horizontal surface distance for a given sound path.
 *
 * On the Flaw Detector, this is the S^ (Surface Distance) readout:
 *   surfaceDistance = soundPath * sin(refractedAngle)
 *
 * @param soundPath - Sound path (beam path length) in mm
 * @param angle - Refracted angle in degrees
 * @returns Surface distance in mm
 */
export function calculateSurfaceDistance(soundPath: number, angle: number): number {
  return soundPath * Math.sin(angle * DEG_TO_RAD)
}

/**
 * Determine which leg a beam is on and calculate the reduced depth,
 * surface offset, and direction of travel for a given sound path.
 *
 * This is the core function behind the Flaw Detector's leg identification and
 * volume-corrected depth (V(A)) readout.
 *
 * The beam bounces between the scanning and opposite surfaces. Each leg
 * covers a sound path of thickness / cos(angle). The leg number and the
 * position within that leg determine the actual depth.
 *
 * @param soundPath - Total sound path (beam path length) in mm
 * @param angle - Refracted angle in degrees
 * @param thickness - Material thickness in mm
 * @returns LegInfo with leg number, depths, and distances
 */
export function calculateLegInfo(
  soundPath: number,
  angle: number,
  thickness: number,
): LegInfo {
  const cosAngle = Math.cos(angle * DEG_TO_RAD)
  const sinAngle = Math.sin(angle * DEG_TO_RAD)
  const tanAngle = Math.tan(angle * DEG_TO_RAD)

  // Sound path for a single leg
  const singleLegPath = thickness / cosAngle

  // Determine which leg we are on (1-based)
  // Leg 1: 0 to singleLegPath, Leg 2: singleLegPath to 2*singleLegPath, etc.
  const leg = Math.max(1, Math.ceil(soundPath / singleLegPath))

  // Sound path consumed within the current leg
  const pathInCurrentLeg = soundPath - (leg - 1) * singleLegPath

  // Fractional position within the current leg (0 = start, 1 = end)
  const fraction = Math.min(1, pathInCurrentLeg / singleLegPath)

  // Direction of travel: odd legs go downward, even legs go upward
  const direction: "downward" | "upward" = (leg % 2 === 1) ? "downward" : "upward"

  // Depth within the current leg
  let depthInLeg: number
  if (direction === "downward") {
    // Traveling from scanning surface (0) toward opposite surface (thickness)
    depthInLeg = fraction * thickness
  } else {
    // Traveling from opposite surface (thickness) toward scanning surface (0)
    depthInLeg = (1 - fraction) * thickness
  }

  // True depth from the scanning surface
  const trueDepth = depthInLeg

  // Reduced depth: for the Flaw Detector V(A) readout, the "volume-corrected" depth
  // is the actual depth from the scanning surface regardless of which leg.
  // This is the same as trueDepth for odd legs. For even legs, the beam is
  // traveling upward, so the reduced depth is measured from the scanning surface.
  const reducedDepth = trueDepth

  // Surface offset (cumulative horizontal distance from entry point)
  const completedLegs = leg - 1
  const surfaceOffset = completedLegs * (thickness * tanAngle) + fraction * (thickness * tanAngle)

  return {
    leg,
    trueDepth,
    reducedDepth,
    surfaceOffset,
    direction,
    pathInCurrentLeg,
    totalSoundPath: soundPath,
  }
}

// ---------------------------------------------------------------------------
// 4. Curved Surface Correction (CSC)
// ---------------------------------------------------------------------------

/**
 * Apply curved surface correction to angle beam measurements.
 *
 * The Flaw Detector CSC feature corrects for the geometric error introduced when
 * performing angle beam inspection on curved surfaces (pipes, vessels).
 *
 * On a convex surface (OD inspection), the beam spreads outward, and the
 * actual depth is less than the flat-plate calculation would indicate.
 *
 * On a concave surface (ID inspection), the beam converges, and the actual
 * depth is greater than the flat-plate calculation.
 *
 * The correction uses the geometry of the chord-radius relationship:
 *   - For convex (OD): the beam refracts at a curved interface, altering
 *     the effective angle as a function of depth.
 *   - For concave (ID): the reverse effect applies.
 *
 * @param soundPath - Measured sound path in mm
 * @param angle - Refracted angle in degrees (for flat surface)
 * @param outerDiameter - Outer diameter of the cylindrical part in mm
 * @param wallThickness - Wall thickness in mm
 * @param direction - "convex" for OD inspection, "concave" for ID inspection
 * @returns CurvedSurfaceCorrectionResult with corrected and uncorrected values
 */
export function curvedSurfaceCorrection(
  soundPath: number,
  angle: number,
  outerDiameter: number,
  wallThickness: number,
  direction: "convex" | "concave",
): CurvedSurfaceCorrectionResult {
  const angleRad = angle * DEG_TO_RAD

  // Uncorrected (flat-plate) values
  const uncorrectedDepth = soundPath * Math.cos(angleRad)
  const uncorrectedSurfaceDistance = soundPath * Math.sin(angleRad)

  // Radii
  const outerRadius = outerDiameter / 2
  const innerRadius = outerRadius - wallThickness

  if (outerRadius <= 0 || wallThickness <= 0 || wallThickness >= outerRadius) {
    // Invalid geometry -- return uncorrected values
    return {
      correctedDepth: uncorrectedDepth,
      correctedSurfaceDistance: uncorrectedSurfaceDistance,
      effectiveAngle: angle,
      uncorrectedDepth,
      uncorrectedSurfaceDistance,
      depthError: 0,
      surfaceDistanceError: 0,
    }
  }

  let correctedDepth: number
  let correctedSurfaceDistance: number
  let effectiveAngle: number

  if (direction === "convex") {
    // OD (convex) inspection: beam enters at the outer surface
    // The beam entry point is on the outer surface. As the beam travels into
    // the wall, the curvature causes the radial depth to differ from the
    // flat-plate depth.
    //
    // Using the polar coordinate approach:
    //   The beam travels from the entry point at angle 'angle' to the surface normal.
    //   The normal at the entry point is radial.
    //
    // In the triangle formed by:
    //   O (center), P (entry point on OD), Q (reflection point in material)
    //   OP = outerRadius, angle OPQ = angle (refracted angle from radial normal)
    //   PQ = soundPath
    //
    // By the cosine rule:
    //   OQ^2 = OP^2 + PQ^2 - 2*OP*PQ*cos(angle_OPQ)
    // But angle_OPQ = pi - angle (beam goes inward at 'angle' from the inward normal)
    //   cos(pi - angle) = -cos(angle)
    //   OQ^2 = R^2 + S^2 + 2*R*S*cos(angle)
    // where R = outerRadius, S = soundPath
    //
    // Then radial depth = R - OQ (for beam going inward)
    // Actually, for a beam going into the wall:
    //   The angle between OP and PQ measured from the radial (inward) direction = angle
    //   Using cosine rule with the angle between OP direction and beam:
    //   OQ^2 = R^2 + S^2 - 2*R*S*cos(pi/2 + (pi/2 - angle))
    //        = R^2 + S^2 - 2*R*S*cos(pi - angle)
    //        = R^2 + S^2 + 2*R*S*cos(angle)
    //
    // Wait, let's be precise. The refracted angle is measured from the surface
    // normal (which is radial on a cylinder). The beam travels inward (toward
    // center) at angle 'angle' from the inward radial direction.
    //
    // Using the law of cosines in triangle OPQ where:
    //   OP = R (from center to entry point)
    //   PQ = S (sound path)
    //   angle at P = (pi - angle) ... the angle between OP and PQ
    //
    // Actually the angle at P between the outward radial (OP direction) and
    // the beam (PQ) is (pi - angle) because the beam goes inward at 'angle'
    // from the inward normal.
    //
    // OQ^2 = R^2 + S^2 - 2*R*S*cos(pi - angle)
    //       = R^2 + S^2 + 2*R*S*cos(angle)
    //
    // Hmm, that gives OQ > R, meaning Q is outside the cylinder, which is wrong.
    //
    // Correcting: the beam goes INWARD. The angle at P between the outward
    // radial OP and the beam PQ going inward is:
    //   The inward radial direction is opposite to OP.
    //   The beam makes angle 'angle' with the inward normal.
    //   So the angle between OP (outward) and PQ (inward-ish) = pi - angle.
    //   cos(pi - angle) = -cos(angle)
    //
    // OQ^2 = R^2 + S^2 - 2*R*S*cos(pi - angle)
    //       = R^2 + S^2 + 2*R*S*cos(angle)
    //
    // This still gives OQ > R. That cannot be right for a beam going inward.
    //
    // Let me reconsider. The angle at vertex P between side PO and side PQ:
    //   PO goes from P to O (toward center) -- this IS the inward radial.
    //   PQ is the beam, which makes angle 'angle' with PO (the inward normal).
    //   So the angle at P between PO and PQ = angle.
    //
    // Cosine rule: OQ^2 = PO^2 + PQ^2 - 2*PO*PQ*cos(angle_at_P)
    //   PO = R, PQ = S, angle_at_P = angle
    //   OQ^2 = R^2 + S^2 - 2*R*S*cos(angle)

    const R = outerRadius
    const S = soundPath
    const cosA = Math.cos(angleRad)
    const sinA = Math.sin(angleRad)

    // Distance from center to the beam endpoint
    const OQ_squared = R * R + S * S - 2 * R * S * cosA
    const OQ = Math.sqrt(Math.max(0, OQ_squared))

    // Corrected radial depth = R - OQ (positive means inside the cylinder)
    correctedDepth = R - OQ

    // Clamp to wall thickness
    correctedDepth = Math.max(0, Math.min(wallThickness, correctedDepth))

    // The angle that PQ subtends at the center O:
    // Using sine rule: sin(angle_at_O) / S = sin(angle_at_P) / OQ
    // angle_at_O = asin(S * sin(angle) / OQ)
    const sinAngleAtO = OQ > 0 ? (S * sinA) / OQ : 0
    const angleAtO = Math.abs(sinAngleAtO) <= 1 ? Math.asin(sinAngleAtO) : Math.PI / 2

    // Surface distance = arc length = R * angleAtO
    correctedSurfaceDistance = R * angleAtO

    // Effective angle at the depth: the beam direction relative to the local
    // radial at point Q. Using sine rule in the triangle:
    // sin(angle_at_Q) / R = sin(angle_at_P) / OQ
    const sinAngleAtQ = OQ > 0 ? (R * sinA) / OQ : sinA
    effectiveAngle = Math.abs(sinAngleAtQ) <= 1
      ? Math.asin(sinAngleAtQ) * RAD_TO_DEG
      : 90

  } else {
    // ID (concave) inspection: beam enters at the inner surface
    // The entry point is on the inner surface (radius = innerRadius).
    // The beam travels outward into the wall.
    //
    // Triangle OPQ:
    //   PO = innerRadius (from entry point to center)
    //   PQ = soundPath (beam path)
    //   angle at P between PO (inward, toward center) and PQ (outward into wall):
    //     The inward normal at the concave surface points toward the center.
    //     The beam makes angle 'angle' with this inward normal but goes AWAY from center.
    //     So the angle at P between PO and PQ = pi - angle.
    //
    // OQ^2 = PO^2 + PQ^2 - 2*PO*PQ*cos(pi - angle)
    //       = r^2 + S^2 + 2*r*S*cos(angle)

    const r = innerRadius
    const S = soundPath
    const cosA = Math.cos(angleRad)
    const sinA = Math.sin(angleRad)

    const OQ_squared = r * r + S * S + 2 * r * S * cosA
    const OQ = Math.sqrt(Math.max(0, OQ_squared))

    // Corrected radial depth from outer surface = outerRadius - OQ
    // But the beam is going outward from the inner surface, so the depth
    // from the scanning (inner) surface = OQ - innerRadius.
    // For convention (depth from scanning surface):
    correctedDepth = OQ - r

    // Clamp to wall thickness
    correctedDepth = Math.max(0, Math.min(wallThickness, correctedDepth))

    // Angle at center
    const sinAngleAtO = OQ > 0 ? (S * sinA) / OQ : 0
    const angleAtO = Math.abs(sinAngleAtO) <= 1 ? Math.asin(Math.abs(sinAngleAtO)) : Math.PI / 2

    // Surface distance = arc length on inner surface = r * angleAtO
    correctedSurfaceDistance = r * angleAtO

    // Effective angle at depth
    const sinAngleAtQ = OQ > 0 ? (r * sinA) / OQ : sinA
    effectiveAngle = Math.abs(sinAngleAtQ) <= 1
      ? Math.asin(Math.abs(sinAngleAtQ)) * RAD_TO_DEG
      : 90
  }

  return {
    correctedDepth,
    correctedSurfaceDistance,
    effectiveAngle,
    uncorrectedDepth,
    uncorrectedSurfaceDistance,
    depthError: uncorrectedDepth - correctedDepth,
    surfaceDistanceError: uncorrectedSurfaceDistance - correctedSurfaceDistance,
  }
}

// ---------------------------------------------------------------------------
// 5. AWS D1.1 Calculations
// ---------------------------------------------------------------------------

/**
 * Calculate the attenuation factor per AWS D1.1.
 *
 * AWS D1.1 specifies a standard attenuation correction of 2 dB per inch
 * of sound path beyond the first inch (25.4 mm). If the sound path is less
 * than 1 inch, the attenuation factor is 0.
 *
 *   attenuationFactor = max(0, 2 * (soundPath_inches - 1))
 *
 * @param soundPath - Sound path in mm
 * @param referenceDistance - Reference distance in mm (default 25.4 mm = 1 inch)
 * @returns Attenuation factor in dB
 */
export function calculateAttenuationFactor(
  soundPath: number,
  referenceDistance: number = 25.4,
): number {
  const soundPathInches = soundPath / 25.4
  const referenceInches = referenceDistance / 25.4

  // 2 dB per inch beyond the reference distance
  const excessInches = soundPathInches - referenceInches
  if (excessInches <= 0) return 0

  return 2 * excessInches
}

/**
 * Calculate the AWS D1.1 indication rating (D value).
 *
 * The indication rating is calculated as:
 *   D = a - b - c
 * where:
 *   a = indication level (dB reading when indication is maximized)
 *   b = reference level (dB reading for the reference reflector, typically
 *       the 1.5mm (1/16") side-drilled hole in the IIW block at the same
 *       sound path)
 *   c = attenuation factor (2 dB per inch of sound path beyond 1 inch)
 *
 * The D value is compared against acceptance criteria in Table 6.2.
 *
 * @param indicationLevel - Indication amplitude level (dB gain when maximized)
 * @param referenceLevel - Reference level (dB gain for reference reflector)
 * @param attenuationFactor - Attenuation correction in dB (use calculateAttenuationFactor)
 * @param soundPath - Sound path for documentation (mm)
 * @returns AWSIndicationRating
 */
export function awsIndicationRating(
  indicationLevel: number,
  referenceLevel: number,
  attenuationFactor: number,
  soundPath: number,
): AWSIndicationRating {
  const dValue = indicationLevel - referenceLevel - attenuationFactor

  return {
    indicationLevel,
    referenceLevel,
    attenuationFactor,
    dValue,
    soundPath,
  }
}

/**
 * Determine AWS D1.1 accept/reject per Table 6.2.
 *
 * AWS D1.1 Table 6.2 provides acceptance criteria based on:
 *   - Weld thickness
 *   - Indication class (A, B, C, D based on sound path)
 *   - D value (indication rating)
 *
 * Indication classes by sound path:
 *   Class A: sound path up to 1" (25.4mm)     -- small near-surface indications
 *   Class B: sound path 1" to 2" (25.4-50.8mm)
 *   Class C: sound path 2" to 4" (50.8-101.6mm)
 *   Class D: sound path over 4" (101.6mm)     -- deep / far-side indications
 *
 * Acceptance D-value thresholds per Table 6.2 (simplified):
 *   Thickness range (inches):  Class A   Class B   Class C   Class D
 *   5/16 to 3/4 (8-19mm):      +8        +5        +2        0
 *   3/4 to 1.5 (19-38mm):      +5        +2        -1        -3
 *   1.5 to 2.5 (38-64mm):      +2        -1        -4        -6
 *   2.5 to 4 (64-102mm):       -1        -4        -7        -9
 *   4 to 8 (102-203mm):        -4        -7        -10       -12
 *   Over 8 (>203mm):           -7        -10       -13       -15
 *
 * If D >= threshold: REJECT. If D < threshold: ACCEPT.
 *
 * @param dValue - Indication rating (D value) in dB
 * @param weldThickness - Weld/plate thickness in mm
 * @param jointType - Joint type for record ("butt", "tee", "corner", "other")
 * @returns AWSAcceptRejectResult
 */
export function awsAcceptReject(
  dValue: number,
  weldThickness: number,
  jointType: string = "butt",
): AWSAcceptRejectResult {
  // Determine indication class from sound path -- but AWS D1.1 Table 6.2
  // uses weld thickness, not sound path, for the row. The column (class)
  // is typically determined by the sound path to the indication.
  // For this function, we use weld thickness for the row and derive class
  // from a representative sound path. The caller should use the actual
  // sound path for more precise class determination.
  //
  // For simplicity and common usage, we compute using weld thickness only
  // and default to the most restrictive class applicable.

  // Thickness ranges (mm) and their D-value thresholds per class
  const table: Array<{
    minThickness: number
    maxThickness: number
    thresholds: Record<"A" | "B" | "C" | "D", number>
    label: string
  }> = [
    {
      minThickness: 8,
      maxThickness: 19,
      thresholds: { A: 8, B: 5, C: 2, D: 0 },
      label: "5/16\" to 3/4\"",
    },
    {
      minThickness: 19,
      maxThickness: 38,
      thresholds: { A: 5, B: 2, C: -1, D: -3 },
      label: "3/4\" to 1-1/2\"",
    },
    {
      minThickness: 38,
      maxThickness: 64,
      thresholds: { A: 2, B: -1, C: -4, D: -6 },
      label: "1-1/2\" to 2-1/2\"",
    },
    {
      minThickness: 64,
      maxThickness: 102,
      thresholds: { A: -1, B: -4, C: -7, D: -9 },
      label: "2-1/2\" to 4\"",
    },
    {
      minThickness: 102,
      maxThickness: 203,
      thresholds: { A: -4, B: -7, C: -10, D: -12 },
      label: "4\" to 8\"",
    },
    {
      minThickness: 203,
      maxThickness: Infinity,
      thresholds: { A: -7, B: -10, C: -13, D: -15 },
      label: "Over 8\"",
    },
  ]

  // Find the applicable thickness row
  let row = table[0] // default to thinnest
  for (const entry of table) {
    if (weldThickness >= entry.minThickness && weldThickness < entry.maxThickness) {
      row = entry
      break
    }
    if (weldThickness >= entry.minThickness) {
      row = entry // keep the last matching (for > 203mm)
    }
  }

  // Determine indication class based on the sound path.
  // For a first-leg indication on a plate of given thickness and a 45-degree
  // probe, the sound path ~ thickness / cos(45). We approximate using
  // the worst-case applicable class based on thickness.
  // The caller can also determine class externally and call accordingly.
  // Here we use a simple heuristic: thinner plates -> Class A/B, thicker -> C/D.
  let indicationClass: "A" | "B" | "C" | "D"
  const typicalSoundPath = weldThickness / Math.cos(45 * DEG_TO_RAD) // rough estimate
  if (typicalSoundPath <= 25.4) {
    indicationClass = "A"
  } else if (typicalSoundPath <= 50.8) {
    indicationClass = "B"
  } else if (typicalSoundPath <= 101.6) {
    indicationClass = "C"
  } else {
    indicationClass = "D"
  }

  const threshold = row.thresholds[indicationClass]
  const disposition: "accept" | "reject" = dValue >= threshold ? "reject" : "accept"

  const reasoning = `Weld thickness ${weldThickness.toFixed(1)}mm (${row.label}), ` +
    `Class ${indicationClass} indication. ` +
    `D = ${dValue.toFixed(1)} dB, threshold = ${threshold} dB. ` +
    `${disposition === "reject" ? "D >= threshold -> REJECT" : "D < threshold -> ACCEPT"}. ` +
    `Joint type: ${jointType}.`

  return {
    disposition,
    indicationClass,
    dValueThreshold: threshold,
    dValue,
    weldThickness,
    jointType,
    reasoning,
  }
}

/**
 * Classify an AWS D1.1 indication class based on sound path.
 *
 * Class A: 0 to 25.4 mm (0 to 1 inch)
 * Class B: 25.4 to 50.8 mm (1 to 2 inches)
 * Class C: 50.8 to 101.6 mm (2 to 4 inches)
 * Class D: over 101.6 mm (over 4 inches)
 *
 * @param soundPath - Sound path in mm
 * @returns Indication class "A", "B", "C", or "D"
 */
export function awsIndicationClass(soundPath: number): "A" | "B" | "C" | "D" {
  if (soundPath <= 25.4) return "A"
  if (soundPath <= 50.8) return "B"
  if (soundPath <= 101.6) return "C"
  return "D"
}

// ---------------------------------------------------------------------------
// 6. API 5UE Calculations
// ---------------------------------------------------------------------------

/**
 * Evaluate acceptance per API 5UE for pipe and tube inspection.
 *
 * API 5UE (Specification for Ultrasonic Examination) defines acceptance criteria
 * for longitudinal and transverse imperfections as well as laminations in pipe
 * and tube products.
 *
 * Key criteria:
 *   - Imperfection amplitude must not exceed the DAC (Distance Amplitude Correction)
 *     or reference level
 *   - Laminations are detected by loss of backwall echo greater than a threshold
 *     (typically 50% or 6 dB loss) or by a direct lamination echo
 *   - Wall thickness limits determine which acceptance level applies
 *
 * Acceptance levels:
 *   Level U2: amplitude <= DAC level (0 dB) -- ACCEPT
 *   Level U3: amplitude <= DAC + 6 dB -- evaluate for length
 *   Above U3: REJECT
 *   Lamination detection: backwall loss > 50% at any location -> flag for evaluation
 *
 * @param amplitude - Indication amplitude in dB relative to DAC level (0 = at DAC)
 * @param dacLevel - DAC reference level (dB, typically 0 when properly calibrated)
 * @param wallThickness - Wall thickness in mm
 * @returns API5UEAcceptanceResult
 */
export function api5ueAcceptance(
  amplitude: number,
  dacLevel: number,
  wallThickness: number,
): API5UEAcceptanceResult {
  const amplitudeRelativeToDAC = amplitude - dacLevel

  // Lamination detection: this function focuses on amplitude-based acceptance.
  // Lamination detection is handled by api5ueLaminationDetection().
  const laminationDetected = false

  let disposition: "accept" | "reject" | "evaluate"
  let criterion: string
  let reasoning: string

  if (amplitudeRelativeToDAC <= 0) {
    // At or below DAC level: U2 acceptance
    disposition = "accept"
    criterion = "API 5UE Level U2"
    reasoning = `Indication amplitude (${amplitudeRelativeToDAC.toFixed(1)} dB relative to DAC) ` +
      `is at or below the DAC level. Acceptable per API 5UE Level U2. ` +
      `Wall thickness: ${wallThickness.toFixed(1)} mm.`
  } else if (amplitudeRelativeToDAC <= 6) {
    // Above DAC but within 6 dB: evaluate for length
    disposition = "evaluate"
    criterion = "API 5UE Level U3"
    reasoning = `Indication amplitude (${amplitudeRelativeToDAC.toFixed(1)} dB relative to DAC) ` +
      `exceeds DAC but is within +6 dB. Evaluate indication length per API 5UE Level U3. ` +
      `Wall thickness: ${wallThickness.toFixed(1)} mm.`
  } else {
    // More than 6 dB above DAC: reject
    disposition = "reject"
    criterion = "API 5UE - Exceeds U3"
    reasoning = `Indication amplitude (${amplitudeRelativeToDAC.toFixed(1)} dB relative to DAC) ` +
      `exceeds DAC by more than 6 dB. Reject per API 5UE. ` +
      `Wall thickness: ${wallThickness.toFixed(1)} mm.`
  }

  return {
    disposition,
    laminationDetected,
    amplitudeRelativeToDAC,
    wallThickness,
    criterion,
    reasoning,
  }
}

/**
 * Detect lamination conditions per API 5UE.
 *
 * Laminations are detected by:
 *   1. Loss of backwall echo amplitude greater than 50% (6 dB) compared to
 *      a reference area free of laminations
 *   2. A direct echo from the lamination plane (typically at some fraction
 *      of the full thickness, indicating a mid-wall reflector)
 *
 * @param backwallAmplitude - Current backwall echo amplitude (% FSH)
 * @param referenceBackwallAmplitude - Reference (unflawed) backwall amplitude (% FSH)
 * @param laminationEchoAmplitude - Amplitude of any echo from lamination plane (% FSH), 0 if none
 * @param laminationEchoDepth - Depth of lamination echo (mm), 0 if none
 * @param wallThickness - Nominal wall thickness (mm)
 * @returns Object with lamination detection result
 */
export function api5ueLaminationDetection(
  backwallAmplitude: number,
  referenceBackwallAmplitude: number,
  laminationEchoAmplitude: number,
  laminationEchoDepth: number,
  wallThickness: number,
): {
  laminationDetected: boolean
  backwallLossPercent: number
  backwallLossDb: number
  laminationDepthRatio: number
  criterion: string
  reasoning: string
} {
  // Backwall loss calculation
  const backwallLossPercent = referenceBackwallAmplitude > 0
    ? ((referenceBackwallAmplitude - backwallAmplitude) / referenceBackwallAmplitude) * 100
    : 0

  const backwallLossDb = (referenceBackwallAmplitude > 0 && backwallAmplitude > 0)
    ? 20 * Math.log10(referenceBackwallAmplitude / backwallAmplitude)
    : (backwallAmplitude <= 0 ? 60 : 0)

  // Lamination echo depth as fraction of wall thickness
  const laminationDepthRatio = wallThickness > 0
    ? laminationEchoDepth / wallThickness
    : 0

  // Detection criteria
  const backwallLossExceeded = backwallLossPercent >= 50 // 50% loss = 6 dB
  const laminationEchoPresent = laminationEchoAmplitude > 10 && // above noise threshold
    laminationDepthRatio > 0.1 && laminationDepthRatio < 0.9 // mid-wall echo

  const laminationDetected = backwallLossExceeded || laminationEchoPresent

  let reasoning: string
  if (backwallLossExceeded && laminationEchoPresent) {
    reasoning = `Lamination detected: backwall loss of ${backwallLossPercent.toFixed(1)}% ` +
      `(${backwallLossDb.toFixed(1)} dB) exceeds 50% threshold, AND direct lamination echo ` +
      `detected at ${(laminationDepthRatio * 100).toFixed(0)}% of wall thickness ` +
      `(${laminationEchoDepth.toFixed(1)} mm).`
  } else if (backwallLossExceeded) {
    reasoning = `Lamination detected: backwall loss of ${backwallLossPercent.toFixed(1)}% ` +
      `(${backwallLossDb.toFixed(1)} dB) exceeds 50% threshold. No direct lamination echo observed.`
  } else if (laminationEchoPresent) {
    reasoning = `Lamination detected: direct echo at ${(laminationDepthRatio * 100).toFixed(0)}% ` +
      `of wall thickness (${laminationEchoDepth.toFixed(1)} mm) with amplitude ` +
      `${laminationEchoAmplitude.toFixed(0)}% FSH. Backwall loss ${backwallLossPercent.toFixed(1)}% is below threshold.`
  } else {
    reasoning = `No lamination detected. Backwall loss ${backwallLossPercent.toFixed(1)}% ` +
      `(${backwallLossDb.toFixed(1)} dB) is within limits.`
  }

  return {
    laminationDetected,
    backwallLossPercent,
    backwallLossDb,
    laminationDepthRatio,
    criterion: "API 5UE Lamination Detection",
    reasoning,
  }
}

// ---------------------------------------------------------------------------
// 7. Beam Path Visualization Data
// ---------------------------------------------------------------------------

/**
 * Generate beam path center-line points for drawing the beam in a cross-section view.
 *
 * Produces an array of {x, y} coordinates representing the beam center path
 * as it bounces between the scanning and opposite surfaces.
 *
 * Coordinate system:
 *   x: horizontal distance from probe index point (mm), positive to the right
 *   y: depth from scanning surface (mm), positive downward
 *
 * @param angle - Refracted angle in degrees
 * @param thickness - Material thickness in mm
 * @param numLegs - Number of legs to generate (default 3)
 * @param probeOffset - Horizontal offset of the beam entry point from the probe index (mm, default 0)
 * @returns Array of BeamPathPoint
 */
export function generateBeamPath(
  angle: number,
  thickness: number,
  numLegs: number = 3,
  probeOffset: number = 0,
): BeamPathPoint[] {
  const tanAngle = Math.tan(angle * DEG_TO_RAD)
  const halfSkip = thickness * tanAngle

  const points: BeamPathPoint[] = []

  // Starting point: beam entry on scanning surface
  points.push({ x: probeOffset, y: 0 })

  let currentX = probeOffset
  let currentY = 0

  for (let leg = 1; leg <= numLegs; leg++) {
    if (leg % 2 === 1) {
      // Odd leg: downward from scanning surface to opposite surface
      currentX += halfSkip
      currentY = thickness
    } else {
      // Even leg: upward from opposite surface to scanning surface
      currentX += halfSkip
      currentY = 0
    }
    points.push({ x: currentX, y: currentY })
  }

  return points
}

/**
 * Generate the beam cone / envelope polygon for visualization.
 *
 * The beam is not a perfect line but has angular spread determined by the
 * transducer characteristics. This function generates the left and right
 * edges of the -6 dB beam envelope as well as the center path, for use
 * in rendering a beam cone overlay on a cross-section diagram.
 *
 * @param angle - Refracted angle in degrees (center of beam)
 * @param beamSpread - Half-angle beam spread in degrees (at -6 dB)
 * @param thickness - Material thickness in mm
 * @param probeOffset - Horizontal offset of beam entry point (mm)
 * @returns BeamConeResult with center, left edge, and right edge paths
 */
export function generateBeamCone(
  angle: number,
  beamSpread: number,
  thickness: number,
  probeOffset: number = 0,
): BeamConeResult {
  // Center path
  const centerPath = generateBeamPath(angle, thickness, 3, probeOffset)

  // Left edge (narrower angle = angle - beamSpread)
  const leftAngle = Math.max(0.1, angle - beamSpread)
  const leftEdge = generateBeamPath(leftAngle, thickness, 3, probeOffset)

  // Right edge (wider angle = angle + beamSpread)
  const rightAngle = Math.min(89.9, angle + beamSpread)
  const rightEdge = generateBeamPath(rightAngle, thickness, 3, probeOffset)

  return {
    centerPath,
    leftEdge,
    rightEdge,
    beamSpreadHalfAngle: beamSpread,
  }
}

// ---------------------------------------------------------------------------
// 8. Flaw Detector Trigonometric Display Values
// ---------------------------------------------------------------------------

/**
 * Compute the Flaw Detector angle beam readout values from a gate measurement.
 *
 * The Flaw Detector displays the following readings for angle beam probes:
 *
 *   SA (Sound Path):     The beam path length (distance along the beam axis)
 *                         This is the raw measurement from the gate.
 *
 *   DA (Depth):          Angle-corrected depth from scanning surface.
 *                         DA = SA * cos(angle)
 *                         For 2nd-leg reflections, DA gives the apparent depth
 *                         which may be greater than the plate thickness.
 *
 *   S^ (Surface Dist):   Horizontal distance from probe entry point.
 *                         S^ = SA * sin(angle)
 *
 *   V(A) (Volume Depth): The actual depth from the scanning surface,
 *                         corrected for leg bounces. For 1st leg, V(A) = DA.
 *                         For 2nd leg, V(A) = 2*thickness - DA.
 *                         This is the "reduced depth" or "true depth" that
 *                         locates the reflector within the part cross-section.
 *
 *   % (Amplitude):       Gate peak amplitude as percentage of FSH.
 *
 *   dB (Amplitude):      Gate peak amplitude in dB relative to 100% FSH.
 *                         dB = 20 * log10(% / 100)
 *
 * @param gateResult - Gate measurement result (from measureGate)
 * @param angle - Refracted angle in degrees
 * @param thickness - Material thickness in mm
 * @param units - Display units ("mm" or "inches")
 * @returns EpochReadings with all display values
 */
export function getEpochReadings(
  gateResult: GateMeasurement,
  angle: number,
  thickness: number,
  units: "mm" | "inches" = "mm",
): EpochReadings {
  const soundPath = gateResult.soundPath // mm

  // Trigonometric calculations
  const depth = calculateDepth(soundPath, angle)
  const surfDist = calculateSurfaceDistance(soundPath, angle)

  // Leg info for volume-corrected depth
  const legInfo = calculateLegInfo(soundPath, angle, thickness)

  // Volume-corrected depth: the actual depth within the part cross-section
  const volumeDepth = legInfo.reducedDepth

  // Amplitude
  const percentFSH = gateResult.peakAmplitude // already in % FSH
  const dBFSH = percentFSH > 0 ? 20 * Math.log10(percentFSH / 100) : -100

  // Unit conversion
  const conversionFactor = units === "inches" ? 1 / 25.4 : 1

  return {
    SA: soundPath * conversionFactor,
    DA: depth * conversionFactor,
    surfaceDistance: surfDist * conversionFactor,
    VA: volumeDepth * conversionFactor,
    percentFSH,
    dBFSH,
    leg: legInfo.leg,
    units,
  }
}

// ---------------------------------------------------------------------------
// Utility: Angle Beam Probe Configuration Helper
// ---------------------------------------------------------------------------

/**
 * Calculate the complete angle beam probe configuration from wedge and material parameters.
 *
 * Given a wedge material and test material, this function calculates the
 * refracted angle, critical angles, skip distances, and beam parameters
 * for a complete probe setup.
 *
 * This is the "one-stop" configuration function for setting up an angle beam
 * inspection on the Flaw Detector.
 *
 * @param wedgeAngle - Wedge (incident) angle in degrees
 * @param wedgeMaterial - Key into MATERIAL_DATABASE or WEDGE_MATERIALS (e.g. "perspex")
 * @param testMaterial - Key into MATERIAL_DATABASE (e.g. "steel")
 * @param thickness - Test piece thickness in mm
 * @param frequency - Probe frequency in MHz
 * @param elementSize - Transducer element diameter in mm
 * @returns Object with all calculated parameters
 */
export function configureAngleBeamProbe(
  wedgeAngle: number,
  wedgeMaterial: string,
  testMaterial: string,
  thickness: number,
  frequency: number,
  elementSize: number,
): {
  wedgeAngle: number
  wedgeVelocity: number
  materialVelocityLong: number
  materialVelocityShear: number
  refractedAngleLong: RefractedAngleResult
  refractedAngleShear: RefractedAngleResult
  criticalAngles: CriticalAngles
  activeMode: "longitudinal" | "shear" | "none"
  activeRefractedAngle: number
  halfSkip: number
  fullSkip: number
  skipTable: SkipTableEntry[]
  firstLegSoundPath: number
} {
  // Resolve material velocities
  const wedgeMat = MATERIAL_DATABASE[wedgeMaterial] ?? null
  const wedgeMatAlt = WEDGE_MATERIALS[wedgeMaterial] ?? null
  const testMat = MATERIAL_DATABASE[testMaterial] ?? null

  const wedgeVelocity = wedgeMat?.longitudinalVelocity ?? wedgeMatAlt?.longitudinalVelocity ?? 2730
  const materialVelocityLong = testMat?.longitudinalVelocity ?? 5900
  const materialVelocityShear = testMat?.shearVelocity ?? 3240

  // Snell's law for both modes
  const refractedAngleLong = calculateRefractedAngle(wedgeAngle, wedgeVelocity, materialVelocityLong)
  const refractedAngleShear = calculateRefractedAngle(wedgeAngle, wedgeVelocity, materialVelocityShear)

  // Critical angles
  const criticalAngles = calculateCriticalAngles(
    wedgeVelocity,
    wedgeMatAlt?.shearVelocity ?? wedgeMat?.shearVelocity ?? 1430,
    materialVelocityLong,
    materialVelocityShear,
  )

  // Determine active mode
  let activeMode: "longitudinal" | "shear" | "none"
  let activeRefractedAngle: number

  if (!refractedAngleLong.isTotalReflection && !refractedAngleShear.isTotalReflection) {
    // Both modes propagate -- below first critical angle, longitudinal dominates
    // but mode conversion produces shear too. In practice, below 1st critical,
    // longitudinal mode is used.
    activeMode = "longitudinal"
    activeRefractedAngle = refractedAngleLong.refractedAngle
  } else if (refractedAngleLong.isTotalReflection && !refractedAngleShear.isTotalReflection) {
    // Between first and second critical angles: shear-only mode
    activeMode = "shear"
    activeRefractedAngle = refractedAngleShear.refractedAngle
  } else {
    // Beyond second critical angle: no propagation (surface wave region)
    activeMode = "none"
    activeRefractedAngle = 90
  }

  // Skip distances (using the active refracted angle)
  const halfSkipDist = calculateHalfSkip(thickness, activeRefractedAngle)
  const fullSkipDist = calculateFullSkip(thickness, activeRefractedAngle)
  const skipTable = calculateSkipTable(thickness, activeRefractedAngle, 4)

  // First leg sound path
  const firstLegSoundPath = activeRefractedAngle < 90
    ? thickness / Math.cos(activeRefractedAngle * DEG_TO_RAD)
    : Infinity

  return {
    wedgeAngle,
    wedgeVelocity,
    materialVelocityLong,
    materialVelocityShear,
    refractedAngleLong,
    refractedAngleShear,
    criticalAngles,
    activeMode,
    activeRefractedAngle,
    halfSkip: halfSkipDist,
    fullSkip: fullSkipDist,
    skipTable,
    firstLegSoundPath,
  }
}

// ---------------------------------------------------------------------------
// Utility: AWS D1.1 Indication Class with Sound Path Override
// ---------------------------------------------------------------------------

/**
 * Full AWS D1.1 evaluation with explicit sound path for class determination.
 *
 * This is the comprehensive version that takes the actual sound path to
 * determine the indication class, rather than estimating from weld thickness.
 *
 * @param indicationLevel - Indication amplitude (dB gain when maximized)
 * @param referenceLevel - Reference level (dB)
 * @param soundPath - Actual sound path to the indication (mm)
 * @param weldThickness - Weld/plate thickness (mm)
 * @param jointType - Joint type ("butt", "tee", "corner", "other")
 * @returns Full accept/reject result with correct indication class
 */
export function awsFullEvaluation(
  indicationLevel: number,
  referenceLevel: number,
  soundPath: number,
  weldThickness: number,
  jointType: string = "butt",
): AWSAcceptRejectResult {
  // Calculate attenuation factor
  const attFactor = calculateAttenuationFactor(soundPath)

  // Calculate D value
  const rating = awsIndicationRating(indicationLevel, referenceLevel, attFactor, soundPath)

  // Determine class from actual sound path
  const indicationClassFromPath = awsIndicationClass(soundPath)

  // AWS D1.1 Table 6.2 thresholds
  const table: Array<{
    minThickness: number
    maxThickness: number
    thresholds: Record<"A" | "B" | "C" | "D", number>
    label: string
  }> = [
    { minThickness: 8, maxThickness: 19, thresholds: { A: 8, B: 5, C: 2, D: 0 }, label: "5/16\" to 3/4\"" },
    { minThickness: 19, maxThickness: 38, thresholds: { A: 5, B: 2, C: -1, D: -3 }, label: "3/4\" to 1-1/2\"" },
    { minThickness: 38, maxThickness: 64, thresholds: { A: 2, B: -1, C: -4, D: -6 }, label: "1-1/2\" to 2-1/2\"" },
    { minThickness: 64, maxThickness: 102, thresholds: { A: -1, B: -4, C: -7, D: -9 }, label: "2-1/2\" to 4\"" },
    { minThickness: 102, maxThickness: 203, thresholds: { A: -4, B: -7, C: -10, D: -12 }, label: "4\" to 8\"" },
    { minThickness: 203, maxThickness: Infinity, thresholds: { A: -7, B: -10, C: -13, D: -15 }, label: "Over 8\"" },
  ]

  let row = table[0]
  for (const entry of table) {
    if (weldThickness >= entry.minThickness && weldThickness < entry.maxThickness) {
      row = entry
      break
    }
    if (weldThickness >= entry.minThickness) {
      row = entry
    }
  }

  const threshold = row.thresholds[indicationClassFromPath]
  const disposition: "accept" | "reject" = rating.dValue >= threshold ? "reject" : "accept"

  const reasoning = `AWS D1.1 Evaluation: ` +
    `a (indication) = ${indicationLevel.toFixed(1)} dB, ` +
    `b (reference) = ${referenceLevel.toFixed(1)} dB, ` +
    `c (attenuation factor) = ${attFactor.toFixed(1)} dB, ` +
    `D = a - b - c = ${rating.dValue.toFixed(1)} dB. ` +
    `Sound path = ${soundPath.toFixed(1)} mm -> Class ${indicationClassFromPath}. ` +
    `Weld thickness = ${weldThickness.toFixed(1)} mm (${row.label}). ` +
    `Table 6.2 threshold for Class ${indicationClassFromPath} = ${threshold} dB. ` +
    `${disposition === "reject" ? "D >= threshold -> REJECT" : "D < threshold -> ACCEPT"}.`

  return {
    disposition,
    indicationClass: indicationClassFromPath,
    dValueThreshold: threshold,
    dValue: rating.dValue,
    weldThickness,
    jointType,
    reasoning,
  }
}

// ---------------------------------------------------------------------------
// Utility: Unit Conversion Helpers
// ---------------------------------------------------------------------------

/**
 * Convert millimeters to inches.
 * @param mm - Value in millimeters
 * @returns Value in inches
 */
export function mmToInches(mm: number): number {
  return mm / 25.4
}

/**
 * Convert inches to millimeters.
 * @param inches - Value in inches
 * @returns Value in millimeters
 */
export function inchesToMm(inches: number): number {
  return inches * 25.4
}

/**
 * Convert a sound path in mm to time-of-flight in microseconds.
 * @param soundPath - Sound path (one-way) in mm
 * @param velocity - Material velocity in m/s
 * @returns Time of flight in microseconds (round-trip)
 */
export function soundPathToTOF(soundPath: number, velocity: number): number {
  return (2 * soundPath * 1000) / velocity
}

/**
 * Convert time-of-flight in microseconds to a sound path in mm.
 * @param tof - Time of flight in microseconds (round-trip)
 * @param velocity - Material velocity in m/s
 * @returns Sound path (one-way) in mm
 */
export function tofToSoundPath(tof: number, velocity: number): number {
  return (velocity * tof) / (2 * 1000)
}
