// Weld inspection physics module for ultrasonic testing simulation
// Comprehensive angle beam weld inspection model
//
// Physics models included:
//   - Snell's law for refracted angle in material (wedge -> test piece)
//   - Skip distance calculation (half-skip, full-skip)
//   - Beam path calculation for 1st and 2nd legs
//   - Flaw positioning from angle beam geometry (beam path + angle -> depth & offset)
//   - Weld profile geometry (V-groove, U-groove, double-V, J-groove)
//   - HAZ (Heat Affected Zone) modelling with altered acoustic properties
//   - Common weld flaw models with realistic echo characteristics
//   - Geometric echo sources (root, cap, weld-parent boundary)
//   - Scanning pattern definitions (transverse, longitudinal, tandem)
//   - Acceptance criteria per ASME V Art.4, EN 17640, AWS D1.1
//
// Works with the ut-signal.ts module for underlying physics calculations.

import {
  MATERIAL_DATABASE,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEG_TO_RAD = Math.PI / 180
const RAD_TO_DEG = 180 / Math.PI

// Common angle beam wedge angles (degrees in wedge material, typically perspex)
export const STANDARD_WEDGE_ANGLES = [35, 45, 60, 70] as const

// Standard probe frequencies for weld inspection (MHz)
export const STANDARD_WELD_FREQUENCIES = [1, 1.5, 2, 2.25, 4, 5] as const

// ---------------------------------------------------------------------------
// Type Definitions
// ---------------------------------------------------------------------------

/** Weld groove profile type */
export type WeldGrooveType = "v-groove" | "u-groove" | "double-v" | "j-groove"

/** Weld flaw classification */
export type WeldFlawType =
  | "lack-of-fusion"
  | "lack-of-penetration"
  | "porosity"
  | "slag-inclusion"
  | "transverse-crack"
  | "longitudinal-crack"
  | "root-undercut"
  | "cap-undercut"
  | "hot-crack"
  | "hydrogen-crack"
  | "none"

/** Scanning direction relative to weld axis */
export type ScanDirection = "transverse" | "longitudinal" | "tandem"

/** Which side of the weld centerline the probe is on */
export type ProbeSide = "near" | "far"

/** Acceptance standard for evaluation */
export type AcceptanceStandard = "ASME-V-Art4" | "EN-17640" | "AWS-D1.1"

/** Evaluation level per EN 17640 */
export type EvaluationLevel = "A" | "B" | "C" | "D"

// ---------------------------------------------------------------------------
// Exported Interfaces
// ---------------------------------------------------------------------------

/** Configuration for an angle beam probe */
export interface AngleBeamConfig {
  /** Wedge angle in degrees (incident angle in wedge material) */
  wedgeAngle: number
  /** Refracted angle in test material (shear wave), calculated from Snell's law */
  refractedAngle: number
  /** Probe frequency in MHz */
  frequency: number
  /** Element size in mm */
  elementSize: number
  /** Wedge material key (into MATERIAL_DATABASE, typically "perspex") */
  wedgeMaterial: string
  /** Test piece material key */
  testMaterial: string
  /** Probe index point to front edge distance (mm) */
  probeIndexOffset: number
  /** Whether this generates shear or longitudinal refracted wave */
  refractedMode: "shear" | "longitudinal"
  /** Near field length in test material (mm) */
  nearFieldLength: number
  /** Beam spread half-angle in test material (degrees) */
  beamSpreadHalfAngle: number
}

/** Weld groove profile geometry */
export interface WeldProfile {
  /** Groove type */
  type: WeldGrooveType
  /** Plate thickness in mm */
  thickness: number
  /** Bevel angle (each side) in degrees -- for V-groove, this is the half-angle */
  bevelAngle: number
  /** Root gap in mm */
  rootGap: number
  /** Root face (land) height in mm */
  rootFace: number
  /** Cap width in mm (weld crown width) */
  capWidth: number
  /** Cap reinforcement height in mm */
  capHeight: number
  /** Root penetration / reinforcement in mm (positive = protrusion below plate) */
  rootPenetration: number
  /** For U-groove: radius of curvature at root in mm */
  grooveRadius?: number
  /** For double-V: depth of top groove as fraction of thickness (0-1) */
  topGrooveDepthRatio?: number
  /** For J-groove: bevel on one side only; flat on the other */
  jBevelSide?: "left" | "right"
  /** Weld centerline offset from plate center (mm, 0 = centered) */
  centerlineOffset: number
}

/** A specific weld flaw with position and characteristics */
export interface WeldFlaw {
  /** Unique identifier */
  id: string
  /** Flaw type classification */
  type: WeldFlawType
  /** Human-readable description */
  description: string
  /** Depth from scanning surface in mm */
  depth: number
  /** Horizontal offset from weld centerline in mm (positive = far side) */
  offsetFromCenterline: number
  /** Through-wall extent in mm */
  heightMm: number
  /** Length along weld axis in mm */
  lengthMm: number
  /** Width (for volumetric flaws) in mm */
  widthMm: number
  /** Tilt angle in degrees from vertical (0 = vertical planar flaw) */
  tiltAngle: number
  /** Skew angle in degrees from perpendicular to weld axis */
  skewAngle: number
  /** Reflectivity in dB relative to a flat-bottomed hole reference */
  reflectivityDb: number
  /** Whether the flaw has strong orientation dependence (planar vs volumetric) */
  orientationSensitive: boolean
  /** Whether the flaw produces diffuse/scattered echoes */
  diffuseEcho: boolean
  /** Optimal detection angle(s) in degrees */
  optimalDetectionAngles: number[]
  /** Acceptance result based on code evaluation */
  acceptanceResult: "accept" | "reject" | "evaluate"
}

/** Probe position relative to weld for scanning */
export interface WeldScanPosition {
  /** Probe index point offset from weld centerline in mm (positive = away from weld on near side) */
  probeOffset: number
  /** Which side of the weld the probe is on */
  side: ProbeSide
  /** Scan direction relative to weld axis */
  scanDirection: ScanDirection
  /** Position along the weld axis in mm */
  axialPosition: number
  /** Current beam leg (1 = direct, 2 = after one bounce) */
  currentLeg: 1 | 2
}

/** Skip distance geometry results */
export interface SkipGeometry {
  /** Half-skip distance on surface in mm */
  halfSkip: number
  /** Full-skip distance on surface in mm */
  fullSkip: number
  /** Sound path for 1st leg (surface to bottom) in mm */
  firstLegPath: number
  /** Sound path for 2nd leg (bottom to surface, or bottom to flaw) in mm */
  secondLegPath: number
  /** Total beam path for full skip in mm */
  fullSkipPath: number
  /** Depth reached at half skip (should equal plate thickness) */
  halfSkipDepth: number
  /** Beam exit point (index to where beam enters material) in mm from probe front */
  beamExitPoint: number
}

/** Result of flaw location calculation from angle beam data */
export interface FlawLocationResult {
  /** Depth from scanning surface in mm */
  depth: number
  /** Surface distance from probe index point in mm */
  surfaceDistance: number
  /** Total sound path (beam path) in mm */
  soundPath: number
  /** Which leg the echo was detected on */
  leg: 1 | 2
  /** Projected position relative to weld centerline in mm */
  offsetFromCenterline: number
  /** Reduced (projected) depth for 2nd leg reflections */
  reducedDepth: number
}

/** HAZ (Heat Affected Zone) properties */
export interface HAZProperties {
  /** Width of the HAZ from fusion line in mm */
  width: number
  /** Velocity change factor (1.0 = no change, typically 0.97-1.03) */
  velocityFactor: number
  /** Attenuation change factor (1.0 = no change, typically 1.1-1.5) */
  attenuationFactor: number
  /** Grain size factor (1.0 = no change, typically 1.5-3.0 for coarse grains) */
  grainSizeFactor: number
  /** Acoustic impedance change factor */
  impedanceFactor: number
  /** Whether the HAZ causes beam skewing */
  beamSkewing: boolean
  /** Estimated beam skew angle in degrees (if beamSkewing is true) */
  skewAngleDeg: number
}

/** Geometric echo source in the weld region */
export interface GeometricEcho {
  /** Source of the echo */
  source: "root" | "cap" | "fusion-line" | "counter-bore" | "misalignment"
  /** Sound path to this reflector in mm */
  soundPath: number
  /** Expected amplitude relative to DAC (dB) */
  amplitudeDb: number
  /** Depth from scanning surface in mm */
  depth: number
  /** Surface offset from probe index in mm */
  surfaceOffset: number
  /** Description of the geometric indication */
  description: string
  /** Whether this is a false call risk */
  falseCallRisk: boolean
}

/** Scanning pattern definition */
export interface ScanPattern {
  /** Pattern name */
  name: string
  /** Scan direction */
  direction: ScanDirection
  /** Probe angles to use (refracted angles in degrees) */
  probeAngles: number[]
  /** Min probe offset from weld centerline in mm */
  minOffset: number
  /** Max probe offset from weld centerline in mm */
  maxOffset: number
  /** Scan from both sides of weld */
  bothSides: boolean
  /** Description of what this scan detects */
  detectsFlaws: WeldFlawType[]
  /** Notes on technique */
  notes: string
}

/** Acceptance criteria result */
export interface AcceptanceCriteriaResult {
  /** The standard applied */
  standard: AcceptanceStandard
  /** Overall disposition */
  disposition: "accept" | "reject" | "evaluate"
  /** Maximum allowable indication length in mm */
  maxAllowableLength: number
  /** Maximum allowable height in mm */
  maxAllowableHeight: number
  /** DAC level for recording */
  recordingLevel: number
  /** DAC level for rejection */
  rejectionLevel: number
  /** Specific rule that governs this evaluation */
  governingRule: string
  /** Detailed reasoning */
  reasoning: string
}

// ---------------------------------------------------------------------------
// Snell's Law and Angle Beam Geometry
// ---------------------------------------------------------------------------

/**
 * Apply Snell's law to calculate the refracted angle.
 *
 *   sin(theta_1) / v_1 = sin(theta_2) / v_2
 *
 * @param incidentAngleDeg - Incident angle in degrees
 * @param v1 - Velocity in medium 1 (m/s) -- typically the wedge
 * @param v2 - Velocity in medium 2 (m/s) -- typically the test piece
 * @returns Refracted angle in degrees, or null if total internal reflection occurs
 */
export function snellsLaw(
  incidentAngleDeg: number,
  v1: number,
  v2: number,
): number | null {
  const sinTheta1 = Math.sin(incidentAngleDeg * DEG_TO_RAD)
  const sinTheta2 = (v2 / v1) * sinTheta1

  // Total internal reflection
  if (Math.abs(sinTheta2) >= 1.0) {
    return null
  }

  return Math.asin(sinTheta2) * RAD_TO_DEG
}

/**
 * Calculate the first and second critical angles for a given interface.
 *
 * First critical angle: longitudinal wave in medium 2 reaches 90 degrees
 * Second critical angle: shear wave in medium 2 reaches 90 degrees
 *
 * @param v1 - Velocity in medium 1 (longitudinal, m/s)
 * @param v2Long - Longitudinal velocity in medium 2 (m/s)
 * @param v2Shear - Shear velocity in medium 2 (m/s)
 * @returns Object with first and second critical angles in degrees
 */
export function calculateCriticalAngles(
  v1: number,
  v2Long: number,
  v2Shear: number,
): { firstCritical: number; secondCritical: number } {
  // First critical angle: sin(theta_c1) = v1 / v2_longitudinal
  const sinFirst = v1 / v2Long
  const firstCritical = sinFirst < 1 ? Math.asin(sinFirst) * RAD_TO_DEG : 90

  // Second critical angle: sin(theta_c2) = v1 / v2_shear
  const sinSecond = v1 / v2Shear
  const secondCritical = sinSecond < 1 ? Math.asin(sinSecond) * RAD_TO_DEG : 90

  return { firstCritical, secondCritical }
}

/**
 * Create an AngleBeamConfig from basic parameters.
 * Automatically calculates refracted angle, near field, and beam spread.
 */
export function createAngleBeamConfig(
  wedgeAngleDeg: number,
  frequencyMHz: number,
  elementSizeMm: number,
  wedgeMaterialKey: string = "perspex",
  testMaterialKey: string = "steel",
  probeIndexOffset: number = 10,
): AngleBeamConfig {
  const wedgeMat = MATERIAL_DATABASE[wedgeMaterialKey]
  const testMat = MATERIAL_DATABASE[testMaterialKey]

  if (!wedgeMat || !testMat) {
    throw new Error(`Material not found: ${wedgeMaterialKey} or ${testMaterialKey}`)
  }

  // Determine if we get shear or longitudinal refracted wave
  // Between 1st and 2nd critical angle -> shear wave only
  const criticals = calculateCriticalAngles(
    wedgeMat.longitudinalVelocity,
    testMat.longitudinalVelocity,
    testMat.shearVelocity,
  )

  let refractedMode: "shear" | "longitudinal"
  let refractedAngle: number | null
  let velocity: number

  if (wedgeAngleDeg >= criticals.firstCritical && wedgeAngleDeg < criticals.secondCritical) {
    // Only shear wave propagates
    refractedMode = "shear"
    refractedAngle = snellsLaw(wedgeAngleDeg, wedgeMat.longitudinalVelocity, testMat.shearVelocity)
    velocity = testMat.shearVelocity
  } else if (wedgeAngleDeg < criticals.firstCritical) {
    // Both modes propagate -- for weld inspection we typically want shear
    // Use shear by convention for angle beam weld inspection
    refractedMode = "shear"
    refractedAngle = snellsLaw(wedgeAngleDeg, wedgeMat.longitudinalVelocity, testMat.shearVelocity)
    velocity = testMat.shearVelocity
  } else {
    // Beyond second critical -- surface/creeping waves
    refractedMode = "shear"
    refractedAngle = 90
    velocity = testMat.shearVelocity
  }

  if (refractedAngle === null) {
    refractedAngle = 90
  }

  // Near field length in test material: N = D^2 * f / (4 * v) (mm)
  const D_m = elementSizeMm / 1000
  const f_Hz = frequencyMHz * 1e6
  const N_m = (D_m * D_m * f_Hz) / (4 * velocity)
  const nearFieldLength = N_m * 1000

  // Beam spread half-angle: sin(theta) = 1.22 * lambda / D
  const lambda_mm = (velocity / f_Hz) * 1000
  const sinBeamSpread = 1.22 * lambda_mm / elementSizeMm
  const beamSpreadHalfAngle = sinBeamSpread < 1 ? Math.asin(sinBeamSpread) * RAD_TO_DEG : 90

  return {
    wedgeAngle: wedgeAngleDeg,
    refractedAngle,
    frequency: frequencyMHz,
    elementSize: elementSizeMm,
    wedgeMaterial: wedgeMaterialKey,
    testMaterial: testMaterialKey,
    probeIndexOffset,
    refractedMode,
    nearFieldLength,
    beamSpreadHalfAngle,
  }
}

// ---------------------------------------------------------------------------
// Skip Distance Calculations
// ---------------------------------------------------------------------------

/**
 * Calculate skip distances and beam paths for an angle beam probe.
 *
 * The skip distance is the surface distance the beam travels in one complete
 * V-path (down and back up to the surface).
 *
 *   half-skip = thickness * tan(refracted_angle)
 *   full-skip = 2 * thickness * tan(refracted_angle)
 *   first_leg_path = thickness / cos(refracted_angle)
 */
export function calculateSkipGeometry(
  thickness: number,
  refractedAngleDeg: number,
  probeIndexOffset: number = 0,
): SkipGeometry {
  const angleRad = refractedAngleDeg * DEG_TO_RAD
  const tanAngle = Math.tan(angleRad)
  const cosAngle = Math.cos(angleRad)

  const halfSkip = thickness * tanAngle
  const fullSkip = 2 * thickness * tanAngle
  const firstLegPath = thickness / cosAngle
  const secondLegPath = firstLegPath // symmetric for flat plate
  const fullSkipPath = 2 * firstLegPath

  return {
    halfSkip,
    fullSkip,
    firstLegPath,
    secondLegPath,
    fullSkipPath,
    halfSkipDepth: thickness,
    beamExitPoint: probeIndexOffset,
  }
}

/**
 * Calculate flaw location from angle beam measurement data.
 *
 * Given a measured sound path (beam path) and the probe configuration,
 * determines the actual position of the reflector in the weld cross-section.
 *
 * For 1st leg (direct path):
 *   depth = soundPath * cos(angle)
 *   surface_distance = soundPath * sin(angle)
 *
 * For 2nd leg (one bounce):
 *   The beam has reflected off the back wall.
 *   reduced_depth = 2*T - soundPath*cos(angle)    where T = thickness
 *   surface_distance = soundPath * sin(angle)
 */
export function calculateFlawLocation(
  soundPath: number,
  refractedAngleDeg: number,
  thickness: number,
  probeOffset: number,
  probeSide: ProbeSide,
): FlawLocationResult {
  const angleRad = refractedAngleDeg * DEG_TO_RAD
  const cosAngle = Math.cos(angleRad)
  const sinAngle = Math.sin(angleRad)

  // Raw depth and surface distance from probe index
  const rawDepth = soundPath * cosAngle
  const surfaceDistance = soundPath * sinAngle

  // Determine which leg we are on
  let leg: 1 | 2
  let depth: number
  let reducedDepth: number

  if (rawDepth <= thickness) {
    // 1st leg -- direct path, beam going down
    leg = 1
    depth = rawDepth
    reducedDepth = depth
  } else {
    // 2nd leg -- beam has bounced off the back wall
    leg = 2
    // The reduced depth (from scanning surface) after reflection
    depth = 2 * thickness - rawDepth
    reducedDepth = depth
    // If depth goes negative, it means the beam has bounced past the entry surface
    if (depth < 0) {
      depth = -depth // It is now on a 3rd leg equivalent
    }
  }

  // Calculate offset from weld centerline
  // probeOffset is the distance from probe index to weld centerline
  // surfaceDistance is how far along the surface the beam has traveled
  let offsetFromCenterline: number
  if (probeSide === "near") {
    offsetFromCenterline = probeOffset - surfaceDistance
  } else {
    offsetFromCenterline = -(probeOffset - surfaceDistance)
  }

  return {
    depth,
    surfaceDistance,
    soundPath,
    leg,
    offsetFromCenterline,
    reducedDepth,
  }
}

/**
 * Calculate the required probe offset from weld centerline to inspect
 * a specific depth at a specific weld location.
 *
 * For 1st leg inspection at depth d:
 *   probeOffset = weldCenterOffset + d * tan(angle)
 *
 * For 2nd leg inspection at depth d:
 *   probeOffset = weldCenterOffset + (2*T - d) * tan(angle)
 */
export function calculateRequiredProbeOffset(
  targetDepth: number,
  targetCenterlineOffset: number,
  refractedAngleDeg: number,
  thickness: number,
  leg: 1 | 2,
): number {
  const tanAngle = Math.tan(refractedAngleDeg * DEG_TO_RAD)

  if (leg === 1) {
    return targetCenterlineOffset + targetDepth * tanAngle
  } else {
    return targetCenterlineOffset + (2 * thickness - targetDepth) * tanAngle
  }
}

// ---------------------------------------------------------------------------
// Weld Profile Geometry
// ---------------------------------------------------------------------------

/**
 * Create a standard V-groove weld profile.
 */
export function createVGrooveProfile(
  thickness: number,
  bevelAngleDeg: number = 30,
  rootGap: number = 2,
  rootFace: number = 2,
  capWidth?: number,
  capHeight: number = 2,
  rootPenetration: number = 1,
): WeldProfile {
  // Default cap width based on groove geometry
  const grooveWidth = 2 * (thickness - rootFace) * Math.tan(bevelAngleDeg * DEG_TO_RAD) + rootGap
  const effectiveCapWidth = capWidth ?? grooveWidth + 6 // 3mm overlap each side

  return {
    type: "v-groove",
    thickness,
    bevelAngle: bevelAngleDeg,
    rootGap,
    rootFace,
    capWidth: effectiveCapWidth,
    capHeight,
    rootPenetration,
    centerlineOffset: 0,
  }
}

/**
 * Create a U-groove weld profile.
 */
export function createUGrooveProfile(
  thickness: number,
  bevelAngleDeg: number = 10,
  rootGap: number = 0,
  rootFace: number = 3,
  grooveRadius: number = 6,
  capHeight: number = 2,
  rootPenetration: number = 1,
): WeldProfile {
  const grooveWidth = 2 * (thickness - rootFace) * Math.tan(bevelAngleDeg * DEG_TO_RAD) + 2 * grooveRadius
  return {
    type: "u-groove",
    thickness,
    bevelAngle: bevelAngleDeg,
    rootGap,
    rootFace,
    capWidth: grooveWidth + 6,
    capHeight,
    rootPenetration,
    grooveRadius,
    centerlineOffset: 0,
  }
}

/**
 * Create a double-V groove weld profile.
 */
export function createDoubleVProfile(
  thickness: number,
  bevelAngleDeg: number = 30,
  rootGap: number = 2,
  rootFace: number = 2,
  topGrooveDepthRatio: number = 0.67,
  capHeight: number = 2,
  rootPenetration: number = 1,
): WeldProfile {
  const topDepth = (thickness - rootFace) * topGrooveDepthRatio
  const grooveWidth = 2 * topDepth * Math.tan(bevelAngleDeg * DEG_TO_RAD) + rootGap
  return {
    type: "double-v",
    thickness,
    bevelAngle: bevelAngleDeg,
    rootGap,
    rootFace,
    capWidth: grooveWidth + 6,
    capHeight,
    rootPenetration,
    topGrooveDepthRatio,
    centerlineOffset: 0,
  }
}

/**
 * Create a J-groove weld profile.
 */
export function createJGrooveProfile(
  thickness: number,
  bevelAngleDeg: number = 25,
  rootGap: number = 2,
  rootFace: number = 3,
  grooveRadius: number = 8,
  jBevelSide: "left" | "right" = "left",
  capHeight: number = 2,
  rootPenetration: number = 1,
): WeldProfile {
  const grooveWidth = (thickness - rootFace) * Math.tan(bevelAngleDeg * DEG_TO_RAD) + grooveRadius + rootGap
  return {
    type: "j-groove",
    thickness,
    bevelAngle: bevelAngleDeg,
    rootGap,
    rootFace,
    capWidth: grooveWidth + 6,
    capHeight,
    rootPenetration,
    grooveRadius,
    jBevelSide,
    centerlineOffset: 0,
  }
}

/**
 * Get the weld groove polygon outline points for drawing.
 * Returns an array of {x, y} points describing the groove cross-section.
 * Origin (0,0) is at the weld centerline at the scanning (top) surface.
 * Positive y goes downward (into the material).
 */
export function getWeldProfileOutline(
  profile: WeldProfile,
): { x: number; y: number }[] {
  const T = profile.thickness
  const BA_rad = profile.bevelAngle * DEG_TO_RAD
  const RG = profile.rootGap
  const RF = profile.rootFace
  const CW = profile.capWidth
  const CH = profile.capHeight
  const RP = profile.rootPenetration

  const points: { x: number; y: number }[] = []

  switch (profile.type) {
    case "v-groove": {
      // Left plate surface
      points.push({ x: -CW / 2 - 20, y: 0 })
      // Left cap edge
      points.push({ x: -CW / 2, y: 0 })
      // Left cap top
      points.push({ x: -CW / 2 + 3, y: -CH })
      // Cap center (peak)
      points.push({ x: 0, y: -CH * 0.8 })
      // Right cap top
      points.push({ x: CW / 2 - 3, y: -CH })
      // Right cap edge
      points.push({ x: CW / 2, y: 0 })
      // Right plate surface
      points.push({ x: CW / 2 + 20, y: 0 })
      // Right plate bottom
      points.push({ x: CW / 2 + 20, y: T })
      // Right root
      points.push({ x: RG / 2, y: T })
      // Root penetration
      points.push({ x: RG / 4, y: T + RP })
      points.push({ x: -RG / 4, y: T + RP })
      // Left root
      points.push({ x: -RG / 2, y: T })
      // Left plate bottom
      points.push({ x: -CW / 2 - 20, y: T })
      break
    }
    case "double-v": {
      const topDepth = (T - RF) * (profile.topGrooveDepthRatio ?? 0.67)
      const botDepth = (T - RF) * (1 - (profile.topGrooveDepthRatio ?? 0.67))

      // Top groove
      points.push({ x: -CW / 2 - 20, y: 0 })
      points.push({ x: -CW / 2, y: 0 })
      points.push({ x: -CW / 2 + 3, y: -CH })
      points.push({ x: 0, y: -CH * 0.8 })
      points.push({ x: CW / 2 - 3, y: -CH })
      points.push({ x: CW / 2, y: 0 })
      points.push({ x: CW / 2 + 20, y: 0 })
      // Right plate bottom
      const botCapWidth = 2 * botDepth * Math.tan(BA_rad) + RG + 6
      points.push({ x: CW / 2 + 20, y: T })
      points.push({ x: botCapWidth / 2, y: T })
      points.push({ x: botCapWidth / 2 - 3, y: T + CH })
      points.push({ x: 0, y: T + CH * 0.8 })
      points.push({ x: -botCapWidth / 2 + 3, y: T + CH })
      points.push({ x: -botCapWidth / 2, y: T })
      points.push({ x: -CW / 2 - 20, y: T })
      break
    }
    case "u-groove": {
      const GR = profile.grooveRadius ?? 6
      points.push({ x: -CW / 2 - 20, y: 0 })
      points.push({ x: -CW / 2, y: 0 })
      points.push({ x: -CW / 2 + 3, y: -CH })
      points.push({ x: 0, y: -CH * 0.8 })
      points.push({ x: CW / 2 - 3, y: -CH })
      points.push({ x: CW / 2, y: 0 })
      points.push({ x: CW / 2 + 20, y: 0 })
      points.push({ x: CW / 2 + 20, y: T })
      // Root area with radius
      points.push({ x: GR, y: T })
      points.push({ x: GR / 2, y: T + RP })
      points.push({ x: -GR / 2, y: T + RP })
      points.push({ x: -GR, y: T })
      points.push({ x: -CW / 2 - 20, y: T })
      break
    }
    case "j-groove": {
      const GR = profile.grooveRadius ?? 8
      const isLeft = profile.jBevelSide === "left"
      points.push({ x: -CW / 2 - 20, y: 0 })
      points.push({ x: -CW / 2, y: 0 })
      points.push({ x: -CW / 2 + 3, y: -CH })
      points.push({ x: CW / 2 - 3, y: -CH })
      points.push({ x: CW / 2, y: 0 })
      points.push({ x: CW / 2 + 20, y: 0 })
      points.push({ x: CW / 2 + 20, y: T })
      // Root area -- J shape (bevel on one side, square on other)
      if (isLeft) {
        points.push({ x: GR / 2, y: T })
        points.push({ x: GR / 4, y: T + RP })
        points.push({ x: -GR / 4, y: T + RP })
        points.push({ x: -GR / 2, y: T })
      } else {
        points.push({ x: GR / 2, y: T })
        points.push({ x: GR / 4, y: T + RP })
        points.push({ x: -GR / 4, y: T + RP })
        points.push({ x: -GR / 2, y: T })
      }
      points.push({ x: -CW / 2 - 20, y: T })
      break
    }
  }

  return points
}

/**
 * Get the bevel line (fusion line) path for the weld groove.
 * Returns separate left and right bevel lines.
 */
export function getWeldBevelLines(
  profile: WeldProfile,
): { left: { x: number; y: number }[]; right: { x: number; y: number }[] } {
  const T = profile.thickness
  const BA_rad = profile.bevelAngle * DEG_TO_RAD
  const RG = profile.rootGap
  const RF = profile.rootFace

  const tanBA = Math.tan(BA_rad)

  switch (profile.type) {
    case "v-groove": {
      const topWidth = (T - RF) * tanBA
      return {
        left: [
          { x: -RG / 2, y: T - RF },
          { x: -(RG / 2 + topWidth), y: 0 },
        ],
        right: [
          { x: RG / 2, y: T - RF },
          { x: RG / 2 + topWidth, y: 0 },
        ],
      }
    }
    case "double-v": {
      const topRatio = profile.topGrooveDepthRatio ?? 0.67
      const topDepth = (T - RF) * topRatio
      const botDepth = (T - RF) * (1 - topRatio)
      const topWidth = topDepth * tanBA
      const botWidth = botDepth * tanBA
      const midY = T - RF - botDepth

      return {
        left: [
          { x: -(RG / 2 + topWidth), y: 0 },
          { x: -RG / 2, y: topDepth },
          { x: -(RG / 2 + botWidth), y: T },
        ],
        right: [
          { x: RG / 2 + topWidth, y: 0 },
          { x: RG / 2, y: topDepth },
          { x: RG / 2 + botWidth, y: T },
        ],
      }
    }
    case "u-groove": {
      const GR = profile.grooveRadius ?? 6
      const topWidth = (T - RF - GR) * tanBA + GR
      return {
        left: [
          { x: -GR, y: T - RF },
          { x: -topWidth, y: 0 },
        ],
        right: [
          { x: GR, y: T - RF },
          { x: topWidth, y: 0 },
        ],
      }
    }
    case "j-groove": {
      const GR = profile.grooveRadius ?? 8
      const topWidth = (T - RF) * tanBA
      const isLeft = profile.jBevelSide === "left"
      if (isLeft) {
        return {
          left: [
            { x: -RG / 2, y: T - RF },
            { x: -(RG / 2 + topWidth), y: 0 },
          ],
          right: [
            { x: RG / 2, y: T - RF },
            { x: RG / 2, y: 0 },
          ],
        }
      } else {
        return {
          left: [
            { x: -RG / 2, y: T - RF },
            { x: -RG / 2, y: 0 },
          ],
          right: [
            { x: RG / 2, y: T - RF },
            { x: RG / 2 + topWidth, y: 0 },
          ],
        }
      }
    }
    default:
      return { left: [], right: [] }
  }
}

// ---------------------------------------------------------------------------
// HAZ (Heat Affected Zone) Modelling
// ---------------------------------------------------------------------------

/**
 * Calculate HAZ properties based on material type and welding process.
 */
export function calculateHAZProperties(
  baseMaterialKey: string,
  weldProcess: "SMAW" | "GMAW" | "GTAW" | "SAW" | "FCAW" = "SMAW",
  heatInput: "low" | "medium" | "high" = "medium",
): HAZProperties {
  const baseMat = MATERIAL_DATABASE[baseMaterialKey]
  if (!baseMat) {
    return {
      width: 3,
      velocityFactor: 1.0,
      attenuationFactor: 1.2,
      grainSizeFactor: 1.5,
      impedanceFactor: 1.0,
      beamSkewing: false,
      skewAngleDeg: 0,
    }
  }

  // HAZ width depends on heat input and material thermal conductivity
  const heatInputFactors = { low: 0.6, medium: 1.0, high: 1.5 }
  const processFactors: Record<string, number> = {
    SMAW: 1.0, GMAW: 0.8, GTAW: 0.7, SAW: 1.3, FCAW: 1.1,
  }
  const hiFactor = heatInputFactors[heatInput]
  const procFactor = processFactors[weldProcess] ?? 1.0
  const baseHAZWidth = 3.0 // mm base width

  const width = baseHAZWidth * hiFactor * procFactor

  // Material-specific HAZ effects
  let velocityFactor = 1.0
  let attenuationFactor = 1.2
  let grainSizeFactor = 1.5
  let impedanceFactor = 1.0
  let beamSkewing = false
  let skewAngleDeg = 0

  switch (baseMaterialKey) {
    case "steel":
    case "stainless-steel":
      velocityFactor = 0.98 + hiFactor * 0.01 // slight velocity change
      attenuationFactor = 1.2 + hiFactor * 0.2 // moderate attenuation increase
      grainSizeFactor = 1.5 + hiFactor * 0.5
      impedanceFactor = velocityFactor // density stays same, impedance tracks velocity
      break
    case "stainless-steel":
      velocityFactor = 0.96
      attenuationFactor = 1.5 + hiFactor * 0.5 // austenitic steels have larger grain effects
      grainSizeFactor = 2.0 + hiFactor * 1.0
      impedanceFactor = 0.97
      beamSkewing = true
      skewAngleDeg = 2 + hiFactor * 2 // columnar grains cause beam skewing
      break
    case "aluminum":
      velocityFactor = 1.01 // aluminum HAZ can soften (over-aging)
      attenuationFactor = 1.1
      grainSizeFactor = 1.3
      break
    case "titanium":
      velocityFactor = 0.97
      attenuationFactor = 1.3
      grainSizeFactor = 2.0
      break
    case "inconel":
      velocityFactor = 0.95
      attenuationFactor = 1.8
      grainSizeFactor = 2.5
      beamSkewing = true
      skewAngleDeg = 3
      break
  }

  return {
    width,
    velocityFactor,
    attenuationFactor,
    grainSizeFactor,
    impedanceFactor,
    beamSkewing,
    skewAngleDeg,
  }
}

/**
 * Get the HAZ boundary polygon for drawing on the weld cross-section.
 * Returns points that outline the HAZ region on both sides of the weld.
 */
export function getHAZBoundary(
  profile: WeldProfile,
  hazProps: HAZProperties,
): { left: { x: number; y: number }[]; right: { x: number; y: number }[] } {
  const bevels = getWeldBevelLines(profile)
  const w = hazProps.width

  // Offset the bevel lines outward by the HAZ width
  const offsetLine = (
    line: { x: number; y: number }[],
    direction: number, // +1 = right, -1 = left
  ): { x: number; y: number }[] => {
    return line.map((p) => ({
      x: p.x + direction * w,
      y: p.y,
    }))
  }

  return {
    left: offsetLine(bevels.left, -1),
    right: offsetLine(bevels.right, 1),
  }
}

// ---------------------------------------------------------------------------
// Common Weld Flaw Models
// ---------------------------------------------------------------------------

/**
 * Create a lack-of-fusion (LOF) flaw.
 * LOF occurs along the weld bevel (fusion line). It is a planar flaw that
 * produces strong specular reflections when the beam is perpendicular to its face.
 */
export function createLackOfFusion(
  id: string,
  depth: number,
  offsetFromCenterline: number,
  heightMm: number = 3,
  lengthMm: number = 15,
  bevelAngleDeg: number = 30,
): WeldFlaw {
  // LOF is oriented along the bevel face
  // Optimal detection angle = 90 - bevelAngle (for perpendicular incidence)
  const optimalAngle = 90 - bevelAngleDeg
  return {
    id,
    type: "lack-of-fusion",
    description: `Lack of sidewall fusion at ${depth.toFixed(1)}mm depth along bevel face`,
    depth,
    offsetFromCenterline,
    heightMm,
    lengthMm,
    widthMm: 0.1, // planar flaw -- essentially zero width
    tiltAngle: bevelAngleDeg, // tilted along bevel
    skewAngle: 0,
    reflectivityDb: -2, // strong specular reflection when hit perpendicularly
    orientationSensitive: true, // very orientation dependent -- planar flaw
    diffuseEcho: false,
    optimalDetectionAngles: [optimalAngle, optimalAngle + 10, optimalAngle - 10],
    acceptanceResult: "reject",
  }
}

/**
 * Create a lack-of-penetration (LOP) flaw.
 * LOP occurs at the weld root where the root face has not been fully melted.
 */
export function createLackOfPenetration(
  id: string,
  thickness: number,
  rootFace: number = 2,
  lengthMm: number = 25,
): WeldFlaw {
  const depth = thickness - rootFace / 2
  return {
    id,
    type: "lack-of-penetration",
    description: `Lack of root penetration at ${depth.toFixed(1)}mm depth`,
    depth,
    offsetFromCenterline: 0,
    heightMm: rootFace,
    lengthMm,
    widthMm: 0.5,
    tiltAngle: 0, // essentially vertical at root
    skewAngle: 0,
    reflectivityDb: -4,
    orientationSensitive: true,
    diffuseEcho: false,
    optimalDetectionAngles: [45, 60, 70],
    acceptanceResult: "reject",
  }
}

/**
 * Create a porosity cluster.
 * Porosity consists of small spherical voids that produce diffuse, scattered echoes.
 */
export function createPorosity(
  id: string,
  depth: number,
  offsetFromCenterline: number,
  clusterDiameterMm: number = 8,
  lengthMm: number = 20,
): WeldFlaw {
  return {
    id,
    type: "porosity",
    description: `Porosity cluster at ${depth.toFixed(1)}mm depth, ${clusterDiameterMm.toFixed(0)}mm extent`,
    depth,
    offsetFromCenterline,
    heightMm: clusterDiameterMm,
    lengthMm,
    widthMm: clusterDiameterMm,
    tiltAngle: 0,
    skewAngle: 0,
    reflectivityDb: -14, // relatively low reflectivity, scattered
    orientationSensitive: false, // volumetric -- not orientation sensitive
    diffuseEcho: true,
    optimalDetectionAngles: [45, 60, 70], // detectable from any angle
    acceptanceResult: "evaluate",
  }
}

/**
 * Create a slag inclusion.
 * Slag inclusions are irregular, non-metallic inclusions with moderate reflectivity.
 */
export function createSlagInclusion(
  id: string,
  depth: number,
  offsetFromCenterline: number,
  heightMm: number = 4,
  lengthMm: number = 15,
): WeldFlaw {
  return {
    id,
    type: "slag-inclusion",
    description: `Slag inclusion at ${depth.toFixed(1)}mm depth`,
    depth,
    offsetFromCenterline,
    heightMm,
    lengthMm,
    widthMm: 2,
    tiltAngle: 0,
    skewAngle: 0,
    reflectivityDb: -10, // lower reflectivity than cracks
    orientationSensitive: false, // somewhat orientation independent
    diffuseEcho: true, // irregular surface gives diffuse echo
    optimalDetectionAngles: [45, 60, 70],
    acceptanceResult: "reject",
  }
}

/**
 * Create a transverse crack.
 * Perpendicular to the weld axis. Produces strong specular reflection from
 * longitudinal scanning.
 */
export function createTransverseCrack(
  id: string,
  depth: number,
  offsetFromCenterline: number,
  heightMm: number = 5,
  lengthMm: number = 3, // short in axial direction
): WeldFlaw {
  return {
    id,
    type: "transverse-crack",
    description: `Transverse crack at ${depth.toFixed(1)}mm depth`,
    depth,
    offsetFromCenterline,
    heightMm,
    lengthMm,
    widthMm: 0.05, // very tight crack
    tiltAngle: 0,
    skewAngle: 90, // perpendicular to weld axis
    reflectivityDb: 2, // strong reflector (tight crack, good specular)
    orientationSensitive: true,
    diffuseEcho: false,
    optimalDetectionAngles: [45, 60, 70], // detected with longitudinal scanning
    acceptanceResult: "reject",
  }
}

/**
 * Create a longitudinal crack.
 * Parallel to the weld axis. Detected with transverse scanning.
 */
export function createLongitudinalCrack(
  id: string,
  depth: number,
  offsetFromCenterline: number,
  heightMm: number = 5,
  lengthMm: number = 25,
): WeldFlaw {
  return {
    id,
    type: "longitudinal-crack",
    description: `Longitudinal crack at ${depth.toFixed(1)}mm depth`,
    depth,
    offsetFromCenterline,
    heightMm,
    lengthMm,
    widthMm: 0.05,
    tiltAngle: 0,
    skewAngle: 0, // parallel to weld axis
    reflectivityDb: 2,
    orientationSensitive: true,
    diffuseEcho: false,
    optimalDetectionAngles: [45, 60, 70], // detected with transverse scanning
    acceptanceResult: "reject",
  }
}

/**
 * Create a root undercut flaw.
 * A geometric notch at the weld root that acts as a sharp reflector.
 */
export function createRootUndercut(
  id: string,
  thickness: number,
  undercutDepth: number = 1,
  lengthMm: number = 30,
  side: "left" | "right" = "left",
): WeldFlaw {
  const offset = side === "left" ? -3 : 3
  return {
    id,
    type: "root-undercut",
    description: `Root undercut on ${side} side, ${undercutDepth.toFixed(1)}mm deep`,
    depth: thickness,
    offsetFromCenterline: offset,
    heightMm: undercutDepth,
    lengthMm,
    widthMm: undercutDepth * 0.5,
    tiltAngle: 45,
    skewAngle: 0,
    reflectivityDb: -6,
    orientationSensitive: true,
    diffuseEcho: false,
    optimalDetectionAngles: [60, 70],
    acceptanceResult: "evaluate",
  }
}

// ---------------------------------------------------------------------------
// Weld Flaw Echo Simulation
// ---------------------------------------------------------------------------

/**
 * Calculate the echo amplitude from a weld flaw given the probe configuration
 * and scan position.
 *
 * Models:
 *   - Distance amplitude (beam path loss)
 *   - Orientation factor (angle between beam and flaw normal)
 *   - Flaw type echo character (specular vs diffuse)
 *   - HAZ attenuation if beam passes through HAZ
 *
 * Returns amplitude in dB relative to DAC reference.
 */
export function calculateFlawEchoAmplitude(
  flaw: WeldFlaw,
  angleBeam: AngleBeamConfig,
  scanPos: WeldScanPosition,
  thickness: number,
  hazProps?: HAZProperties,
): {
  amplitudeDb: number
  soundPath: number
  detectable: boolean
  echoCharacter: "specular" | "diffuse" | "tip-diffraction"
} {
  // Calculate sound path from probe to flaw
  const flawLocation = calculateFlawLocation(
    0, // placeholder; we reverse-calculate
    angleBeam.refractedAngle,
    thickness,
    scanPos.probeOffset,
    scanPos.side,
  )

  // Sound path to flaw
  const angleRad = angleBeam.refractedAngle * DEG_TO_RAD
  const cosAngle = Math.cos(angleRad)
  const sinAngle = Math.sin(angleRad)

  // Calculate horizontal distance from probe to flaw
  const horizontalToFlaw = Math.abs(scanPos.probeOffset - flaw.offsetFromCenterline)

  let soundPath: number
  let leg: 1 | 2

  // Determine if 1st or 2nd leg reaches the flaw
  const firstLegSurfaceDist = flaw.depth * Math.tan(angleRad)

  if (Math.abs(horizontalToFlaw - firstLegSurfaceDist) < 5) {
    // 1st leg can reach the flaw
    leg = 1
    soundPath = flaw.depth / cosAngle
  } else {
    // 2nd leg
    leg = 2
    const effectiveDepth = 2 * thickness - flaw.depth
    soundPath = effectiveDepth / cosAngle
  }

  // Base reflectivity from flaw type
  let amplitudeDb = flaw.reflectivityDb

  // Distance amplitude correction (simplified beam spread loss)
  // Reference at 1 skip distance
  const refPath = thickness / cosAngle
  if (soundPath > 0 && refPath > 0) {
    const distanceCorrectionDb = -20 * Math.log10(soundPath / refPath)
    amplitudeDb += distanceCorrectionDb
  }

  // Orientation factor for planar flaws
  let echoCharacter: "specular" | "diffuse" | "tip-diffraction" = flaw.diffuseEcho ? "diffuse" : "specular"

  if (flaw.orientationSensitive) {
    // Calculate angle of incidence on the flaw
    // For a flaw tilted at tiltAngle from vertical:
    //   The normal to the flaw face is at (90 - tiltAngle) from horizontal
    //   The beam is at refractedAngle from vertical
    // For specular reflection, beam must hit at angle = tiltAngle to flaw normal
    const beamAngleFromHorizontal = 90 - angleBeam.refractedAngle
    const flawNormalFromHorizontal = 90 - flaw.tiltAngle
    const incidenceAngle = Math.abs(beamAngleFromHorizontal - flawNormalFromHorizontal)

    if (incidenceAngle < 10) {
      // Near-normal incidence: strong specular reflection
      amplitudeDb += 6 // boost for optimal orientation
      echoCharacter = "specular"
    } else if (incidenceAngle < 25) {
      // Moderate misalignment: reduced but still detectable
      const orientationLoss = -(incidenceAngle - 10) * 0.8
      amplitudeDb += orientationLoss
      echoCharacter = "specular"
    } else if (incidenceAngle < 45) {
      // Large misalignment: may see tip diffraction only
      amplitudeDb -= 20
      echoCharacter = "tip-diffraction"
    } else {
      // Very poor orientation: unlikely to detect
      amplitudeDb -= 40
      echoCharacter = "tip-diffraction"
    }
  }

  // HAZ attenuation: extra loss if beam passes through HAZ
  if (hazProps) {
    const hazExtraAttenuation = (hazProps.attenuationFactor - 1.0) * 2 // dB extra loss per pass
    amplitudeDb -= hazExtraAttenuation
  }

  // Skew angle effect for transverse flaws during transverse scan
  if (flaw.skewAngle > 45 && scanPos.scanDirection === "transverse") {
    // Transverse crack during transverse scan -- good detection
    amplitudeDb += 3
  } else if (flaw.skewAngle > 45 && scanPos.scanDirection === "longitudinal") {
    // Transverse crack during longitudinal scan -- optimal
    amplitudeDb += 6
  }

  // Detectable threshold: typically -6 dB below recording level
  const detectable = amplitudeDb > -20

  return {
    amplitudeDb,
    soundPath,
    detectable,
    echoCharacter,
  }
}

// ---------------------------------------------------------------------------
// Geometric Echo Calculation
// ---------------------------------------------------------------------------

/**
 * Calculate expected geometric echoes from the weld geometry.
 * These are echoes from the physical features of the weld (root, cap, fusion line)
 * that may be confused with flaw echoes.
 */
export function calculateGeometricEchoes(
  profile: WeldProfile,
  angleBeam: AngleBeamConfig,
  scanPos: WeldScanPosition,
): GeometricEcho[] {
  const echoes: GeometricEcho[] = []
  const T = profile.thickness
  const angleRad = angleBeam.refractedAngle * DEG_TO_RAD
  const cosAngle = Math.cos(angleRad)
  const sinAngle = Math.sin(angleRad)
  const tanAngle = Math.tan(angleRad)

  // Root echo
  // The root gap/root face acts as a geometric reflector
  const rootSoundPath = T / cosAngle
  const rootSurfaceOffset = T * tanAngle

  if (Math.abs(scanPos.probeOffset - rootSurfaceOffset) < 10) {
    echoes.push({
      source: "root",
      soundPath: rootSoundPath,
      amplitudeDb: -8,
      depth: T,
      surfaceOffset: rootSurfaceOffset,
      description: "Root geometry echo from weld root face/gap",
      falseCallRisk: true,
    })
  }

  // Cap echo (2nd leg)
  // The weld cap reinforcement can reflect the beam on the 2nd leg
  const capSurfaceOffset = 2 * T * tanAngle
  const capSoundPath = 2 * T / cosAngle
  if (
    Math.abs(scanPos.probeOffset - capSurfaceOffset) < profile.capWidth / 2 + 5
  ) {
    echoes.push({
      source: "cap",
      soundPath: capSoundPath,
      amplitudeDb: -12,
      depth: 0, // at surface
      surfaceOffset: capSurfaceOffset,
      description: "Weld cap geometry echo from reinforcement",
      falseCallRisk: true,
    })
  }

  // Fusion line echo
  // The weld-parent material boundary can produce a weak echo
  // due to acoustic impedance difference (different grain structure)
  const bevels = getWeldBevelLines(profile)
  for (const bevelSide of [bevels.left, bevels.right]) {
    if (bevelSide.length >= 2) {
      // Approximate fusion line as a straight reflector
      const midY = (bevelSide[0].y + bevelSide[1].y) / 2
      const midX = (bevelSide[0].x + bevelSide[1].x) / 2
      const fusionSoundPath = midY / cosAngle
      const fusionSurfaceOffset = midY * tanAngle

      if (Math.abs(scanPos.probeOffset - fusionSurfaceOffset) < 10) {
        echoes.push({
          source: "fusion-line",
          soundPath: fusionSoundPath,
          amplitudeDb: -18,
          depth: midY,
          surfaceOffset: fusionSurfaceOffset,
          description: "Weld fusion line boundary echo (grain structure difference)",
          falseCallRisk: false,
        })
      }
    }
  }

  // Root penetration echo (if there is root protrusion)
  if (profile.rootPenetration > 0.5) {
    echoes.push({
      source: "root",
      soundPath: rootSoundPath * 1.02,
      amplitudeDb: -10,
      depth: T + profile.rootPenetration,
      surfaceOffset: rootSurfaceOffset,
      description: "Root penetration bead echo",
      falseCallRisk: true,
    })
  }

  return echoes
}

// ---------------------------------------------------------------------------
// Scanning Pattern Definitions
// ---------------------------------------------------------------------------

/**
 * Generate recommended scanning patterns for a given weld profile.
 */
export function generateScanPatterns(
  profile: WeldProfile,
  angleBeam: AngleBeamConfig,
): ScanPattern[] {
  const T = profile.thickness
  const skip = calculateSkipGeometry(T, angleBeam.refractedAngle)
  const patterns: ScanPattern[] = []

  // 1. Transverse scan from near side -- primary scan for longitudinal flaws
  patterns.push({
    name: "Transverse Scan (Near Side)",
    direction: "transverse",
    probeAngles: [angleBeam.refractedAngle],
    minOffset: skip.halfSkip * 0.3,
    maxOffset: skip.fullSkip * 1.2,
    bothSides: false,
    detectsFlaws: [
      "lack-of-fusion",
      "lack-of-penetration",
      "longitudinal-crack",
      "slag-inclusion",
      "porosity",
    ],
    notes: "Probe perpendicular to weld axis, scanning toward and away from weld. " +
      "Covers 1st and 2nd leg inspection. Primary scan for volumetric and sidewall fusion defects.",
  })

  // 2. Transverse scan from far side
  patterns.push({
    name: "Transverse Scan (Far Side)",
    direction: "transverse",
    probeAngles: [angleBeam.refractedAngle],
    minOffset: skip.halfSkip * 0.3,
    maxOffset: skip.fullSkip * 1.2,
    bothSides: true,
    detectsFlaws: [
      "lack-of-fusion",
      "lack-of-penetration",
      "longitudinal-crack",
    ],
    notes: "Same as near side but from opposite side of weld. Essential to detect " +
      "orientation-dependent flaws (LOF) that may not reflect back from one direction.",
  })

  // 3. Longitudinal scan -- for transverse flaws
  patterns.push({
    name: "Longitudinal Scan",
    direction: "longitudinal",
    probeAngles: [angleBeam.refractedAngle],
    minOffset: skip.halfSkip * 0.5,
    maxOffset: skip.halfSkip * 1.5,
    bothSides: false,
    detectsFlaws: [
      "transverse-crack",
      "hot-crack",
      "hydrogen-crack",
    ],
    notes: "Probe parallel to weld axis, beam directed into weld at fixed offset. " +
      "Detects transverse cracks and defects perpendicular to the weld axis.",
  })

  // 4. Tandem scan -- for vertical planar flaws
  patterns.push({
    name: "Tandem Scan",
    direction: "tandem",
    probeAngles: [45, 60],
    minOffset: skip.fullSkip * 0.8,
    maxOffset: skip.fullSkip * 1.5,
    bothSides: true,
    detectsFlaws: [
      "lack-of-fusion",
      "longitudinal-crack",
    ],
    notes: "Two probes in tandem: transmitter bounces beam off backwall to receiver. " +
      "Excellent for detecting vertical planar flaws (LOF, cracks) that are poorly " +
      "oriented for single-probe detection.",
  })

  return patterns
}

/**
 * Calculate the beam path polyline for drawing on the weld cross-section.
 * Returns an array of {x, y} points from probe index to the specified extent.
 *
 * @param scanPos - Current probe scan position
 * @param angleBeam - Angle beam configuration
 * @param thickness - Plate thickness
 * @param maxLegs - Maximum number of legs to draw (1, 2, or 3)
 * @returns Array of {x, y} points for drawing the beam center path
 */
export function calculateBeamPathPoints(
  probeOffset: number,
  refractedAngleDeg: number,
  thickness: number,
  maxLegs: number = 2,
): { x: number; y: number }[] {
  const angleRad = refractedAngleDeg * DEG_TO_RAD
  const tanAngle = Math.tan(angleRad)
  const points: { x: number; y: number }[] = []

  // Start at probe position on surface (y = 0)
  let currentX = probeOffset
  let currentY = 0
  points.push({ x: currentX, y: currentY })

  for (let leg = 0; leg < maxLegs; leg++) {
    if (leg % 2 === 0) {
      // Going down (toward backwall)
      const nextX = currentX - thickness * tanAngle
      const nextY = thickness
      points.push({ x: nextX, y: nextY })
      currentX = nextX
      currentY = nextY
    } else {
      // Going up (toward scanning surface)
      const nextX = currentX - thickness * tanAngle
      const nextY = 0
      points.push({ x: nextX, y: nextY })
      currentX = nextX
      currentY = nextY
    }
  }

  return points
}

/**
 * Calculate beam spread cone points for visualization.
 * Returns left and right edge points of the beam cone.
 */
export function calculateBeamSpreadCone(
  probeOffset: number,
  refractedAngleDeg: number,
  beamSpreadHalfAngleDeg: number,
  thickness: number,
  maxLegs: number = 2,
): { left: { x: number; y: number }[]; right: { x: number; y: number }[] } {
  const leftAngle = refractedAngleDeg - beamSpreadHalfAngleDeg
  const rightAngle = refractedAngleDeg + beamSpreadHalfAngleDeg

  return {
    left: calculateBeamPathPoints(probeOffset, leftAngle, thickness, maxLegs),
    right: calculateBeamPathPoints(probeOffset, rightAngle, thickness, maxLegs),
  }
}

// ---------------------------------------------------------------------------
// Coverage Calculation
// ---------------------------------------------------------------------------

/**
 * Calculate the inspected volume coverage for a set of scan positions.
 * Returns a coverage grid (2D array) where each cell is 0-1 indicating coverage.
 */
export function calculateWeldCoverage(
  scanPositions: WeldScanPosition[],
  angleBeam: AngleBeamConfig,
  profile: WeldProfile,
  gridResolutionMm: number = 1,
): {
  grid: number[][]
  widthCells: number
  depthCells: number
  coveragePercent: number
  weldZoneCoveragePercent: number
} {
  const T = profile.thickness
  const halfWidth = profile.capWidth / 2 + 20 // extend beyond weld
  const widthCells = Math.ceil((2 * halfWidth) / gridResolutionMm)
  const depthCells = Math.ceil(T / gridResolutionMm)

  // Initialize grid
  const grid: number[][] = Array.from({ length: depthCells }, () =>
    new Array(widthCells).fill(0),
  )

  const angleRad = angleBeam.refractedAngle * DEG_TO_RAD
  const cosAngle = Math.cos(angleRad)
  const sinAngle = Math.sin(angleRad)
  const beamSpreadRad = angleBeam.beamSpreadHalfAngle * DEG_TO_RAD

  for (const pos of scanPositions) {
    // Calculate beam path coverage
    const beamPathPoints = calculateBeamPathPoints(
      pos.probeOffset * (pos.side === "far" ? -1 : 1),
      angleBeam.refractedAngle,
      T,
      2,
    )

    // Mark cells along the beam path (with beam width)
    for (let i = 0; i < beamPathPoints.length - 1; i++) {
      const p1 = beamPathPoints[i]
      const p2 = beamPathPoints[i + 1]

      // Walk along the segment
      const segLength = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2)
      const steps = Math.ceil(segLength / (gridResolutionMm * 0.5))

      for (let s = 0; s <= steps; s++) {
        const t = s / steps
        const x = p1.x + t * (p2.x - p1.x)
        const y = p1.y + t * (p2.y - p1.y)
        const pathDist = segLength * t

        // Beam width at this distance
        const beamWidth = 2 * pathDist * Math.tan(beamSpreadRad) + angleBeam.elementSize
        const halfBeamWidth = beamWidth / 2

        // Mark cells within beam width
        const cellX0 = Math.floor((x - halfBeamWidth + halfWidth) / gridResolutionMm)
        const cellX1 = Math.ceil((x + halfBeamWidth + halfWidth) / gridResolutionMm)
        const cellY = Math.floor(y / gridResolutionMm)

        if (cellY >= 0 && cellY < depthCells) {
          for (let cx = Math.max(0, cellX0); cx < Math.min(widthCells, cellX1); cx++) {
            grid[cellY][cx] = Math.min(1, grid[cellY][cx] + 0.3)
          }
        }
      }
    }
  }

  // Calculate overall coverage
  let coveredCells = 0
  let totalCells = widthCells * depthCells
  for (const row of grid) {
    for (const cell of row) {
      if (cell > 0.1) coveredCells++
    }
  }

  // Calculate weld zone coverage (only cells within the weld volume)
  let weldCoveredCells = 0
  let weldTotalCells = 0
  const weldHalfWidth = profile.capWidth / 2
  const weldX0 = Math.floor((halfWidth - weldHalfWidth) / gridResolutionMm)
  const weldX1 = Math.ceil((halfWidth + weldHalfWidth) / gridResolutionMm)

  for (let y = 0; y < depthCells; y++) {
    for (let x = weldX0; x < Math.min(widthCells, weldX1); x++) {
      weldTotalCells++
      if (grid[y][x] > 0.1) weldCoveredCells++
    }
  }

  return {
    grid,
    widthCells,
    depthCells,
    coveragePercent: totalCells > 0 ? (coveredCells / totalCells) * 100 : 0,
    weldZoneCoveragePercent: weldTotalCells > 0 ? (weldCoveredCells / weldTotalCells) * 100 : 0,
  }
}

