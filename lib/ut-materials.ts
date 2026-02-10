// =============================================================================
// Ultrasonic Testing Materials, Couplants, and Transducer Database
// =============================================================================
// Real-world acoustic property values sourced from NDT handbooks,
// ASTM standards, and manufacturer datasheets.
// =============================================================================

// -----------------------------------------------------------------------------
// Types & Interfaces
// -----------------------------------------------------------------------------

export type GrainSize = "fine" | "medium" | "coarse"

export type SurfaceCondition = "smooth" | "rough" | "corroded" | "painted"

export type MaterialCategory =
  | "carbon-steel"
  | "stainless-steel"
  | "aluminum"
  | "titanium"
  | "nickel-alloy"
  | "copper-alloy"
  | "cast-iron"
  | "plastic"
  | "composite"
  | "couplant"

export type ProbeType = "contact" | "delay-line" | "dual-element" | "angle-beam"

export type ConnectorType = "BNC" | "Lemo 00" | "Lemo 01" | "Microdot" | "UHF"

export interface MaterialProperties {
  id: string
  name: string
  category: MaterialCategory
  /** Longitudinal wave velocity in m/s at 20 deg C */
  velocityLongitudinal: number
  /** Shear wave velocity in m/s at 20 deg C */
  velocityShear: number
  /** Temperature coefficient for longitudinal velocity in (m/s)/deg C (typically negative) */
  velocityTempCoefficient: number
  /** Density in kg/m^3 */
  density: number
  /** Acoustic impedance in MRayl (10^6 kg/(m^2 s)) */
  acousticImpedance: number
  /** Attenuation coefficient in dB/mm at the reference frequency */
  attenuationCoefficient: number
  /** Reference frequency for attenuation coefficient in MHz */
  attenuationRefFrequency: number
  /** Attenuation frequency exponent: alpha = alpha_ref * (f / f_ref)^n */
  attenuationFrequencyExponent: number
  /** Grain size category for structural noise modeling */
  grainSize: GrainSize
  /** Common thickness range [min, max] in mm */
  thicknessRange: [number, number]
  /** Optional description / notes */
  notes?: string
}

export interface CouplantProperties {
  id: string
  name: string
  category: "couplant"
  velocityLongitudinal: number
  velocityShear: number
  velocityTempCoefficient: number
  density: number
  acousticImpedance: number
  /** Typical layer thickness range in mm */
  typicalThickness: [number, number]
  /** Viscosity in cP (centipoise) at 20 deg C */
  viscosity: number
  /** Max operating temperature in deg C */
  maxTemperature: number
  notes?: string
}

export interface TransducerSpec {
  id: string
  name: string
  probeType: ProbeType
  /** Center frequency in MHz */
  frequency: number
  /** -6dB bandwidth as percentage */
  bandwidthPercent: number
  /** Element diameter in mm */
  elementDiameter: number
  /** Near field distance in steel (mm) */
  nearFieldSteel: number
  /** Near field distance in water (mm) */
  nearFieldWater: number
  /** Half-angle beam spread in steel (degrees) */
  beamSpreadHalfAngle: number
  /** Connector type */
  connector: ConnectorType
  /** Wedge angle in degrees (0 for straight beam) */
  wedgeAngle: number
  /** Refracted angle in steel for angle beams (degrees) */
  refractedAngle: number
  /** Wave mode produced in the test material */
  waveMode: "longitudinal" | "shear"
  /** Delay line length in microseconds (for delay line probes) */
  delayLineMicroseconds: number
  /** Typical application descriptions */
  applications: string[]
  /** Manufacturer-style part number hint */
  modelHint: string
}

// -----------------------------------------------------------------------------
// Surface condition loss factors (dB, one-way additional loss)
// -----------------------------------------------------------------------------

export const SURFACE_CONDITION_LOSS: Record<SurfaceCondition, number> = {
  smooth: 0,
  rough: 3,
  corroded: 6,
  painted: 2,
}

export const SURFACE_CONDITION_LABELS: Record<SurfaceCondition, string> = {
  smooth: "Smooth (machined / ground)",
  rough: "Rough (as-welded / forged)",
  corroded: "Corroded / pitted",
  painted: "Painted (thin coat)",
}

// -----------------------------------------------------------------------------
// Material Category Labels
// -----------------------------------------------------------------------------

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  "carbon-steel": "Carbon Steel",
  "stainless-steel": "Stainless Steel",
  aluminum: "Aluminum Alloys",
  titanium: "Titanium Alloys",
  "nickel-alloy": "Nickel Alloys",
  "copper-alloy": "Copper Alloys",
  "cast-iron": "Cast Iron",
  plastic: "Plastics / Polymers",
  composite: "Composites",
  couplant: "Couplants",
}

// -----------------------------------------------------------------------------
// Comprehensive Material Database
// -----------------------------------------------------------------------------

