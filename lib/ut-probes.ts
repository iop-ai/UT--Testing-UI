// Olympus Transducer Probe Library
// Real Olympus NDT transducer catalog with calculated acoustic parameters.
//
// Probe families included:
//   - Contact probes (M-series, A-series, V-series)
//   - Delay line probes (D7xx-SM series)
//   - Dual element probes (D7xx series)
//   - Angle beam probes (A5xx-SM + ABWM wedges)
//   - Immersion probes (V3xx-SM series)
//
// All near-field lengths and beam spread angles are calculated from first
// principles using N = D^2 f / (4v) and sin(theta) = 1.22 lambda / D.
//
// Reference velocities used for calculations:
//   Steel longitudinal: 5900 m/s
//   Steel shear:        3240 m/s
//   Water:              1480 m/s

import type { TransducerConfig } from "./ut-signal"
import {
  calculateNearField,
  calculateBeamSpread,
  MATERIAL_DATABASE,
} from "./ut-signal"

// ---------------------------------------------------------------------------
// Constants for near-field / beam-spread calculations
// ---------------------------------------------------------------------------

const STEEL_VELOCITY_LONGITUDINAL = 5900 // m/s
const STEEL_VELOCITY_SHEAR = 3240        // m/s
const WATER_VELOCITY = 1480              // m/s
const PERSPEX_VELOCITY = 2730            // m/s - standard Olympus acrylic wedge

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

/** Probe type classification */
export type ProbeType =
  | "contact"
  | "delay-line"
  | "dual"
  | "angle"
  | "immersion"

/** Bandwidth classification */
export type ProbeBandwidth = "narrow" | "medium" | "wide"

/** Wave propagation mode */
export type ProbeWaveMode = "longitudinal" | "shear"

/** Connector type */
export type ProbeConnector =
  | "Lemo 01"
  | "Lemo 00"
  | "BNC"
  | "Microdot"
  | "UHF"

/** Calculated beam characteristics in a specific medium */
export interface BeamCharacteristics {
  nearFieldMm: number    // Near field length (mm)
  beamSpreadDeg: number  // Half-angle beam spread (degrees)
}

/** Angle beam wedge specification */
export interface WedgeSpec {
  wedgeModel: string           // Wedge part number (e.g. "ABWM-4T")
  wedgeMaterial: string        // Material key into MATERIAL_DATABASE
  wedgeVelocity: number        // m/s in wedge material
  wedgeAngle: number           // Incident angle on wedge surface (degrees)
  refractedAngle: number       // Refracted angle in steel (degrees)
}

/** Full Olympus probe specification */
export interface OlympusProbe {
  // --- Identification ---
  model: string                // Olympus model / part number
  series: string               // Product series (e.g. "V-series", "D7xx")
  description: string          // Human-readable description

  // --- Physical parameters ---
  frequencyMHz: number         // Nominal centre frequency (MHz)
  elementSizeMm: number        // Element diameter or side length (mm)
  elementShape: "circular" | "square"  // Element geometry
  type: ProbeType              // Probe classification
  waveMode: ProbeWaveMode      // Primary wave mode
  bandwidth: ProbeBandwidth    // Bandwidth classification
  damping: number              // Damping coefficient 0-1

  // --- Connector ---
  connector: ProbeConnector

  // --- Beam characteristics (pre-calculated) ---
  beamInSteel: BeamCharacteristics
  beamInWater: BeamCharacteristics

  // --- Operating limits ---
  temperatureRange: { min: number; max: number }  // degrees C

  // --- Applications ---
  applications: string[]

  // --- Delay line probes ---
  delayLine?: string           // Delay line model (e.g. "SDM")
  wearPlateThicknessMm?: number
  wearPlateVelocity?: number   // m/s

  // --- Dual element probes ---
  roofAngle?: number           // Roof angle in degrees (dual element)

  // --- Angle beam probes ---
  wedge?: WedgeSpec