// ---------------------------------------------------------------------------
// Acceptance Criteria
// ---------------------------------------------------------------------------

/**
 * Evaluate a flaw against acceptance criteria per the specified standard.
 */
export function evaluateAcceptanceCriteria(
  flaw: WeldFlaw,
  standard: AcceptanceStandard,
  thickness: number,
  echoAmplitudeDb: number,
): AcceptanceCriteriaResult {
  switch (standard) {
    case "ASME-V-Art4":
      return evaluateASME(flaw, thickness, echoAmplitudeDb)
    case "EN-17640":
      return evaluateEN17640(flaw, thickness, echoAmplitudeDb)
    case "AWS-D1.1":
      return evaluateAWSD11(flaw, thickness, echoAmplitudeDb)
    default:
      return evaluateASME(flaw, thickness, echoAmplitudeDb)
  }
}

/**
 * ASME Section V Article 4 evaluation.
 *
 * Key rules:
 *   - Indications that exceed the reference level (DAC) require evaluation
 *   - No cracks or lack of fusion regardless of size
 *   - Linear indications: length > T or 3/4 inch, whichever is less
 *   - Rounded indications: evaluate per Figure T-434.2.1
 */
function evaluateASME(
  flaw: WeldFlaw,
  thickness: number,
  echoAmplitudeDb: number,
): AcceptanceCriteriaResult {
  // Recording level: all indications >= 50% DAC (-6 dB from reference)
  const recordingLevel = -6
  // Evaluation level: all indications >= DAC (0 dB reference)
  const evaluationLevel = 0

  // Rejection criteria
  let disposition: "accept" | "reject" | "evaluate" = "accept"
  let governingRule = ""
  let reasoning = ""

  // Any crack or LOF is rejectable regardless of size
  if (
    flaw.type === "lack-of-fusion" ||
    flaw.type === "longitudinal-crack" ||
    flaw.type === "transverse-crack" ||
    flaw.type === "hot-crack" ||
    flaw.type === "hydrogen-crack"
  ) {
    disposition = "reject"
    governingRule = "ASME V T-434.3 - Cracks and lack of fusion"
    reasoning = "Cracks, lack of fusion, and incomplete penetration are rejectable " +
      "indications regardless of length or amplitude per ASME V Article 4."
  } else if (flaw.type === "lack-of-penetration") {
    disposition = "reject"
    governingRule = "ASME V T-434.3 - Lack of penetration"
    reasoning = "Incomplete penetration is rejectable regardless of size."
  } else if (echoAmplitudeDb >= evaluationLevel) {
    // Linear vs rounded indication
    const maxLinearLength = Math.min(thickness, 19) // T or 3/4 inch
    if (flaw.lengthMm > maxLinearLength) {
      disposition = "reject"
      governingRule = "ASME V T-434.2 - Linear indication exceeds allowable length"
      reasoning = `Linear indication length (${flaw.lengthMm.toFixed(1)}mm) exceeds ` +
        `maximum allowable (${maxLinearLength.toFixed(1)}mm).`
    } else if (flaw.heightMm > thickness / 4) {
      disposition = "reject"
      governingRule = "ASME V T-434.2 - Indication height exceeds T/4"
      reasoning = `Indication height (${flaw.heightMm.toFixed(1)}mm) exceeds T/4 (${(thickness / 4).toFixed(1)}mm).`
    } else {
      disposition = "evaluate"
      governingRule = "ASME V T-434.2 - Indication within limits, evaluate disposition"
      reasoning = "Indication is above recording level but within size limits. " +
        "Evaluate based on cumulative length and proximity to other indications."
    }
  } else if (echoAmplitudeDb >= recordingLevel) {
    disposition = "evaluate"
    governingRule = "ASME V T-434.1 - Above recording level"
    reasoning = "Indication exceeds recording level (50% DAC). Record and evaluate."
  } else {
    disposition = "accept"
    governingRule = "ASME V T-434.1 - Below recording level"
    reasoning = "Indication is below recording level (50% DAC). No action required."
  }

  return {
    standard: "ASME-V-Art4",
    disposition,
    maxAllowableLength: Math.min(thickness, 19),
    maxAllowableHeight: thickness / 4,
    recordingLevel: -6,
    rejectionLevel: 0,
    governingRule,
    reasoning,
  }
}

