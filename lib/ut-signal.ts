/**
 * ut-signal.ts — Core physics engine for the UT simulator
 *
 * This is the central physics module for the entire NDT training platform.
 * It models the complete ultrasonic signal chain from electrical excitation
 * through acoustic propagation to displayed waveform, producing realistic
 * A-scan waveforms suitable for training and demonstration purposes.
 *
 * Signal chain (pulse-echo mode):
 *   Pulser (electrical spike/square-wave)
 *     -> Transducer TX (piezoelectric conversion, bandwidth shaping)
 *       -> Couplant layer (impedance matching, transmission loss)
 *         -> Material bulk (attenuation, beam spread, grain scattering)
 *           -> Reflector (backwall / flaw — impedance mismatch reflection)
 *         -> Material return path (same losses applied again)
 *       -> Couplant exit
 *     -> Transducer RX (receive, bandwidth filtering)
 *   -> Receiver electronics (gain, DAC/TCG, reject, rectification)
 *     -> Display (A-scan waveform array)
 *
 * Physics models included:
 *   - Near-field (Fresnel zone): N = D^2 f / (4v), with amplitude oscillation model
 *   - Beam spread / divergence: sin(theta) = K * lambda / D
 *   - Acoustic impedance: Z = rho * v, with reflection/transmission coefficients
 *   - Frequency-dependent attenuation: alpha(f) = alpha0 * (f/f_ref)^n
 *   - Gabor wavelet pulse model: Gaussian-modulated sinusoid with asymmetric damping
 *   - Dead zone (initial pulse ringdown with frequency chirp)
 *   - Coupling quality effects (couplant impedance + coverage factor)
 *   - Surface roughness scattering (Ogilvy model approximation)
 *   - Temperature-dependent velocity: v(T) = v(T_ref) + coeff * (T - T_ref)
 *   - Grain scattering noise (Rayleigh / stochastic / geometric regimes)
 *   - Mode conversion at interfaces (simplified Zoeppritz)
 *   - Diffraction corrections for finite reflectors vs beam cross-section
 *   - DAC (Distance Amplitude Correction) with dB-domain interpolation
 *   - TCG (Time Corrected Gain) — gain-vs-time equivalent of DAC
 *   - Full transfer function breakdown (per-echo loss budget)
 *
 * Consumed by: thickness page, ascan-display component, calibration module,
 *              useSignalWorker hook, and ~20 other components.
 *
 * Key design decisions:
 *   - All internal units: mm, m/s, MHz, us, dB, MRayl, kg/m^3
 *   - 60% FSH calibration normalisation ensures the first backwall echo
 *     appears at 60% full-screen height at 0 dB gain (matching real instruments)
 *   - Sample rate fixed at 100 points/us for A-scan generation
 *   - Seeded PRNG for grain noise gives reproducible-within-frame waveforms
 *     while still varying between simulation updates
 *   - Backward-compatible: original function signatures preserved; new fields optional
 */

// ===========================================================================
// SECTION 1: Type Definitions
// ===========================================================================
//
// Core interfaces that define the input/output contracts for the physics engine.
// These types flow from the thickness page (and other consumers) into the
// signal generation and measurement functions.
//
// Data flow: Page state -> TransducerConfig + MaterialConfig + SignalConfig
//            -> generateAScan() -> WaveformPoint[]
//            -> measureGate() -> GateMeasurement
//
// All original fields are preserved for backward compatibility.
// New fields are optional and default to sensible values when absent.
// ---------------------------------------------------------------------------

/** Transducer (probe) configuration — defines the sound source characteristics */
export interface TransducerConfig {
  frequency: number       // MHz
  elementSize: number     // mm (diameter for circular, side for square)
  waveMode: "longitudinal" | "shear"
  damping: number         // 0-1, higher = more damping
  bandwidth: "narrow" | "medium" | "wide"
  // --- new optional fields ---
  shape?: "circular" | "square"               // element geometry (default circular)
  focusDistance?: number                       // mm, 0 or undefined = unfocused
  wearPlateThickness?: number                 // mm, delay line / wear plate
  wearPlateVelocity?: number                  // m/s in wear plate material
}

/** Test material configuration — defines the medium the sound travels through */
export interface MaterialConfig {
  velocity: number        // m/s (longitudinal or shear based on wave mode)
  thickness: number       // mm
  attenuation: number     // dB/mm (at reference frequency, see attenuationFreqRef)
  // --- new optional fields ---
  density?: number                            // kg/m^3
  velocityShear?: number                      // m/s (explicit shear velocity)
  attenuationExponent?: number                // n in alpha = alpha0 * f^n (default 1)
  attenuationFreqRef?: number                 // MHz reference frequency for attenuation coeff (default = transducer freq)
  grainSizeMm?: number                        // average grain size in mm (affects structural noise)
  surfaceRoughness?: number                   // Ra in micrometres
  temperature?: number                        // degrees C (default 20)
  temperatureCoefficient?: number             // (m/s) / degC  velocity change per degree
}

/**
 * Signal / instrument configuration — controls the receiver, display, and pulser.
 * This is the largest config interface because it models the full instrument
 * front-panel controls (gain, range, delay, rectification, filters, etc.)
 */
export interface SignalConfig {
  gain: number            // dB
  range: number           // mm (sound path range)
  delay: number           // us (display delay)
  noiseFloor: number      // 0-1
  rectification: "rf" | "half-wave" | "full-wave"
  prf: number             // Hz (pulse repetition frequency)
  pulserEnergy: "low" | "medium" | "high"
  // --- new optional fields ---
  dacEnabled?: boolean                        // enable DAC curve
  dacPoints?: { distance: number; gain: number }[]  // DAC reference points
  couplingQuality?: number                    // 0-1, 1 = perfect coupling (default 0.85)
  couplantMaterial?: string                   // key into MATERIAL_DATABASE
  reject?: number                             // % FSH below which signal is suppressed

  // --- Flaw Detector Pulser parameters ---
  pulserMode?: "spike" | "square-wave"        // Spike vs square wave pulser
  pulseWidth?: number                         // ns (50-500 for square wave)
  pulserVoltage?: number                      // V (100, 200, 300, 400)
  pulserImpedance?: number                    // ohms (50 or 75)

  // --- Flaw Detector Receiver parameters ---
  receiverMode?: "pe" | "dual" | "thru"       // Pulse-Echo, Dual, Through-transmission
  filter?: "off" | "broadband" | string        // Filter selection (key into EPOCH_FILTERS or "off")
  filterLow?: number                           // MHz - low cutoff for bandpass
  filterHigh?: number                          // MHz - high cutoff for bandpass
  smoothing?: number                           // 0-100%, signal smoothing amount
  // (reject already defined above)

  // --- Flaw Detector Display parameters ---
  velocityUnits?: "m/s" | "in/us"             // velocity display units
  dbRef?: number                               // reference level in dB
  displayMode?: "normal" | "peak-memory" | "peak-envelope" | "fill"  // A-scan display modes
  peakMemoryMode?: "peak" | "envelope"         // peak memory sub-mode

  // --- Flaw Detector specific calibration/correction ---
  zeroOffset?: number                          // us - probe zero offset
  angleCorrection?: number                     // degrees - refracted angle for depth calc
  curvedSurface?: {                            // curved surface correction
    enabled: boolean
    outerDiameter: number                      // mm
    direction: "convex" | "concave"
  }
}

/**
 * Gate configuration — defines a time window on the A-scan for automated measurement.
 * Gates detect echoes by monitoring amplitude within a specified time range.
 * The thickness page uses Gate A for pulse-echo and Gates A+B for echo-echo modes.
 */
export interface GateConfig {
  enabled: boolean
  start: number           // us
  width: number           // us
  threshold: number       // % FSH
  mode: "peak" | "first-crossing" | "max-peak"
  // --- Flaw Detector gate fields ---
  alarm?: boolean                                    // gate alarm enabled
  alarmLogic?: "positive" | "negative"               // trigger above or below threshold
  tracking?: "off" | "interface" | "gate-to-gate"    // IF tracking, G2G tracking
  trackingSource?: "A" | "B"                         // which gate to track from
  minimumWidth?: number                              // us - minimum gate width for auto-tracking
  holdTime?: number                                  // ms - peak hold time within gate
  measMode?: "depth" | "soundpath" | "tof"           // what measurement to report
  triggerLevel?: number                              // % - separate trigger level from display threshold
}

/** Internal echo descriptor — used during A-scan generation to track individual echoes */
export interface EchoData {
  time: number            // us
  amplitude: number       // 0-1
  type: "initial-pulse" | "backwall" | "flaw" | "multiple"
  // --- new optional fields ---
  soundPath?: number      // mm one-way distance
  transferLossDb?: number // total transfer loss applied to this echo
}

/** Single sample in the A-scan waveform — the primary output of generateAScan() */
export interface WaveformPoint {
  time: number            // us
  amplitude: number       // -1 to 1 for RF, 0 to 1 for rectified
}

/** Result of gate measurement — the primary output of measureGate() */
export interface GateMeasurement {
  peakAmplitude: number   // % FSH
  peakTime: number        // us
  soundPath: number       // mm
  thickness: number       // mm
  triggered: boolean
  // --- Flaw Detector measurement fields ---
  depth?: number              // angle-corrected depth (mm)
  surfaceDistance?: number     // surface distance for angle beam (mm)
  legNumber?: number           // 1st or 2nd leg
  risetime?: number            // signal rise time in ns
  crossingTime?: number        // first threshold crossing time (us)
  gateStatus?: "armed" | "triggered" | "alarm"
}

// ---------------------------------------------------------------------------
// Extended interfaces — physics result types and database schemas
// ---------------------------------------------------------------------------

/**
 * Comprehensive material entry for the material database.
 * All acoustic properties are at 20 degC reference temperature unless noted.
 * Impedance values are pre-computed (Z = density * velocity / 1e6) for performance.
 */
export interface MaterialProperties {
  name: string
  longitudinalVelocity: number       // m/s at 20 degC
  shearVelocity: number              // m/s at 20 degC
  density: number                    // kg/m^3
  acousticImpedanceLongitudinal: number  // MRayl (10^6 kg/(m^2 s))
  acousticImpedanceShear: number         // MRayl
  attenuationCoeff: number           // dB/mm at 5 MHz longitudinal
  attenuationExponent: number        // n in alpha = alpha0 * f^n
  temperatureCoeffLongitudinal: number   // (m/s)/degC
  temperatureCoeffShear: number          // (m/s)/degC
  grainSizeMm: number               // typical grain size mm
}

/** Result of near-field calculation */
export interface NearFieldResult {
  nearFieldLength: number    // mm
  isInNearField: boolean     // true if distance < N
  amplitudeCorrection: number // multiplicative factor for near-field effects
}

/** Beam geometry at a given distance */
export interface BeamGeometry {
  halfAngle: number          // degrees, half-angle beam spread
  beamDiameter: number       // mm at the given distance
  nearFieldLength: number    // mm
  focalZoneStart: number     // mm
  focalZoneEnd: number       // mm
}

/** Interface reflection/transmission result */
export interface InterfaceCoefficients {
  reflectionPressure: number      // R = (Z2-Z1)/(Z2+Z1), can be negative
  reflectionEnergy: number        // R^2
  transmissionPressure: number    // T = 2*Z2/(Z2+Z1)
  transmissionEnergy: number      // 1 - R^2  (energy conservation)
}

/** DAC curve point */
export interface DACPoint {
  distance: number   // mm
  gainDb: number     // dB correction at this distance
  amplitude: number  // linear amplitude at this distance (0-1)
}

/**
 * Transfer function loss breakdown for a single echo path.
 * Itemises every loss mechanism in the signal chain so that each echo's
 * amplitude can be traced back to its physical causes. Used by calculateTransferLoss().
 */
export interface TransferLossBreakdown {
  beamSpreadDb: number
  attenuationDb: number
  interfaceLossDb: number       // entry + exit surface losses
  couplingLossDb: number
  roughnessLossDb: number
  diffraction: number           // multiplicative factor
  nearFieldCorrection: number   // multiplicative factor
  totalDb: number               // sum of all dB losses
  totalLinear: number           // final multiplicative factor
}

/** Flaw Detector-style DAC (Distance Amplitude Correction) setup */
export interface DACSetup {
  enabled: boolean
  points: DACPoint[]                                // recorded reference points
  curve: { time: number; amplitude: number }[]      // interpolated curve
  warningOffset: number                             // dB below DAC (typically -6)
  rejectOffset: number                              // dB below DAC (typically -14)
  referenceGain: number                             // gain at which DAC was set (dB)
}