export const MATERIALS_DB: MaterialProperties[] = [
  // --- Carbon Steels ---
  {
    id: "cs-a36",
    name: "Carbon Steel A36",
    category: "carbon-steel",
    velocityLongitudinal: 5890,
    velocityShear: 3240,
    velocityTempCoefficient: -0.8,
    density: 7850,
    acousticImpedance: 46.2,
    attenuationCoefficient: 0.02,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.0,
    grainSize: "medium",
    thicknessRange: [3, 300],
    notes: "General structural steel, most common UT target",
  },
  {
    id: "cs-4140",
    name: "Carbon Steel 4140",
    category: "carbon-steel",
    velocityLongitudinal: 5880,
    velocityShear: 3230,
    velocityTempCoefficient: -0.85,
    density: 7850,
    acousticImpedance: 46.2,
    attenuationCoefficient: 0.025,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.1,
    grainSize: "medium",
    thicknessRange: [5, 250],
    notes: "Alloy steel, heat treatable, shafts and gears",
  },
  {
    id: "cs-1018",
    name: "Carbon Steel 1018",
    category: "carbon-steel",
    velocityLongitudinal: 5900,
    velocityShear: 3250,
    velocityTempCoefficient: -0.8,
    density: 7870,
    acousticImpedance: 46.4,
    attenuationCoefficient: 0.018,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.0,
    grainSize: "fine",
    thicknessRange: [1, 200],
    notes: "Low carbon steel, good machinability, reference blocks",
  },
  {
    id: "cs-4340",
    name: "Carbon Steel 4340",
    category: "carbon-steel",
    velocityLongitudinal: 5850,
    velocityShear: 3220,
    velocityTempCoefficient: -0.82,
    density: 7850,
    acousticImpedance: 45.9,
    attenuationCoefficient: 0.028,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.1,
    grainSize: "medium",
    thicknessRange: [10, 300],
    notes: "High-strength alloy steel, aerospace landing gear",
  },
  {
    id: "cs-1045",
    name: "Carbon Steel 1045",
    category: "carbon-steel",
    velocityLongitudinal: 5880,
    velocityShear: 3240,
    velocityTempCoefficient: -0.8,
    density: 7850,
    acousticImpedance: 46.2,
    attenuationCoefficient: 0.022,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.0,
    grainSize: "medium",
    thicknessRange: [3, 250],
    notes: "Medium carbon steel, shafts and axles",
  },

  // --- Stainless Steels ---
  {
    id: "ss-304",
    name: "Stainless Steel 304",
    category: "stainless-steel",
    velocityLongitudinal: 5790,
    velocityShear: 3100,
    velocityTempCoefficient: -0.7,
    density: 8000,
    acousticImpedance: 46.3,
    attenuationCoefficient: 0.04,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.2,
    grainSize: "medium",
    thicknessRange: [1, 150],
    notes: "Austenitic, high attenuation and grain noise",
  },
  {
    id: "ss-316",
    name: "Stainless Steel 316",
    category: "stainless-steel",
    velocityLongitudinal: 5740,
    velocityShear: 3080,
    velocityTempCoefficient: -0.7,
    density: 8000,
    acousticImpedance: 45.9,
    attenuationCoefficient: 0.045,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.3,
    grainSize: "medium",
    thicknessRange: [1, 150],
    notes: "Austenitic, corrosion-resistant, chemical/marine use",
  },
  {
    id: "ss-duplex",
    name: "Duplex Stainless Steel 2205",
    category: "stainless-steel",
    velocityLongitudinal: 5680,
    velocityShear: 3100,
    velocityTempCoefficient: -0.65,
    density: 7820,
    acousticImpedance: 44.4,
    attenuationCoefficient: 0.06,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.5,
    grainSize: "coarse",
    thicknessRange: [3, 100],
    notes: "Two-phase microstructure, higher scattering",
  },

  // --- Aluminum Alloys ---
  {
    id: "al-6061",
    name: "Aluminum 6061-T6",
    category: "aluminum",
    velocityLongitudinal: 6320,
    velocityShear: 3130,
    velocityTempCoefficient: -1.0,
    density: 2700,
    acousticImpedance: 17.1,
    attenuationCoefficient: 0.008,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.0,
    grainSize: "fine",
    thicknessRange: [0.5, 200],
    notes: "General-purpose alloy, low attenuation, excellent UT material",
  },
  {
    id: "al-7075",
    name: "Aluminum 7075-T6",
    category: "aluminum",
    velocityLongitudinal: 6350,
    velocityShear: 3140,
    velocityTempCoefficient: -1.05,
    density: 2810,
    acousticImpedance: 17.8,
    attenuationCoefficient: 0.012,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.0,
    grainSize: "fine",
    thicknessRange: [1, 150],
    notes: "High-strength aerospace alloy",
  },
  {
    id: "al-2024",
    name: "Aluminum 2024-T3",
    category: "aluminum",
    velocityLongitudinal: 6370,
    velocityShear: 3150,
    velocityTempCoefficient: -1.0,
    density: 2780,
    acousticImpedance: 17.7,
    attenuationCoefficient: 0.01,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.0,
    grainSize: "fine",
    thicknessRange: [0.5, 100],
    notes: "Aerospace structural alloy, fuselage skins",
  },

  // --- Titanium Alloys ---
  {
    id: "ti-grade2",
    name: "Titanium Grade 2 (CP)",
    category: "titanium",
    velocityLongitudinal: 6070,
    velocityShear: 3120,
    velocityTempCoefficient: -0.5,
    density: 4510,
    acousticImpedance: 27.4,
    attenuationCoefficient: 0.03,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.2,
    grainSize: "medium",
    thicknessRange: [1, 100],
    notes: "Commercially pure titanium, chemical processing",
  },
  {
    id: "ti-6al4v",
    name: "Titanium Ti-6Al-4V",
    category: "titanium",
    velocityLongitudinal: 6130,
    velocityShear: 3180,
    velocityTempCoefficient: -0.45,
    density: 4430,
    acousticImpedance: 27.2,
    attenuationCoefficient: 0.05,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.5,
    grainSize: "medium",
    thicknessRange: [2, 150],
    notes: "Most common aerospace Ti alloy, microstructure-dependent attenuation",
  },

  // --- Nickel Alloys ---
  {
    id: "ni-inconel625",
    name: "Inconel 625",
    category: "nickel-alloy",
    velocityLongitudinal: 5820,
    velocityShear: 3020,
    velocityTempCoefficient: -0.6,
    density: 8440,
    acousticImpedance: 49.1,
    attenuationCoefficient: 0.05,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.3,
    grainSize: "medium",
    thicknessRange: [2, 100],
    notes: "Corrosion-resistant superalloy, chemical and marine",
  },
  {
    id: "ni-inconel718",
    name: "Inconel 718",
    category: "nickel-alloy",
    velocityLongitudinal: 5780,
    velocityShear: 3000,
    velocityTempCoefficient: -0.55,
    density: 8190,
    acousticImpedance: 47.3,
    attenuationCoefficient: 0.06,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.4,
    grainSize: "medium",
    thicknessRange: [3, 150],
    notes: "Precipitation-hardened superalloy, turbine discs/blades",
  },

  // --- Copper Alloys ---
  {
    id: "cu-c110",
    name: "Copper C110 (ETP)",
    category: "copper-alloy",
    velocityLongitudinal: 4660,
    velocityShear: 2260,
    velocityTempCoefficient: -0.9,
    density: 8940,
    acousticImpedance: 41.6,
    attenuationCoefficient: 0.04,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.2,
    grainSize: "medium",
    thicknessRange: [1, 100],
    notes: "Electrolytic tough pitch copper, electrical bus bars",
  },
  {
    id: "cu-brass",
    name: "Brass (70Cu-30Zn)",
    category: "copper-alloy",
    velocityLongitudinal: 4430,
    velocityShear: 2120,
    velocityTempCoefficient: -0.85,
    density: 8530,
    acousticImpedance: 37.8,
    attenuationCoefficient: 0.06,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.3,
    grainSize: "medium",
    thicknessRange: [1, 80],
    notes: "Cartridge brass, valve bodies and fittings",
  },
  {
    id: "cu-bronze",
    name: "Phosphor Bronze (C510)",
    category: "copper-alloy",
    velocityLongitudinal: 4530,
    velocityShear: 2230,
    velocityTempCoefficient: -0.85,
    density: 8860,
    acousticImpedance: 40.1,
    attenuationCoefficient: 0.055,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.2,
    grainSize: "medium",
    thicknessRange: [1, 60],
    notes: "Springs, bearings, bushings",
  },

  // --- Cast Irons ---
  {
    id: "ci-gray",
    name: "Gray Cast Iron",
    category: "cast-iron",
    velocityLongitudinal: 4600,
    velocityShear: 2200,
    velocityTempCoefficient: -0.6,
    density: 7200,
    acousticImpedance: 33.1,
    attenuationCoefficient: 0.12,
    attenuationRefFrequency: 2.25,
    attenuationFrequencyExponent: 2.0,
    grainSize: "coarse",
    thicknessRange: [5, 200],
    notes: "High attenuation due to graphite flakes, engine blocks",
  },
  {
    id: "ci-ductile",
    name: "Ductile (Nodular) Cast Iron",
    category: "cast-iron",
    velocityLongitudinal: 5600,
    velocityShear: 3050,
    velocityTempCoefficient: -0.65,
    density: 7100,
    acousticImpedance: 39.8,
    attenuationCoefficient: 0.06,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.5,
    grainSize: "medium",
    thicknessRange: [5, 200],
    notes: "Spheroidal graphite, pipe and automotive",
  },
  {
    id: "ci-white",
    name: "White Cast Iron",
    category: "cast-iron",
    velocityLongitudinal: 5300,
    velocityShear: 2800,
    velocityTempCoefficient: -0.55,
    density: 7700,
    acousticImpedance: 40.8,
    attenuationCoefficient: 0.08,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.6,
    grainSize: "coarse",
    thicknessRange: [5, 150],
    notes: "Hard carbide structure, wear-resistant linings",
  },

  // --- Plastics ---
  {
    id: "pl-hdpe",
    name: "HDPE (High-Density Polyethylene)",
    category: "plastic",
    velocityLongitudinal: 2430,
    velocityShear: 950,
    velocityTempCoefficient: -3.5,
    density: 960,
    acousticImpedance: 2.33,
    attenuationCoefficient: 0.8,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.5,
    grainSize: "fine",
    thicknessRange: [2, 50],
    notes: "Pipe, tanks; high attenuation, low frequency recommended",
  },
  {
    id: "pl-pvc",
    name: "PVC (Polyvinyl Chloride)",
    category: "plastic",
    velocityLongitudinal: 2395,
    velocityShear: 1060,
    velocityTempCoefficient: -3.0,
    density: 1400,
    acousticImpedance: 3.35,
    attenuationCoefficient: 0.7,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.8,
    grainSize: "fine",
    thicknessRange: [2, 40],
    notes: "Pipe, rigid/flexible; temperature sensitive",
  },
  {
    id: "pl-nylon",
    name: "Nylon 6/6",
    category: "plastic",
    velocityLongitudinal: 2620,
    velocityShear: 1070,
    velocityTempCoefficient: -4.0,
    density: 1140,
    acousticImpedance: 2.99,
    attenuationCoefficient: 1.0,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.6,
    grainSize: "fine",
    thicknessRange: [1, 40],
    notes: "Engineering plastic, gears, bearings",
  },
  {
    id: "pl-ptfe",
    name: "PTFE (Teflon)",
    category: "plastic",
    velocityLongitudinal: 1390,
    velocityShear: 550,
    velocityTempCoefficient: -5.0,
    density: 2170,
    acousticImpedance: 3.02,
    attenuationCoefficient: 1.2,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 2.0,
    grainSize: "fine",
    thicknessRange: [1, 30],
    notes: "Very high attenuation, chemical-resistant seals/linings",
  },

  // --- Composites ---
  {
    id: "comp-cfrp",
    name: "CFRP (Carbon Fiber Reinforced Polymer)",
    category: "composite",
    velocityLongitudinal: 3000,
    velocityShear: 1600,
    velocityTempCoefficient: -2.0,
    density: 1600,
    acousticImpedance: 4.8,
    attenuationCoefficient: 0.25,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.8,
    grainSize: "fine",
    thicknessRange: [1, 40],
    notes: "Highly anisotropic; velocity depends on fiber orientation",
  },
  {
    id: "comp-gfrp",
    name: "GFRP (Glass Fiber Reinforced Polymer)",
    category: "composite",
    velocityLongitudinal: 2800,
    velocityShear: 1400,
    velocityTempCoefficient: -2.5,
    density: 1900,
    acousticImpedance: 5.32,
    attenuationCoefficient: 0.35,
    attenuationRefFrequency: 5,
    attenuationFrequencyExponent: 1.6,
    grainSize: "fine",
    thicknessRange: [2, 60],
    notes: "Wind turbine blades, boat hulls, tanks",
  },
]