/**
 * EN 17640 evaluation (formerly EN 1712/1714).
 *
 * Uses testing levels (A, B, C, D) with different stringency.
 * Evaluation is based on echo amplitude relative to reference level
 * and flaw characterization.
 */
function evaluateEN17640(
  flaw: WeldFlaw,
  thickness: number,
  echoAmplitudeDb: number,
): AcceptanceCriteriaResult {
  // Testing level B is the standard level
  // Recording level: reference level minus 4 dB
  const recordingLevel = -4
  // Evaluation level: reference level (0 dB)
  const evaluationLevel = 0

  let disposition: "accept" | "reject" | "evaluate" = "accept"
  let governingRule = ""
  let reasoning = ""

  // Planar indications (cracks, LOF) are always rejectable at evaluation level
  if (
    flaw.type === "lack-of-fusion" ||
    flaw.type === "lack-of-penetration" ||
    flaw.type === "longitudinal-crack" ||
    flaw.type === "transverse-crack"
  ) {
    if (echoAmplitudeDb >= recordingLevel) {
      disposition = "reject"
      governingRule = "EN 17640 Level B - Planar indication"
      reasoning = "Planar indications (cracks, LOF, LOP) exceeding recording level " +
        "are rejectable under EN 17640 Level B."
    }
  } else if (echoAmplitudeDb >= evaluationLevel) {
    const maxLength = Math.min(thickness, 25)
    if (flaw.lengthMm > maxLength) {
      disposition = "reject"
      governingRule = "EN 17640 Level B - Excessive length"
      reasoning = `Indication length (${flaw.lengthMm.toFixed(1)}mm) exceeds maximum ` +
        `allowable for Level B (${maxLength.toFixed(1)}mm).`
    } else {
      disposition = "evaluate"
      governingRule = "EN 17640 Level B - Above evaluation level"
      reasoning = "Non-planar indication above evaluation level. Characterize and evaluate."
    }
  } else if (echoAmplitudeDb >= recordingLevel) {
    disposition = "evaluate"
    governingRule = "EN 17640 Level B - Above recording level"
    reasoning = "Indication above recording level. Record and assess per acceptance criteria."
  } else {
    disposition = "accept"
    governingRule = "EN 17640 Level B - Below recording level"
    reasoning = "Indication below recording level. No action required."
  }

  return {
    standard: "EN-17640",
    disposition,
    maxAllowableLength: Math.min(thickness, 25),
    maxAllowableHeight: thickness / 4,
    recordingLevel: -4,
    rejectionLevel: 0,
    governingRule,
    reasoning,
  }
}