/** Flaw Detector-style TCG (Time Corrected Gain) setup */
export interface TCGSetup {
  enabled: boolean
  points: { time: number; gain: number }[]          // gain correction points (us, dB)
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const REFERENCE_TEMPERATURE = 20 // degC

// ===========================================================================
// SECTION 2: Material Database (70+ materials)
// ===========================================================================
//
// Comprehensive acoustic property database sourced from ASM International
// and CRC Handbook of Chemistry & Physics reference data.
//
// MaterialProperties fields:
//   longitudinalVelocity  — Longitudinal wave speed at 20 degC (m/s)
//   shearVelocity         — Shear wave speed at 20 degC (m/s); 0 for liquids
//   density               — Mass density (kg/m^3)
//   acousticImpedanceLongitudinal — Z_L = density * v_L / 1e6 (MRayl, pre-computed)
//   acousticImpedanceShear        — Z_S = density * v_S / 1e6 (MRayl, pre-computed)
//   attenuationCoeff      — Attenuation at 5 MHz longitudinal (dB/mm)
//   attenuationExponent   — Frequency power law exponent n: alpha(f) = alpha0 * (f/f_ref)^n
//                           n~1.0 for metals (absorption-dominated)
//                           n~1.5-2.0 for polymers/composites (scattering-dominated)
//   temperatureCoeffLongitudinal — Velocity change per degC for longitudinal waves (m/s/degC)
//                                  Negative for most solids (velocity decreases with temp)
//                                  Positive for water below ~74 degC (anomalous)
//   temperatureCoeffShear        — Same for shear waves (m/s/degC)
//   grainSizeMm           — Typical grain diameter (mm); affects structural noise model
//                           0 for amorphous materials (glass, plastics, liquids)
//
// Categories: Metals, Cast Irons, Plastics/Polymers, Ceramics/Glass, Liquids, Composites
// ---------------------------------------------------------------------------

export const MATERIAL_DATABASE: Record<string, MaterialProperties> = {
  // =========================================================================
  // Metals — Wrought alloys commonly inspected in industrial NDT
  // =========================================================================
  steel: {
    name: "Carbon Steel",
    longitudinalVelocity: 5920,
    shearVelocity: 3250,
    density: 7850,
    acousticImpedanceLongitudinal: 46.47,  // 7850 * 5920 / 1e6
    acousticImpedanceShear: 25.51,         // 7850 * 3250 / 1e6
    attenuationCoeff: 0.04,
    attenuationExponent: 1.0,
    temperatureCoeffLongitudinal: -0.55,
    temperatureCoeffShear: -0.30,
    grainSizeMm: 0.05,
  },
  "stainless-steel": {
    name: "Stainless Steel 304",
    longitudinalVelocity: 5660,
    shearVelocity: 3100,
    density: 8000,
    acousticImpedanceLongitudinal: 45.28,  // 8000 * 5660 / 1e6
    acousticImpedanceShear: 24.80,         // 8000 * 3100 / 1e6
    attenuationCoeff: 0.06,
    attenuationExponent: 1.3,
    temperatureCoeffLongitudinal: -0.45,
    temperatureCoeffShear: -0.25,
    grainSizeMm: 0.04,
  },
  "stainless-steel-316": {
    name: "Stainless Steel 316",
    longitudinalVelocity: 5740,
    shearVelocity: 3100,
    density: 7990,
    acousticImpedanceLongitudinal: 45.86,  // 7990 * 5740 / 1e6
    acousticImpedanceShear: 24.77,         // 7990 * 3100 / 1e6
    attenuationCoeff: 0.06,
    attenuationExponent: 1.3,
    temperatureCoeffLongitudinal: -0.45,
    temperatureCoeffShear: -0.25,
    grainSizeMm: 0.04,
  },
  "stainless-steel-321": {
    name: "Stainless Steel 321",
    longitudinalVelocity: 5710,
    shearVelocity: 3100,
    density: 7920,
    acousticImpedanceLongitudinal: 45.22,  // 7920 * 5710 / 1e6
    acousticImpedanceShear: 24.55,         // 7920 * 3100 / 1e6
    attenuationCoeff: 0.06,
    attenuationExponent: 1.3,
    temperatureCoeffLongitudinal: -0.45,
    temperatureCoeffShear: -0.25,
    grainSizeMm: 0.04,
  },
  "duplex-2205": {
    name: "Duplex 2205",
    longitudinalVelocity: 5700,
    shearVelocity: 3100,
    density: 7800,
    acousticImpedanceLongitudinal: 44.46,  // 7800 * 5700 / 1e6
    acousticImpedanceShear: 24.18,         // 7800 * 3100 / 1e6
    attenuationCoeff: 0.07,
    attenuationExponent: 1.3,
    temperatureCoeffLongitudinal: -0.45,
    temperatureCoeffShear: -0.25,
    grainSizeMm: 0.03,
  },
  aluminum: {
    name: "Aluminum 1100",
    longitudinalVelocity: 6350,
    shearVelocity: 3100,
    density: 2710,
    acousticImpedanceLongitudinal: 17.21,  // 2710 * 6350 / 1e6
    acousticImpedanceShear: 8.40,          // 2710 * 3100 / 1e6
    attenuationCoeff: 0.02,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.80,
    temperatureCoeffShear: -0.45,
    grainSizeMm: 0.06,
  },
  "aluminum-2024": {
    name: "Aluminum 2024-T4",
    longitudinalVelocity: 6370,
    shearVelocity: 3130,
    density: 2780,
    acousticImpedanceLongitudinal: 17.71,  // 2780 * 6370 / 1e6
    acousticImpedanceShear: 8.70,          // 2780 * 3130 / 1e6
    attenuationCoeff: 0.02,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.80,
    temperatureCoeffShear: -0.45,
    grainSizeMm: 0.05,
  },
  "aluminum-6061": {
    name: "Aluminum 6061-T6",
    longitudinalVelocity: 6320,
    shearVelocity: 3130,
    density: 2700,
    acousticImpedanceLongitudinal: 17.06,  // 2700 * 6320 / 1e6
    acousticImpedanceShear: 8.45,          // 2700 * 3130 / 1e6
    attenuationCoeff: 0.02,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.80,
    temperatureCoeffShear: -0.45,
    grainSizeMm: 0.06,
  },
  "aluminum-7075": {
    name: "Aluminum 7075-T6",
    longitudinalVelocity: 6350,
    shearVelocity: 3100,
    density: 2800,
    acousticImpedanceLongitudinal: 17.78,  // 2800 * 6350 / 1e6
    acousticImpedanceShear: 8.68,          // 2800 * 3100 / 1e6
    attenuationCoeff: 0.02,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.80,
    temperatureCoeffShear: -0.45,
    grainSizeMm: 0.05,
  },
  brass: {
    name: "Brass (70Cu-30Zn)",
    longitudinalVelocity: 4430,
    shearVelocity: 2120,
    density: 8500,
    acousticImpedanceLongitudinal: 37.66,  // 8500 * 4430 / 1e6
    acousticImpedanceShear: 18.02,         // 8500 * 2120 / 1e6
    attenuationCoeff: 0.10,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.22,
    grainSizeMm: 0.08,
  },
  bronze: {
    name: "Bronze (Phosphor)",
    longitudinalVelocity: 3530,
    shearVelocity: 2230,
    density: 8800,
    acousticImpedanceLongitudinal: 31.06,  // 8800 * 3530 / 1e6
    acousticImpedanceShear: 19.62,         // 8800 * 2230 / 1e6
    attenuationCoeff: 0.12,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.22,
    grainSizeMm: 0.10,
  },
  copper: {
    name: "Copper",
    longitudinalVelocity: 4660,
    shearVelocity: 2260,
    density: 8930,
    acousticImpedanceLongitudinal: 41.61,  // 8930 * 4660 / 1e6
    acousticImpedanceShear: 20.18,         // 8930 * 2260 / 1e6
    attenuationCoeff: 0.08,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.25,
    grainSizeMm: 0.08,
  },
  "inconel-600": {
    name: "Inconel 600",
    longitudinalVelocity: 5820,
    shearVelocity: 3020,
    density: 8440,
    acousticImpedanceLongitudinal: 49.12,  // 8440 * 5820 / 1e6
    acousticImpedanceShear: 25.49,         // 8440 * 3020 / 1e6
    attenuationCoeff: 0.10,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.22,
    grainSizeMm: 0.06,
  },
  inconel: {
    name: "Inconel 625",
    longitudinalVelocity: 5820,
    shearVelocity: 3020,
    density: 8440,
    acousticImpedanceLongitudinal: 49.12,  // 8440 * 5820 / 1e6
    acousticImpedanceShear: 25.49,         // 8440 * 3020 / 1e6
    attenuationCoeff: 0.10,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.22,
    grainSizeMm: 0.06,
  },
  "inconel-718": {
    name: "Inconel 718",
    longitudinalVelocity: 5820,
    shearVelocity: 3020,
    density: 8190,
    acousticImpedanceLongitudinal: 47.66,  // 8190 * 5820 / 1e6
    acousticImpedanceShear: 24.73,         // 8190 * 3020 / 1e6
    attenuationCoeff: 0.10,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.22,
    grainSizeMm: 0.05,
  },
  "monel-400": {
    name: "Monel 400",
    longitudinalVelocity: 5350,
    shearVelocity: 2720,
    density: 8800,
    acousticImpedanceLongitudinal: 47.08,  // 8800 * 5350 / 1e6
    acousticImpedanceShear: 23.94,         // 8800 * 2720 / 1e6
    attenuationCoeff: 0.08,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.40,
    temperatureCoeffShear: -0.22,
    grainSizeMm: 0.06,
  },
  "nickel-200": {
    name: "Nickel 200",
    longitudinalVelocity: 5630,
    shearVelocity: 2960,
    density: 8890,
    acousticImpedanceLongitudinal: 50.00,  // 8890 * 5630 / 1e6
    acousticImpedanceShear: 26.31,         // 8890 * 2960 / 1e6
    attenuationCoeff: 0.08,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.42,
    temperatureCoeffShear: -0.24,
    grainSizeMm: 0.06,
  },
  titanium: {
    name: "Titanium Grade 2",
    longitudinalVelocity: 6100,
    shearVelocity: 3120,
    density: 4510,
    acousticImpedanceLongitudinal: 27.51,  // 4510 * 6100 / 1e6
    acousticImpedanceShear: 14.07,         // 4510 * 3120 / 1e6
    attenuationCoeff: 0.03,
    attenuationExponent: 1.2,
    temperatureCoeffLongitudinal: -0.35,
    temperatureCoeffShear: -0.20,
    grainSizeMm: 0.03,
  },
  "ti-6al-4v": {
    name: "Ti-6Al-4V",
    longitudinalVelocity: 6180,
    shearVelocity: 3150,
    density: 4430,
    acousticImpedanceLongitudinal: 27.38,  // 4430 * 6180 / 1e6
    acousticImpedanceShear: 13.95,         // 4430 * 3150 / 1e6
    attenuationCoeff: 0.03,
    attenuationExponent: 1.2,
    temperatureCoeffLongitudinal: -0.35,
    temperatureCoeffShear: -0.20,
    grainSizeMm: 0.03,
  },
  tungsten: {
    name: "Tungsten",
    longitudinalVelocity: 5180,
    shearVelocity: 2870,
    density: 19250,
    acousticImpedanceLongitudinal: 99.72,  // 19250 * 5180 / 1e6
    acousticImpedanceShear: 55.25,         // 19250 * 2870 / 1e6
    attenuationCoeff: 0.04,
    attenuationExponent: 1.0,
    temperatureCoeffLongitudinal: -0.30,
    temperatureCoeffShear: -0.18,
    grainSizeMm: 0.02,
  },
  zinc: {
    name: "Zinc",
    longitudinalVelocity: 4170,
    shearVelocity: 2440,
    density: 7130,
    acousticImpedanceLongitudinal: 29.73,  // 7130 * 4170 / 1e6
    acousticImpedanceShear: 17.40,         // 7130 * 2440 / 1e6
    attenuationCoeff: 0.10,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.50,
    temperatureCoeffShear: -0.28,
    grainSizeMm: 0.10,
  },
  zirconium: {
    name: "Zirconium",
    longitudinalVelocity: 4650,
    shearVelocity: 2250,
    density: 6500,
    acousticImpedanceLongitudinal: 30.23,  // 6500 * 4650 / 1e6
    acousticImpedanceShear: 14.63,         // 6500 * 2250 / 1e6
    attenuationCoeff: 0.05,
    attenuationExponent: 1.2,
    temperatureCoeffLongitudinal: -0.35,
    temperatureCoeffShear: -0.20,
    grainSizeMm: 0.04,
  },
  lead: {
    name: "Lead",
    longitudinalVelocity: 2160,
    shearVelocity: 700,
    density: 11340,
    acousticImpedanceLongitudinal: 24.49,  // 11340 * 2160 / 1e6
    acousticImpedanceShear: 7.94,          // 11340 * 700 / 1e6
    attenuationCoeff: 0.25,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -0.50,
    temperatureCoeffShear: -0.30,
    grainSizeMm: 0.15,
  },
  tin: {
    name: "Tin",
    longitudinalVelocity: 3320,
    shearVelocity: 1670,
    density: 7290,
    acousticImpedanceLongitudinal: 24.20,  // 7290 * 3320 / 1e6
    acousticImpedanceShear: 12.17,         // 7290 * 1670 / 1e6
    attenuationCoeff: 0.15,
    attenuationExponent: 1.8,
    temperatureCoeffLongitudinal: -0.45,
    temperatureCoeffShear: -0.25,
    grainSizeMm: 0.12,
  },
  magnesium: {
    name: "Magnesium",
    longitudinalVelocity: 5770,
    shearVelocity: 3050,
    density: 1740,
    acousticImpedanceLongitudinal: 10.04,  // 1740 * 5770 / 1e6
    acousticImpedanceShear: 5.31,          // 1740 * 3050 / 1e6
    attenuationCoeff: 0.03,
    attenuationExponent: 1.2,
    temperatureCoeffLongitudinal: -0.60,
    temperatureCoeffShear: -0.35,
    grainSizeMm: 0.06,
  },

  // =========================================================================
  // Cast Irons — High attenuation and scattering; challenging UT materials
  // =========================================================================
  "cast-iron": {
    name: "Gray Cast Iron",
    longitudinalVelocity: 4600,
    shearVelocity: 2200,
    density: 7200,
    acousticImpedanceLongitudinal: 33.12,  // 7200 * 4600 / 1e6
    acousticImpedanceShear: 15.84,         // 7200 * 2200 / 1e6
    attenuationCoeff: 0.15,
    attenuationExponent: 1.8,
    temperatureCoeffLongitudinal: -0.50,
    temperatureCoeffShear: -0.30,
    grainSizeMm: 0.20,
  },
  "ductile-cast-iron": {
    name: "Ductile Cast Iron",
    longitudinalVelocity: 5600,
    shearVelocity: 3050,
    density: 7100,
    acousticImpedanceLongitudinal: 39.76,  // 7100 * 5600 / 1e6
    acousticImpedanceShear: 21.66,         // 7100 * 3050 / 1e6
    attenuationCoeff: 0.10,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.50,
    temperatureCoeffShear: -0.28,
    grainSizeMm: 0.10,
  },
  "white-cast-iron": {
    name: "White Cast Iron",
    longitudinalVelocity: 5300,
    shearVelocity: 2500,
    density: 7700,
    acousticImpedanceLongitudinal: 40.81,  // 7700 * 5300 / 1e6
    acousticImpedanceShear: 19.25,         // 7700 * 2500 / 1e6
    attenuationCoeff: 0.12,
    attenuationExponent: 1.6,
    temperatureCoeffLongitudinal: -0.48,
    temperatureCoeffShear: -0.28,
    grainSizeMm: 0.15,
  },

  // =========================================================================
  // Plastics / Polymers — Low impedance, high attenuation, strong temp sensitivity
  // =========================================================================
  plastic: {
    name: "HDPE",
    longitudinalVelocity: 2430,
    shearVelocity: 950,
    density: 950,
    acousticImpedanceLongitudinal: 2.31,   // 950 * 2430 / 1e6
    acousticImpedanceShear: 0.90,          // 950 * 950 / 1e6
    attenuationCoeff: 0.50,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -3.00,
    temperatureCoeffShear: -1.50,
    grainSizeMm: 0.0,
  },
  pvc: {
    name: "PVC",
    longitudinalVelocity: 2395,
    shearVelocity: 1060,
    density: 1400,
    acousticImpedanceLongitudinal: 3.35,   // 1400 * 2395 / 1e6
    acousticImpedanceShear: 1.48,          // 1400 * 1060 / 1e6
    attenuationCoeff: 0.40,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -2.80,
    temperatureCoeffShear: -1.40,
    grainSizeMm: 0.0,
  },
  nylon: {
    name: "Nylon 6",
    longitudinalVelocity: 2620,
    shearVelocity: 1070,
    density: 1140,
    acousticImpedanceLongitudinal: 2.99,   // 1140 * 2620 / 1e6
    acousticImpedanceShear: 1.22,          // 1140 * 1070 / 1e6
    attenuationCoeff: 0.60,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -3.50,
    temperatureCoeffShear: -1.80,
    grainSizeMm: 0.0,
  },
  ptfe: {
    name: "PTFE (Teflon)",
    longitudinalVelocity: 1350,
    shearVelocity: 550,
    density: 2200,
    acousticImpedanceLongitudinal: 2.97,   // 2200 * 1350 / 1e6
    acousticImpedanceShear: 1.21,          // 2200 * 550 / 1e6
    attenuationCoeff: 0.80,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -4.00,
    temperatureCoeffShear: -2.00,
    grainSizeMm: 0.0,
  },
  polycarbonate: {
    name: "Polycarbonate",
    longitudinalVelocity: 2270,
    shearVelocity: 900,
    density: 1200,
    acousticImpedanceLongitudinal: 2.72,   // 1200 * 2270 / 1e6
    acousticImpedanceShear: 1.08,          // 1200 * 900 / 1e6
    attenuationCoeff: 0.45,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -3.00,
    temperatureCoeffShear: -1.50,
    grainSizeMm: 0.0,
  },
  perspex: {
    name: "Acrylic (PMMA)",
    longitudinalVelocity: 2730,
    shearVelocity: 1430,
    density: 1180,
    acousticImpedanceLongitudinal: 3.22,   // 1180 * 2730 / 1e6
    acousticImpedanceShear: 1.69,          // 1180 * 1430 / 1e6
    attenuationCoeff: 0.30,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -2.50,
    temperatureCoeffShear: -1.30,
    grainSizeMm: 0.0,
  },
  polypropylene: {
    name: "Polypropylene",
    longitudinalVelocity: 2660,
    shearVelocity: 1300,
    density: 910,
    acousticImpedanceLongitudinal: 2.42,   // 910 * 2660 / 1e6
    acousticImpedanceShear: 1.18,          // 910 * 1300 / 1e6
    attenuationCoeff: 0.55,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -3.20,
    temperatureCoeffShear: -1.60,
    grainSizeMm: 0.0,
  },
  abs: {
    name: "ABS",
    longitudinalVelocity: 2230,
    shearVelocity: 1100,
    density: 1060,
    acousticImpedanceLongitudinal: 2.36,   // 1060 * 2230 / 1e6
    acousticImpedanceShear: 1.17,          // 1060 * 1100 / 1e6
    attenuationCoeff: 0.50,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -3.00,
    temperatureCoeffShear: -1.50,
    grainSizeMm: 0.0,
  },
  epoxy: {
    name: "Epoxy (Filled)",
    longitudinalVelocity: 2900,
    shearVelocity: 1500,
    density: 1800,
    acousticImpedanceLongitudinal: 5.22,   // 1800 * 2900 / 1e6
    acousticImpedanceShear: 2.70,          // 1800 * 1500 / 1e6
    attenuationCoeff: 0.35,
    attenuationExponent: 1.8,
    temperatureCoeffLongitudinal: -2.50,
    temperatureCoeffShear: -1.30,
    grainSizeMm: 0.0,
  },

  // =========================================================================
  // Ceramics / Glass — Very low attenuation, high velocity, amorphous (no grains)
  // =========================================================================
  glass: {
    name: "Glass (Soda-Lime)",
    longitudinalVelocity: 5640,
    shearVelocity: 3280,
    density: 2500,
    acousticImpedanceLongitudinal: 14.10,  // 2500 * 5640 / 1e6
    acousticImpedanceShear: 8.20,          // 2500 * 3280 / 1e6
    attenuationCoeff: 0.01,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -0.20,
    temperatureCoeffShear: -0.10,
    grainSizeMm: 0.0,
  },
  "glass-borosilicate": {
    name: "Glass (Borosilicate)",
    longitudinalVelocity: 5640,
    shearVelocity: 3280,
    density: 2230,
    acousticImpedanceLongitudinal: 12.58,  // 2230 * 5640 / 1e6
    acousticImpedanceShear: 7.31,          // 2230 * 3280 / 1e6
    attenuationCoeff: 0.01,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -0.20,
    temperatureCoeffShear: -0.10,
    grainSizeMm: 0.0,
  },
  alumina: {
    name: "Alumina (Al2O3)",
    longitudinalVelocity: 10520,
    shearVelocity: 6040,
    density: 3970,
    acousticImpedanceLongitudinal: 41.76,  // 3970 * 10520 / 1e6
    acousticImpedanceShear: 23.98,         // 3970 * 6040 / 1e6
    attenuationCoeff: 0.005,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -0.15,
    temperatureCoeffShear: -0.08,
    grainSizeMm: 0.01,
  },
  "silicon-carbide": {
    name: "Silicon Carbide",
    longitudinalVelocity: 11400,
    shearVelocity: 7200,
    density: 3100,
    acousticImpedanceLongitudinal: 35.34,  // 3100 * 11400 / 1e6
    acousticImpedanceShear: 22.32,         // 3100 * 7200 / 1e6
    attenuationCoeff: 0.005,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -0.12,
    temperatureCoeffShear: -0.07,
    grainSizeMm: 0.01,
  },
  concrete: {
    name: "Concrete",
    longitudinalVelocity: 4500,
    shearVelocity: 2500,
    density: 2300,
    acousticImpedanceLongitudinal: 10.35,  // 2300 * 4500 / 1e6
    acousticImpedanceShear: 5.75,          // 2300 * 2500 / 1e6
    attenuationCoeff: 0.50,
    attenuationExponent: 1.5,
    temperatureCoeffLongitudinal: -0.30,
    temperatureCoeffShear: -0.18,
    grainSizeMm: 2.00,
  },

  // =========================================================================
  // Liquids — No shear wave propagation (v_S = 0). Used as couplants and
  // for immersion testing path calculations.
  // =========================================================================
  water: {
    name: "Water (20C)",
    longitudinalVelocity: 1480,
    shearVelocity: 0,
    density: 998,
    acousticImpedanceLongitudinal: 1.48,   // 998 * 1480 / 1e6
    acousticImpedanceShear: 0,
    attenuationCoeff: 0.002,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: 2.50,    // water increases with temp (up to ~74 degC)
    temperatureCoeffShear: 0,
    grainSizeMm: 0.0,
  },
  glycerin: {
    name: "Glycerin",
    longitudinalVelocity: 1920,
    shearVelocity: 0,
    density: 1260,
    acousticImpedanceLongitudinal: 2.42,   // 1260 * 1920 / 1e6
    acousticImpedanceShear: 0,
    attenuationCoeff: 0.01,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -2.10,
    temperatureCoeffShear: 0,
    grainSizeMm: 0.0,
  },
  "motor-oil": {
    name: "Motor Oil",
    longitudinalVelocity: 1740,
    shearVelocity: 0,
    density: 870,
    acousticImpedanceLongitudinal: 1.51,   // 870 * 1740 / 1e6
    acousticImpedanceShear: 0,
    attenuationCoeff: 0.02,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: -3.60,
    temperatureCoeffShear: 0,
    grainSizeMm: 0.0,
  },
  "ultrasonic-gel": {
    name: "Ultrasonic Gel",
    longitudinalVelocity: 1500,
    shearVelocity: 0,
    density: 1050,
    acousticImpedanceLongitudinal: 1.58,   // 1050 * 1500 / 1e6
    acousticImpedanceShear: 0,
    attenuationCoeff: 0.003,
    attenuationExponent: 2.0,
    temperatureCoeffLongitudinal: 2.00,
    temperatureCoeffShear: 0,
    grainSizeMm: 0.0,
  },

  // =========================================================================
  // Composites — Anisotropic in practice; values here are quasi-isotropic averages.
  // Real composite inspection requires ply-by-ply modelling.
  // =========================================================================
  cfrp: {
    name: "CFRP (Quasi-Isotropic)",
    longitudinalVelocity: 3000,
    shearVelocity: 1500,
    density: 1600,
    acousticImpedanceLongitudinal: 4.80,   // 1600 * 3000 / 1e6
    acousticImpedanceShear: 2.40,          // 1600 * 1500 / 1e6
    attenuationCoeff: 0.40,
    attenuationExponent: 1.8,
    temperatureCoeffLongitudinal: -1.50,
    temperatureCoeffShear: -0.80,
    grainSizeMm: 0.0,
  },
  gfrp: {
    name: "GFRP",
    longitudinalVelocity: 2700,
    shearVelocity: 1200,
    density: 1900,
    acousticImpedanceLongitudinal: 5.13,   // 1900 * 2700 / 1e6
    acousticImpedanceShear: 2.28,          // 1900 * 1200 / 1e6
    attenuationCoeff: 0.45,
    attenuationExponent: 1.8,
    temperatureCoeffLongitudinal: -1.80,
    temperatureCoeffShear: -0.90,
    grainSizeMm: 0.0,
  },
  fiberglass: {
    name: "Fiberglass",
    longitudinalVelocity: 2740,
    shearVelocity: 1340,
    density: 1800,
    acousticImpedanceLongitudinal: 4.93,   // 1800 * 2740 / 1e6
    acousticImpedanceShear: 2.41,          // 1800 * 1340 / 1e6
    attenuationCoeff: 0.42,
    attenuationExponent: 1.8,
    temperatureCoeffLongitudinal: -1.70,
    temperatureCoeffShear: -0.85,
    grainSizeMm: 0.0,
  },
}

/**
 * Legacy velocity-only lookup — backward compatible adapter.
 * Auto-generated from MATERIAL_DATABASE so older code that only needs
 * longitudinal/shear velocities can use the original { longitudinal, shear } shape.
 */
export const MATERIAL_VELOCITIES: Record<string, { longitudinal: number; shear: number }> = Object.fromEntries(
  Object.entries(MATERIAL_DATABASE).map(([key, mat]) => [
    key,
    { longitudinal: mat.longitudinalVelocity, shear: mat.shearVelocity },
  ]),
)

// ===========================================================================
// SECTION 3: Receiver Filter Presets
// ===========================================================================
//
// Bandpass filters model the analog receiver filtering stage of a flaw detector.
// Each preset defines a passband in MHz. The filter shapes the received signal
// to reject out-of-band noise while preserving the echo content at the
// transducer's operating frequency.
// ---------------------------------------------------------------------------

/** Standard flaw detector bandpass filter presets (low/high cutoff in MHz). */
export const EPOCH_FILTERS: Record<string, { low: number; high: number; label: string }> = {
  "broadband": { low: 0.2, high: 22, label: "Broadband" },
  "0.2-1.2":   { low: 0.2, high: 1.2, label: "0.2-1.2 MHz" },
  "0.5-2.5":   { low: 0.5, high: 2.5, label: "0.5-2.5 MHz" },
  "1-5":       { low: 1,   high: 5,   label: "1-5 MHz" },
  "2-10":      { low: 2,   high: 10,  label: "2-10 MHz" },
  "2.5-15":    { low: 2.5, high: 15,  label: "2.5-15 MHz" },
  "5-15":      { low: 5,   high: 15,  label: "5-15 MHz" },
  "8-22":      { low: 8,   high: 22,  label: "8-22 MHz" },
}

// ===========================================================================
// SECTION 4: Bandpass Filter (Frequency-Domain)
// ===========================================================================
//
// Implements a simplified DFT-based bandpass filter with raised-cosine rolloff.
// This is O(N^2) — adequate for real-time A-scan display (~1000-3000 points)
// but would need FFT for larger datasets.
//
// The filter preserves phase relationships and provides smooth rolloff
// characteristic of analog receiver filters, avoiding the ringing artifacts
// that a brick-wall filter would produce.
// ---------------------------------------------------------------------------

/**
 * Apply a bandpass filter to a waveform using a frequency-domain approach.
 *
 * The waveform is transformed to the frequency domain via DFT, frequencies
 * outside the passband [lowMHz, highMHz] are attenuated using a smooth
 * (raised-cosine / Tukey-style) rolloff, and the result is inverse-transformed
 * back to the time domain.
 *
 * This is a simplified but physically meaningful model suitable for real-time
 * A-scan display. It preserves waveform phase relationships and provides the
 * smooth rolloff characteristic of analog receiver filters used in the
 * Flaw Detector.
 *
 * @param waveform   Input waveform (RF or rectified)
 * @param lowMHz     Low cutoff frequency in MHz
 * @param highMHz    High cutoff frequency in MHz
 * @param sampleRate Sample rate in MHz (samples per microsecond)
 * @returns Filtered waveform with the same number of points
 */
export function applyBandpassFilter(
  waveform: WaveformPoint[],
  lowMHz: number,
  highMHz: number,
  sampleRate: number,
): WaveformPoint[] {
  const N = waveform.length
  if (N === 0) return []

  // Extract amplitudes for processing
  const x = waveform.map((p) => p.amplitude)

  // --- Forward DFT (real input) ---
  // We compute the full complex DFT so we can apply the filter symmetrically.
  const realPart = new Float64Array(N)
  const imagPart = new Float64Array(N)

  for (let k = 0; k < N; k++) {
    let sumR = 0
    let sumI = 0
    for (let n = 0; n < N; n++) {
      const angle = (2 * Math.PI * k * n) / N
      sumR += x[n] * Math.cos(angle)
      sumI -= x[n] * Math.sin(angle)
    }
    realPart[k] = sumR
    imagPart[k] = sumI
  }

  // --- Apply bandpass filter in frequency domain ---
  // Frequency resolution: df = sampleRate / N  (MHz per bin)
  const df = sampleRate / N

  // Rolloff width in MHz (smooth transition to avoid ringing)
  const rolloffWidth = Math.max(0.1, (highMHz - lowMHz) * 0.1)

  for (let k = 0; k < N; k++) {
    // Frequency for this bin (handle both positive and negative frequencies)
    const freq = k <= N / 2 ? k * df : (N - k) * df  // MHz (magnitude)

    // Compute filter gain using raised-cosine rolloff
    let gain = 1.0

    if (freq < lowMHz - rolloffWidth) {
      gain = 0.0
    } else if (freq < lowMHz) {
      // Smooth ramp up (raised cosine)
      const t = (freq - (lowMHz - rolloffWidth)) / rolloffWidth
      gain = 0.5 * (1 - Math.cos(Math.PI * t))
    } else if (freq <= highMHz) {
      gain = 1.0
    } else if (freq < highMHz + rolloffWidth) {
      // Smooth ramp down
      const t = (freq - highMHz) / rolloffWidth
      gain = 0.5 * (1 + Math.cos(Math.PI * t))
    } else {
      gain = 0.0
    }

    realPart[k] *= gain
    imagPart[k] *= gain
  }

  // --- Inverse DFT ---
  const filtered = new Float64Array(N)
  for (let n = 0; n < N; n++) {
    let sum = 0
    for (let k = 0; k < N; k++) {
      const angle = (2 * Math.PI * k * n) / N
      sum += realPart[k] * Math.cos(angle) - imagPart[k] * Math.sin(angle)
    }
    filtered[n] = sum / N
  }

  // Rebuild waveform points with original times
  return waveform.map((p, i) => ({
    time: p.time,
    amplitude: filtered[i],
  }))
}

// ===========================================================================
// SECTION 5: Angle Beam and Curved Surface Geometry
// ===========================================================================
//
// These functions handle geometric corrections for non-straight-beam
// inspections (angle beam wedges, curved pipe surfaces). They convert
// between measured sound path length and actual reflector position.
//
// For angle beam: the sound follows a zig-zag (V-path) between entry
// and back surfaces. The leg number tracks which segment of the path
// the reflector lies on.
//
// For curved surfaces: the sagitta correction accounts for the geometric
// difference between a flat-plate assumption and the actual curved wall.
// ---------------------------------------------------------------------------

/**
 * Calculate angle-corrected depth and surface distance for an angle beam
 * (shear wave) inspection.
 *
 * In angle beam testing, the transducer is mounted on a wedge that introduces
 * the sound beam at a refracted angle into the test piece. The sound follows
 * a zig-zag path between the entry and back surfaces (for plate geometry).
 *
 * Given the total sound path length and the refracted beam angle:
 *   - depth: perpendicular distance from the entry surface (may wrap with legs)
 *   - surfaceDistance: horizontal distance along the surface from the probe index
 *   - legNumber: which leg of the zig-zag path the reflector is on (1, 2, 3...)
 *
 * @param soundPath  Total one-way sound path in mm
 * @param angle      Refracted beam angle in degrees (typically 45, 60, or 70)
 * @returns Depth, surface distance, and leg number
 */
export function calculateAngleCorrectedDepth(
  soundPath: number,
  angle: number,
): { depth: number; surfaceDistance: number; legNumber: number } {
  if (angle <= 0 || angle >= 90) {
    // Zero or invalid angle: treat as straight beam (0-degree)
    return { depth: soundPath, surfaceDistance: 0, legNumber: 1 }
  }

  const angleRad = angle * (Math.PI / 180)

  // Full beam path depth component (perpendicular to surface)
  const totalDepthComponent = soundPath * Math.cos(angleRad)

  // Full beam path surface component (parallel to surface)
  const surfaceDistance = soundPath * Math.sin(angleRad)

  // For a known plate thickness, the beam zig-zags. Without explicit thickness
  // information, we return the raw geometric depth. The leg number indicates
  // how many times the beam has bounced. For general use (no thickness given),
  // legNumber = 1 and depth = totalDepthComponent.
  //
  // The caller can use this with known thickness to determine the actual
  // position within the part:
  //   actualDepth = thickness - (totalDepthComponent % thickness)   for even legs
  //   actualDepth = totalDepthComponent % thickness                 for odd legs
  const depth = totalDepthComponent
  const legNumber = 1  // single-leg default; caller resolves with thickness

  return { depth, surfaceDistance, legNumber }
}

// ---------------------------------------------------------------------------
// Flaw Detector Curved Surface Correction
// ---------------------------------------------------------------------------

/**
 * Apply curved surface correction for inspecting pipes, cylinders, and other
 * curved geometries.
 *
 * When inspecting a curved surface (convex or concave), the beam entry angle
 * and effective sound path differ from a flat surface due to the curvature.
 * This function corrects the measured depth and surface distance for the
 * surface geometry.
 *
 * The correction accounts for:
 *   - Change in effective beam angle at the curved entry surface
 *   - Geometric offset between the flat-plate assumption and the actual
 *     curved path
 *   - Difference in depth measurement for convex vs concave surfaces
 *
 * For a convex surface (e.g., outside of pipe), the beam converges and the
 * actual depth is slightly less than the flat-plate assumption.
 * For a concave surface (e.g., inside of pipe), the beam diverges and the
 * actual depth is slightly more.
 *
 * @param soundPath   Total one-way sound path in mm
 * @param angle       Refracted beam angle in degrees (0 for straight beam)
 * @param od          Outer diameter of the curved surface in mm
 * @param direction   "convex" (outside surface) or "concave" (inside surface)
 * @returns Corrected depth and surface distance
 */
export function applyCurvedSurfaceCorrection(
  soundPath: number,
  angle: number,
  od: number,
  direction: "convex" | "concave",
): { correctedDepth: number; correctedSurfaceDist: number } {
  if (od <= 0) {
    // No curvature: return flat-plate values
    const flat = calculateAngleCorrectedDepth(soundPath, angle)
    return { correctedDepth: flat.depth, correctedSurfaceDist: flat.surfaceDistance }
  }

  const radius = od / 2 // mm
  const angleRad = angle * (Math.PI / 180)

  if (angle <= 0 || angle >= 90) {
    // Straight beam on curved surface
    // For a straight beam, the depth is simply the sound path.
    // Curvature has minimal effect on a normal-incidence beam at the apex.
    return { correctedDepth: soundPath, correctedSurfaceDist: 0 }
  }

  // The probe sits on the curved surface. The beam enters at the refracted
  // angle relative to the local surface normal (which is radial for a cylinder).
  //
  // For a convex surface:
  //   The local normal at the contact point is radial. As we move along the
  //   surface from the probe index point, the surface curves away. The
  //   effective depth into the wall is reduced compared to a flat surface
  //   because the far wall also curves.
  //
  // For a concave surface:
  //   The opposite effect -- effective depth increases.

  // Flat-plate reference values
  const flatDepth = soundPath * Math.cos(angleRad)
  const flatSurfDist = soundPath * Math.sin(angleRad)

  // Angular subtension of the surface distance on the cylinder
  // arc = R * theta => theta = flatSurfDist / R
  const theta = flatSurfDist / radius

  // Chord-based correction:
  // On a convex surface, the far wall at the reflection point is closer
  // to the entry surface by an amount related to the sagitta of the arc.
  //   sagitta = R * (1 - cos(theta))
  // For convex: correctedDepth = flatDepth - sagitta
  // For concave: correctedDepth = flatDepth + sagitta

  const sagitta = radius * (1 - Math.cos(theta))

  let correctedDepth: number
  if (direction === "convex") {
    correctedDepth = flatDepth - sagitta
  } else {
    correctedDepth = flatDepth + sagitta
  }

  // Ensure depth is non-negative
  correctedDepth = Math.max(0, correctedDepth)

  // The true surface (arc) distance differs from the flat projection
  // Arc length = R * theta
  const correctedSurfaceDist = radius * theta

  return { correctedDepth, correctedSurfaceDist }
}

// ===========================================================================
// SECTION 6: Fundamental Physics Functions
// ===========================================================================
//
// Core acoustic physics calculations used throughout the signal chain.
// Each function models a single physical phenomenon and is composed into
// the full transfer function by calculateTransferLoss().
//
// Key formulas:
//   Acoustic impedance:  Z = rho * v                    [MRayl]
//   Near-field length:   N = D^2 * f / (4 * v)          [mm]
//   Beam spread:         sin(theta) = K * lambda / D     [degrees]
//   Reflection coeff:    R = (Z2 - Z1) / (Z2 + Z1)      [dimensionless]
//   Attenuation:         alpha(f) = alpha0 * (f/f_ref)^n [dB/mm]
//   Surface roughness:   loss ~ (2*pi*Ra/lambda)^2       [dB]
//   Temperature corr:    v(T) = v(Tref) + coeff*(T-Tref) [m/s]
// ---------------------------------------------------------------------------

/** Calculate acoustic impedance Z = rho * v (returns MRayl = 10^6 kg/(m^2 s)) */
export function calculateAcousticImpedance(density: number, velocity: number): number {
  return (density * velocity) / 1e6
}

/**
 * Calculate near-field (Fresnel zone) length.
 *   N = D^2 * f / (4 * v)
 * where D = element diameter (mm), f = frequency (MHz), v = velocity (m/s).
 * Returns N in mm.
 *
 * The near field is the region directly in front of the transducer where
 * constructive/destructive interference causes non-monotonic pressure variation.
 * Within this zone, echo amplitudes are unreliable — a key reason why the
 * dead zone exists on real instruments.
 *
 * Edge case: Very small elements at low frequency can yield N < 1 mm, which
 * effectively means the transducer has no useful near field.
 */
export function calculateNearField(
  elementDiameter: number,
  frequencyMHz: number,
  velocity: number,
): number {
  // Convert to consistent units: D in m, f in Hz, v in m/s -> N in m, then back to mm
  const D = elementDiameter / 1000   // mm -> m
  const f = frequencyMHz * 1e6       // MHz -> Hz
  const N = (D * D * f) / (4 * velocity) // metres
  return N * 1000 // -> mm
}

/**
 * Calculate beam half-angle spread (divergence) for a circular piston source.
 *   sin(theta) = K * lambda / D
 * Here K = 1.22 (null-to-null, -20 dB beam edge — the widest common definition).
 * The thickness page allows the user to select other K values:
 *   K=0.44 (-3 dB), K=0.51 (-6 dB), K=0.88 (-12 dB), K=1.22 (-20 dB)
 *
 * Returns half-angle in degrees. Clamped to 90 degrees when sinTheta >= 1,
 * which can happen for very small elements or very low frequencies.
 */
export function calculateBeamSpread(
  elementDiameter: number,   // mm
  frequencyMHz: number,
  velocity: number,          // m/s
): number {
  const lambda = (velocity / (frequencyMHz * 1e6)) * 1000 // wavelength in mm
  const sinTheta = 1.22 * lambda / elementDiameter
  // clamp for numerical safety (arcsin domain)
  if (sinTheta >= 1) return 90
  return Math.asin(sinTheta) * (180 / Math.PI)
}

/**
 * Full beam geometry at a given distance from the transducer.
 */
export function calculateBeamGeometry(
  transducer: TransducerConfig,
  velocity: number,
): BeamGeometry {
  const D = transducer.elementSize
  const f = transducer.frequency
  const N = calculateNearField(D, f, velocity)
  const halfAngle = calculateBeamSpread(D, f, velocity)

  // Focal zone for unfocused transducer: roughly 0.5N to 1.5N at -6 dB
  const focalStart = N * 0.5
  const focalEnd = transducer.focusDistance ?? N * 1.5

  // Beam diameter at any distance beyond near field
  // At distance d (mm) beyond N: beamDiam = D + 2*(d-N)*tan(halfAngle)
  // At near field end: beamDiam ~ D
  const beamDiameter = D // at the near field distance itself

  return {
    halfAngle,
    beamDiameter,
    nearFieldLength: N,
    focalZoneStart: focalStart,
    focalZoneEnd: focalEnd,
  }
}

/**
 * Beam diameter at a specific distance from the transducer.
 * In the near field the beam width oscillates; we use a simplified model that
 * keeps the beam at element diameter within the near field and diverges beyond.
 */
export function beamDiameterAtDistance(
  elementDiameter: number,
  frequencyMHz: number,
  velocity: number,
  distance: number,         // mm (one-way)
): number {
  const N = calculateNearField(elementDiameter, frequencyMHz, velocity)
  if (distance <= N) {
    // In near field: beam approximately equals element diameter (simplified)
    return elementDiameter
  }
  const halfAngleRad = calculateBeamSpread(elementDiameter, frequencyMHz, velocity) * (Math.PI / 180)
  return elementDiameter + 2 * (distance - N) * Math.tan(halfAngleRad)
}

/**
 * Reflection and transmission coefficients at a planar interface
 * between two media with acoustic impedances Z1 and Z2 (in any consistent units).
 *
 *   R_pressure = (Z2 - Z1) / (Z2 + Z1)
 *   T_pressure = 2 * Z2 / (Z2 + Z1)
 *   R_energy   = R_pressure^2
 *   T_energy   = 1 - R_energy   (energy conservation for normal incidence)
 */
export function calculateInterfaceCoefficients(
  Z1: number,
  Z2: number,
): InterfaceCoefficients {
  if (Z1 + Z2 === 0) {
    return { reflectionPressure: 0, reflectionEnergy: 0, transmissionPressure: 0, transmissionEnergy: 1 }
  }
  const R = (Z2 - Z1) / (Z2 + Z1)
  const T = (2 * Z2) / (Z2 + Z1)
  return {
    reflectionPressure: R,
    reflectionEnergy: R * R,
    transmissionPressure: T,
    transmissionEnergy: 1 - R * R,
  }
}

/**
 * Mode conversion estimate at an interface (simplified Zoeppritz approximation).
 *
 * At normal incidence (0 degrees), mode conversion is zero — all energy stays
 * in the same wave mode. As incidence angle increases, some longitudinal energy
 * converts to shear (or vice versa). The full Zoeppritz equations are complex;
 * this uses a simplified model suitable for small angles and training purposes.
 *
 * The 0.3 empirical scaling factor prevents over-estimation at moderate angles
 * where the simplified model diverges from the exact solution.
 *
 * Returns fraction of energy converted to the other mode (0-1).
 */
export function estimateModeConversion(
  incidentAngleDeg: number,
  v_L: number,   // longitudinal velocity in medium 2
  v_S: number,   // shear velocity in medium 2
): number {
  if (incidentAngleDeg === 0 || v_S === 0) return 0
  const thetaRad = incidentAngleDeg * Math.PI / 180
  // Snell's law gives refracted shear angle
  const sinThetaS = (v_S / v_L) * Math.sin(thetaRad)
  if (sinThetaS >= 1) return 0 // total conversion
  const thetaS = Math.asin(sinThetaS)
  // Simplified mode conversion energy fraction
  const factor = Math.sin(2 * thetaRad) * Math.cos(2 * thetaS)
  return Math.min(1, Math.abs(factor) * 0.3) // capped empirical scaling
}

/**
 * Diffraction correction factor for a finite reflector compared to beam width.
 * Uses a simplified model based on the ratio of reflector area to beam cross-section.
 *   If reflector >= beam: factor = 1 (full reflection)
 *   If reflector < beam:  factor ~ (reflectorArea / beamArea)
 *
 * reflectorSize: effective diameter of reflector (mm)
 * beamSize: beam diameter at the reflector depth (mm)
 *
 * Returns multiplicative amplitude correction (0-1).
 */
export function calculateDiffractionCorrection(
  reflectorSize: number,
  beamSize: number,
): number {
  if (beamSize <= 0) return 1
  if (reflectorSize >= beamSize) return 1
  // Area ratio for circular geometries
  const ratio = (reflectorSize * reflectorSize) / (beamSize * beamSize)
  return Math.min(1, ratio)
}

/**
 * Near-field amplitude correction.
 *
 * In the near field (d < N), on-axis pressure varies non-monotonically due to
 * constructive/destructive interference from the finite aperture. The exact
 * pattern depends on the square of the Fresnel integral, but we use a
 * computationally cheaper model:
 *   - Envelope increases as sqrt(d/N) toward the last axial maximum at d = N
 *   - Small-amplitude sinusoidal ripple superimposed (3x spatial frequency)
 *   - Correction can exceed 1.0 near N (the last axial maximum is a pressure peak)
 *
 * In the far field (d > N), pressure drops as 1/d (inverse distance law).
 *
 * Returns an object with the correction factor and whether we are in the near field.
 */
export function calculateNearFieldCorrection(
  distance: number,         // mm, one-way
  elementDiameter: number,
  frequencyMHz: number,
  velocity: number,
): NearFieldResult {
  const N = calculateNearField(elementDiameter, frequencyMHz, velocity)
  const isInNearField = distance < N

  if (!isInNearField) {
    // Far field: amplitude drops as 1/distance (beyond N)
    // Correction relative to the amplitude at the near field boundary
    const correction = N / distance
    return { nearFieldLength: N, isInNearField: false, amplitudeCorrection: Math.min(1, correction) }
  }

  // Near field: oscillating amplitude. Use simplified model:
  // Amplitude varies as sqrt(2*(1 - cos(pi*d^2/(N*lambda))))  normalised.
  // We use a smoother approximation that has the last maximum at d=N.
  const ratio = distance / N
  // Smoothed near-field variation: ramps up with oscillation
  const phase = Math.PI * ratio * ratio
  // Envelope increases toward N, with ripple
  const envelope = Math.sqrt(ratio) // gradual increase
  const ripple = 1 + 0.3 * Math.sin(phase * 3) // small oscillation
  const correction = Math.min(1.2, envelope * ripple) // can exceed 1 near N (last axial max)

  return { nearFieldLength: N, isInNearField: true, amplitudeCorrection: correction }
}

/**
 * Beam spread loss in dB.
 * Beyond the near field, the on-axis pressure drops as 1/distance.
 * We reference to the near-field distance N:
 *   loss_dB = 20 * log10(N / d)   for d > N
 * In the near field, beam spread loss is approximately zero (on-axis pressure
 * does not drop monotonically).
 */
export function calculateBeamSpreadLoss(
  distance: number,
  elementDiameter: number,
  frequencyMHz: number,
  velocity: number,
): number {
  const N = calculateNearField(elementDiameter, frequencyMHz, velocity)
  if (distance <= N || N <= 0) return 0
  return -20 * Math.log10(N / distance) // positive value = loss in dB
}

/**
 * Frequency-dependent attenuation.
 *   alpha(f) = alpha0 * (f / f_ref)^n
 * where alpha0 is the attenuation coefficient at f_ref.
 *
 * Returns total round-trip attenuation in dB for a given one-way distance.
 */
export function calculateFrequencyDependentAttenuation(
  distance: number,          // mm, one-way
  attenuationCoeff: number,  // dB/mm at reference frequency
  frequencyMHz: number,
  referenceFreqMHz: number,  // frequency at which attenuationCoeff was measured
  exponent: number,          // n (typically 1-2)
): number {
  const freqRatio = referenceFreqMHz > 0 ? frequencyMHz / referenceFreqMHz : 1
  const effectiveAlpha = attenuationCoeff * Math.pow(freqRatio, exponent)
  return effectiveAlpha * distance * 2 // round trip
}

/**
 * Surface roughness scattering loss (Ogilvy model approximation).
 *
 * Rough surfaces scatter ultrasonic energy away from the specular direction,
 * reducing the coherent echo amplitude. The loss depends on the ratio of
 * surface roughness to acoustic wavelength:
 *   loss_dB ~ 8.686 * (k * Ra)^2
 * where k = 2*pi/lambda is the wave number and Ra is the arithmetic mean
 * roughness in metres.
 *
 * This model is valid for Ra << lambda (Rayleigh roughness criterion).
 * For very rough surfaces (Ra approaching lambda), the model over-estimates
 * loss, but such surfaces are rarely inspectable in practice.
 *
 * Returns one-way loss in dB. The caller doubles this for pulse-echo round trip.
 */
export function calculateRoughnessLoss(
  roughnessRa: number,        // micrometres
  frequencyMHz: number,
  velocity: number,            // m/s
): number {
  if (roughnessRa <= 0) return 0
  const lambda = velocity / (frequencyMHz * 1e6) // metres
  const Ra_m = roughnessRa * 1e-6                // micrometres to metres
  // Ogilvy model approximation for normally incident beam
  const k = 2 * Math.PI / lambda
  const arg = k * Ra_m
  // loss in nepers = arg^2, convert to dB: * 8.686
  const lossDb = 8.686 * arg * arg
  return lossDb
}

/**
 * Temperature-corrected velocity.
 *   v(T) = v(T_ref) + coeff * (T - T_ref)
 */
export function calculateTemperatureAdjustedVelocity(
  velocity: number,            // m/s at reference temperature
  temperature: number,         // degC
  temperatureCoeff: number,    // (m/s) / degC
  referenceTemp: number = REFERENCE_TEMPERATURE,
): number {
  return velocity + temperatureCoeff * (temperature - referenceTemp)
}

/**
 * Coupling quality loss.
 * Models the effect of couplant thickness, impedance mismatch, and coverage.
 *
 * couplingQuality: 0-1 (1 = perfect coupling, thin uniform couplant layer)
 * couplantZ: acoustic impedance of couplant (MRayl)
 * materialZ: acoustic impedance of test material (MRayl)
 *
 * Returns one-way transmission loss in dB.
 */
export function calculateCouplingLoss(
  couplingQuality: number,
  couplantZ: number,
  materialZ: number,
): number {
  // Transmission through couplant-material interface
  const interfaceResult = calculateInterfaceCoefficients(couplantZ, materialZ)
  // Coupling quality degrades transmission (air gaps, poor coverage, thickness variation)
  const effectiveTransmission = interfaceResult.transmissionEnergy * couplingQuality
  if (effectiveTransmission <= 0) return 60 // very high loss
  return -10 * Math.log10(effectiveTransmission)
}

// ===========================================================================
// SECTION 7: DAC (Distance Amplitude Correction)
// ===========================================================================
//
// DAC compensates for the natural amplitude drop of echoes with increasing
// distance. A reference reflector (e.g., side-drilled hole) is measured at
// multiple depths. The DAC curve connects these reference amplitudes, allowing
// the inspector to compare indications at any depth against the reference size.
//
// Two implementations exist here:
//   1. Distance-domain DAC (generateDACCurve / interpolateDACGain) — used by
//      the physics-based transfer loss model. Points are indexed by distance (mm).
//   2. Time-domain DAC (DACSetup / addDACPoint / recalculateDACCurve) — used by
//      the flaw detector UI. Points are indexed by time (us) and interpolated
//      in the dB domain to match real instrument behavior.
//
// DAC and TCG are mathematically equivalent: DAC draws a curve on the display;
// TCG modifies the gain vs. time so the A-scan itself is corrected.
// ---------------------------------------------------------------------------

/**
 * Generate a DAC curve from reference points (distance-domain model).
 * Each reference point specifies a distance and the expected amplitude of an
 * equal-size reflector at that distance. The DAC curve provides gain corrections
 * to make such reflectors appear at equal screen height.
 */
export function generateDACCurve(
  transducer: TransducerConfig,
  material: MaterialConfig,
  referenceAmplitude: number,     // linear amplitude of reference reflector at first point
  distances: number[],            // mm, distances for DAC points
): DACPoint[] {
  if (distances.length === 0) return []

  const velocity = getEffectiveVelocity(transducer, material)
  const sortedDistances = [...distances].sort((a, b) => a - b)

  const points: DACPoint[] = sortedDistances.map((dist) => {
    // Calculate what the amplitude would be at this distance (no gain)
    const attDb = calculateFrequencyDependentAttenuation(
      dist,
      material.attenuation,
      transducer.frequency,
      material.attenuationFreqRef ?? transducer.frequency,
      material.attenuationExponent ?? 1,
    )
    const beamSpreadDb = calculateBeamSpreadLoss(dist, transducer.elementSize, transducer.frequency, velocity)
    const totalLossDb = attDb + beamSpreadDb
    const amplitudeAtDist = referenceAmplitude * dbToLinear(-totalLossDb)

    // Gain needed to bring this amplitude back to reference
    const gainCorrection = linearToDb(referenceAmplitude) - linearToDb(amplitudeAtDist)

    return {
      distance: dist,
      gainDb: gainCorrection,
      amplitude: amplitudeAtDist,
    }
  })

  return points
}

/**
 * Interpolate DAC gain at a specific distance.
 */
export function interpolateDACGain(dacCurve: DACPoint[], distance: number): number {
  if (dacCurve.length === 0) return 0
  if (dacCurve.length === 1) return dacCurve[0].gainDb

  // Before first point
  if (distance <= dacCurve[0].distance) return dacCurve[0].gainDb
  // After last point
  if (distance >= dacCurve[dacCurve.length - 1].distance) {
    return dacCurve[dacCurve.length - 1].gainDb
  }

  // Linear interpolation between surrounding points
  for (let i = 0; i < dacCurve.length - 1; i++) {
    if (distance >= dacCurve[i].distance && distance <= dacCurve[i + 1].distance) {
      const frac = (distance - dacCurve[i].distance) / (dacCurve[i + 1].distance - dacCurve[i].distance)
      return dacCurve[i].gainDb + frac * (dacCurve[i + 1].gainDb - dacCurve[i].gainDb)
    }
  }

  return 0
}

// ---------------------------------------------------------------------------
// Flaw Detector-style DAC Setup management (time-domain model)
// ---------------------------------------------------------------------------
// NOTE: In this subsection, DACPoint.distance is overloaded to store time (us)
// rather than distance (mm). This allows the same DACPoint type to serve both
// the distance-domain and time-domain DAC models.
// ---------------------------------------------------------------------------

/**
 * Add a DAC reference point to the setup.
 * Points are kept sorted by time. The interpolated curve is recalculated automatically.
 *
 * @param setup  - The current DACSetup (mutated in place and returned)
 * @param time   - Time position of the reference reflector (us)
 * @param amplitude - Measured amplitude at that time (0-1 linear, or % FSH / 100)
 * @returns The updated DACSetup
 */
export function addDACPoint(setup: DACSetup, time: number, amplitude: number): DACSetup {
  // Convert time/amplitude to a DACPoint (distance is encoded as time here;
  // the DACPoint.distance field stores the time value in us for the Flaw Detector
  // time-domain DAC model).
  const point: DACPoint = {
    distance: time,       // overloaded: stores time (us) for DACSetup context
    gainDb: 0,            // will be recomputed by recalculateDACCurve
    amplitude,
  }

  setup.points.push(point)
  // Keep sorted by time (stored in distance field)
  setup.points.sort((a, b) => a.distance - b.distance)

  return recalculateDACCurve(setup)
}

/**
 * Remove a DAC reference point by index.
 * The interpolated curve is recalculated automatically.
 *
 * @param setup - The current DACSetup (mutated in place and returned)
 * @param index - Zero-based index of the point to remove
 * @returns The updated DACSetup
 */
export function removeDACPoint(setup: DACSetup, index: number): DACSetup {
  if (index >= 0 && index < setup.points.length) {
    setup.points.splice(index, 1)
  }
  return recalculateDACCurve(setup)
}

/**
 * Rebuild the interpolated DAC curve from the recorded reference points.
 *
 * The curve is a dense set of {time, amplitude} pairs that represents the
 * expected amplitude of a reference-sized reflector at every time position.
 * Between recorded points the amplitude is interpolated in the dB domain
 * (linear interpolation of dB values = polynomial fit on a log scale, which
 * matches the Flaw Detector behaviour).
 *
 * The first point defines the 0 dB reference level. All subsequent points
 * express their gain offset relative to the first point.
 *
 * @param setup - The DACSetup whose curve should be rebuilt (mutated in place)
 * @returns The updated DACSetup
 */
export function recalculateDACCurve(setup: DACSetup): DACSetup {
  if (setup.points.length === 0) {
    setup.curve = []
    return setup
  }

  // Reference amplitude is the first point
  const refAmplitude = setup.points[0].amplitude
  if (refAmplitude <= 0) {
    setup.curve = []
    return setup
  }

  // Compute gainDb for each point relative to the first point
  for (const pt of setup.points) {
    pt.gainDb = linearToDb(pt.amplitude) - linearToDb(refAmplitude)
  }

  // Build a dense interpolated curve (1 point per 0.1 us from first to last point)
  const tStart = setup.points[0].distance
  const tEnd = setup.points[setup.points.length - 1].distance
  const step = 0.1 // us
  const curve: { time: number; amplitude: number }[] = []

  for (let t = tStart; t <= tEnd + step * 0.5; t += step) {
    const ampLinear = getDACAmplitudeAtTime(setup, t)
    curve.push({ time: t, amplitude: ampLinear })
  }

  setup.curve = curve
  return setup
}

/**
 * Get the expected DAC amplitude at a given time position.
 *
 * Interpolates between recorded reference points in the dB domain.
 * Before the first point, uses the first point amplitude.
 * After the last point, extrapolates using the slope of the last two points.
 *
 * @param setup - The DACSetup
 * @param time  - Time position (us)
 * @returns Expected amplitude (0-1 linear scale)
 */
export function getDACAmplitudeAtTime(setup: DACSetup, time: number): number {
  const pts = setup.points
  if (pts.length === 0) return 0
  if (pts.length === 1) return pts[0].amplitude

  // Before first point
  if (time <= pts[0].distance) return pts[0].amplitude

  // After last point: extrapolate using last segment slope in dB domain
  if (time >= pts[pts.length - 1].distance) {
    if (pts.length >= 2) {
      const p1 = pts[pts.length - 2]
      const p2 = pts[pts.length - 1]
      const slopeDbPerUs = (p2.gainDb - p1.gainDb) / (p2.distance - p1.distance)
      const extraDb = slopeDbPerUs * (time - p2.distance)
      const refDb = linearToDb(pts[0].amplitude)
      return dbToLinear(refDb + p2.gainDb + extraDb)
    }
    return pts[pts.length - 1].amplitude
  }

  // Interpolate between surrounding points in dB domain
  for (let i = 0; i < pts.length - 1; i++) {
    if (time >= pts[i].distance && time <= pts[i + 1].distance) {
      const frac = (time - pts[i].distance) / (pts[i + 1].distance - pts[i].distance)
      const interpDb = pts[i].gainDb + frac * (pts[i + 1].gainDb - pts[i].gainDb)
      const refDb = linearToDb(pts[0].amplitude)
      return dbToLinear(refDb + interpDb)
    }
  }

  return pts[pts.length - 1].amplitude
}

/**
 * Compare a measured indication amplitude against the DAC curve.
 *
 * Returns the difference in dB between the measured amplitude and the DAC
 * curve amplitude at the same time position. Positive values mean the
 * indication is above the DAC curve; negative values mean below.
 *
 * @param setup              - The DACSetup
 * @param measuredAmplitude  - Measured amplitude (0-1 linear)
 * @param time               - Time position of the indication (us)
 * @returns dB difference (positive = above DAC, negative = below DAC)
 */
export function getIndicationVsDAC(
  setup: DACSetup,
  measuredAmplitude: number,
  time: number,
): number {
  const dacAmplitude = getDACAmplitudeAtTime(setup, time)
  if (dacAmplitude <= 0) return measuredAmplitude > 0 ? 100 : 0
  return linearToDb(measuredAmplitude) - linearToDb(dacAmplitude)
}

// ===========================================================================
// SECTION 8: TCG (Time Corrected Gain)
// ===========================================================================
//
// TCG applies a time-varying gain to the received signal, producing a
// "flattened" A-scan where equal-sized reflectors appear at equal amplitude
// regardless of depth. This is the gain-domain equivalent of the DAC display
// curve — instead of drawing a reference line on the screen, TCG modifies
// the signal itself.
//
// TCG points are linearly interpolated in the dB domain (matching real
// instrument behavior). convertDACtoTCG() bridges the two representations.
// ---------------------------------------------------------------------------

/**
 * Calculate the interpolated TCG gain at a given time position.
 *
 * TCG applies a time-varying gain to the received signal so that
 * equal-sized reflectors produce equal amplitudes regardless of depth.
 * Between recorded correction points the gain is linearly interpolated in dB.
 *
 * @param setup - The TCGSetup
 * @param time  - Time position (us)
 * @returns Gain in dB to apply at this time position
 */
export function calculateTCGGain(setup: TCGSetup, time: number): number {
  const pts = setup.points
  if (!setup.enabled || pts.length === 0) return 0
  if (pts.length === 1) return pts[0].gain

  // Before first point
  if (time <= pts[0].time) return pts[0].gain
  // After last point
  if (time >= pts[pts.length - 1].time) return pts[pts.length - 1].gain

  // Linear interpolation between surrounding points
  for (let i = 0; i < pts.length - 1; i++) {
    if (time >= pts[i].time && time <= pts[i + 1].time) {
      const frac = (time - pts[i].time) / (pts[i + 1].time - pts[i].time)
      return pts[i].gain + frac * (pts[i + 1].gain - pts[i].gain)
    }
  }

  return 0
}

/**
 * Convert a DACSetup into a TCGSetup.
 *
 * DAC and TCG are two ways of achieving the same goal (equal-amplitude
 * display of equal-sized reflectors at different depths). DAC draws a
 * reference curve on the display; TCG modifies the gain vs. time so the
 * A-scan itself is corrected.
 *
 * Each DAC point's gainDb (the amount of gain that would be needed to bring
 * that reflector back to reference level) becomes a TCG gain correction point.
 * The time for each point is derived from the DACPoint.distance field (which
 * stores time in us in the Flaw Detector model).
 *
 * @param dacSetup - The source DACSetup
 * @returns A new TCGSetup with equivalent correction points
 */
export function convertDACtoTCG(dacSetup: DACSetup): TCGSetup {
  if (!dacSetup.enabled || dacSetup.points.length === 0) {
    return { enabled: false, points: [] }
  }

  // The first DAC point is the reference (0 dB). Each subsequent point
  // needs additional gain to compensate for the amplitude drop.
  // The TCG gain at each point is the negative of the DAC gainDb
  // (DAC gainDb is negative because amplitude drops with distance;
  //  TCG gain is the positive correction needed to compensate).
  const tcgPoints = dacSetup.points.map((pt) => ({
    time: pt.distance,  // DACPoint.distance stores time (us) in Flaw Detector model
    gain: -pt.gainDb,   // invert: DAC records drop, TCG applies boost
  }))

  return {
    enabled: true,
    points: tcgPoints,
  }
}

/**
 * Apply TCG to a waveform.
 *
 * Each sample in the waveform has its amplitude multiplied by the TCG gain
 * at that time position. This produces a corrected waveform where
 * equal-sized reflectors at different depths appear at equal amplitude.
 *
 * @param waveform  - Input waveform (not mutated)
 * @param tcgSetup  - The TCG correction to apply
 * @returns A new waveform array with TCG-corrected amplitudes
 */
export function applyTCG(
  waveform: WaveformPoint[],
  tcgSetup: TCGSetup,
): WaveformPoint[] {
  if (!tcgSetup.enabled || tcgSetup.points.length === 0) {
    return waveform.map((p) => ({ ...p }))
  }

  return waveform.map((p) => {
    const gainDb = calculateTCGGain(tcgSetup, p.time)
    const gainLinear = dbToLinear(gainDb)
    return {
      time: p.time,
      amplitude: Math.max(-1, Math.min(1, p.amplitude * gainLinear)),
    }
  })
}

// ===========================================================================
// SECTION 9: Transfer Function (Full Signal Chain Loss Budget)
// ===========================================================================
//
// This is the heart of the physics engine. calculateTransferLoss() computes
// the total amplitude loss for a single echo by summing all loss mechanisms:
//
//   1. Beam spread loss (1/r beyond near field)
//   2. Frequency-dependent material attenuation (absorption + scattering)
//   3. Coupling loss (couplant-material impedance mismatch + coverage quality)
//   4. Interface reflection losses (reserved for multi-layer — currently 0)
//   5. Surface roughness scattering
//   6. Diffraction correction (finite reflector vs beam cross-section)
//   7. Near-field amplitude correction (oscillating pressure in Fresnel zone)
//
// The result is a TransferLossBreakdown that itemises each contribution,
// enabling debugging and educational display of the loss budget.
//
// The totalLinear factor is clamped to [0, 2] for numerical safety —
// values > 1 can occur due to near-field constructive interference.
// ---------------------------------------------------------------------------

/**
 * Compute the complete transfer function loss for a single echo.
 * Models the full signal chain: pulser -> transducer -> couplant -> material
 *   -> reflector -> material -> couplant -> transducer -> receiver.
 *
 * Assumption: pulse-echo mode (sound enters and exits through the same surface).
 * For through-transmission, coupling loss would only apply once, not twice.
 */
export function calculateTransferLoss(
  distance: number,              // mm, one-way sound path to reflector
  transducer: TransducerConfig,
  material: MaterialConfig,
  signal: SignalConfig,
  reflectorSizeMm?: number,      // effective reflector diameter (undefined = infinite)
): TransferLossBreakdown {
  const velocity = getEffectiveVelocity(transducer, material)
  const freq = transducer.frequency

  // 1. Beam spread loss (dB)
  const beamSpreadDb = calculateBeamSpreadLoss(distance, transducer.elementSize, freq, velocity)

  // 2. Frequency-dependent attenuation (dB, round trip)
  const attenuationDb = calculateFrequencyDependentAttenuation(
    distance,
    material.attenuation,
    freq,
    material.attenuationFreqRef ?? freq,
    material.attenuationExponent ?? 1,
  )

  // 3. Interface (coupling) losses
  // Get couplant impedance
  const couplantKey = signal.couplantMaterial ?? "glycerin"
  const couplantMat = MATERIAL_DATABASE[couplantKey]
  const couplantZ = couplantMat?.acousticImpedanceLongitudinal ?? 2.42  // default glycerin
  // Get material impedance
  const matDensity = material.density ?? 7850
  const matZ = calculateAcousticImpedance(matDensity, velocity)
  const quality = signal.couplingQuality ?? 0.85
  // Entry and exit (pulse-echo): loss occurs twice
  const singleCouplingLoss = calculateCouplingLoss(quality, couplantZ, matZ)
  const couplingLossDb = singleCouplingLoss * 2  // round trip through coupling

  // 4. Interface reflection losses at entry/exit surfaces
  // For pulse-echo the sound transmits into the material and back out.
  // The couplant-material transmission loss is already captured in the coupling model.
  // This field is reserved for additional interfaces (e.g., laminations, multi-layer).
  const interfaceLossDb = 0

  // 5. Surface roughness
  const roughness = material.surfaceRoughness ?? 0
  const roughnessLossDb = roughness > 0
    ? calculateRoughnessLoss(roughness, freq, velocity) * 2  // entry + exit
    : 0

  // 6. Diffraction correction (finite reflector vs beam width)
  let diffraction = 1.0
  if (reflectorSizeMm !== undefined && reflectorSizeMm > 0) {
    const beamDiam = beamDiameterAtDistance(transducer.elementSize, freq, velocity, distance)
    diffraction = calculateDiffractionCorrection(reflectorSizeMm, beamDiam)
  }

  // 7. Near-field correction
  const nfResult = calculateNearFieldCorrection(distance, transducer.elementSize, freq, velocity)
  const nearFieldCorrection = nfResult.amplitudeCorrection

  // Total
  const totalDb = beamSpreadDb + attenuationDb + couplingLossDb + interfaceLossDb + roughnessLossDb
  // Convert multiplicative factors to dB and add
  const diffractionDb = diffraction < 1 ? -20 * Math.log10(diffraction) : 0
  const nfDb = nearFieldCorrection !== 1 ? -20 * Math.log10(nearFieldCorrection) : 0
  const grandTotalDb = totalDb + diffractionDb - nfDb // NF correction can boost signal
  const totalLinear = dbToLinear(-grandTotalDb) * diffraction * nearFieldCorrection

  return {
    beamSpreadDb,
    attenuationDb,
    interfaceLossDb,
    couplingLossDb,
    roughnessLossDb,
    diffraction,
    nearFieldCorrection,
    totalDb: grandTotalDb,
    totalLinear: Math.max(0, Math.min(2, totalLinear)), // clamp for safety
  }
}

// ===========================================================================
// SECTION 10: Noise Models
// ===========================================================================
//
// Two noise sources are modelled:
//
// 1. Grain scattering (structural) noise — caused by acoustic scattering at
//    grain boundaries within the material. This is the dominant noise source
//    in coarse-grained metals (cast iron, austenitic stainless steel). The
//    scattering regime depends on grain-size-to-wavelength ratio:
//      Rayleigh:    d << lambda  -> noise ~ (d/lambda)^3  (weak)
//      Stochastic:  d ~  lambda  -> noise ~ (d/lambda)    (moderate)
//      Geometric:   d >> lambda  -> noise ~ constant      (strong)
//
// 2. Electronic noise — white noise from receiver amplifier. Small constant
//    contribution (5% of noise floor), independent of material properties.
//
// Both are scaled by the instrument gain (gainFactor) so they respond
// realistically to gain changes.
// ---------------------------------------------------------------------------

/**
 * Seeded pseudo-random number generator (simple LCG).
 * Provides deterministic noise for reproducible waveforms within a single call,
 * while still varying between simulation updates (caller provides seed).
 */
function seededRandom(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s * 1664525 + 1013904223) | 0
    return (s >>> 0) / 4294967296
  }
}

