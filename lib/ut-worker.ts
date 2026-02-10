// ---------------------------------------------------------------------------
// Ultrasonic Testing Web Worker
// ---------------------------------------------------------------------------
// Offloads heavy physics calculations from the main thread.
//
// Since Next.js does not natively support `new Worker(new URL(...))` in all
// configurations, this module uses the inline Blob URL pattern: the entire
// worker script is embedded as a string and instantiated via
// `new Blob([code], { type: "application/javascript" })`.
//
// Supported operations:
//   - generateAScan        Single A-scan waveform generation
//   - batchBScan           Batch multiple scan positions for B-scan imaging
//   - measureGate          Gate amplitude / TOF measurement
//   - computeFFT           Fast Fourier Transform (radix-2 Cooley-Tukey)
//   - averageSignals       Multi-waveform averaging for noise reduction
//   - envelopeDetect       Hilbert transform envelope detection
//   - crossCorrelate       Cross-correlation for sub-sample TOF accuracy
// ---------------------------------------------------------------------------

// ── Message types ──────────────────────────────────────────────────────────────

export interface WorkerRequest {
  id: string
  type:
    | "generateAScan"
    | "batchBScan"
    | "measureGate"
    | "computeFFT"
    | "averageSignals"
    | "envelopeDetect"
    | "crossCorrelate"
  payload: unknown
}

export interface WorkerResponse {
  id: string
  type: string
  result?: unknown
  error?: string
  duration?: number // ms elapsed for the computation
}

// ── Payload types for each operation ───────────────────────────────────────────

export interface GenerateAScanPayload {
  transducer: {
    frequency: number
    elementSize: number
    waveMode: "longitudinal" | "shear"
    damping: number
    bandwidth: "narrow" | "medium" | "wide"
  }
  material: {
    velocity: number
    thickness: number
    attenuation: number
    density?: number
    velocityShear?: number
    attenuationExponent?: number
    attenuationFreqRef?: number
    grainSizeMm?: number
    surfaceRoughness?: number
    temperature?: number
    temperatureCoefficient?: number
  }
  signal: {
    gain: number
    range: number
    delay: number
    noiseFloor: number
    rectification: "rf" | "half-wave" | "full-wave"
    prf: number
    pulserEnergy: "low" | "medium" | "high"
    couplingQuality?: number
    couplantMaterial?: string
    dacEnabled?: boolean
    dacPoints?: { distance: number; gain: number }[]
    reject?: number
  }
  flaws: { depth: number; reflectivity: number; size?: number }[]
}

export interface BatchBScanPayload {
  baseConfig: GenerateAScanPayload
  positions: { index: number; flawOverrides?: { depth: number; reflectivity: number; size?: number }[] }[]
}

export interface MeasureGatePayload {
  waveform: { time: number; amplitude: number }[]
  gate: {
    enabled: boolean
    start: number
    width: number
    threshold: number
    mode: "peak" | "first-crossing" | "max-peak"
  }
  velocity: number
}

export interface ComputeFFTPayload {
  /** Real-valued signal samples (time-domain) */
  signal: number[]
  /** Sample rate in MHz (samples per microsecond) */
  sampleRate: number
  /** If true, return magnitude in dB rather than linear */
  logScale?: boolean
  /** Optional window function: "hanning" | "hamming" | "blackman" | "rectangular" */
  window?: "hanning" | "hamming" | "blackman" | "rectangular"
}

export interface AverageSignalsPayload {
  /** Array of waveforms, each waveform is an array of {time, amplitude} */
  waveforms: { time: number; amplitude: number }[][]
  /** "linear" = arithmetic mean, "exponential" = weighted toward latest */
  mode: "linear" | "exponential"
  /** Decay factor for exponential mode (0-1, higher = more weight on recent) */
  decayFactor?: number
}

export interface EnvelopeDetectPayload {
  /** Real-valued signal samples */
  signal: number[]
  /** Sample rate in MHz */
  sampleRate: number
}

export interface CrossCorrelatePayload {
  /** Reference signal */
  reference: number[]
  /** Signal to compare against reference */
  target: number[]
  /** Sample rate in MHz -- used to convert lag index to time */
  sampleRate: number
}

// ── FFT result types ───────────────────────────────────────────────────────────

export interface FFTResult {
  /** Frequency bins in MHz */
  frequencies: number[]
  /** Magnitude at each frequency bin */
  magnitudes: number[]
  /** Phase at each frequency bin (radians) */
  phases: number[]
  /** Center (peak) frequency in MHz */
  centerFrequency: number
  /** -6 dB bandwidth in MHz */
  bandwidth6dB: number
  /** Lower -6 dB frequency */
  lowerFreq6dB: number
  /** Upper -6 dB frequency */
  upperFreq6dB: number
}

export interface CrossCorrelationResult {
  /** Lag at maximum correlation (in samples) */
  lagSamples: number
  /** Sub-sample refined lag using parabolic interpolation */
  lagSubSample: number
  /** Time offset in microseconds */
  timeOffsetUs: number
  /** Peak correlation coefficient (0 to 1) */
  peakCorrelation: number
  /** Full correlation array (optional, for visualization) */
  correlation: number[]
}