/**
 * AWS D1.1 Structural Welding Code evaluation.
 *
 * Uses Class A, B, C, D indication ratings based on amplitude
 * and indication length. Evaluates against Table 6.2 or 6.3.
 */
function evaluateAWSD11(
  flaw: WeldFlaw,
  thickness: number,
  echoAmplitudeDb: number,
): AcceptanceCriteriaResult {
  // AWS D1.1 uses a scanning level of +6 dB above reference
  // and has specific tables for acceptance based on indication rating
  const recordingLevel = -6
  const rejectionLevel = 0

  let disposition: "accept" | "reject" | "evaluate" = "accept"
  let governingRule = ""
  let reasoning = ""

  // Cracks are always rejectable
  if (
    flaw.type === "longitudinal-crack" ||
    flaw.type === "transverse-crack" ||
    flaw.type === "hot-crack" ||
    flaw.type === "hydrogen-crack"
  ) {
    disposition = "reject"
    governingRule = "AWS D1.1 Table 6.2 - Cracks"
    reasoning = "All cracks are rejectable under AWS D1.1 regardless of size or amplitude."
  } else if (flaw.type === "lack-of-fusion" || flaw.type === "lack-of-penetration") {
    disposition = "reject"
    governingRule = "AWS D1.1 Table 6.2 - LOF/LOP"
    reasoning = "Lack of fusion and lack of penetration are rejectable under AWS D1.1."
  } else {
    // Indication rating based on amplitude and attenuation factor
    // Simplified: indication rating = echo amplitude - reference level
    const indicationRating = echoAmplitudeDb

    // AWS D1.1 Table 6.3 acceptance criteria (simplified)
    // For thickness 5/8" to 1" (16-25mm):
    //   Class A: rating >= +5 dB, any length -- reject
    //   Class B: rating >= +2 dB, length > 3/4" -- reject
    //   Class C: rating >= -2 dB, length > 2" -- reject
    //   Class D: rating < -2 dB -- accept
    if (indicationRating >= 5) {
      disposition = "reject"
      governingRule = "AWS D1.1 Table 6.3 - Class A indication"
      reasoning = `Indication rating (${indicationRating.toFixed(1)} dB) is Class A. ` +
        "Rejectable regardless of length."
    } else if (indicationRating >= 2 && flaw.lengthMm > 19) {
      disposition = "reject"
      governingRule = "AWS D1.1 Table 6.3 - Class B indication, excessive length"
      reasoning = `Class B indication (${indicationRating.toFixed(1)} dB) with length ` +
        `${flaw.lengthMm.toFixed(1)}mm exceeds 3/4" (19mm).`
    } else if (indicationRating >= -2 && flaw.lengthMm > 50) {
      disposition = "reject"
      governingRule = "AWS D1.1 Table 6.3 - Class C indication, excessive length"
      reasoning = `Class C indication (${indicationRating.toFixed(1)} dB) with length ` +
        `${flaw.lengthMm.toFixed(1)}mm exceeds 2" (50mm).`
    } else if (indicationRating >= recordingLevel) {
      disposition = "evaluate"
      governingRule = "AWS D1.1 Table 6.3 - Recordable indication"
      reasoning = `Indication rating (${indicationRating.toFixed(1)} dB) requires evaluation.`
    } else {
      disposition = "accept"
      governingRule = "AWS D1.1 - Below scanning level"
      reasoning = "Indication below scanning level. No action required."
    }
  }

  return {
    standard: "AWS-D1.1",
    disposition,
    maxAllowableLength: 50, // 2" for Class C
    maxAllowableHeight: thickness / 4,
    recordingLevel,
    rejectionLevel,
    governingRule,
    reasoning,
  }
}