/**
 * Generate grain scattering (structural) noise amplitude at a given time/distance.
 *
 * Grain noise characteristics:
 *   - Amplitude increases with frequency (higher f = more scattering)
 *   - Amplitude varies with grain size (larger grains = more noise)
 *   - Has a band-limited spectrum centred on the transducer frequency
 *   - Rayleigh scattering regime (grain << wavelength): noise ~ f^4 * grain^3
 *   - Stochastic scattering (grain ~ wavelength): noise ~ f^2 * grain
 *
 * Returns noise amplitude (linear, 0 to ~1 scale before gain).
 */
export function calculateGrainNoise(
  distance: number,          // mm, one-way
  frequencyMHz: number,
  velocity: number,          // m/s
  grainSizeMm: number,
  baseNoiseFloor: number,    // 0-1, overall noise scaling
  randomValue: number,       // 0-1 random input
): number {
  if (grainSizeMm <= 0 || baseNoiseFloor <= 0) {
    return (randomValue - 0.5) * 2 * baseNoiseFloor * 0.1
  }

  const lambda = (velocity / (frequencyMHz * 1e6)) * 1000 // wavelength in mm
  const grainToWavelength = grainSizeMm / lambda

  let scatteringFactor: number
  if (grainToWavelength < 0.1) {
    // Rayleigh regime: scattering ~ (grain/lambda)^3 * f (simplified)
    scatteringFactor = Math.pow(grainToWavelength, 3) * 50
  } else if (grainToWavelength < 1) {
    // Stochastic regime: scattering ~ grain/lambda
    scatteringFactor = grainToWavelength * 0.5
  } else {
    // Geometric regime: scattering ~ 1/grain (diminishes)
    scatteringFactor = 0.5
  }

  // Noise increases with distance (more grains along path) as sqrt(distance)
  const distanceFactor = Math.sqrt(Math.max(1, distance)) / 10

  // Band-limited noise: modulate random value with frequency content
  const noise = (randomValue - 0.5) * 2 * baseNoiseFloor * scatteringFactor * distanceFactor

  return noise
}