// -----------------------------------------------------------------------------
// Couplant Database
// -----------------------------------------------------------------------------

export const COUPLANTS_DB: CouplantProperties[] = [
  {
    id: "coup-water",
    name: "Water",
    category: "couplant",
    velocityLongitudinal: 1480,
    velocityShear: 0,
    velocityTempCoefficient: 3.0, // positive! water speeds up to ~74 deg C
    density: 1000,
    acousticImpedance: 1.48,
    typicalThickness: [0.01, 0.5],
    viscosity: 1.0,
    maxTemperature: 100,
    notes: "Immersion / squirter systems; cheapest, lowest viscosity",
  },
  {
    id: "coup-glycerin",
    name: "Glycerin",
    category: "couplant",
    velocityLongitudinal: 1920,
    velocityShear: 0,
    velocityTempCoefficient: -2.2,
    density: 1260,
    acousticImpedance: 2.42,
    typicalThickness: [0.02, 0.2],
    viscosity: 1500,
    maxTemperature: 160,
    notes: "Good impedance matching, high viscosity, good for vertical surfaces",
  },
  {
    id: "coup-gel",
    name: "Ultrasonic Gel",
    category: "couplant",
    velocityLongitudinal: 1550,
    velocityShear: 0,
    velocityTempCoefficient: 1.5,
    density: 1050,
    acousticImpedance: 1.63,
    typicalThickness: [0.02, 0.3],
    viscosity: 50000,
    maxTemperature: 50,
    notes: "Standard contact coupling, thixotropic, good for overhead",
  },
  {
    id: "coup-oil",
    name: "Machine Oil (SAE 30)",
    category: "couplant",
    velocityLongitudinal: 1490,
    velocityShear: 0,
    velocityTempCoefficient: -3.5,
    density: 870,
    acousticImpedance: 1.30,
    typicalThickness: [0.01, 0.15],
    viscosity: 300,
    maxTemperature: 120,
    notes: "Good for high-temperature surfaces, penetrates rough surfaces",
  },
]