// ---------------------------------------------------------------------------
// Preset Weld Inspection Configurations
// ---------------------------------------------------------------------------

export const WELD_INSPECTION_PRESETS = {
  "standard-v-butt-25mm": {
    name: "Standard V-Butt Weld (25mm)",
    profile: createVGrooveProfile(25, 30, 2, 2),
    angleBeam: createAngleBeamConfig(37.4, 4, 10), // 45-degree shear in steel
    flaws: [
      createLackOfFusion("lof-1", 15, 5, 3, 15, 30),
      createSlagInclusion("slag-1", 12, -2, 4, 12),
      createPorosity("por-1", 10, 0, 8, 20),
    ],
    haz: calculateHAZProperties("steel", "SMAW", "medium"),
  },
  "thick-section-double-v": {
    name: "Thick Section Double-V (50mm)",
    profile: createDoubleVProfile(50, 30, 2, 3, 0.67),
    angleBeam: createAngleBeamConfig(27.5, 2, 20), // 60-degree shear in steel
    flaws: [
      createLackOfFusion("lof-1", 20, 8, 4, 20, 30),
      createLackOfPenetration("lop-1", 50, 3, 25),
      createLongitudinalCrack("lc-1", 35, 2, 6, 30),
    ],
    haz: calculateHAZProperties("steel", "SAW", "high"),
  },
  "pipe-girth-weld": {
    name: "Pipe Girth Weld (8mm wall)",
    profile: createVGrooveProfile(8, 35, 1.5, 1),
    angleBeam: createAngleBeamConfig(45.2, 5, 8), // 70-degree shear in steel
    flaws: [
      createLackOfPenetration("lop-1", 8, 1, 15),
      createRootUndercut("uc-1", 8, 0.8, 20, "left"),
      createPorosity("por-1", 4, 0, 3, 10),
    ],
    haz: calculateHAZProperties("steel", "GTAW", "low"),
  },
  "stainless-u-groove": {
    name: "Stainless Steel U-Groove (20mm)",
    profile: createUGrooveProfile(20, 10, 0, 3, 6),
    angleBeam: createAngleBeamConfig(37.4, 4, 10, "perspex", "stainless-steel"),
    flaws: [
      createSlagInclusion("slag-1", 10, 3, 3, 10),
      createTransverseCrack("tc-1", 15, 0, 4, 2),
    ],
    haz: calculateHAZProperties("stainless-steel", "GTAW", "medium"),
  },
} as const