// ===========================================================================
// SECTION 11: Pulse Generation (Gabor Wavelet Model)
// ===========================================================================
//
// Each echo in the A-scan is rendered as a Gabor wavelet: a Gaussian-modulated
// sinusoidal burst. This is the standard analytical model for ultrasonic pulses
// because it captures:
//   - Finite bandwidth (controlled by Gaussian width sigma)
//   - Correct phase behavior (sinusoidal carrier)
//   - Asymmetric ringdown (exponential decay after centre, controlled by damping)
//
// The bandwidth setting maps to fractional bandwidth (-6 dB):
//   narrow ~30% -> long ringing pulse (good penetration, poor resolution)
//   medium ~60% -> balanced
//   wide  ~100% -> short pulse (poor penetration, good resolution)
//
// The returned function is a closure: call it with any time value to get
// the instantaneous amplitude. This allows efficient superposition of
// multiple echoes during waveform generation.
// ---------------------------------------------------------------------------

/**
 * Generate a Gabor wavelet (Gaussian-modulated sinusoid) pulse.
 * This is the standard model for ultrasonic pulses and provides:
 *   - Realistic bandwidth (controlled by Gaussian width)
 *   - Proper phase behaviour
 *   - Asymmetric ringdown when damping is applied
 *
 * The fractional bandwidth (BW) is related to the Gaussian sigma by:
 *   BW = 1 / (pi * f0 * sigma)
 * where f0 is the centre frequency.
 *
 * Bandwidth settings map to approximate -6 dB fractional bandwidths:
 *   narrow: ~30%,  medium: ~60%,  wide: ~100%
 */