// -----------------------------------------------------------------------------
// Transducer Database (Commercial-spec probes)
// -----------------------------------------------------------------------------

export const TRANSDUCERS_DB: TransducerSpec[] = [
  // --- Contact Probes ---
  {
    id: "ct-1mhz-25mm",
    name: "1 MHz / 25mm Contact",
    probeType: "contact",
    frequency: 1,
    bandwidthPercent: 40,
    elementDiameter: 25,
    nearFieldSteel: 2.7,
    nearFieldWater: 10.6,
    beamSpreadHalfAngle: 13.5,
    connector: "BNC",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 0,
    applications: [
      "Thick-section castings",
      "Coarse-grained materials",
      "Forgings > 100mm",
    ],
    modelHint: "A102S / V101",
  },
  {
    id: "ct-2.25mhz-13mm",
    name: "2.25 MHz / 13mm Contact",
    probeType: "contact",
    frequency: 2.25,
    bandwidthPercent: 55,
    elementDiameter: 13,
    nearFieldSteel: 9.6,
    nearFieldWater: 38.2,
    beamSpreadHalfAngle: 8.8,
    connector: "BNC",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 0,
    applications: [
      "General-purpose flaw detection",
      "Weld inspection",
      "Corrosion mapping",
    ],
    modelHint: "A109S / V106",
  },
  {
    id: "ct-5mhz-10mm",
    name: "5 MHz / 10mm Contact",
    probeType: "contact",
    frequency: 5,
    bandwidthPercent: 60,
    elementDiameter: 10,
    nearFieldSteel: 10.6,
    nearFieldWater: 42.2,
    beamSpreadHalfAngle: 5.4,
    connector: "BNC",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 0,
    applications: [
      "Thin-wall tubing",
      "Precision thickness gauging",
      "Flaw detection in fine-grained metals",
    ],
    modelHint: "A110S / V109",
  },
  {
    id: "ct-5mhz-20mm",
    name: "5 MHz / 20mm Contact",
    probeType: "contact",
    frequency: 5,
    bandwidthPercent: 55,
    elementDiameter: 20,
    nearFieldSteel: 42.4,
    nearFieldWater: 168.9,
    beamSpreadHalfAngle: 2.7,
    connector: "BNC",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 0,
    applications: [
      "Plate inspection",
      "Forging inspection",
      "Large-area scanning",
    ],
    modelHint: "A113S / V110",
  },
  {
    id: "ct-10mhz-6mm",
    name: "10 MHz / 6mm Contact",
    probeType: "contact",
    frequency: 10,
    bandwidthPercent: 70,
    elementDiameter: 6,
    nearFieldSteel: 15.3,
    nearFieldWater: 60.8,
    beamSpreadHalfAngle: 4.7,
    connector: "Microdot",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 0,
    applications: [
      "Thin sheet metal",
      "Precision measurements",
      "Aerospace skins",
    ],
    modelHint: "A112S / V112",
  },
  {
    id: "ct-15mhz-3mm",
    name: "15 MHz / 3mm Contact",
    probeType: "contact",
    frequency: 15,
    bandwidthPercent: 65,
    elementDiameter: 3,
    nearFieldSteel: 5.7,
    nearFieldWater: 22.8,
    beamSpreadHalfAngle: 6.3,
    connector: "Microdot",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 0,
    applications: [
      "Very thin materials < 2mm",
      "Coating thickness",
      "Small parts",
    ],
    modelHint: "V116",
  },

  // --- Delay Line Probes ---
  {
    id: "dl-5mhz-6mm",
    name: "5 MHz / 6mm Delay Line",
    probeType: "delay-line",
    frequency: 5,
    bandwidthPercent: 70,
    elementDiameter: 6,
    nearFieldSteel: 3.8,
    nearFieldWater: 15.2,
    beamSpreadHalfAngle: 9.0,
    connector: "Lemo 01",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 4.5,
    applications: [
      "Thin-wall thickness gauging",
      "High-temperature surfaces (with replaceable tips)",
      "Near-surface flaw detection",
    ],
    modelHint: "DL-5M6 / V202",
  },
  {
    id: "dl-10mhz-6mm",
    name: "10 MHz / 6mm Delay Line",
    probeType: "delay-line",
    frequency: 10,
    bandwidthPercent: 75,
    elementDiameter: 6,
    nearFieldSteel: 15.3,
    nearFieldWater: 60.8,
    beamSpreadHalfAngle: 4.7,
    connector: "Lemo 01",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 4.0,
    applications: [
      "Precision thickness gauging",
      "Thin materials 0.5-10mm",
      "Corrosion mapping",
    ],
    modelHint: "DL-10M6 / V206",
  },
  {
    id: "dl-20mhz-3mm",
    name: "20 MHz / 3mm Delay Line",
    probeType: "delay-line",
    frequency: 20,
    bandwidthPercent: 80,
    elementDiameter: 3,
    nearFieldSteel: 15.3,
    nearFieldWater: 60.8,
    beamSpreadHalfAngle: 3.2,
    connector: "Microdot",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 3.5,
    applications: [
      "Ultra-thin materials < 1mm",
      "Multi-layer coatings",
      "Precision metrology",
    ],
    modelHint: "V208",
  },

  // --- Dual Element Probes ---
  {
    id: "de-2.25mhz-16mm",
    name: "2.25 MHz / 16mm Dual Element",
    probeType: "dual-element",
    frequency: 2.25,
    bandwidthPercent: 50,
    elementDiameter: 16,
    nearFieldSteel: 7.2,
    nearFieldWater: 28.8,
    beamSpreadHalfAngle: 10.2,
    connector: "Lemo 01",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 5.0,
    applications: [
      "Corrosion thickness gauging",
      "Rough / curved surfaces",
      "In-service pipe inspection",
    ],
    modelHint: "D790 / DL-2M16",
  },
  {
    id: "de-5mhz-10mm",
    name: "5 MHz / 10mm Dual Element",
    probeType: "dual-element",
    frequency: 5,
    bandwidthPercent: 60,
    elementDiameter: 10,
    nearFieldSteel: 5.3,
    nearFieldWater: 21.1,
    beamSpreadHalfAngle: 7.6,
    connector: "Lemo 01",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 4.2,
    applications: [
      "General corrosion gauging",
      "Boiler tubes",
      "Tank floor scanning",
    ],
    modelHint: "D791 / DL-5M10",
  },
  {
    id: "de-7.5mhz-6mm",
    name: "7.5 MHz / 6mm Dual Element",
    probeType: "dual-element",
    frequency: 7.5,
    bandwidthPercent: 65,
    elementDiameter: 6,
    nearFieldSteel: 5.7,
    nearFieldWater: 22.8,
    beamSpreadHalfAngle: 8.3,
    connector: "Lemo 01",
    wedgeAngle: 0,
    refractedAngle: 0,
    waveMode: "longitudinal",
    delayLineMicroseconds: 3.8,
    applications: [
      "Thin-wall corrosion",
      "Small-diameter tubing",
      "Remaining wall thickness",
    ],
    modelHint: "D797 / DL-7.5M6",
  },

  // --- Angle Beam Probes ---
  {
    id: "ab-2.25mhz-45deg",
    name: "2.25 MHz / 45 deg Angle Beam",
    probeType: "angle-beam",
    frequency: 2.25,
    bandwidthPercent: 50,
    elementDiameter: 13,
    nearFieldSteel: 4.8,
    nearFieldWater: 19.1,
    beamSpreadHalfAngle: 7.2,
    connector: "BNC",
    wedgeAngle: 27.5,
    refractedAngle: 45,
    waveMode: "shear",
    delayLineMicroseconds: 8.0,
    applications: [
      "Weld inspection",
      "Thick sections > 25mm",
      "Structural steel joints",
    ],
    modelHint: "A430S / ABWS-4T",
  },
  {
    id: "ab-2.25mhz-60deg",
    name: "2.25 MHz / 60 deg Angle Beam",
    probeType: "angle-beam",
    frequency: 2.25,
    bandwidthPercent: 50,
    elementDiameter: 13,
    nearFieldSteel: 4.8,
    nearFieldWater: 19.1,
    beamSpreadHalfAngle: 7.2,
    connector: "BNC",
    wedgeAngle: 35.0,
    refractedAngle: 60,
    waveMode: "shear",
    delayLineMicroseconds: 9.5,
    applications: [
      "Weld root inspection",
      "Toe cracks",
      "Structural connections",
    ],
    modelHint: "A431S / ABWS-6T",
  },
  {
    id: "ab-2.25mhz-70deg",
    name: "2.25 MHz / 70 deg Angle Beam",
    probeType: "angle-beam",
    frequency: 2.25,
    bandwidthPercent: 50,
    elementDiameter: 13,
    nearFieldSteel: 4.8,
    nearFieldWater: 19.1,
    beamSpreadHalfAngle: 7.2,
    connector: "BNC",
    wedgeAngle: 39.5,
    refractedAngle: 70,
    waveMode: "shear",
    delayLineMicroseconds: 11.0,
    applications: [
      "Weld inspection, thin-wall",
      "Surface-breaking cracks",
      "Lamellar tearing detection",
    ],
    modelHint: "A432S / ABWS-7T",
  },
  {
    id: "ab-4mhz-45deg",
    name: "4 MHz / 45 deg Angle Beam",
    probeType: "angle-beam",
    frequency: 4,
    bandwidthPercent: 55,
    elementDiameter: 10,
    nearFieldSteel: 5.4,
    nearFieldWater: 21.5,
    beamSpreadHalfAngle: 5.7,
    connector: "BNC",
    wedgeAngle: 27.5,
    refractedAngle: 45,
    waveMode: "shear",
    delayLineMicroseconds: 7.5,
    applications: [
      "Weld inspection, medium wall",
      "Piping welds",
      "Pressure vessel nozzles",
    ],
    modelHint: "A433S / ABWS-4TH",
  },
  {
    id: "ab-4mhz-60deg",
    name: "4 MHz / 60 deg Angle Beam",
    probeType: "angle-beam",
    frequency: 4,
    bandwidthPercent: 55,
    elementDiameter: 10,
    nearFieldSteel: 5.4,
    nearFieldWater: 21.5,
    beamSpreadHalfAngle: 5.7,
    connector: "BNC",
    wedgeAngle: 35.0,
    refractedAngle: 60,
    waveMode: "shear",
    delayLineMicroseconds: 9.0,
    applications: [
      "Pipe girth welds",
      "Fillet welds",
      "Root defect detection",
    ],
    modelHint: "A434S / ABWS-6TH",
  },
  {
    id: "ab-5mhz-70deg",
    name: "5 MHz / 70 deg Angle Beam",
    probeType: "angle-beam",
    frequency: 5,
    bandwidthPercent: 60,
    elementDiameter: 8,
    nearFieldSteel: 5.4,
    nearFieldWater: 21.5,
    beamSpreadHalfAngle: 5.2,
    connector: "Lemo 00",
    wedgeAngle: 39.5,
    refractedAngle: 70,
    waveMode: "shear",
    delayLineMicroseconds: 10.5,
    applications: [
      "Thin-wall weld inspection",
      "Small-bore piping",
      "Near-surface cracks",
    ],
    modelHint: "A435S / ABWS-7TH5",
  },
]