  // --- Immersion probes ---
  focusDistanceMm?: number     // Focal distance for focused immersion probes (mm)
  housingDiameterMm?: number   // Outer housing diameter (mm)
}

// ---------------------------------------------------------------------------
// Helper: compute beam characteristics
// ---------------------------------------------------------------------------

function computeBeam(
  elementMm: number,
  freqMHz: number,
  velocity: number,
): BeamCharacteristics {
  return {
    nearFieldMm: Math.round(calculateNearField(elementMm, freqMHz, velocity) * 100) / 100,
    beamSpreadDeg: Math.round(calculateBeamSpread(elementMm, freqMHz, velocity) * 100) / 100,
  }
}

// ---------------------------------------------------------------------------
// Probe Catalog
// ---------------------------------------------------------------------------

export const OLYMPUS_PROBE_CATALOG: OlympusProbe[] = [

  // =========================================================================
  // CONTACT PROBES -- M-series (Accuscan)
  // =========================================================================

  {
    model: "M110-RM",
    series: "M-series",
    description: "5 MHz 1/4\" contact, general purpose thin wall",
    frequencyMHz: 5,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.7,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["General purpose", "Thin wall", "Thickness gauging"],
  },
  {
    model: "M109-RM",
    series: "M-series",
    description: "5 MHz 1/2\" contact, general purpose",
    frequencyMHz: 5,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.7,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(12.7, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["General purpose", "Thickness gauging"],
  },

  // =========================================================================
  // CONTACT PROBES -- A-series (Accuscan)
  // =========================================================================

  {
    model: "A106-RM",
    series: "A-series",
    description: "2.25 MHz 1/2\" contact, thick sections and castings",
    frequencyMHz: 2.25,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.5,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 2.25, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(12.7, 2.25, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Thick sections", "Castings", "Forgings"],
  },
  {
    model: "A109-RM",
    series: "A-series",
    description: "5 MHz 1/2\" contact, general purpose",
    frequencyMHz: 5,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.5,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(12.7, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["General purpose", "Thickness gauging"],
  },
  {
    model: "A102S-RM",
    series: "A-series",
    description: "1 MHz 1\" contact, castings and highly attenuative",
    frequencyMHz: 1,
    elementSizeMm: 25.4,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.5,
    connector: "Lemo 01",
    beamInSteel: computeBeam(25.4, 1, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(25.4, 1, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Castings", "Highly attenuative materials", "Thick sections"],
  },

  // =========================================================================
  // CONTACT PROBES -- V-series (Panametrics Videoscan)
  // =========================================================================

  {
    model: "V110-RM",
    series: "V-series",
    description: "5 MHz 1/4\" contact, flaw detection",
    frequencyMHz: 5,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.75,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Flaw detection", "Weld inspection"],
  },
  {
    model: "V109-RM",
    series: "V-series",
    description: "5 MHz 1/2\" contact, flaw detection",
    frequencyMHz: 5,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.75,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(12.7, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Flaw detection", "Weld inspection"],
  },
  {
    model: "V101-RM",
    series: "V-series",
    description: "0.5 MHz 1\" contact, highly attenuative materials",
    frequencyMHz: 0.5,
    elementSizeMm: 25.4,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "narrow",
    damping: 0.3,
    connector: "Lemo 01",
    beamInSteel: computeBeam(25.4, 0.5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(25.4, 0.5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Highly attenuative", "Concrete", "Fiberglass", "Rubber"],
  },
  {
    model: "V103-RM",
    series: "V-series",
    description: "1 MHz 1\" contact, castings and thick sections",
    frequencyMHz: 1,
    elementSizeMm: 25.4,
    elementShape: "circular",
    type: "contact",
    waveMode: "longitudinal",
    bandwidth: "narrow",
    damping: 0.35,
    connector: "Lemo 01",
    beamInSteel: computeBeam(25.4, 1, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(25.4, 1, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Castings", "Thick sections", "Forgings"],
  },

  // =========================================================================
  // DELAY LINE PROBES -- D7xx-SM series
  // =========================================================================

  {
    model: "D797-SM",
    series: "D7xx-SM",
    description: "20 MHz 1/8\" delay line, ultra-thin wall precision",
    frequencyMHz: 20,
    elementSizeMm: 3.18,
    elementShape: "circular",
    type: "delay-line",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.8,
    connector: "Lemo 01",
    beamInSteel: computeBeam(3.18, 20, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(3.18, 20, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 50 },
    applications: ["Thin wall", "Precision thickness", "Tubing", "Aerospace"],
    delayLine: "SDM",
    wearPlateThicknessMm: 6.0,
    wearPlateVelocity: 2670,  // m/s in polystyrene delay line
  },
  {
    model: "D798-SM",
    series: "D7xx-SM",
    description: "10 MHz 1/4\" delay line, thin wall measurement",
    frequencyMHz: 10,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "delay-line",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.75,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 10, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 10, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 50 },
    applications: ["Thin wall", "Precision thickness", "Tubing"],
    delayLine: "SDM",
    wearPlateThicknessMm: 6.0,
    wearPlateVelocity: 2670,
  },
  {
    model: "D790-SM",
    series: "D7xx-SM",
    description: "5 MHz 1/4\" delay line, general precision",
    frequencyMHz: 5,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "delay-line",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.7,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 50 },
    applications: ["General precision", "Thickness gauging"],
    delayLine: "SDM",
    wearPlateThicknessMm: 6.0,
    wearPlateVelocity: 2670,
  },

  // =========================================================================
  // DUAL ELEMENT PROBES -- D7xx series
  // =========================================================================

  {
    model: "D790",
    series: "D7xx-Dual",
    description: "5 MHz 1/4\" dual element, corrosion and through-coat",
    frequencyMHz: 5,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "dual",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.6,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 150 },
    applications: ["Corrosion", "Through-coat", "Pitting"],
    roofAngle: 4,
  },
  {
    model: "D791",
    series: "D7xx-Dual",
    description: "10 MHz 1/4\" dual element, thin wall corrosion",
    frequencyMHz: 10,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "dual",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.65,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 10, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 10, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 150 },
    applications: ["Corrosion", "Thin wall", "Pitting"],
    roofAngle: 6,
  },
  {
    model: "D797",
    series: "D7xx-Dual",
    description: "7.5 MHz 1/4\" dual element, corrosion survey",
    frequencyMHz: 7.5,
    elementSizeMm: 6.35,
    elementShape: "circular",
    type: "dual",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.6,
    connector: "Lemo 01",
    beamInSteel: computeBeam(6.35, 7.5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(6.35, 7.5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 150 },
    applications: ["Corrosion survey", "General corrosion"],
    roofAngle: 5,
  },
  {
    model: "DHCR",
    series: "D7xx-Dual",
    description: "5 MHz 10mm dual element, high temperature corrosion",
    frequencyMHz: 5,
    elementSizeMm: 10,
    elementShape: "circular",
    type: "dual",
    waveMode: "longitudinal",
    bandwidth: "medium",
    damping: 0.55,
    connector: "Lemo 01",
    beamInSteel: computeBeam(10, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(10, 5, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 500 },
    applications: ["High temp corrosion", "Boiler tubes", "Refinery piping"],
    roofAngle: 4,
  },

  // =========================================================================
  // ANGLE BEAM PROBES -- A5xx-SM + ABWM wedges
  // =========================================================================

  {
    model: "A542S-SM + ABWM-4T",
    series: "A5xx-Angle",
    description: "2.25 MHz 1/2\" angle beam, 45 deg shear in steel",
    frequencyMHz: 2.25,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "angle",
    waveMode: "shear",
    bandwidth: "medium",
    damping: 0.55,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 2.25, STEEL_VELOCITY_SHEAR),
    beamInWater: computeBeam(12.7, 2.25, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Weld inspection", "Flaw detection", "Angle beam"],
    wedge: {
      wedgeModel: "ABWM-4T",
      wedgeMaterial: "perspex",
      wedgeVelocity: PERSPEX_VELOCITY,
      wedgeAngle: 45,
      refractedAngle: 45,
    },
  },
  {
    model: "A543S-SM + ABWM-6T",
    series: "A5xx-Angle",
    description: "2.25 MHz 1/2\" angle beam, 60 deg shear in steel",
    frequencyMHz: 2.25,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "angle",
    waveMode: "shear",
    bandwidth: "medium",
    damping: 0.55,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 2.25, STEEL_VELOCITY_SHEAR),
    beamInWater: computeBeam(12.7, 2.25, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Weld inspection", "Flaw detection", "Angle beam"],
    wedge: {
      wedgeModel: "ABWM-6T",
      wedgeMaterial: "perspex",
      wedgeVelocity: PERSPEX_VELOCITY,
      wedgeAngle: 56,
      refractedAngle: 60,
    },
  },
  {
    model: "A545S-SM + ABWM-7T",
    series: "A5xx-Angle",
    description: "2.25 MHz 1/2\" angle beam, 70 deg shear in steel",
    frequencyMHz: 2.25,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "angle",
    waveMode: "shear",
    bandwidth: "medium",
    damping: 0.55,
    connector: "Lemo 01",
    beamInSteel: computeBeam(12.7, 2.25, STEEL_VELOCITY_SHEAR),
    beamInWater: computeBeam(12.7, 2.25, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Weld inspection", "Flaw detection", "Creeping wave", "Angle beam"],
    wedge: {
      wedgeModel: "ABWM-7T",
      wedgeMaterial: "perspex",
      wedgeVelocity: PERSPEX_VELOCITY,
      wedgeAngle: 62,
      refractedAngle: 70,
    },
  },
  {
    model: "A540S-SM + ABWM-4T",
    series: "A5xx-Angle",
    description: "4 MHz 8mm angle beam, 45 deg shear in steel",
    frequencyMHz: 4,
    elementSizeMm: 8,
    elementShape: "circular",
    type: "angle",
    waveMode: "shear",
    bandwidth: "medium",
    damping: 0.6,
    connector: "Lemo 01",
    beamInSteel: computeBeam(8, 4, STEEL_VELOCITY_SHEAR),
    beamInWater: computeBeam(8, 4, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Weld inspection", "Flaw detection", "Thin weld", "Angle beam"],
    wedge: {
      wedgeModel: "ABWM-4T",
      wedgeMaterial: "perspex",
      wedgeVelocity: PERSPEX_VELOCITY,
      wedgeAngle: 45,
      refractedAngle: 45,
    },
  },
  {
    model: "A541S-SM + ABWM-6T",
    series: "A5xx-Angle",
    description: "4 MHz 8mm angle beam, 60 deg shear in steel",
    frequencyMHz: 4,
    elementSizeMm: 8,
    elementShape: "circular",
    type: "angle",
    waveMode: "shear",
    bandwidth: "medium",
    damping: 0.6,
    connector: "Lemo 01",
    beamInSteel: computeBeam(8, 4, STEEL_VELOCITY_SHEAR),
    beamInWater: computeBeam(8, 4, WATER_VELOCITY),
    temperatureRange: { min: -20, max: 60 },
    applications: ["Weld inspection", "Flaw detection", "Thin weld", "Angle beam"],
    wedge: {
      wedgeModel: "ABWM-6T",
      wedgeMaterial: "perspex",
      wedgeVelocity: PERSPEX_VELOCITY,
      wedgeAngle: 56,
      refractedAngle: 60,
    },
  },

  // =========================================================================
  // IMMERSION PROBES -- V3xx-SM series
  // =========================================================================

  {
    model: "V306-SM",
    series: "V3xx-Immersion",
    description: "2.25 MHz 1/2\" immersion, C-scan and immersion testing",
    frequencyMHz: 2.25,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "immersion",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.7,
    connector: "BNC",
    beamInSteel: computeBeam(12.7, 2.25, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(12.7, 2.25, WATER_VELOCITY),
    temperatureRange: { min: 0, max: 50 },
    applications: ["C-scan", "Immersion testing", "Automated inspection"],
    housingDiameterMm: 19.0,
  },
  {
    model: "V309-SM",
    series: "V3xx-Immersion",
    description: "5 MHz 1/2\" immersion, C-scan and immersion testing",
    frequencyMHz: 5,
    elementSizeMm: 12.7,
    elementShape: "circular",
    type: "immersion",
    waveMode: "longitudinal",
    bandwidth: "wide",
    damping: 0.7,
    connector: "BNC",
    beamInSteel: computeBeam(12.7, 5, STEEL_VELOCITY_LONGITUDINAL),
    beamInWater: computeBeam(12.7, 5, WATER_VELOCITY),
    temperatureRange: { min: 0, max: 50 },
    applications: ["C-scan", "Immersion testing", "Automated inspection"],
    housingDiameterMm: 19.0,
  },
]

// ---------------------------------------------------------------------------
// Build indexes for fast lookup
// ---------------------------------------------------------------------------

const _modelIndex = new Map<string, OlympusProbe>()
const _typeIndex = new Map<ProbeType, OlympusProbe[]>()

function _rebuildIndexes(): void {
  _modelIndex.clear()
  _typeIndex.clear()

  for (const probe of OLYMPUS_PROBE_CATALOG) {
    // Model index (case-insensitive key)
    _modelIndex.set(probe.model.toLowerCase(), probe)

    // Type index
    const existing = _typeIndex.get(probe.type) ?? []
    existing.push(probe)
    _typeIndex.set(probe.type, existing)
  }
}

_rebuildIndexes()

// ---------------------------------------------------------------------------
// Lookup Functions
// ---------------------------------------------------------------------------

/**
 * Look up a probe by its exact Olympus model number.
 * The search is case-insensitive.
 *
 * @param model  Olympus model string, e.g. "V109-RM" or "A542S-SM + ABWM-4T"
 * @returns      The matching OlympusProbe or undefined if not found
 */
export function getProbeByModel(model: string): OlympusProbe | undefined {
  return _modelIndex.get(model.toLowerCase())
}

/**
 * Get all probes of a given type.
 *
 * @param type  One of "contact" | "delay-line" | "dual" | "angle" | "immersion"
 * @returns     Array of matching probes (empty array if none found)
 */
export function getProbesByType(type: ProbeType): OlympusProbe[] {
  return _typeIndex.get(type) ?? []
}

/**
 * Get all probes within a frequency range (inclusive).
 *
 * @param minFreqMHz  Minimum frequency in MHz (inclusive)
 * @param maxFreqMHz  Maximum frequency in MHz (inclusive)
 * @returns           Array of matching probes sorted by frequency ascending
 */
export function getProbesByFrequency(
  minFreqMHz: number,
  maxFreqMHz: number,
): OlympusProbe[] {
  return OLYMPUS_PROBE_CATALOG
    .filter((p) => p.frequencyMHz >= minFreqMHz && p.frequencyMHz <= maxFreqMHz)
    .sort((a, b) => a.frequencyMHz - b.frequencyMHz)
}

// ---------------------------------------------------------------------------
// Recommendation Engine
// ---------------------------------------------------------------------------

/** Material key as used in MATERIAL_DATABASE */
type MaterialKey = keyof typeof MATERIAL_DATABASE

/**
 * Application-oriented probe recommendation engine.
 *
 * Given an application description, material, and thickness range this
 * function scores every probe in the catalog and returns the best matches
 * sorted by relevance (highest score first).
 *
 * Scoring criteria:
 *   1. Application keyword match                       (0-40 points)
 *   2. Frequency suitability for thickness              (0-25 points)
 *   3. Element size suitability                         (0-15 points)
 *   4. Near-field check (N should be < thickness)       (0-10 points)
 *   5. Bandwidth / damping suitability                  (0-10 points)
 *
 * @param application  Application description, e.g. "corrosion", "weld inspection",
 *                     "thin wall", "castings", "C-scan", etc.
 * @param material     Material key from MATERIAL_DATABASE (e.g. "steel", "aluminum").
 *                     Defaults to "steel".
 * @param thicknessMm  Nominal part thickness in mm. Used to score frequency
 *                     and near-field appropriateness.
 * @param maxResults   Maximum number of results to return (default 5).
 * @returns            Array of { probe, score, reasons } sorted by score descending.
 */
export function getRecommendedProbes(
  application: string,
  material: MaterialKey | string = "steel",
  thicknessMm: number = 25,
  maxResults: number = 5,
): { probe: OlympusProbe; score: number; reasons: string[] }[] {
  const matProps = MATERIAL_DATABASE[material]
  const velocity = matProps?.longitudinalVelocity ?? STEEL_VELOCITY_LONGITUDINAL
  const attenuation = matProps?.attenuationCoeff ?? 0.04

  // Tokenize application string for keyword matching
  const appTokens = application
    .toLowerCase()
    .split(/[\s,;/]+/)
    .filter((t) => t.length > 2)

  const scored = OLYMPUS_PROBE_CATALOG.map((probe) => {
    let score = 0
    const reasons: string[] = []

    // -----------------------------------------------------------------
    // 1. Application keyword matching (0-40 pts)
    // -----------------------------------------------------------------
    const probeApps = probe.applications.map((a) => a.toLowerCase())
    const probeAppStr = probeApps.join(" ")

    let appScore = 0
    for (const token of appTokens) {
      if (probeAppStr.includes(token)) {
        appScore += 10
      }
    }
    // Also check if the application string as a whole matches
    const fullApp = application.toLowerCase()
    for (const probeApp of probeApps) {
      if (probeApp.includes(fullApp) || fullApp.includes(probeApp)) {
        appScore += 15
      }
    }
    appScore = Math.min(40, appScore)
    if (appScore > 0) {
      reasons.push(`Application match (+${appScore})`)
    }
    score += appScore

    // -----------------------------------------------------------------
    // 2. Frequency suitability for thickness (0-25 pts)
    //    Rule of thumb:
    //      - Thin (<3mm): 10-20 MHz
    //      - Medium (3-25mm): 4-10 MHz
    //      - Standard (25-100mm): 2-5 MHz
    //      - Thick (>100mm): 0.5-2.25 MHz
    //    Also consider material attenuation: high-atten materials need
    //    lower frequency regardless of thickness.
    // -----------------------------------------------------------------
    const freq = probe.frequencyMHz
    // Optimal frequency range based on thickness
    let idealFreqLow: number
    let idealFreqHigh: number

    if (thicknessMm < 3) {
      idealFreqLow = 7.5
      idealFreqHigh = 20
    } else if (thicknessMm < 10) {
      idealFreqLow = 4
      idealFreqHigh = 15
    } else if (thicknessMm < 25) {
      idealFreqLow = 2.25
      idealFreqHigh = 10
    } else if (thicknessMm < 100) {
      idealFreqLow = 1
      idealFreqHigh = 5
    } else {
      idealFreqLow = 0.5
      idealFreqHigh = 2.25
    }

    // Adjust for high attenuation materials: shift ideal range lower
    if (attenuation > 0.1) {
      idealFreqLow *= 0.5
      idealFreqHigh *= 0.6
    }

    let freqScore = 0
    if (freq >= idealFreqLow && freq <= idealFreqHigh) {
      freqScore = 25
      reasons.push(`Frequency ${freq} MHz ideal for ${thicknessMm}mm thickness (+25)`)
    } else {
      // Partial credit for being close
      const distLow = idealFreqLow > freq ? (idealFreqLow - freq) / idealFreqLow : 0
      const distHigh = freq > idealFreqHigh ? (freq - idealFreqHigh) / idealFreqHigh : 0
      const distance = Math.max(distLow, distHigh)
      freqScore = Math.max(0, Math.round(25 * (1 - distance)))
      if (freqScore > 0) {
        reasons.push(`Frequency ${freq} MHz acceptable for ${thicknessMm}mm (+${freqScore})`)
      }
    }
    score += freqScore

    // -----------------------------------------------------------------
    // 3. Element size suitability (0-15 pts)
    //    Smaller elements for thin parts / precision, larger for coverage
    //    and penetration on thick sections.
    // -----------------------------------------------------------------
    const elem = probe.elementSizeMm
    let elemScore = 0

    if (thicknessMm < 5) {
      // Thin: small elements preferred (3-10mm)
      if (elem <= 10) { elemScore = 15; reasons.push(`Small element for thin part (+15)`) }
      else if (elem <= 15) { elemScore = 8 }
    } else if (thicknessMm < 50) {
      // Medium: 6-15mm elements ideal
      if (elem >= 6 && elem <= 15) { elemScore = 15; reasons.push(`Element size suited for medium thickness (+15)`) }
      else if (elem >= 3) { elemScore = 8 }
    } else {
      // Thick: larger elements (12-25mm) preferred
      if (elem >= 12) { elemScore = 15; reasons.push(`Large element for thick section penetration (+15)`) }
      else if (elem >= 8) { elemScore = 8 }
    }
    score += elemScore

    // -----------------------------------------------------------------
    // 4. Near-field check (0-10 pts)
    //    The near field should ideally be shorter than the test thickness
    //    so the backwall echo is in the far field where beam behaviour
    //    is predictable.
    // -----------------------------------------------------------------
    const N = probe.beamInSteel.nearFieldMm
    let nfScore = 0
    if (N < thicknessMm) {
      nfScore = 10
      reasons.push(`Near field ${N.toFixed(1)}mm < thickness ${thicknessMm}mm (+10)`)
    } else if (N < thicknessMm * 2) {
      nfScore = 5
      reasons.push(`Near field ${N.toFixed(1)}mm marginal for ${thicknessMm}mm (+5)`)
    } else {
      // Near field exceeds thickness -- may be acceptable for delay line / dual
      if (probe.type === "delay-line" || probe.type === "dual") {
        nfScore = 7
        reasons.push(`Delay/dual design compensates near-field (+7)`)
      }
    }
    score += nfScore

    // -----------------------------------------------------------------
    // 5. Bandwidth / damping suitability (0-10 pts)
    //    Wide bandwidth with high damping: better axial resolution -> thin parts
    //    Narrow bandwidth with low damping: better penetration -> thick / attenuative
    // -----------------------------------------------------------------
    let bwScore = 0
    if (thicknessMm < 10) {
      // Thin: wide bandwidth preferred
      if (probe.bandwidth === "wide") { bwScore = 10; reasons.push(`Wide bandwidth for resolution (+10)`) }
      else if (probe.bandwidth === "medium") { bwScore = 6 }
      else { bwScore = 3 }
    } else if (thicknessMm > 50 || attenuation > 0.08) {
      // Thick or attenuative: narrow bandwidth preferred for penetration
      if (probe.bandwidth === "narrow") { bwScore = 10; reasons.push(`Narrow bandwidth for penetration (+10)`) }
      else if (probe.bandwidth === "medium") { bwScore = 7 }
      else { bwScore = 4 }
    } else {
      // Medium: any bandwidth is fine, slight preference for medium
      if (probe.bandwidth === "medium") { bwScore = 10 }
      else { bwScore = 7 }
    }
    score += bwScore

    // -----------------------------------------------------------------
    // Bonus: type-specific boosts
    // -----------------------------------------------------------------

    // Corrosion applications strongly prefer dual element probes
    if (fullApp.includes("corrosion") && probe.type === "dual") {
      score += 15
      reasons.push("Dual element preferred for corrosion (+15)")
    }

    // Weld inspection strongly prefers angle beam probes
    if ((fullApp.includes("weld") || fullApp.includes("angle")) && probe.type === "angle") {
      score += 15
      reasons.push("Angle beam preferred for weld inspection (+15)")
    }

    // Immersion / C-scan strongly prefers immersion probes
    if ((fullApp.includes("immersion") || fullApp.includes("c-scan")) && probe.type === "immersion") {
      score += 15
      reasons.push("Immersion probe preferred for C-scan (+15)")
    }

    // High temperature: boost DHCR
    if (fullApp.includes("high temp") || fullApp.includes("temperature")) {
      if (probe.temperatureRange.max >= 300) {
        score += 10
        reasons.push(`High-temp rating to ${probe.temperatureRange.max} deg C (+10)`)
      }
    }

    // Precision thickness: boost delay-line probes
    if (fullApp.includes("precision") || fullApp.includes("delay")) {
      if (probe.type === "delay-line") {
        score += 10
        reasons.push("Delay line preferred for precision (+10)")
      }
    }

    return { probe, score, reasons }
  })

  // Sort by score descending, then by frequency for ties
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.probe.frequencyMHz - b.probe.frequencyMHz
  })

  return scored.slice(0, maxResults)
}

// ---------------------------------------------------------------------------
// Conversion: OlympusProbe -> TransducerConfig
// ---------------------------------------------------------------------------

/**
 * Convert an OlympusProbe to a TransducerConfig for use with the signal
 * generation and physics engine in ut-signal.ts.
 *
 * This bridges the probe library to the simulation engine, mapping all
 * relevant physical parameters.
 *
 * @param probe  An OlympusProbe from the catalog
 * @returns      A TransducerConfig ready for use with generateAScan(), etc.
 */
export function probeToTransducerConfig(probe: OlympusProbe): TransducerConfig {
  const config: TransducerConfig = {
    frequency: probe.frequencyMHz,
    elementSize: probe.elementSizeMm,
    waveMode: probe.waveMode,
    damping: probe.damping,
    bandwidth: probe.bandwidth,
    shape: probe.elementShape,
  }

  // Delay line probes: map wear plate as delay line
  if (probe.wearPlateThicknessMm !== undefined && probe.wearPlateThicknessMm > 0) {
    config.wearPlateThickness = probe.wearPlateThicknessMm
    config.wearPlateVelocity = probe.wearPlateVelocity
  }

  // Focused immersion probes
  if (probe.focusDistanceMm !== undefined && probe.focusDistanceMm > 0) {
    config.focusDistance = probe.focusDistanceMm
  }

  return config
}

// ---------------------------------------------------------------------------
// Utility: Get all unique probe types in the catalog
// ---------------------------------------------------------------------------

/**
 * Returns the list of all probe types present in the catalog.
 */
export function getAvailableProbeTypes(): ProbeType[] {
  return Array.from(_typeIndex.keys())
}

/**
 * Returns the list of all probe series present in the catalog.
 */
export function getAvailableSeries(): string[] {
  const series = new Set<string>()
  for (const probe of OLYMPUS_PROBE_CATALOG) {
    series.add(probe.series)
  }
  return Array.from(series)
}

/**
 * Returns the frequency range (min, max) across all probes in the catalog.
 */
export function getCatalogFrequencyRange(): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (const probe of OLYMPUS_PROBE_CATALOG) {
    if (probe.frequencyMHz < min) min = probe.frequencyMHz
    if (probe.frequencyMHz > max) max = probe.frequencyMHz
  }
  return { min, max }
}

/**
 * Search probes by a free-text query. Matches against model, series,
 * description, and applications. Case-insensitive.
 *
 * @param query  Free-text search string
 * @returns      Array of matching probes
 */
export function searchProbes(query: string): OlympusProbe[] {
  const q = query.toLowerCase()
  return OLYMPUS_PROBE_CATALOG.filter((probe) => {
    if (probe.model.toLowerCase().includes(q)) return true
    if (probe.series.toLowerCase().includes(q)) return true
    if (probe.description.toLowerCase().includes(q)) return true
    if (probe.applications.some((a) => a.toLowerCase().includes(q))) return true
    return false
  })
}