export function generatePulse(
  transducer: TransducerConfig,
  peakAmplitude: number,
  centerTime: number,         // us, centre of the pulse
): (t: number) => number {
  const f0 = transducer.frequency * 1e6 // Hz
  const period = (1 / f0) * 1e6         // us

  // Map bandwidth setting to fractional bandwidth
  const bwMap = { narrow: 0.30, medium: 0.60, wide: 1.00 }
  const fractionalBW = bwMap[transducer.bandwidth] ?? 0.60

  // Gaussian sigma in us from fractional bandwidth
  // BW = 1 / (pi * f0_MHz * sigma_us)  ->  sigma = 1 / (pi * f0_MHz * BW)
  const sigma = 1 / (Math.PI * transducer.frequency * fractionalBW)

  // Damping affects asymmetry: high damping = faster ringdown after peak
  // We model this as an exponential decay that only applies after the centre
  const dampingTau = period * (1 + (1 - transducer.damping) * 4) // us, decay time constant

  // Pulse window: cut off when amplitude is negligible
  const windowHalfWidth = Math.max(sigma * 4, period * 6)

  return (t: number) => {
    const dt = t - centerTime // us relative to centre
    if (Math.abs(dt) > windowHalfWidth) return 0

    // Gaussian envelope
    const gaussianEnvelope = Math.exp(-0.5 * (dt / sigma) * (dt / sigma))

    // Asymmetric damping: apply exponential decay after centre
    const dampingEnvelope = dt > 0
      ? Math.exp(-dt / dampingTau)
      : 1.0

    // Carrier (sinusoidal)
    const carrier = Math.sin(2 * Math.PI * dt / period)

    return peakAmplitude * gaussianEnvelope * dampingEnvelope * carrier
  }
}