// -----------------------------------------------------------------------------
// Probe Type Labels
// -----------------------------------------------------------------------------

export const PROBE_TYPE_LABELS: Record<ProbeType, string> = {
  contact: "Contact",
  "delay-line": "Delay Line",
  "dual-element": "Dual Element",
  "angle-beam": "Angle Beam",
}

// -----------------------------------------------------------------------------
// Helper: look up material by ID
// -----------------------------------------------------------------------------

export function getMaterialById(id: string): MaterialProperties | undefined {
  return MATERIALS_DB.find((m) => m.id === id)
}

export function getCouplantById(id: string): CouplantProperties | undefined {
  return COUPLANTS_DB.find((c) => c.id === id)
}

export function getTransducerById(id: string): TransducerSpec | undefined {
  return TRANSDUCERS_DB.find((t) => t.id === id)
}

// -----------------------------------------------------------------------------
// Group materials by category (for grouped select)
// -----------------------------------------------------------------------------

export function getMaterialsByCategory(): Record<MaterialCategory, MaterialProperties[]> {
  const grouped = {} as Record<MaterialCategory, MaterialProperties[]>
  for (const mat of MATERIALS_DB) {
    if (!grouped[mat.category]) {
      grouped[mat.category] = []
    }
    grouped[mat.category].push(mat)
  }
  return grouped
}