// ---------------------------------------------------------------------------
// Utility Exports
// ---------------------------------------------------------------------------

/**
 * Convert beam path (sound path) to time of flight in microseconds.
 */
export function beamPathToTOF(soundPathMm: number, velocityMs: number): number {
  return (2 * soundPathMm * 1000) / velocityMs
}

/**
 * Convert time of flight to beam path (sound path) in mm.
 */
export function tofToBeamPath(tofUs: number, velocityMs: number): number {
  return (velocityMs * tofUs) / (2 * 1000)
}

/**
 * Get the display name for a weld flaw type.
 */
export function getFlawTypeName(type: WeldFlawType): string {
  const names: Record<WeldFlawType, string> = {
    "lack-of-fusion": "Lack of Fusion (LOF)",
    "lack-of-penetration": "Lack of Penetration (LOP)",
    "porosity": "Porosity",
    "slag-inclusion": "Slag Inclusion",
    "transverse-crack": "Transverse Crack",
    "longitudinal-crack": "Longitudinal Crack",
    "root-undercut": "Root Undercut",
    "cap-undercut": "Cap Undercut",
    "hot-crack": "Hot Crack",
    "hydrogen-crack": "Hydrogen Crack",
    "none": "No Flaw",
  }
  return names[type] ?? type
}

/**
 * Get the display name for a weld groove type.
 */
export function getGrooveTypeName(type: WeldGrooveType): string {
  const names: Record<WeldGrooveType, string> = {
    "v-groove": "V-Groove",
    "u-groove": "U-Groove",
    "double-v": "Double-V Groove",
    "j-groove": "J-Groove",
  }
  return names[type] ?? type
}