// ===========================================================================
// SECTION 12: Dead Zone Modelling
// ===========================================================================
//
// The dead zone is the region immediately after the initial pulse where the
// transducer is still ringing down and cannot detect near-surface echoes.
// Its extent depends on:
//   - Bandwidth: wide bandwidth -> fewer ringdown cycles -> shorter dead zone
//   - Damping: high damping -> faster decay -> shorter dead zone
//   - Frequency: higher frequency -> shorter period -> shorter dead zone (in mm)
//
// For dual-element probes, the dead zone is largely eliminated because the
// transmit and receive elements are separate (no ringdown on the receiver).
// The thickness page handles this by zeroing amplitudes within the dead zone
// when isDual is true (cleanWaveform in page.tsx).
// ---------------------------------------------------------------------------

/**
 * Calculate the dead zone extent.
 * The dead zone is the region near the transducer face where the initial pulse
 * (main bang) ringdown obscures echoes from near-surface reflectors.
 *
 * Dead zone depends on:
 *   - Pulse duration (bandwidth and damping)
 *   - Receiver recovery time
 *
 * Returns dead zone in mm (sound path) and us (time).
 */
export function calculateDeadZone(
  transducer: TransducerConfig,
  velocity: number,
): { deadZoneMm: number; deadZoneUs: number } {
  const period = 1 / transducer.frequency  // us
  // Number of ringdown cycles depends on damping and bandwidth
  const bwCycles = transducer.bandwidth === "wide" ? 1.5 : transducer.bandwidth === "narrow" ? 4.0 : 2.5
  const dampingCycles = (1 - transducer.damping) * 3
  const totalCycles = bwCycles + dampingCycles

  const deadZoneUs = totalCycles * period  // us
  const deadZoneMm = (velocity * deadZoneUs) / 2000 // mm (one-way, half of round trip)

  return { deadZoneMm, deadZoneUs }
}