// -----------------------------------------------------------------------------
// Group transducers by probe type
// -----------------------------------------------------------------------------

export function getTransducersByType(): Record<ProbeType, TransducerSpec[]> {
  const grouped = {} as Record<ProbeType, TransducerSpec[]>
  for (const t of TRANSDUCERS_DB) {
    if (!grouped[t.probeType]) {
      grouped[t.probeType] = []
    }
    grouped[t.probeType].push(t)
  }
  return grouped
}

// -----------------------------------------------------------------------------
// Temperature-Corrected Velocity
// -----------------------------------------------------------------------------

/**
 * Compute the longitudinal velocity at a given temperature.
 * Reference temperature is 20 deg C.
 * v(T) = v_ref + coeff * (T - 20)
 */
export function velocityAtTemperature(
  refVelocity: number,
  tempCoefficient: number,
  temperatureC: number,
): number {
  return refVelocity + tempCoefficient * (temperatureC - 20)
}

// -----------------------------------------------------------------------------
// Frequency-Dependent Attenuation
// -----------------------------------------------------------------------------

/**
 * Compute the attenuation coefficient at an arbitrary frequency.
 * alpha(f) = alpha_ref * (f / f_ref)^n
 * Returns dB/mm.
 */
export function attenuationAtFrequency(
  attenuationRef: number,
  refFrequency: number,
  frequencyExponent: number,
  frequencyMHz: number,
): number {
  if (refFrequency <= 0) return attenuationRef
  return attenuationRef * Math.pow(frequencyMHz / refFrequency, frequencyExponent)
}