// ---------------------------------------------------------------------------
// Inline worker source code
// ---------------------------------------------------------------------------
// The worker code is self-contained. All physics functions needed are
// duplicated inside the worker string so it has zero external dependencies.
// ---------------------------------------------------------------------------

const WORKER_SOURCE = `
"use strict";

// ── Utility functions (duplicated from ut-signal.ts for worker isolation) ────

function dbToLinear(db) {
  return Math.pow(10, db / 20);
}

function linearToDb(linear) {
  if (linear <= 0) return -100;
  return 20 * Math.log10(linear);
}

function calculateNearField(elementDiameter, frequencyMHz, velocity) {
  var D = elementDiameter / 1000;
  var f = frequencyMHz * 1e6;
  var N = (D * D * f) / (4 * velocity);
  return N * 1000;
}

function calculateBeamSpread(elementDiameter, frequencyMHz, velocity) {
  var lambda = (velocity / (frequencyMHz * 1e6)) * 1000;
  var sinTheta = 1.22 * lambda / elementDiameter;
  if (sinTheta >= 1) return 90;
  return Math.asin(sinTheta) * (180 / Math.PI);
}

function calculateBeamSpreadLoss(distance, elementDiameter, frequencyMHz, velocity) {
  var N = calculateNearField(elementDiameter, frequencyMHz, velocity);
  if (distance <= N || N <= 0) return 0;
  return -20 * Math.log10(N / distance);
}

function beamDiameterAtDistance(elementDiameter, frequencyMHz, velocity, distance) {
  var N = calculateNearField(elementDiameter, frequencyMHz, velocity);
  if (distance <= N) return elementDiameter;
  var halfAngleRad = calculateBeamSpread(elementDiameter, frequencyMHz, velocity) * (Math.PI / 180);
  return elementDiameter + 2 * (distance - N) * Math.tan(halfAngleRad);
}

function calculateFrequencyDependentAttenuation(distance, attenuationCoeff, frequencyMHz, referenceFreqMHz, exponent) {
  var freqRatio = referenceFreqMHz > 0 ? frequencyMHz / referenceFreqMHz : 1;
  var effectiveAlpha = attenuationCoeff * Math.pow(freqRatio, exponent);
  return effectiveAlpha * distance * 2;
}

function calculateAcousticImpedance(density, velocity) {
  return (density * velocity) / 1e6;
}

function calculateInterfaceCoefficients(Z1, Z2) {
  if (Z1 + Z2 === 0) return { reflectionPressure: 0, reflectionEnergy: 0, transmissionPressure: 0, transmissionEnergy: 1 };
  var R = (Z2 - Z1) / (Z2 + Z1);
  var T = (2 * Z2) / (Z2 + Z1);
  return { reflectionPressure: R, reflectionEnergy: R * R, transmissionPressure: T, transmissionEnergy: 1 - R * R };
}

function calculateCouplingLoss(couplingQuality, couplantZ, materialZ) {
  var ir = calculateInterfaceCoefficients(couplantZ, materialZ);
  var effectiveTransmission = ir.transmissionEnergy * couplingQuality;
  if (effectiveTransmission <= 0) return 60;
  return -10 * Math.log10(effectiveTransmission);
}

function calculateRoughnessLoss(roughnessRa, frequencyMHz, velocity) {
  if (roughnessRa <= 0) return 0;
  var lambda = velocity / (frequencyMHz * 1e6);
  var Ra_m = roughnessRa * 1e-6;
  var k = 2 * Math.PI / lambda;
  var arg = k * Ra_m;
  return 8.686 * arg * arg;
}

function calculateNearFieldCorrection(distance, elementDiameter, frequencyMHz, velocity) {
  var N = calculateNearField(elementDiameter, frequencyMHz, velocity);
  var isInNearField = distance < N;
  if (!isInNearField) {
    var correction = N / distance;
    return { nearFieldLength: N, isInNearField: false, amplitudeCorrection: Math.min(1, correction) };
  }
  var ratio = distance / N;
  var phase = Math.PI * ratio * ratio;
  var envelope = Math.sqrt(ratio);
  var ripple = 1 + 0.3 * Math.sin(phase * 3);
  var corr = Math.min(1.2, envelope * ripple);
  return { nearFieldLength: N, isInNearField: true, amplitudeCorrection: corr };
}

function calculateDiffractionCorrection(reflectorSize, beamSize) {
  if (beamSize <= 0) return 1;
  if (reflectorSize >= beamSize) return 1;
  var ratio = (reflectorSize * reflectorSize) / (beamSize * beamSize);
  return Math.min(1, ratio);
}

function getEffectiveVelocity(transducer, material) {
  var baseVelocity;
  if (transducer.waveMode === "shear") {
    baseVelocity = material.velocityShear || material.velocity * 0.55;
  } else {
    baseVelocity = material.velocity;
  }
  if (material.temperature !== undefined && material.temperatureCoefficient !== undefined) {
    baseVelocity = baseVelocity + material.temperatureCoefficient * (material.temperature - 20);
  }
  return baseVelocity;
}

function getMaterialDensity(longitudinalVelocity) {
  // Simplified lookup -- common materials
  var table = [
    [5900, 7850], [6320, 2700], [4700, 8930], [6100, 4510],
    [4600, 7200], [5800, 8000], [2400, 960], [5640, 2500],
    [1480, 1000], [1920, 1260], [2730, 1180], [5820, 8440]
  ];
  var bestDensity = 7850;
  var bestDiff = Infinity;
  for (var i = 0; i < table.length; i++) {
    var diff = Math.abs(table[i][0] - longitudinalVelocity);
    if (diff < bestDiff) { bestDiff = diff; bestDensity = table[i][1]; }
  }
  return bestDensity;
}

// Couplant impedance lookup
var COUPLANT_IMPEDANCES = {
  glycerin: 2.42,
  water: 1.48,
  perspex: 3.22
};

function calculateTransferLoss(distance, transducer, material, signal, reflectorSizeMm) {
  var velocity = getEffectiveVelocity(transducer, material);
  var freq = transducer.frequency;

  var beamSpreadDb = calculateBeamSpreadLoss(distance, transducer.elementSize, freq, velocity);
  var attenuationDb = calculateFrequencyDependentAttenuation(
    distance, material.attenuation, freq,
    material.attenuationFreqRef || freq,
    material.attenuationExponent || 1
  );

  var couplantKey = signal.couplantMaterial || "glycerin";
  var couplantZ = COUPLANT_IMPEDANCES[couplantKey] || 2.42;
  var matDensity = material.density || getMaterialDensity(material.velocity);
  var matZ = calculateAcousticImpedance(matDensity, velocity);
  var quality = signal.couplingQuality || 0.85;
  var singleCouplingLoss = calculateCouplingLoss(quality, couplantZ, matZ);
  var couplingLossDb = singleCouplingLoss * 2;

  var roughness = material.surfaceRoughness || 0;
  var roughnessLossDb = roughness > 0 ? calculateRoughnessLoss(roughness, freq, velocity) * 2 : 0;

  var diffraction = 1.0;
  if (reflectorSizeMm !== undefined && reflectorSizeMm > 0) {
    var beamDiam = beamDiameterAtDistance(transducer.elementSize, freq, velocity, distance);
    diffraction = calculateDiffractionCorrection(reflectorSizeMm, beamDiam);
  }

  var nfResult = calculateNearFieldCorrection(distance, transducer.elementSize, freq, velocity);
  var nearFieldCorrection = nfResult.amplitudeCorrection;

  var totalDb = beamSpreadDb + attenuationDb + couplingLossDb + roughnessLossDb;
  var diffractionDb = diffraction < 1 ? -20 * Math.log10(diffraction) : 0;
  var nfDb = nearFieldCorrection !== 1 ? -20 * Math.log10(nearFieldCorrection) : 0;
  var grandTotalDb = totalDb + diffractionDb - nfDb;
  var totalLinear = dbToLinear(-grandTotalDb) * diffraction * nearFieldCorrection;

  return {
    totalDb: grandTotalDb,
    totalLinear: Math.max(0, Math.min(2, totalLinear))
  };
}

function seededRandom(seed) {
  var s = seed | 0;
  return function() {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

function calculateGrainNoise(distance, frequencyMHz, velocity, grainSizeMm, baseNoiseFloor, randomValue) {
  if (grainSizeMm <= 0 || baseNoiseFloor <= 0) {
    return (randomValue - 0.5) * 2 * baseNoiseFloor * 0.1;
  }
  var lambda = (velocity / (frequencyMHz * 1e6)) * 1000;
  var grainToWavelength = grainSizeMm / lambda;
  var scatteringFactor;
  if (grainToWavelength < 0.1) {
    scatteringFactor = Math.pow(grainToWavelength, 3) * 50;
  } else if (grainToWavelength < 1) {
    scatteringFactor = grainToWavelength * 0.5;
  } else {
    scatteringFactor = 0.5;
  }
  var distanceFactor = Math.sqrt(Math.max(1, distance)) / 10;
  return (randomValue - 0.5) * 2 * baseNoiseFloor * scatteringFactor * distanceFactor;
}

function generatePulse(transducer, peakAmplitude, centerTime) {
  var f0 = transducer.frequency * 1e6;
  var period = (1 / f0) * 1e6;
  var bwMap = { narrow: 0.30, medium: 0.60, wide: 1.00 };
  var fractionalBW = bwMap[transducer.bandwidth] || 0.60;
  var sigma = 1 / (Math.PI * transducer.frequency * fractionalBW);
  var dampingTau = period * (1 + (1 - transducer.damping) * 4);
  var windowHalfWidth = Math.max(sigma * 4, period * 6);

  return function(t) {
    var dt = t - centerTime;
    if (Math.abs(dt) > windowHalfWidth) return 0;
    var gaussianEnvelope = Math.exp(-0.5 * (dt / sigma) * (dt / sigma));
    var dampingEnvelope = dt > 0 ? Math.exp(-dt / dampingTau) : 1.0;
    var carrier = Math.sin(2 * Math.PI * dt / period);
    return peakAmplitude * gaussianEnvelope * dampingEnvelope * carrier;
  };
}

function calculateDeadZone(transducer, velocity) {
  var period = 1 / transducer.frequency;
  var bwCycles = transducer.bandwidth === "wide" ? 1.5 : transducer.bandwidth === "narrow" ? 4.0 : 2.5;
  var dampingCycles = (1 - transducer.damping) * 3;
  var totalCycles = bwCycles + dampingCycles;
  var deadZoneUs = totalCycles * period;
  var deadZoneMm = (velocity * deadZoneUs) / 2000;
  return { deadZoneMm: deadZoneMm, deadZoneUs: deadZoneUs };
}

function generateDeadZoneRinging(t, transducer, deadZoneDuration, maxAmplitude) {
  if (t > deadZoneDuration + 0.2) return 0;
  if (t < 0) return 0;
  var f0 = transducer.frequency;
  var period = 1 / f0;
  var decayRate = 3.0 / deadZoneDuration;
  var envelope = Math.exp(-decayRate * t) * 0.15;
  var carrier = Math.sin(2 * Math.PI * t / period * (1 + 0.05 * t));
  return maxAmplitude * envelope * carrier;
}

function calculateTOF(thickness, velocity) {
  return (2 * thickness * 1000) / velocity;
}

function calculateThickness(tof, velocity) {
  return (velocity * tof) / (2 * 1000);
}

function interpolateDACGain(dacCurve, distance) {
  if (dacCurve.length === 0) return 0;
  if (dacCurve.length === 1) return dacCurve[0].gainDb;
  if (distance <= dacCurve[0].distance) return dacCurve[0].gainDb;
  if (distance >= dacCurve[dacCurve.length - 1].distance) return dacCurve[dacCurve.length - 1].gainDb;
  for (var i = 0; i < dacCurve.length - 1; i++) {
    if (distance >= dacCurve[i].distance && distance <= dacCurve[i + 1].distance) {
      var frac = (distance - dacCurve[i].distance) / (dacCurve[i + 1].distance - dacCurve[i].distance);
      return dacCurve[i].gainDb + frac * (dacCurve[i + 1].gainDb - dacCurve[i].gainDb);
    }
  }
  return 0;
}

// ── Full A-scan generation (mirrors ut-signal.ts generateAScan) ──────────────

function workerGenerateAScan(config) {
  var transducer = config.transducer;
  var material = config.material;
  var signal = config.signal;
  var flaws = config.flaws || [];

  var points = [];
  var sampleRate = 100;
  var velocity = getEffectiveVelocity(transducer, material);
  var maxTime = (signal.range * 2000) / velocity + signal.delay;

  var pulserEnergyMap = { low: 0.6, medium: 1.0, high: 1.4 };
  var pulserScale = pulserEnergyMap[signal.pulserEnergy] || 1.0;

  var matDensity = material.density || getMaterialDensity(material.velocity);
  var matZ = calculateAcousticImpedance(matDensity, velocity);
  var couplantKey = signal.couplantMaterial || "glycerin";
  var couplantZ = COUPLANT_IMPEDANCES[couplantKey] || 2.42;
  var airZ = 0.000413;
  var couplingQuality = signal.couplingQuality || 0.85;
  var deadZone = calculateDeadZone(transducer, velocity);
  var grainSize = material.grainSizeMm || 0;
  var noiseRng = seededRandom(Math.floor(Math.random() * 1e8));

  // Generate echoes
  var echoes = [];

  // Initial pulse
  echoes.push({ time: 0.1, amplitude: 1.0 * pulserScale, type: "initial-pulse", soundPath: 0 });

  // Backwall echo
  var bwDistance = material.thickness;
  var backwallTOF = calculateTOF(bwDistance, velocity);
  var backwallReflection = calculateInterfaceCoefficients(matZ, airZ);
  var backwallReflectivity = Math.abs(backwallReflection.reflectionPressure);
  var bwTransfer = calculateTransferLoss(bwDistance, transducer, material, signal);
  var backwallAmplitude = backwallReflectivity * bwTransfer.totalLinear * pulserScale;
  echoes.push({ time: backwallTOF, amplitude: backwallAmplitude, type: "backwall", soundPath: bwDistance });

  // Backwall multiples
  for (var i = 2; i <= 4; i++) {
    var multipleDistance = bwDistance * i;
    var multipleTime = backwallTOF * i;
    if (multipleTime > maxTime) break;
    var entryReflection = calculateInterfaceCoefficients(matZ, couplantZ);
    var surfaceReflectivity = Math.abs(entryReflection.reflectionPressure);
    var multiTransfer = calculateTransferLoss(multipleDistance, transducer, material, signal);
    var extraReflectionLoss = Math.pow(backwallReflectivity * surfaceReflectivity, i - 1);
    var multipleAmplitude = backwallReflectivity * multiTransfer.totalLinear * extraReflectionLoss * pulserScale;
    echoes.push({ time: multipleTime, amplitude: multipleAmplitude, type: "multiple", soundPath: multipleDistance });
  }

  // Flaw echoes
  for (var fi = 0; fi < flaws.length; fi++) {
    var flaw = flaws[fi];
    var flawDistance = flaw.depth;
    var flawTOF = calculateTOF(flawDistance, velocity);
    var flawTransfer = calculateTransferLoss(flawDistance, transducer, material, signal, flaw.size);
    var flawAmplitude = flaw.reflectivity * flawTransfer.totalLinear * pulserScale;
    echoes.push({ time: flawTOF, amplitude: flawAmplitude, type: "flaw", soundPath: flawDistance });
  }

  var gainFactor = dbToLinear(signal.gain);
  var totalSamples = Math.ceil(maxTime * sampleRate);

  for (var si = 0; si < totalSamples; si++) {
    var t = si / sampleRate + signal.delay;
    var amplitude = 0;

    for (var ei = 0; ei < echoes.length; ei++) {
      var pulseFn = generatePulse(transducer, echoes[ei].amplitude * gainFactor, echoes[ei].time);
      amplitude += pulseFn(t);
    }

    if (t < deadZone.deadZoneUs + 0.2) {
      amplitude += generateDeadZoneRinging(t, transducer, deadZone.deadZoneUs, gainFactor * pulserScale);
    }

    var distanceAtT = (velocity * Math.max(0, t - signal.delay)) / 2000;
    var grainNoiseAmp = calculateGrainNoise(distanceAtT, transducer.frequency, velocity, grainSize, signal.noiseFloor, noiseRng());
    amplitude += grainNoiseAmp * gainFactor;

    var electronicNoise = (noiseRng() - 0.5) * 2 * signal.noiseFloor * gainFactor * 0.05;
    amplitude += electronicNoise;

    if (signal.dacEnabled && signal.dacPoints && signal.dacPoints.length > 0) {
      var dacCurve = signal.dacPoints.map(function(p) {
        return { distance: p.distance, gainDb: p.gain, amplitude: dbToLinear(-p.gain) };
      });
      var dacGain = interpolateDACGain(dacCurve, distanceAtT);
      amplitude *= dbToLinear(dacGain);
    }

    if (signal.reject !== undefined && signal.reject > 0) {
      var rejectLevel = signal.reject / 100;
      if (Math.abs(amplitude) < rejectLevel) amplitude = 0;
    }

    amplitude = Math.max(-1, Math.min(1, amplitude));
    points.push({ time: t, amplitude: amplitude });
  }

  return points;
}

// ── Gate measurement ─────────────────────────────────────────────────────────

function workerMeasureGate(payload) {
  var waveform = payload.waveform;
  var gate = payload.gate;
  var velocity = payload.velocity;

  if (!gate.enabled) {
    return { peakAmplitude: 0, peakTime: 0, soundPath: 0, thickness: 0, triggered: false };
  }

  var gateStart = gate.start;
  var gateEnd = gate.start + gate.width;
  var gatePoints = [];
  for (var i = 0; i < waveform.length; i++) {
    if (waveform[i].time >= gateStart && waveform[i].time <= gateEnd) {
      gatePoints.push(waveform[i]);
    }
  }

  if (gatePoints.length === 0) {
    return { peakAmplitude: 0, peakTime: 0, soundPath: 0, thickness: 0, triggered: false };
  }

  var peakAmplitude = 0;
  var peakTime = gateStart;

  if (gate.mode === "peak" || gate.mode === "max-peak") {
    for (var j = 0; j < gatePoints.length; j++) {
      var absAmp = Math.abs(gatePoints[j].amplitude);
      if (absAmp > peakAmplitude) {
        peakAmplitude = absAmp;
        peakTime = gatePoints[j].time;
      }
    }
  } else if (gate.mode === "first-crossing") {
    var thresholdLevel = gate.threshold / 100;
    for (var k = 0; k < gatePoints.length; k++) {
      if (Math.abs(gatePoints[k].amplitude) >= thresholdLevel) {
        peakAmplitude = Math.abs(gatePoints[k].amplitude);
        peakTime = gatePoints[k].time;
        break;
      }
    }
  }

  var peakAmplitudeFSH = peakAmplitude * 100;
  var triggered = peakAmplitudeFSH >= gate.threshold;
  var soundPath = (velocity * peakTime) / 2000;
  var thickness = calculateThickness(peakTime, velocity);

  return { peakAmplitude: peakAmplitudeFSH, peakTime: peakTime, soundPath: soundPath, thickness: thickness, triggered: triggered };
}

// ── FFT (radix-2 Cooley-Tukey) ───────────────────────────────────────────────

function nextPow2(n) {
  var p = 1;
  while (p < n) p <<= 1;
  return p;
}

function applyWindow(signal, windowType) {
  var N = signal.length;
  var result = new Float64Array(N);
  for (var i = 0; i < N; i++) {
    var w = 1.0;
    switch (windowType) {
      case "hanning":
        w = 0.5 * (1 - Math.cos(2 * Math.PI * i / (N - 1)));
        break;
      case "hamming":
        w = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (N - 1));
        break;
      case "blackman":
        w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)) + 0.08 * Math.cos(4 * Math.PI * i / (N - 1));
        break;
      // rectangular: w = 1.0
    }
    result[i] = signal[i] * w;
  }
  return result;
}

/**
 * In-place radix-2 Cooley-Tukey FFT.
 * real and imag are Float64Arrays of length N (must be a power of 2).
 * After execution, real[k] + j*imag[k] = X[k].
 */
function fft(real, imag) {
  var N = real.length;
  // Bit reversal
  var j = 0;
  for (var i = 0; i < N; i++) {
    if (i < j) {
      var tr = real[i]; real[i] = real[j]; real[j] = tr;
      var ti = imag[i]; imag[i] = imag[j]; imag[j] = ti;
    }
    var m = N >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }
  // Butterfly stages
  for (var len = 2; len <= N; len <<= 1) {
    var halfLen = len >> 1;
    var wReal = Math.cos(2 * Math.PI / len);
    var wImag = -Math.sin(2 * Math.PI / len);
    for (var start = 0; start < N; start += len) {
      var curReal = 1.0;
      var curImag = 0.0;
      for (var k = 0; k < halfLen; k++) {
        var evenIdx = start + k;
        var oddIdx = start + k + halfLen;
        var tpReal = curReal * real[oddIdx] - curImag * imag[oddIdx];
        var tpImag = curReal * imag[oddIdx] + curImag * real[oddIdx];
        real[oddIdx] = real[evenIdx] - tpReal;
        imag[oddIdx] = imag[evenIdx] - tpImag;
        real[evenIdx] = real[evenIdx] + tpReal;
        imag[evenIdx] = imag[evenIdx] + tpImag;
        var nextReal = curReal * wReal - curImag * wImag;
        var nextImag = curReal * wImag + curImag * wReal;
        curReal = nextReal;
        curImag = nextImag;
      }
    }
  }
}

/**
 * Inverse FFT: in-place, same arrays.
 */
function ifft(real, imag) {
  var N = real.length;
  // Conjugate input
  for (var i = 0; i < N; i++) imag[i] = -imag[i];
  fft(real, imag);
  // Conjugate and scale output
  for (var j = 0; j < N; j++) {
    real[j] /= N;
    imag[j] = -imag[j] / N;
  }
}

function workerComputeFFT(payload) {
  var sig = payload.signal;
  var sr = payload.sampleRate; // samples per us -> MHz effective
  var logScale = payload.logScale || false;
  var windowType = payload.window || "hanning";

  var N = nextPow2(sig.length);
  var windowed = applyWindow(sig, windowType);

  var real = new Float64Array(N);
  var imag = new Float64Array(N);
  for (var i = 0; i < windowed.length; i++) real[i] = windowed[i];
  // Zero-pad the rest (already zero from Float64Array init)

  fft(real, imag);

  // Only positive frequencies (up to N/2)
  var halfN = N / 2;
  var freqResolution = sr / N; // MHz per bin
  var frequencies = new Array(halfN);
  var magnitudes = new Array(halfN);
  var phases = new Array(halfN);

  var maxMag = 0;
  var maxMagIdx = 0;

  for (var k = 0; k < halfN; k++) {
    frequencies[k] = k * freqResolution;
    var mag = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]) / halfN;
    magnitudes[k] = logScale ? (mag > 1e-12 ? 20 * Math.log10(mag) : -240) : mag;
    phases[k] = Math.atan2(imag[k], real[k]);

    // Track peak (use linear for peak finding)
    var linearMag = logScale ? mag : magnitudes[k];
    if (linearMag > maxMag) {
      maxMag = linearMag;
      maxMagIdx = k;
    }
  }

  var centerFrequency = frequencies[maxMagIdx] || 0;

  // -6 dB bandwidth calculation
  var threshold6dB = logScale ? (maxMag > 1e-12 ? 20 * Math.log10(maxMag) - 6 : -246) : maxMag * 0.5;
  var lowerFreq = centerFrequency;
  var upperFreq = centerFrequency;

  // Search downward from peak
  for (var lo = maxMagIdx; lo >= 0; lo--) {
    var loMag = logScale ? (Math.sqrt(real[lo] * real[lo] + imag[lo] * imag[lo]) / halfN) : magnitudes[lo];
    var loCompare = logScale ? (loMag > 1e-12 ? 20 * Math.log10(loMag) : -240) : loMag;
    if (loCompare < threshold6dB) {
      lowerFreq = frequencies[lo];
      break;
    }
    lowerFreq = frequencies[lo];
  }

  // Search upward from peak
  for (var hi = maxMagIdx; hi < halfN; hi++) {
    var hiMag = logScale ? (Math.sqrt(real[hi] * real[hi] + imag[hi] * imag[hi]) / halfN) : magnitudes[hi];
    var hiCompare = logScale ? (hiMag > 1e-12 ? 20 * Math.log10(hiMag) : -240) : hiMag;
    if (hiCompare < threshold6dB) {
      upperFreq = frequencies[hi];
      break;
    }
    upperFreq = frequencies[hi];
  }

  return {
    frequencies: frequencies,
    magnitudes: magnitudes,
    phases: phases,
    centerFrequency: centerFrequency,
    bandwidth6dB: upperFreq - lowerFreq,
    lowerFreq6dB: lowerFreq,
    upperFreq6dB: upperFreq
  };
}

// ── Signal averaging ─────────────────────────────────────────────────────────

function workerAverageSignals(payload) {
  var waveforms = payload.waveforms;
  var mode = payload.mode;
  var decayFactor = payload.decayFactor || 0.7;

  if (waveforms.length === 0) return [];
  if (waveforms.length === 1) return waveforms[0];

  var refLen = waveforms[0].length;
  var result = new Array(refLen);

  if (mode === "linear") {
    // Simple arithmetic average
    for (var i = 0; i < refLen; i++) {
      var sumAmp = 0;
      var count = 0;
      for (var w = 0; w < waveforms.length; w++) {
        if (i < waveforms[w].length) {
          sumAmp += waveforms[w][i].amplitude;
          count++;
        }
      }
      result[i] = {
        time: waveforms[0][i].time,
        amplitude: count > 0 ? sumAmp / count : 0
      };
    }
  } else {
    // Exponential weighted average -- more weight on recent waveforms
    for (var ei = 0; ei < refLen; ei++) {
      var weightedSum = 0;
      var weightTotal = 0;
      for (var ew = 0; ew < waveforms.length; ew++) {
        if (ei < waveforms[ew].length) {
          var weight = Math.pow(decayFactor, waveforms.length - 1 - ew);
          weightedSum += waveforms[ew][ei].amplitude * weight;
          weightTotal += weight;
        }
      }
      result[ei] = {
        time: waveforms[0][ei].time,
        amplitude: weightTotal > 0 ? weightedSum / weightTotal : 0
      };
    }
  }

  return result;
}

// ── Envelope detection (Hilbert transform) ───────────────────────────────────
// The analytic signal is computed via FFT:
//   1. Compute FFT of real signal
//   2. Zero out negative frequencies, double positive frequencies
//   3. Inverse FFT
//   4. Envelope = magnitude of the analytic signal

function workerEnvelopeDetect(payload) {
  var sig = payload.signal;
  var sr = payload.sampleRate;

  var N = nextPow2(sig.length);
  var real = new Float64Array(N);
  var imag = new Float64Array(N);
  for (var i = 0; i < sig.length; i++) real[i] = sig[i];

  fft(real, imag);

  // Apply Hilbert spectral manipulation:
  // DC and Nyquist stay the same (index 0 and N/2)
  // Positive frequencies (1 to N/2-1): multiply by 2
  // Negative frequencies (N/2+1 to N-1): set to zero
  for (var k = 1; k < N / 2; k++) {
    real[k] *= 2;
    imag[k] *= 2;
  }
  for (var m = N / 2 + 1; m < N; m++) {
    real[m] = 0;
    imag[m] = 0;
  }

  ifft(real, imag);

  // Envelope = magnitude of analytic signal
  var envelope = new Array(sig.length);
  for (var j = 0; j < sig.length; j++) {
    envelope[j] = Math.sqrt(real[j] * real[j] + imag[j] * imag[j]);
  }

  return {
    envelope: envelope,
    sampleRate: sr,
    length: sig.length
  };
}

// ── Cross-correlation with sub-sample accuracy ──────────────────────────────
// Uses FFT-based cross-correlation for efficiency:
//   xcorr(a, b) = IFFT( FFT(a) * conj(FFT(b)) )
// Then refines peak location with parabolic interpolation.

function workerCrossCorrelate(payload) {
  var reference = payload.reference;
  var target = payload.target;
  var sr = payload.sampleRate;

  var maxLen = Math.max(reference.length, target.length);
  var N = nextPow2(maxLen * 2); // Zero-pad to avoid circular aliasing

  // FFT of reference
  var refReal = new Float64Array(N);
  var refImag = new Float64Array(N);
  for (var i = 0; i < reference.length; i++) refReal[i] = reference[i];
  fft(refReal, refImag);

  // FFT of target
  var tgtReal = new Float64Array(N);
  var tgtImag = new Float64Array(N);
  for (var j = 0; j < target.length; j++) tgtReal[j] = target[j];
  fft(tgtReal, tgtImag);

  // Cross-spectral density: FFT(ref) * conj(FFT(target))
  var xReal = new Float64Array(N);
  var xImag = new Float64Array(N);
  for (var k = 0; k < N; k++) {
    xReal[k] = refReal[k] * tgtReal[k] + refImag[k] * tgtImag[k]; // Re(A * conj(B))
    xImag[k] = refImag[k] * tgtReal[k] - refReal[k] * tgtImag[k]; // Im(A * conj(B))
  }

  ifft(xReal, xImag);

  // The cross-correlation result is in xReal.
  // Find peak in the valid lag range.
  var maxCorr = -Infinity;
  var peakIdx = 0;
  var halfLen = Math.floor(maxLen);

  // Compute correlation array for output and peak finding.
  // Lags from -(maxLen-1) to +(maxLen-1) are stored circularly.
  var corrLen = 2 * halfLen - 1;
  var correlation = new Array(corrLen);

  for (var ci = 0; ci < corrLen; ci++) {
    var lag = ci - (halfLen - 1);
    var idx = lag >= 0 ? lag : N + lag;
    var val = xReal[idx];
    correlation[ci] = val;
    if (val > maxCorr) {
      maxCorr = val;
      peakIdx = ci;
    }
  }

  var lagSamples = peakIdx - (halfLen - 1);

  // Normalize correlation by energy
  var energyRef = 0;
  var energyTgt = 0;
  for (var ri = 0; ri < reference.length; ri++) energyRef += reference[ri] * reference[ri];
  for (var ti = 0; ti < target.length; ti++) energyTgt += target[ti] * target[ti];
  var normFactor = Math.sqrt(energyRef * energyTgt);
  var peakCorrelation = normFactor > 0 ? maxCorr / normFactor : 0;

  // Parabolic interpolation for sub-sample accuracy
  var lagSubSample = lagSamples;
  if (peakIdx > 0 && peakIdx < corrLen - 1) {
    var yPrev = correlation[peakIdx - 1];
    var yCurr = correlation[peakIdx];
    var yNext = correlation[peakIdx + 1];
    var denom = 2 * (2 * yCurr - yPrev - yNext);
    if (Math.abs(denom) > 1e-12) {
      var delta = (yPrev - yNext) / denom;
      lagSubSample = lagSamples + delta;
    }
  }

  var timeOffsetUs = lagSubSample / sr;

  return {
    lagSamples: lagSamples,
    lagSubSample: lagSubSample,
    timeOffsetUs: timeOffsetUs,
    peakCorrelation: Math.min(1, Math.max(-1, peakCorrelation)),
    correlation: correlation
  };
}

// ── Batch B-scan generation ──────────────────────────────────────────────────

function workerBatchBScan(payload) {
  var baseConfig = payload.baseConfig;
  var positions = payload.positions;

  var results = new Array(positions.length);
  for (var p = 0; p < positions.length; p++) {
    var pos = positions[p];
    var config = {
      transducer: baseConfig.transducer,
      material: baseConfig.material,
      signal: baseConfig.signal,
      flaws: pos.flawOverrides || baseConfig.flaws
    };
    results[p] = {
      index: pos.index,
      waveform: workerGenerateAScan(config)
    };
  }

  return results;
}

// ── Message handler ──────────────────────────────────────────────────────────

self.onmessage = function(e) {
  var request = e.data;
  var startTime = performance.now();
  var response = { id: request.id, type: request.type };

  try {
    switch (request.type) {
      case "generateAScan":
        response.result = workerGenerateAScan(request.payload);
        break;
      case "batchBScan":
        response.result = workerBatchBScan(request.payload);
        break;
      case "measureGate":
        response.result = workerMeasureGate(request.payload);
        break;
      case "computeFFT":
        response.result = workerComputeFFT(request.payload);
        break;
      case "averageSignals":
        response.result = workerAverageSignals(request.payload);
        break;
      case "envelopeDetect":
        response.result = workerEnvelopeDetect(request.payload);
        break;
      case "crossCorrelate":
        response.result = workerCrossCorrelate(request.payload);
        break;
      default:
        response.error = "Unknown message type: " + request.type;
    }
  } catch (err) {
    response.error = err instanceof Error ? err.message : String(err);
  }

  response.duration = performance.now() - startTime;
  self.postMessage(response);
};

// Signal readiness
self.postMessage({ id: "__ready__", type: "ready" });
`;