// ===========================================================================
// SECTION 13: Core Legacy Functions
// ===========================================================================
//
// These are the original utility functions from the first version of the
// physics engine. Their signatures are preserved for backward compatibility —
// many components import and use them directly.
//
// Unit conversions are critical here:
//   - Thickness in mm, velocity in m/s, TOF in us
//   - The factor of 1000 converts between mm and m (or us and s)
//   - The factor of 2 accounts for round-trip (pulse-echo)
// ---------------------------------------------------------------------------

/** Calculate round-trip time from thickness and velocity */
export function calculateTOF(thickness: number, velocity: number): number {
  // TOF = 2 * thickness / velocity (round trip)
  // thickness in mm, velocity in m/s, result in us
  return (2 * thickness * 1000) / velocity
}

/** Calculate thickness from TOF and velocity */
export function calculateThickness(tof: number, velocity: number): number {
  // thickness = (velocity * TOF) / 2
  // tof in us, velocity in m/s, result in mm
  return (velocity * tof) / (2 * 1000)
}

/**
 * Calculate attenuation loss in dB (round trip).
 * This is the simple (non-frequency-dependent) version kept for backward compatibility.
 * For frequency-dependent attenuation, use calculateFrequencyDependentAttenuation().
 */
export function calculateAttenuation(
  distance: number,             // mm (one-way)
  attenuationCoeff: number,     // dB/mm
): number {
  return distance * attenuationCoeff * 2 // round trip
}

/** Convert dB to linear amplitude */
export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20)
}

/** Convert linear amplitude to dB */
export function linearToDb(linear: number): number {
  if (linear <= 0) return -100
  return 20 * Math.log10(linear)
}

/**
 * Get effective velocity based on wave mode with optional temperature correction.
 * Backward compatible: if no new optional fields are set, behaviour is identical
 * to the original (shear velocity = longitudinal * 0.55).
 */
export function getVelocity(transducer: TransducerConfig, material: MaterialConfig): number {
  return getEffectiveVelocity(transducer, material)
}

/**
 * Enhanced velocity calculation with temperature correction and explicit shear velocity.
 *
 * Priority:
 *   1. If wave mode is shear and explicit shear velocity exists, use it
 *   2. If wave mode is shear and no explicit value, estimate as 55% of longitudinal
 *      (the 0.55 ratio is a reasonable approximation for most metals)
 *   3. Apply temperature correction if both temperature and coefficient are provided
 */
export function getEffectiveVelocity(transducer: TransducerConfig, material: MaterialConfig): number {
  let baseVelocity: number

  if (transducer.waveMode === "shear") {
    // Use explicit shear velocity if available, otherwise estimate
    baseVelocity = material.velocityShear ?? material.velocity * 0.55
  } else {
    baseVelocity = material.velocity
  }

  // Apply temperature correction if temperature is specified
  if (material.temperature !== undefined && material.temperatureCoefficient !== undefined) {
    baseVelocity = calculateTemperatureAdjustedVelocity(
      baseVelocity,
      material.temperature,
      material.temperatureCoefficient,
    )
  }

  return baseVelocity
}

// ===========================================================================
// SECTION 14: A-Scan Generation (Main Entry Point)
// ===========================================================================
//
// generateAScan() is the primary function called by the thickness page and
// the signal worker to produce a complete waveform. It orchestrates the
// entire physics pipeline:
//
//   1. Compute effective velocity (with temperature correction if enabled)
//   2. Calculate dead zone from transducer parameters
//   3. Generate echo list: initial pulse + backwall + multiples + flaws
//   4. For each echo: compute transfer loss, apply 60% FSH normalisation
//   5. Sample the waveform at 100 points/us:
//      a. Sum Gabor wavelet contributions from all echoes
//      b. Add dead zone ringing (near t=0)
//      c. Add grain scattering noise (distance-dependent)
//      d. Add electronic noise (constant white noise)
//      e. Apply DAC correction (if enabled)
//      f. Apply reject level (zero signals below threshold)
//      g. Clip to [-1, +1]
//
// The 60% FSH normalisation (lines ~2235-2245) is a critical design choice:
// it ensures the first backwall echo appears at 60% full-screen height at
// 0 dB gain, matching how real instruments are calibrated. All other echoes
// (multiples, flaws) are scaled by the same normalisation factor so their
// relative amplitudes remain physically correct.
//
// Performance note: generatePulse() returns a closure that is called per
// sample per echo. For N echoes and M samples, this is O(N*M) evaluations.
// The signal worker offloads this to a background thread when available.
// ---------------------------------------------------------------------------

/**
 * Generate complete A-scan waveform with full physics modelling.
 *
 * Signal chain for each echo:
 *   1. Pulser excites transducer (pulser energy affects amplitude)
 *   2. Sound transmits through couplant into material (coupling + interface loss)
 *   3. Propagation through material (attenuation, beam spread, near-field effects)
 *   4. Reflection at target (reflectivity, diffraction correction)
 *   5. Return propagation (same losses again)
 *   6. Coupling back into transducer
 *   7. Receiver amplification (gain)
 *   8. Structural (grain) noise superimposed
 *   9. Dead zone modelling for initial pulse
 *
 * All original parameters and return type are preserved for backward compatibility.
 */
export function generateAScan(
  transducer: TransducerConfig,
  material: MaterialConfig,
  signal: SignalConfig,
  flaws: { depth: number; reflectivity: number; size?: number }[] = [],
): WaveformPoint[] {
  const points: WaveformPoint[] = []
  const sampleRate = 100 // points per us
  const velocity = getEffectiveVelocity(transducer, material)
  const maxTime = (signal.range * 2000) / velocity + signal.delay

  // Pulser energy scaling
  const pulserEnergyMap = { low: 0.6, medium: 1.0, high: 1.4 }
  const pulserScale = pulserEnergyMap[signal.pulserEnergy] ?? 1.0

  // Material properties for impedance calculations.
  // If density is not explicitly provided, estimate it by matching the velocity
  // against the material database (nearest-neighbor lookup).
  const matDensity = material.density ?? getMaterialDensity(material.velocity)
  const matZ = calculateAcousticImpedance(matDensity, velocity)

  // Couplant impedance — defaults to glycerin (Z = 2.42 MRayl) which is the
  // most common contact testing couplant in industrial UT
  const couplantKey = signal.couplantMaterial ?? "glycerin"
  const couplantMat = MATERIAL_DATABASE[couplantKey]
  const couplantZ = couplantMat?.acousticImpedanceLongitudinal ?? 2.42

  // Air impedance — extremely low (0.000413 MRayl), causing nearly 100%
  // reflection at the backwall-air interface. This is why backwall echoes
  // are so strong in pulse-echo testing.
  const airZ = 0.000413 // MRayl for air

  // Coupling quality
  const couplingQuality = signal.couplingQuality ?? 0.85

  // Dead zone calculation
  const deadZone = calculateDeadZone(transducer, velocity)

  // Grain noise parameters.
  // The seed is randomised per call so noise varies between simulation frames,
  // but within a single frame the seeded PRNG ensures deterministic output
  // (important for consistent appearance during a single render cycle).
  const grainSize = material.grainSizeMm ?? 0
  const noiseRng = seededRandom(Math.floor(Math.random() * 1e8))

  // -----------------------------------------------------------------------
  // Generate echoes
  // -----------------------------------------------------------------------
  const echoes: EchoData[] = []

  // --- Initial pulse (main bang) ---
  // The initial pulse amplitude is always 1.0 (full screen before gain)
  // Its duration (dead zone) depends on transducer parameters
  echoes.push({
    time: 0.1,
    amplitude: 1.0 * pulserScale,
    type: "initial-pulse",
    soundPath: 0,
    transferLossDb: 0,
  })

  // --- Backwall echo ---
  const bwDistance = material.thickness // one-way (mm)
  const backwallTOF = calculateTOF(bwDistance, velocity)

  // Backwall reflection: material-air interface (nearly 100% reflection)
  const backwallReflection = calculateInterfaceCoefficients(matZ, airZ)
  const backwallReflectivity = Math.abs(backwallReflection.reflectionPressure) // ~1.0

  // Full transfer loss for backwall echo
  const bwTransfer = calculateTransferLoss(bwDistance, transducer, material, signal)

  // Raw (physics-only) backwall amplitude before calibration normalisation
  const rawBackwallAmplitude = backwallReflectivity * bwTransfer.totalLinear * pulserScale

  // --- 60 % FSH calibration normalisation ---
  // In real UT instruments the first backwall echo is set to 60 % FSH at the
  // reference (0 dB) gain.  We compute a normalisation factor so that at 0 dB
  // gain the first backwall amplitude equals exactly 0.6.  The instrument gain
  // then scales from this calibrated baseline.
  const TARGET_BACKWALL_FSH = 0.6
  const calibrationNorm = rawBackwallAmplitude > 0
    ? TARGET_BACKWALL_FSH / rawBackwallAmplitude
    : 1.0

  const backwallAmplitude = rawBackwallAmplitude * calibrationNorm // === 0.6

  echoes.push({
    time: backwallTOF,
    amplitude: backwallAmplitude,
    type: "backwall",
    soundPath: bwDistance,
    transferLossDb: bwTransfer.totalDb,
  })

  // --- Backwall multiples (2nd, 3rd, ... reflections) ---
  // In pulse-echo, the sound bounces between the backwall and entry surface
  // repeatedly. Each multiple undergoes additional:
  //   - Round-trip attenuation and beam spread (cumulative distance)
  //   - Reflection loss at both surfaces (backwall * surface reflectivity per bounce)
  // Multiples naturally decrease in amplitude, producing the characteristic
  // decaying echo train seen on a real A-scan.
  //
  // We generate enough multiples to fill the entire display range (+2 safety margin).
  const effectiveVelocity = velocity
  const tof = backwallTOF // first-backwall round-trip time (us)
  const numMultiples = Math.ceil((signal.range * 2 / effectiveVelocity * 1000) / tof) + 2

  // Pre-compute surface reflectivity for the entry surface bounce
  const entryReflection = calculateInterfaceCoefficients(matZ, couplantZ)
  const surfaceReflectivity = Math.abs(entryReflection.reflectionPressure)

  for (let i = 2; i <= numMultiples; i++) {
    const multipleDistance = bwDistance * i
    const multipleTime = backwallTOF * i
    if (multipleTime > maxTime) break

    // Transfer loss for the total distance (attenuation + beam spread for
    // the full accumulated sound path)
    const multiTransfer = calculateTransferLoss(multipleDistance, transducer, material, signal)

    // Additional reflection losses: at each intermediate backwall and surface bounce
    // For the i-th multiple: (i-1) extra backwall reflections and (i-1) surface reflections
    const extraReflectionLoss = Math.pow(backwallReflectivity * surfaceReflectivity, i - 1)

    // Apply the same calibration normalisation so the amplitude chain is
    // consistent with the 60 % FSH first-backwall reference.
    const rawMultipleAmplitude = backwallReflectivity * multiTransfer.totalLinear * extraReflectionLoss * pulserScale
    const multipleAmplitude = rawMultipleAmplitude * calibrationNorm

    echoes.push({
      time: multipleTime,
      amplitude: multipleAmplitude,
      type: "multiple",
      soundPath: multipleDistance,
      transferLossDb: multiTransfer.totalDb,
    })
  }

  // --- Flaw echoes ---
  // Flaw amplitudes are normalised with the same calibration factor so they
  // are correctly proportioned relative to the 60 % FSH backwall reference.
  flaws.forEach((flaw) => {
    const flawDistance = flaw.depth // one-way (mm)
    const flawTOF = calculateTOF(flawDistance, velocity)

    // Transfer loss for flaw path
    const flawTransfer = calculateTransferLoss(flawDistance, transducer, material, signal, flaw.size)

    // Flaw reflectivity (0-1) represents the effective reflection coefficient
    const rawFlawAmplitude = flaw.reflectivity * flawTransfer.totalLinear * pulserScale
    const flawAmplitude = rawFlawAmplitude * calibrationNorm

    echoes.push({
      time: flawTOF,
      amplitude: flawAmplitude,
      type: "flaw",
      soundPath: flawDistance,
      transferLossDb: flawTransfer.totalDb,
    })
  })

  // -----------------------------------------------------------------------
  // Apply gain
  // -----------------------------------------------------------------------
  const gainFactor = dbToLinear(signal.gain)

  // -----------------------------------------------------------------------
  // Generate waveform samples
  // -----------------------------------------------------------------------
  // At 100 samples/us, a typical 50 us range produces ~5000 points.
  // Each sample evaluates all echo pulse functions + noise generators.
  const totalSamples = Math.ceil(maxTime * sampleRate)

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate + signal.delay
    let amplitude = 0

    // Sum pulse contributions from all echoes
    for (const echo of echoes) {
      const pulseFn = generatePulse(transducer, echo.amplitude * gainFactor, echo.time)
      amplitude += pulseFn(t)
    }

    // Dead zone effect: the initial pulse has extended ringing
    // We add extra ringdown energy in the dead zone region
    if (t < deadZone.deadZoneUs + 0.2) {
      const deadZoneRing = generateDeadZoneRinging(t, transducer, deadZone.deadZoneUs, gainFactor * pulserScale)
      amplitude += deadZoneRing
    }

    // Grain scattering noise (frequency-dependent, distance-correlated)
    const distanceAtT = (velocity * Math.max(0, t - signal.delay)) / 2000 // one-way mm
    const grainNoiseAmp = calculateGrainNoise(
      distanceAtT,
      transducer.frequency,
      velocity,
      grainSize,
      signal.noiseFloor,
      noiseRng(),
    )
    amplitude += grainNoiseAmp * gainFactor

    // Electronic noise (white noise, small contribution)
    const electronicNoise = (noiseRng() - 0.5) * 2 * signal.noiseFloor * gainFactor * 0.05
    amplitude += electronicNoise

    // DAC correction
    if (signal.dacEnabled && signal.dacPoints && signal.dacPoints.length > 0) {
      const dacCurve = signal.dacPoints.map((p) => ({
        distance: p.distance,
        gainDb: p.gain,
        amplitude: dbToLinear(-p.gain),
      }))
      const dacGain = interpolateDACGain(dacCurve, distanceAtT)
      amplitude *= dbToLinear(dacGain)
    }

    // Reject level
    if (signal.reject !== undefined && signal.reject > 0) {
      const rejectLevel = signal.reject / 100
      if (Math.abs(amplitude) < rejectLevel) {
        amplitude = 0
      }
    }

    // Clip to +/-1
    amplitude = Math.max(-1, Math.min(1, amplitude))

    points.push({ time: t, amplitude })
  }

  return points
}