// -----------------------------------------------------------------------------
// Couplant Modeling Functions
// -----------------------------------------------------------------------------

/**
 * Compute the transmission coefficient at a single interface between
 * two media, based on acoustic impedances (in MRayl).
 * Returns linear amplitude transmission coefficient (0-1).
 *
 * T = 2*Z2 / (Z1 + Z2)
 * For intensity: T_intensity = 4*Z1*Z2 / (Z1+Z2)^2
 */
export function transmissionCoefficient(z1: number, z2: number): number {
  if (z1 + z2 === 0) return 0
  return (2 * z2) / (z1 + z2)
}

/**
 * Compute the reflection coefficient at a single interface.
 * R = (Z2 - Z1) / (Z2 + Z1)
 * Returns signed value; positive means same phase.
 */
export function reflectionCoefficient(z1: number, z2: number): number {
  if (z1 + z2 === 0) return 0
  return (z2 - z1) / (z2 + z1)
}

/**
 * Compute total couplant layer transmission loss in dB.
 * This models a thin couplant layer between the transducer wear plate
 * (assumed piezo-ceramic face, Z ~ 30 MRayl) and the test material.
 *
 * For a thin layer (< lambda/4), the loss is primarily from impedance mismatch.
 * For thicker layers, multiple reflections and resonance effects appear.
 *
 * Simplified model: two-interface amplitude loss, round-trip.
 *
 * @param couplant - Couplant properties
 * @param material - Test material properties
 * @param layerThicknessMm - Couplant layer thickness in mm
 * @param frequencyMHz - Operating frequency in MHz
 * @returns Loss in dB (positive value = loss)
 */
export function couplantTransmissionLoss(
  couplant: CouplantProperties,
  material: MaterialProperties,
  layerThicknessMm: number,
  frequencyMHz: number,
): number {
  // Transducer face impedance (typical PZT ceramic)
  const zTransducer = 30 // MRayl
  const zCouplant = couplant.acousticImpedance
  const zMaterial = material.acousticImpedance

  // Transmission through transducer-couplant interface
  const t1 = transmissionCoefficient(zTransducer, zCouplant)
  // Transmission through couplant-material interface
  const t2 = transmissionCoefficient(zCouplant, zMaterial)

  // Total one-way amplitude transmission
  const tTotal = t1 * t2

  // For round trip, signal passes through 4 interfaces total
  // (transducer->couplant->material on send, material->couplant->transducer on receive)
  const tRoundTrip = tTotal * tTotal

  // dB loss from impedance mismatch
  let lossdB = 0
  if (tRoundTrip > 0) {
    lossdB = -20 * Math.log10(tRoundTrip)
  } else {
    lossdB = 100 // total loss
  }

  // Additional loss from couplant layer attenuation (very thin, usually small)
  // Rough attenuation for liquid couplants: ~0.01 dB/mm/MHz
  const couplantAttenuation = 0.01 * layerThicknessMm * frequencyMHz * 2 // round trip

  return lossdB + couplantAttenuation
}

/**
 * Compute how well a couplant matches impedances between transducer and material.
 * Returns a percentage where 100% = perfect quarter-wave matching.
 * Ideal couplant impedance: Z_couplant = sqrt(Z_transducer * Z_material)
 */