// ---------------------------------------------------------------------------
// Worker factory
// ---------------------------------------------------------------------------

let _workerBlobUrl: string | null = null

/**
 * Create or reuse the Blob URL for the worker source.
 * The URL is cached so multiple workers share the same blob.
 */
function getWorkerBlobUrl(): string {
  if (_workerBlobUrl) return _workerBlobUrl
  const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" })
  _workerBlobUrl = URL.createObjectURL(blob)
  return _workerBlobUrl
}

/**
 * Instantiate a new UT signal processing Web Worker.
 *
 * Returns `null` when Web Workers are not available (e.g., SSR).
 */
export function createSignalWorker(): Worker | null {
  if (typeof Worker === "undefined") return null

  try {
    const url = getWorkerBlobUrl()
    return new Worker(url)
  } catch {
    console.warn("[ut-worker] Failed to create Web Worker, falling back to main thread.")
    return null
  }
}

/**
 * Clean up the cached Blob URL.
 * Call this when the application unmounts to free memory.
 */
export function revokeWorkerBlobUrl(): void {
  if (_workerBlobUrl) {
    URL.revokeObjectURL(_workerBlobUrl)
    _workerBlobUrl = null
  }
}

/**
 * Generate a unique message ID for request-response matching.
 */
let _messageCounter = 0
export function generateMessageId(): string {
  return `msg_${++_messageCounter}_${Date.now().toString(36)}`
}