/**
 * Generate dead zone ringing — the extended ringdown of the initial pulse
 * that obscures near-surface echoes.
 *
 * Modelled as an exponentially decaying oscillation at the transducer frequency
 * with a slight frequency chirp (the `1 + 0.05 * t` term) that simulates the
 * dispersion effect seen in real transducer ringdown. The 0.15 envelope scaling
 * keeps the ringdown visually subordinate to the main initial pulse.
 *
 * This function is additive — it supplements the initial pulse echo generated
 * by generatePulse(), filling in the extended tail that a Gabor wavelet alone
 * cannot adequately represent.
 */
function generateDeadZoneRinging(
  t: number,
  transducer: TransducerConfig,
  deadZoneDuration: number,
  maxAmplitude: number,
): number {
  if (t > deadZoneDuration + 0.2) return 0
  if (t < 0) return 0

  const f0 = transducer.frequency // MHz -> period in us = 1/f0
  const period = 1 / f0

  // Decay envelope
  const decayRate = 3.0 / deadZoneDuration // decay so that at deadZoneDuration amplitude ~ 5%
  const envelope = Math.exp(-decayRate * t) * 0.15 // ringdown is lower amplitude than main pulse

  // Carrier with slight frequency chirp (dispersion effect)
  const carrier = Math.sin(2 * Math.PI * t / period * (1 + 0.05 * t))

  return maxAmplitude * envelope * carrier
}

// ===========================================================================
// SECTION 15: Rectification
// ===========================================================================
//
// Rectification transforms the bipolar RF waveform for display:
//   rf:        No change — shows both positive and negative half-cycles.
//              Used with single-element probes to see phase information.
//   half-wave: Clips negative values to zero. Shows only positive half-cycles.
//   full-wave: Takes absolute value. Shows both half-cycles as positive.
//              Default for dual-element probes in thickness gauging because
//              it provides the strongest signal for gate detection.
//
// Rectification is applied AFTER gain but BEFORE gate measurement, matching
// the signal processing order in real instruments.
// ---------------------------------------------------------------------------

/** Apply rectification to waveform. Does not mutate the input array. */
export function applyRectification(
  waveform: WaveformPoint[],
  mode: "rf" | "half-wave" | "full-wave",
): WaveformPoint[] {
  return waveform.map((point) => {
    let amplitude = point.amplitude

    switch (mode) {
      case "half-wave":
        amplitude = Math.max(0, amplitude)
        break
      case "full-wave":
        amplitude = Math.abs(amplitude)
        break
      // 'rf' - no change
    }

    return { time: point.time, amplitude }
  })
}

// ===========================================================================
// SECTION 16: Gate Measurement
// ===========================================================================
//
// measureGate() is the second critical function (after generateAScan).
// It processes the waveform within a time gate to extract measurements:
//
//   Input:  WaveformPoint[] + GateConfig + MaterialConfig + velocity
//   Output: GateMeasurement { peakAmplitude, peakTime, soundPath, thickness, ... }
//
// Measurement modes:
//   peak / max-peak: Find the highest amplitude within the gate.
//                    This is the most common mode for thickness gauging.
//   first-crossing:  Find the first point that exceeds the threshold.
//                    Used when leading-edge timing is more important than
//                    amplitude (e.g., corroded surfaces with weak echoes).
//
// Alarm logic:
//   positive: Trigger when signal EXCEEDS threshold (flaw detection)
//   negative: Trigger when signal is BELOW threshold (loss-of-backwall)
//
// The thickness page uses this function with Gate A (pulse-echo) and
// optionally Gate B (echo-echo) to compute displayed thickness values.
// ---------------------------------------------------------------------------

/**
 * Measure within a gate - Flaw Detector-style comprehensive gate measurement.
 *
 * Supports all Flaw Detector gate features:
 *   - Peak, first-crossing, and max-peak detection modes
 *   - Separate trigger level vs. display threshold
 *   - Positive/negative alarm logic
 *   - Rise time measurement (10% to 90% of peak)
 *   - First threshold crossing time
 *   - Angle-corrected depth and surface distance
 *   - Leg number calculation for angle beam (V-path)
 *   - Gate status (armed / triggered / alarm)
 *   - Measurement mode selection (depth, soundpath, tof)
 *
 * The original signature and return fields are fully preserved.
 * New GateMeasurement fields are populated only when the corresponding
 * GateConfig options are set, keeping backward compatibility.
 *
 * @param waveform  - The A-scan waveform to measure
 * @param gate      - Gate configuration (with optional Flaw Detector fields)
 * @param material  - Material configuration
 * @param velocity  - Sound velocity (m/s)
 * @param refAngleDeg - Optional refracted beam angle in degrees (0 = straight beam)
 */
export function measureGate(
  waveform: WaveformPoint[],
  gate: GateConfig,
  material: MaterialConfig,
  velocity: number,
  refAngleDeg?: number,
): GateMeasurement {
  const emptyResult: GateMeasurement = {
    peakAmplitude: 0,
    peakTime: 0,
    soundPath: 0,
    thickness: 0,
    triggered: false,
    gateStatus: "armed",
  }

  if (!gate.enabled) {
    return emptyResult
  }

  const gateStart = gate.start
  const gateEnd = gate.start + gate.width

  // Filter points within gate
  const gatePoints = waveform.filter((p) => p.time >= gateStart && p.time <= gateEnd)

  if (gatePoints.length === 0) {
    return emptyResult
  }

  // -----------------------------------------------------------------------
  // Effective trigger level: use triggerLevel if set, otherwise threshold
  // -----------------------------------------------------------------------
  const effectiveTriggerPct = gate.triggerLevel ?? gate.threshold
  const effectiveTriggerLinear = effectiveTriggerPct / 100

  // -----------------------------------------------------------------------
  // Find peak and crossing information based on mode
  // -----------------------------------------------------------------------
  let peakAmplitude = 0
  let peakTime = gateStart
  let crossingTime: number | undefined = undefined

  // Always track first threshold crossing regardless of mode
  for (const p of gatePoints) {
    if (Math.abs(p.amplitude) >= effectiveTriggerLinear) {
      crossingTime = p.time
      break
    }
  }

  switch (gate.mode) {
    case "peak":
    case "max-peak":
      // Find maximum amplitude within the gate
      gatePoints.forEach((p) => {
        const absAmp = Math.abs(p.amplitude)
        if (absAmp > peakAmplitude) {
          peakAmplitude = absAmp
          peakTime = p.time
        }
      })
      break
    case "first-crossing": {
      // Use the first threshold crossing as the measurement point
      if (crossingTime !== undefined) {
        const crossingPoint = gatePoints.find((p) => p.time === crossingTime)
        if (crossingPoint) {
          peakAmplitude = Math.abs(crossingPoint.amplitude)
          peakTime = crossingPoint.time
        }
      }
      break
    }
  }

  // -----------------------------------------------------------------------
  // Trigger and alarm logic
  // -----------------------------------------------------------------------
  const peakAmplitudeFSH = peakAmplitude * 100
  const alarmLogic = gate.alarmLogic ?? "positive"

  let triggered: boolean
  if (alarmLogic === "negative") {
    // Negative logic: triggers when signal is BELOW threshold (loss-of-backwall)
    triggered = peakAmplitudeFSH < gate.threshold
  } else {
    // Positive logic: triggers when signal is ABOVE threshold (flaw detection)
    triggered = peakAmplitudeFSH >= gate.threshold
  }

  // Gate status determination
  let gateStatus: "armed" | "triggered" | "alarm"
  if (!triggered) {
    gateStatus = "armed"
  } else if (gate.alarm) {
    gateStatus = "alarm"
  } else {
    gateStatus = "triggered"
  }

  // -----------------------------------------------------------------------
  // Sound path & thickness (original calculations preserved)
  // -----------------------------------------------------------------------
  const soundPath = (velocity * peakTime) / 2000 // mm (one-way)
  const thickness = calculateThickness(peakTime, velocity)

  // -----------------------------------------------------------------------
  // Angle beam calculations: depth, surface distance, leg number
  // -----------------------------------------------------------------------
  const angle = refAngleDeg ?? 0
  const angleRad = angle * (Math.PI / 180)
  let depth: number | undefined = undefined
  let surfaceDistance: number | undefined = undefined
  let legNumber: number | undefined = undefined

  if (angle > 0 && material.thickness > 0) {
    // Angle beam: sound follows a V-path bouncing between surfaces
    // Determine which leg we are on
    const matThickness = material.thickness
    const totalVerticalTravel = soundPath * Math.cos(angleRad)

    // Leg number: how many times has the beam traversed the thickness?
    // leg 1 = first pass downward, leg 2 = reflected upward, leg 3 = second pass down, ...
    legNumber = Math.max(1, Math.ceil(totalVerticalTravel / matThickness))

    // Actual depth within the material
    const verticalInCurrentLeg = totalVerticalTravel - (legNumber - 1) * matThickness
    if (legNumber % 2 === 1) {
      // Odd leg: beam travelling downward, depth from top surface
      depth = verticalInCurrentLeg
    } else {
      // Even leg: beam travelling upward, depth from top surface
      depth = matThickness - verticalInCurrentLeg
    }
    depth = Math.max(0, Math.min(matThickness, depth))

    // Surface distance: horizontal projection
    surfaceDistance = soundPath * Math.sin(angleRad)
  } else {
    // Straight beam: depth equals sound path
    depth = soundPath
  }

  // -----------------------------------------------------------------------
  // Rise time measurement (10% to 90% of peak amplitude)
  // -----------------------------------------------------------------------
  let risetime: number | undefined = undefined
  if (peakAmplitude > 0 && gatePoints.length >= 2) {
    const tenPercent = peakAmplitude * 0.1
    const ninetyPercent = peakAmplitude * 0.9
    let t10: number | undefined = undefined
    let t90: number | undefined = undefined

    // Search for the rising edge near the peak
    // Look backward from peak to find 10%, then forward to find 90%
    const peakIndex = gatePoints.findIndex((p) => p.time === peakTime)
    if (peakIndex >= 0) {
      // Search backward from peak for the 10% crossing on the leading edge
      for (let i = peakIndex; i >= 0; i--) {
        if (Math.abs(gatePoints[i].amplitude) <= tenPercent) {
          t10 = gatePoints[i].time
          break
        }
      }
      // Search backward from peak for the 90% crossing on the leading edge
      for (let i = peakIndex; i >= 0; i--) {
        if (Math.abs(gatePoints[i].amplitude) <= ninetyPercent) {
          t90 = gatePoints[i].time
          break
        }
      }
      if (t10 !== undefined && t90 !== undefined && t90 > t10) {
        // Rise time in nanoseconds (convert from us)
        risetime = (t90 - t10) * 1000
      }
    }
  }

  // -----------------------------------------------------------------------
  // Build result
  // -----------------------------------------------------------------------
  return {
    peakAmplitude: peakAmplitudeFSH,
    peakTime,
    soundPath,
    thickness,
    triggered,
    depth,
    surfaceDistance,
    legNumber,
    risetime,
    crossingTime,
    gateStatus,
  }
}

// ---------------------------------------------------------------------------
// Helper: estimate density from velocity when not explicitly provided.
// Uses nearest-neighbor lookup in MATERIAL_DATABASE by longitudinal velocity.
// Defaults to 7850 kg/m^3 (carbon steel) if no match found.
// This is a fallback — callers should provide explicit density when available.
// ---------------------------------------------------------------------------

function getMaterialDensity(longitudinalVelocity: number): number {
  // Find closest match in material database
  let bestMatch = 7850 // default steel
  let bestDiff = Infinity

  for (const mat of Object.values(MATERIAL_DATABASE)) {
    const diff = Math.abs(mat.longitudinalVelocity - longitudinalVelocity)
    if (diff < bestDiff) {
      bestDiff = diff
      bestMatch = mat.density
    }
  }

  return bestMatch
}

// ===========================================================================
// SECTION 17: Preset Configurations
// ===========================================================================
//
// Pre-configured transducer + material + signal combinations for common
// inspection scenarios. These provide sensible defaults for quick setup
// and are separate from the TRANSDUCER_PRESETS in the thickness page
// (which model specific probe models with isDual flags).
//
// Each preset is a complete set of inputs for generateAScan().
// ---------------------------------------------------------------------------

export const PRESETS = {
  "thin-plate": {
    name: "Thin Plate (1-10mm)",
    transducer: {
      frequency: 10,
      elementSize: 6,
      waveMode: "longitudinal" as const,
      damping: 0.7,
      bandwidth: "wide" as const,
    },
    material: { velocity: 5900, thickness: 5, attenuation: 0.05 },
    signal: { gain: 40, range: 20, delay: 0, noiseFloor: 0.02, prf: 1000 },
  },
  "thick-section": {
    name: "Thick Section (50-200mm)",
    transducer: {
      frequency: 2,
      elementSize: 20,
      waveMode: "longitudinal" as const,
      damping: 0.4,
      bandwidth: "narrow" as const,
    },
    material: { velocity: 5900, thickness: 100, attenuation: 0.02 },
    signal: { gain: 60, range: 300, delay: 0, noiseFloor: 0.03, prf: 500 },
  },
  "high-freq": {
    name: "High Frequency Probe",
    transducer: {
      frequency: 15,
      elementSize: 3,
      waveMode: "longitudinal" as const,
      damping: 0.8,
      bandwidth: "wide" as const,
    },
    material: { velocity: 5900, thickness: 3, attenuation: 0.1 },
    signal: { gain: 50, range: 15, delay: 0, noiseFloor: 0.02, prf: 2000 },
  },
  "low-freq": {
    name: "Low Frequency Probe",
    transducer: {
      frequency: 1,
      elementSize: 25,
      waveMode: "longitudinal" as const,
      damping: 0.3,
      bandwidth: "narrow" as const,
    },
    material: { velocity: 5900, thickness: 150, attenuation: 0.01 },
    signal: { gain: 55, range: 400, delay: 0, noiseFloor: 0.04, prf: 300 },
  },
  "shear-wave": {
    name: "Shear Wave",
    transducer: {
      frequency: 4,
      elementSize: 10,
      waveMode: "shear" as const,
      damping: 0.5,
      bandwidth: "medium" as const,
    },
    material: { velocity: 5900, thickness: 25, attenuation: 0.04 },
    signal: { gain: 55, range: 100, delay: 0, noiseFloor: 0.03, prf: 800 },
  },
}