export function couplantImpedanceMatchQuality(
  couplant: CouplantProperties,
  material: MaterialProperties,
): number {
  const zTransducer = 30 // MRayl (typical PZT)
  const zIdeal = Math.sqrt(zTransducer * material.acousticImpedance)
  const zActual = couplant.acousticImpedance

  // Ratio of actual to ideal, capped at 100%
  const ratio = zActual / zIdeal
  // Convert to quality: 1.0 = perfect, deviation = worse
  const quality = 1 - Math.abs(1 - ratio)
  return Math.max(0, Math.min(100, quality * 100))
}

/**
 * Compute couplant velocity adjusted for temperature.
 * Water is special: velocity increases up to ~74 deg C, then decreases.
 */
export function couplantVelocityAtTemperature(
  couplant: CouplantProperties,
  temperatureC: number,
): number {
  if (couplant.id === "coup-water") {
    // Bilaniuk & Wong polynomial approximation for water
    // v = 1402.39 + 5.0383*T - 0.0580*T^2 + 3.34e-4*T^3 - 1.48e-6*T^4 + 3.15e-9*T^5
    const T = temperatureC
    return (
      1402.39 +
      5.0383 * T -
      0.058 * T * T +
      3.34e-4 * T * T * T -
      1.48e-6 * T * T * T * T +
      3.15e-9 * T * T * T * T * T
    )
  }
  // Other couplants: linear model
  return couplant.velocityLongitudinal + couplant.velocityTempCoefficient * (temperatureC - 20)
}

// -----------------------------------------------------------------------------
// Near-Field / Beam Spread Calculators
// -----------------------------------------------------------------------------

/**
 * Calculate near-field distance (Fresnel zone length).
 * N = D^2 * f / (4 * v)
 * where D = element diameter (m), f = frequency (Hz), v = velocity (m/s)
 * Returns mm.
 */
export function calculateNearField(
  elementDiameterMm: number,
  frequencyMHz: number,
  velocityMs: number,
): number {
  if (elementDiameterMm <= 0 || frequencyMHz <= 0 || velocityMs <= 0) {
    return 0
  }
  const D = elementDiameterMm / 1000 // m
  const f = frequencyMHz * 1e6 // Hz
  const N = (D * D * f) / (4 * velocityMs) // m
  return N * 1000 // mm
}

/**
 * Calculate half-angle beam spread (divergence) for a circular element.
 * sin(theta) = 1.22 * lambda / D
 * Returns degrees.
 */
export function calculateBeamSpread(
  elementDiameterMm: number,
  frequencyMHz: number,
  velocityMs: number,
): number {
  if (elementDiameterMm <= 0 || frequencyMHz <= 0 || velocityMs <= 0) {
    return 0
  }
  const lambda = velocityMs / (frequencyMHz * 1e6) // wavelength in m
  const D = elementDiameterMm / 1000 // m
  const sinTheta = (1.22 * lambda) / D
  if (sinTheta >= 1) return 90
  if (sinTheta <= -1) return -90
  return (Math.asin(sinTheta) * 180) / Math.PI
}

/**
 * Calculate wavelength in mm.
 */
export function calculateWavelength(
  frequencyMHz: number,
  velocityMs: number,
): number {
  if (frequencyMHz <= 0 || velocityMs <= 0) {
    return 0
  }
  return velocityMs / (frequencyMHz * 1e3) // mm
}

// -----------------------------------------------------------------------------
// Surface Condition Modeling
// -----------------------------------------------------------------------------

/**
 * Additional one-way signal loss due to surface condition, in dB.
 * Rough/corroded surfaces scatter energy and reduce coupling efficiency.
 */
export function surfaceConditionLoss(condition: SurfaceCondition): number {
  return SURFACE_CONDITION_LOSS[condition]
}

// -----------------------------------------------------------------------------
// Grain Noise Estimation
// -----------------------------------------------------------------------------

/**
 * Estimate material grain noise amplitude (relative 0-1) based on grain size
 * and frequency. Higher frequency + coarser grain = more noise.
 * This is a simplified Rayleigh scattering model.
 */
export function grainNoiseEstimate(
  grainSize: GrainSize,
  frequencyMHz: number,
): number {
  const grainFactor = grainSize === "fine" ? 0.005 : grainSize === "medium" ? 0.02 : 0.06
  // Rayleigh scattering: noise ~ f^2 for grain size << wavelength
  return grainFactor * Math.pow(frequencyMHz / 5, 2)
}

// -----------------------------------------------------------------------------
// Legacy compatibility: MATERIAL_VELOCITIES equivalent
// -----------------------------------------------------------------------------

/**
 * Build a simplified velocity map matching the old MATERIAL_VELOCITIES shape,
 * for backward-compatibility with ut-signal.ts if needed.
 */
export function getLegacyVelocityMap(): Record<
  string,
  { longitudinal: number; shear: number }
> {
  const map: Record<string, { longitudinal: number; shear: number }> = {}
  for (const mat of MATERIALS_DB) {
    map[mat.id] = {
      longitudinal: mat.velocityLongitudinal,
      shear: mat.velocityShear,
    }
  }
  for (const coup of COUPLANTS_DB) {
    map[coup.id] = {
      longitudinal: coup.velocityLongitudinal,
      shear: coup.velocityShear,
    }
  }
  return map
}
