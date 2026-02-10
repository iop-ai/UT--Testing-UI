# Ultrasonic Testing UI

> **Environment:** This project runs on **Windows** (win32). Do not use Unix/bash-only tools (e.g., `jq`, `cat`, `grep`). Use PowerShell or Windows-compatible commands. Node.js/pnpm are not available in the Claude Code shell — direct the user to run build commands themselves.

## Project Overview

Professional NDT (Non-Destructive Testing) training platform simulating real-world UT instruments (38DL PLUS, Epoch 650) with interactive A-scan visualization, thickness gauging, flaw detection, TOFD, and weld inspection. 100% client-side — no backend, no API calls, no database.

## Tech Stack

- **Framework**: Next.js 16.0.10 (App Router) + React 19 + TypeScript 5
- **Styling**: Tailwind CSS 4.1.9 (inline `@theme` in globals.css, no tailwind.config) + shadcn/ui (New York style) + Radix UI
- **Canvas**: Primary visuals use HTML5 Canvas 2D (A-scan, B-scan, C-scan, plan-view)
- **Charting**: Recharts 2.15.4 (installed but rarely used)
- **Forms**: React Hook Form + Zod
- **Fonts**: Inter (sans) + JetBrains Mono (mono) via `next/font/google`
- **Theme**: `next-themes` with `attribute="class"`, `defaultTheme="dark"`, `enableSystem={false}`
- **Package Manager**: pnpm
- **Deployment**: Vercel (analytics integrated)

## Commands

- `pnpm dev` — Start dev server
- `pnpm build` — Production build (note: `typescript.ignoreBuildErrors: true` in next.config.mjs)
- `pnpm start` — Start production server
- `pnpm lint` — Run ESLint (Next.js defaults, no .eslintrc)

## Architecture

### Page Routes

| Route | Component | Description |
|-------|-----------|-------------|
| `/` | `Home` | Landing page with 6 mode cards |
| `/instrument` | `InstrumentPage` → `UTGauge` | Full UT-5000 instrument with softkey menus |
| `/thickness` | `ThicknessPage` | 38DL Plus-style thickness gauging (A-scan dominant) |
| `/flaw-detection` | `FlawDetectionPage` | Angle beam flaw detection with dual gates |
| `/training` | `TrainingPage` → `TrainingPlatform` | Interactive NDT training with 6 specimens |
| `/tofd` | `TOFDPage` | Time-of-flight diffraction B-scan analysis |
| `/weld-inspection` | `WeldInspectionPage` | Weld geometry + angle beam scanning |
| `/profile` | `ProfilePage` | Inspector profile (localStorage persistence) |

### Key Files

#### Core Libraries (lib/)

| File | Lines | Purpose |
|------|-------|---------|
| `lib/ut-signal.ts` | 2,740 | Physics engine — waveform generation, echo simulation, gate measurement, TOF, DAC/TCG, 70+ material database, full transfer-function signal chain, near-field/beam-spread calculations |
| `lib/ut-calibration.ts` | 1,682 | Calibration library — zero offset, velocity, range, DAC, TCG, linearity, angle beam, drift validation, localStorage persistence, report generation |
| `lib/ut-autocal.ts` | 982 | Auto-cal library — Epoch 650-style one-touch calibration, IIW block references, auto-gain |
| `lib/ut-materials.ts` | 1,407 | Materials & transducers — 70+ materials, 4 couplants, 20+ transducer specs, beam calculations |
| `lib/ut-weld.ts` | 2,075 | Weld inspection — weld geometry (V/U/double-V/J grooves), flaw classification, skip distance, HAZ modeling, geometric echoes, acceptance criteria (ASME V Art.4, EN 17640, AWS D1.1) |
| `lib/ut-anglebeam.ts` | 1,545 | Angle beam physics — Snell's law, critical angles, skip tables, depth determination, leg identification, curved surface correction, AWS D1.1/API 5UE acceptance, beam path visualization |
| `lib/ut-probes.ts` | 1,021 | Olympus probe library — M-series, A-series, V-series, D7xx (contact/delay-line/dual), A5xx (angle beam), V3xx (immersion), calculated beam characteristics |
| `lib/ut-tofd.ts` | 1,288 | TOFD simulation — BS EN ISO 10863, dual-probe geometry, lateral wave, crack tip diffraction, depth calculation, SAFT (Synthetic Aperture Focusing) |
| `lib/ut-codes.ts` | 1,592 | Code standards — AWS D1.1, ASME V (Art.4/5), EN 1712/17640, API 5UE/570/510 acceptance criteria, automated evaluation, report generation |
| `lib/ut-dgs.ts` | 1,086 | DGS flaw sizing — Distance-Gain-Size methodology, Lommel diffraction integrals, FBH/SDH/backwall curves, near-field corrections, Equivalent Reflector Size (ERS) |
| `lib/ut-datalog.ts` | 1,150 | Data logging — grid-based measurement recording, statistics, trend analysis, job metadata, CSV/JSON export |
| `lib/ut-datalogger.ts` | 1,275 | 38DL PLUS-style datalogger — file management, multiple grid patterns (linear, 2D, custom, boiler, sequence), per-reading state capture, localStorage persistence |
| `lib/ut-corrosion.ts` | 1,544 | Corrosion analysis — API 570/510 wall thickness mapping, corrosion rate estimation, remaining life prediction, MAWP calculation, FCA, CML tracking, pit analysis |
| `lib/ut-export.ts` | 1,070 | Export system — CSV, JSON, PDF report generation, screenshot capture, job info formatting |
| `lib/ut-settings.ts` | 711 | Settings management — display, audio, control, measurement, training preferences, localStorage persistence with versioning |
| `lib/ut-worker.ts` | 1,080 | Web Worker — offload heavy physics calculations (A-scan generation, batch B-scan, FFT, signal averaging, envelope detection, cross-correlation) |
| `lib/utils.ts` | 6 | `cn()` helper for class merging (clsx + tailwind-merge) |

**Total: 24,606 lines across 17 lib files**

#### Pages

| File | Lines | Purpose |
|------|-------|---------|
| `app/thickness/page.tsx` | 1,850+ | 38DL Plus thickness gauge — 7 transducer presets, 3 measurement modes, 8 material presets, softkey menu, calibration workflow with 3 blocks, auto-gate tracking, dual element probe support |

#### Components

| File | Lines | Purpose |
|------|-------|---------|
| `components/ascan-display.tsx` | 1,500+ | A-scan Canvas 2D oscilloscope — neumorphic rendering, theme-aware color schemes, zoom modes, DAC/TCG curves, persistence afterglow |
| `components/calibration-wizard.tsx` | 1,500+ | 7-step guided calibration workflow — equipment selection, zero offset, velocity, range, sensitivity, verification, embedded A-scan feedback |
| `components/training-platform.tsx` | — | Training orchestrator with 6 specimen library, grading system |
| `components/ut-gauge.tsx` | — | Full instrument UI with measurement modes |
| `components/ut-instrument.tsx` | — | Alternative dual-mode instrument |
| `components/softkey-menu.tsx` | — | 38DL PLUS / Epoch 650 softkey menu system |

#### Styling

| File | Lines | Purpose |
|------|-------|---------|
| `app/globals.css` | 1,001 | All CSS variables and Tailwind theme — 166 CSS custom properties for light/dark modes, instrument chrome, UT display, LED indicators, typography scales, shadows |

### Custom Components (all named exports)

#### Display Components

| Component | File | Key Props |
|-----------|------|-----------|
| `AScanDisplay` | ascan-display.tsx | waveform, signal, gateA/B, frozen, peakHold, rectification, units, showInitialPulse, displayMode, gridStyle, refCursor, dacCurve, tcgEnabled, zoomMode, onClearPeakMemory |
| `BScanDisplay` | bscan-display.tsx | waveform, signal, effectiveVelocity, units, gateA/B, frozen, scanPosition, colorPalette, thickness |
| `CScanDisplay` | cscan-display.tsx | C-scan visualization |
| `TOFDDisplay` | tofd-display.tsx | TOFD B-scan display, frozen, colorMode |
| `SpectrumDisplay` | spectrum-display.tsx | FFT spectrum visualization |
| `DGSDiagram` | dgs-diagram.tsx | Distance-Gain-Size diagram |
| `PlanView` | plan-view.tsx | position, trail, indicationZones, colorScale |
| `CorrosionMap` | corrosion-map.tsx | map, onMapChange, colorScale |
| `WeldOverlay` | weld-overlay.tsx | Weld geometry visualization overlay |

#### Readout & Measurement Components

| Component | File | Key Props |
|-----------|------|-----------|
| `MeasurementReadout` | measurement-readout.tsx | thickness, amplitude, stability, alarms |
| `ThicknessReadout` | thickness-readout.tsx | thickness, amplitude, coupling |
| `FlawDetectorReadout` | flaw-detector-readout.tsx | gateA/B measurements |
| `ReadoutBar` | readout-bar.tsx | Display readouts |

#### Control & Configuration Panels

| Component | File | Key Props |
|-----------|------|-----------|
| `ControlPanel` | control-panel.tsx | mode (InstrumentMode), signal, material |
| `MaterialPanel` | material-panel.tsx | material, onMaterialChange |
| `TransducerPanel` | transducer-panel.tsx | transducer config |
| `GatePanel` | gate-panel.tsx | gateA/B config |
| `DisplayControls` | display-controls.tsx | frozen, onFreezeToggle, peakHold, onPeakHoldToggle, onClear |
| `InstrumentControls` | instrument-controls.tsx | signal, onSignalChange, gateA, onGateAChange |
| `SettingsPanel` | settings-panel.tsx | Settings controls |
| `CodeCompliancePanel` | code-compliance-panel.tsx | gateAmplitudePercent/Db, soundPathMm, measuredThickness, backwallAmplitudePercent, currentGain, referenceGain, units — evaluates AWS D1.1, ASME V, EN 1712, API 5UE, API 570 |
| `CollapsiblePanel` | collapsible-panel.tsx | title, children, defaultOpen |

#### Instrument Shell Components

| Component | File | Key Props |
|-----------|------|-----------|
| `UTGauge` | ut-gauge.tsx | Standalone — full internal state |
| `UTInstrument` | ut-instrument.tsx | Standalone — dual-mode (thickness/flaw) |
| `SoftkeyMenu` | softkey-menu.tsx | signal, material, transducer, gateA/B, mode, units |
| `InstrumentHeader` | instrument-header.tsx | Instrument display header |
| `InstrumentStatusBar` | instrument-status-bar.tsx | Status information |
| `StatusBar` | status-bar.tsx | Standalone status bar (pure React state) |
| `ModeSwitch` | mode-switch.tsx | mode, onModeChange |

#### Workflow & Data Components

| Component | File | Key Props |
|-----------|------|-----------|
| `CalibrationWizard` | calibration-wizard.tsx | transducer, material, signal, gateA, waveform, gateAMeasurement, effectiveVelocity, frozen, onClose, onCalibrationApplied — 7-step guided workflow |
| `AutoCalDialog` | autocal-dialog.tsx | open, onOpenChange, waveform, gateA, signal, material, effectiveVelocity, onSignalChange, onMaterialChange — Epoch 650-style auto-calibration |
| `PresetSelector` | preset-selector.tsx | preset selection dropdown |
| `DataLogPanel` | data-log-panel.tsx | Data logging interface |
| `DataloggerPanel` | datalogger-panel.tsx | Alternative data logger component |
| `TrainingPlatform` | training-platform.tsx | Standalone — 6 specimens, grading |
| `TrainingPanel` | training-panel.tsx | Training mode panel |

#### UI & Navigation Components

| Component | File | Key Props |
|-----------|------|-----------|
| `ThemeProvider` | theme-provider.tsx | next-themes wrapper |
| `ThemeToggle` | theme-toggle.tsx | Light/dark toggle button |
| `AppNav` | app-nav.tsx | Navigation component with mobile/desktop modes |
| `KeyboardOverlay` | keyboard-overlay.tsx | Keyboard input visualization and help overlay |
| `components/ui/` | ~70 shadcn/ui base components (do not edit — use shadcn CLI) |

### State Management

Pure React hooks (useState, useMemo, useCallback, useEffect). No Redux/Zustand. State lives at root page components and flows down via props + `on*Change` callbacks. Stale closure prevention via `useRef` pattern for keyboard handlers.

### Custom Hooks (hooks/)

| Hook | Lines | Purpose |
|------|-------|---------|
| `useKeyboardControls` | 900+ | Context-aware keyboard control system — 40+ shortcuts organized by category, modifier support (Ctrl/Shift for coarse/fine), arrow key navigation, embedded help overlay with SHORTCUT_DEFINITIONS, last action tracking |
| `useInstrumentSounds` | 430+ | Web Audio API synthesis — 6 sound types (gate-trigger, alarm, coupling-lost, button-click, gain-tick, save-confirm), ADSR envelope generation, looping sounds, master volume control, autoplay policy handling |
| `useSettings` | 370+ | Settings persistence — React Context-based, debounced localStorage saves (500ms), 5 settings sections (Display, Audio, Control, Measurement, Training), deep equality checking, deep path updates, import/export JSON |
| `useSignalWorker` | 340+ | Web Worker wrapper — lazy initialization, message ID tracking, main-thread fallback, timeout guards (5000ms), 7 operations (generateAScan, batchBScan, measureGate, computeFFT, averageSignals, envelopeDetect, crossCorrelate) |
| `useAnimationFrame` | 400+ | Canvas animation framework — requestAnimationFrame throttling (60fps target), performance monitoring (rolling FPS, frame times, dropped frames), double-buffering helper, dirty rectangle tracking, pause/resume lifecycle |
| `useToast` | 190 | Toast notification system — reducer-based state (ADD/UPDATE/DISMISS/REMOVE actions), pub/sub via listeners, auto-cleanup with timeouts Map |

### Core Data Types

**Total: 166 exported types across 17 lib files (130 interfaces + 36 type aliases)**

#### Primary Signal Types (lib/ut-signal.ts)

- `TransducerConfig` — frequency, elementSize, waveMode, damping, bandwidth, optional shape/focus/wearPlate
- `MaterialConfig` — velocity, thickness, attenuation, optional density/velocityShear/grainSize/roughness/temperature
- `SignalConfig` — gain, range, delay, noiseFloor, rectification, prf, pulserEnergy, plus Epoch 650 fields (pulserMode, voltage, impedance, filter, DAC, displayMode, etc.)
- `GateConfig` — enabled, start, width, threshold, mode (peak/first-crossing/max-peak), plus alarm/tracking fields
- `WaveformPoint` — time (µs), amplitude (-1 to 1 RF, 0 to 1 rectified)
- `GateMeasurement` — peakAmplitude (% FSH 0-100), peakTime (µs), soundPath (mm), thickness (mm), triggered, depth, surfaceDistance, legNumber, riseTime
- `EchoData` — time, amplitude, type (initial-pulse/backwall/flaw/multiple), soundPath, transferLossdB
- `MaterialProperties` — comprehensive material database entry (name, velocity L/S, density, impedance, attenuation coefficient/exponent, temperature coefficient, grain size)
- `NearFieldResult` — near-field calculation (length, isInNearField, amplitudeCorrection)
- `BeamGeometry` — beam characteristics (half-angle, diameter, nearFieldLength, focalZone)
- `InterfaceCoefficients` — acoustic impedance (reflection/transmission pressure and energy)
- `DACPoint` — DAC curve point (distance, gain dB, amplitude)
- `DACSetup` — DAC configuration (enabled, points, curve, warning/reject offsets, referenceGain)
- `TCGSetup` — Time-Corrected Gain (enabled, time/gain pairs)
- `TransferLossBreakdown` — loss analysis (beam spread dB, attenuation dB, interface loss, coupling loss, roughness loss, diffraction factor, near-field correction)

#### Calibration Types (lib/ut-calibration.ts - 13 types)

- `CalibrationSetup`, `CalibrationEquipment`, `CalibrationStep`, `CalibrationResult`, `DACSetup`, `DACReflector`, `DACPointRecord`, `DACCurvePoint`, `TCGPoint`, `ZeroOffsetResult`, `VelocityCalResult`, `RangeCalResult`, `SensitivitySetup`, `AngleBeamResult`, `LinearityResult`, `CalibrationValidation`, `CalibrationCheckRecord`

#### Auto-Calibration Types (lib/ut-autocal.ts - 10 types)

- `AutoZeroResult`, `AutoVelocityResult`, `AutoVelocityTwoPointResult`, `AutoRangeResult`, `AutoGainResult`, `AutoCalSequenceResult`, `CalVerificationResult`, `IIWReferencePoint`, `AutoCalDACSetup`, `AutoCalDACPoint`

#### Weld Inspection Types (lib/ut-weld.ts - 11 types)

- `WeldGrooveType` = "v-groove" | "u-groove" | "double-v" | "j-groove"
- `WeldFlawType` = "lack-of-fusion" | "lack-of-penetration" | "porosity" | "slag-inclusion" | "transverse-crack" | "longitudinal-crack" | "root-undercut" | "cap-undercut" | "hot-crack" | "hydrogen-crack" | "none"
- `WeldProfile`, `WeldFlaw`, `WeldScanPosition`, `SkipGeometry`, `FlawLocationResult`, `HAZProperties`, `GeometricEcho`, `ScanPattern`, `AcceptanceCriteriaResult`

#### Angle Beam Types (lib/ut-anglebeam.ts - 14 types)

- `RefractedAngleResult`, `CriticalAngles`, `WedgeAngleResult`, `SkipTableEntry`, `LegInfo`, `DepthResult`, `BeamPathPoint`, `BeamConeResult`, `CurvedSurfaceCorrectionResult`, `AWSIndicationRating`, `AWSAcceptRejectResult`, `API5UEAcceptanceResult`, `EpochReadings`

#### TOFD Types (lib/ut-tofd.ts - 7 types)

- `TOFDProbeSetup`, `TOFDConfig`, `TOFDScanLine`, `TOFDDiffractionSignal`, `TOFDMeasurement`, `TOFDDefect`, `TOFDScanData`, `HyperbolicCursor`

#### Code Standards Types (lib/ut-codes.ts - 21 types)

- `CodeStandard` = "ASME-V" | "AWS-D1.1" | "EN-17640" | "EN-1712" | "API-5UE" | "API-570" | "ISO-10863"
- `CodeStandardInfo`, `AWSD11Config`, `AWSD11Result`, `AWSD11AcceptanceCriteria`, `ASMEVConfig`, `ASMEVResult`, `ASMEVArt5Config`, `ASMEVArt5Result`, `EN1712Config`, `EN1712Result`, `API5UEConfig`, `API5UEResult`, `API570Config`, `API570Result`, `UnifiedCodeInput`, `UnifiedCodeResult`, plus type aliases for joint types, acceptance levels, technique classes

#### DGS Types (lib/ut-dgs.ts - 8 types)

- `DGSConfig`, `DGSPoint`, `DGSCurve`, `EvaluationLevels`, `EvaluationCurve`, `DACSetup`, `ERSResult`, `DGSReportData`

#### Data Logging Types (lib/ut-datalog.ts - 8 types, lib/ut-datalogger.ts - 11 types)

- `ReadingFlag` = "normal" | "LOS" | "low-amp" | "alarm" | "manual" | "suspect" | "high-temp"
- `LogEntry`, `GridConfig`, `GridCell`, `TrendData`, `LogFilter`, `JobInfo`, `DataLog`, `FileHeader`, `WaveformSnapshot`, `DataPoint`, `FileStats`, `DataFile`, `FileSummary`, `StoreReadingParams`, `GridViewCell`

#### Corrosion Analysis Types (lib/ut-corrosion.ts - 15 types)

- `SeverityZone` = "safe" | "monitor" | "alert" | "action" | "critical"
- `CorrosionCell`, `CMLPoint`, `CMLReading`, `CorrosionRate`, `RemainingLife`, `PitData`, `ContourData`, `ContourIsoline`, `SeverityThresholds`, `AreaAssessment`, `ThicknessStatistics`, `MAWPResult`, `FCAResult`, `CorrosionMap`, `MinThicknessResult`

#### Settings Types (lib/ut-settings.ts - 23 types)

- `PhosphorColor`, `ThemeMode`, `RectificationDefault`, `BScanPalette`, `DifficultyLevel`, `ExportFormat`, `AmplitudeScale`, `PeakHoldBehavior`, `AveragingMode`
- `DisplaySettings`, `UnitSettings`, `AudioSettings`, `ControlSettings`, `AScanSettings`, `BScanSettings`, `MeasurementSettings`, `DataLoggingSettings`, `TrainingSettings`, `InterfaceSettings`, `AppSettings`, `SettingsExport`, `SectionMeta`

#### Worker Types (lib/ut-worker.ts - 11 types)

- `WorkerRequest`, `WorkerResponse`, `GenerateAScanPayload`, `BatchBScanPayload`, `MeasureGatePayload`, `ComputeFFTPayload`, `AverageSignalsPayload`, `EnvelopeDetectPayload`, `CrossCorrelatePayload`, `FFTResult`, `CrossCorrelationResult`

#### Material & Probe Types (lib/ut-materials.ts - 8 types, lib/ut-probes.ts - 7 types)

- `GrainSize`, `SurfaceCondition`, `MaterialCategory`, `ProbeType`, `ConnectorType`, `MaterialProperties`, `CouplantProperties`, `TransducerSpec`, `BeamCharacteristics`, `WedgeSpec`, `ProbeSpec`, `TransducerPreset`, `OlympusProbe`

## Thickness Page (`/thickness`) — 38DL Plus Simulation

### Probe Library

7 transducer presets with `isDual` flag:
- **Dual element** (no initial pulse, FULL rectification default): D790-SM 5MHz, D791 10MHz, D797-SM 7.5MHz
- **Single element** (has initial pulse, RF rectification default): M2017 2.25MHz, M1036 4MHz, V260-SM 15MHz, M1020 1MHz

When switching probes, rectification auto-sets: dual→"full-wave", single→"rf".

### Unit System

- **Default: Imperial ("in")**
- All internal values stored in mm/m/s
- `toDisplay(v)` converts mm→inches (÷25.4)
- Velocity: m/s (metric) or in/µs (imperial, ÷25400)
- Attenuation: dB/mm (metric) or dB/in (imperial, ×25.4)
- Range decimals: 0 (mm) or 2 (in); Thickness decimals: 2 (mm) or 4 (in)
- Adjustment steps are unit-aware (e.g., range: 10mm/1mm or 1"/0.1")

### Measurement Modes

| Mode | Label | Gates | Description |
|------|-------|-------|-------------|
| `pe` | P-E | Gate A only | Pulse-Echo: first backwall measurement |
| `auto-ee` | A-E-E | Gates A+B auto | Auto Echo-Echo: between consecutive echoes |
| `manual-ee` | M-E-E | Gates A+B manual | Manual Echo-Echo: user-positioned gates |

### Softkey Menu System

7 softkeys: GAIN, RANGE, PULSER, RCVR, BEAM, MEAS, SETUP

SETUP submenus: Material, Probe, Calibration, Units, Display

Parameters adjusted via Arrow keys (Up/Down=select, Left/Right=adjust, Shift=fine).

### Calibration System

3 calibration blocks: 5-Step Wedge, 4-Step Block, Tipsey (8 steps: 4 regular inches + 4 flipped mm)

Workflow: SELECT BLOCK → DO ZERO (thin+thick two-point) → CAL VEL (velocity) → CAL ZERO (zero offset) → APPLY

Functions used: `calculateZeroOffsetTwoPoint`, `calculateVelocitySinglePoint`, `calculateZeroOffsetSinglePoint`, `suggestGatePosition`, `isEchoCaptured`

### Auto-Gate Tracking

- `findEchoPeaks()` — scans waveform for local maxima above 5% FSH after dead zone
- `computeAutoGates()` — positions gates with EMA smoothing (α=0.3), holds position up to 10 cycles when echo lost
- P-E: single gate; Auto-EE: dual gates; Manual-EE: no auto-positioning

### Dual Element Probe Behavior

- `cleanWaveform` suppresses initial pulse by zeroing amplitudes within 1.5× dead zone
- `showInitialPulse={false}` hides "IP" label in AScanDisplay
- Status bar shows "DUAL" or "SE" badge

## AScanDisplay Component

### Rendering Pipeline (Canvas 2D)

1. Background + radial vignette (CRT effect)
2. Graticule (lines/dots/off) + center crosshair
3. Rejection band overlay
4. Gates (IF, A, B) with thresholds, boundaries, peak markers, flash on trigger
5. DAC curve (primary, -6dB, -14dB)
6. Initial pulse "IP" label (when `showInitialPulse=true`)
7. Peak hold trace + peak memory / envelope
8. Waveform stroke with glow shadow + optional fill
9. Persistence afterglow (40% opacity composite)
10. Cursors, reference cursor, axis labels, status badges

### Color Schemes

- **Dark** (`NEU_COLORS`): Waveform #00d4aa (teal), Gate A #f0a030 (gold), Gate B #4488cc (blue), BG #0d1117
- **Light** (`NEU_COLORS_LIGHT`): Waveform #0891b2 (dark teal), Gate A #d97706 (amber), Gate B #2563eb (blue), BG #f0f2f5
- Theme-aware via `useTheme()` from next-themes

### Display Modes

- `normal` — live waveform only
- `peak-memory` — accumulates peak values as amber trace
- `peak-envelope` — peak memory with gradient fill
- `fill` — gradient fill under live waveform

## Physics Engine (`lib/ut-signal.ts`)

### Signal Chain

Pulser → Transducer TX → Couplant → Material (attenuation, beam spread, near-field) → Reflector (impedance, diffraction) → Return path → Receiver (gain) → Grain noise → Electronic noise → DAC/reject → Display

### Key Physics Models

- Near-field (Fresnel zone): N = D²f / 4v
- Beam spread: sin(θ) = 1.22λ/D
- Frequency-dependent attenuation: α(f) = α₀(f/f_ref)ⁿ
- Acoustic impedance: Z = ρv
- Interface reflection/transmission coefficients
- Gabor wavelet pulse model with bandwidth
- Dead zone ringdown with frequency chirp
- Temperature-corrected velocity
- Grain scattering (Rayleigh/stochastic/geometric regimes)
- Mode conversion (Zoeppritz approximation)
- DAC and TCG correction curves

### Material Database

**70+ materials** in `MATERIAL_DATABASE`: carbon steels (A36, 4140, 1018, 4340, 1045), stainless steels (304, 316, 316L, 2205 duplex), aluminum alloys (6061, 7075, 2024), titanium (Ti-6Al-4V, CP Grade 2), nickel alloys (Inconel 600/625/718, Monel 400), copper alloys (brass, bronze, CuNi), cast irons (gray, ductile, white), plastics (acrylic, polycarbonate, PVC, nylon, PEEK), ceramics (alumina, silicon carbide, zirconia), glass, composites (carbon fiber, fiberglass), couplants (glycerin, gel, water, ultragel)

**4 couplants** with viscosity, velocity, max temperature, typical thickness

**20+ Olympus transducers** (M-series contact, A-series angle beam, V-series immersion, D7xx dual element) with calculated near-field and beam spread

## Theme System

### CSS Variables

Defined in `app/globals.css` with `:root` (light) and `.dark` overrides:

- **Instrument chrome**: `--inst-bg`, `--inst-text`, `--inst-accent`, `--inst-border`, `--inst-readout-stable`, `--inst-readout-unstable`, `--inst-readout-los`, `--inst-warning`, `--inst-error`
- **UT display**: `--ut-display-bg`, `--ut-waveform`, `--ut-waveform-glow`, `--ut-gate-a`, `--ut-gate-b`, `--ut-readout`
- **LED indicators**: `--ut-led-on`, `--ut-led-off`, `--ut-led-red`, `--ut-led-amber`, `--ut-led-blue` (with glow variants)
- **Standard UI**: `--background`, `--foreground`, `--primary`, `--accent`, `--destructive`, `--success`, `--border`, `--card`

**Rule: Never use hardcoded hex in instrument pages — always `var(--inst-xxx)` via Tailwind `[var(--inst-xxx)]`**

### Global Style Classes

- `.instrument-bezel`, `.instrument-inset`, `.instrument-display` — physical instrument chrome
- `.led`, `.led-green`, `.led-amber`, `.led-red` — LED indicators with blink animations
- `.softkey`, `.softkey-active` — softkey button styles
- `.crt-effect`, `.crt-glow` — CRT scanlines + phosphor glow
- `.reading-primary`, `.reading-unit`, `.reading-label` — responsive typography

## Advanced Systems

### Keyboard Shortcut System

**40+ documented shortcuts** organized by category via `useKeyboardControls`:
- **Gain/Range/Delay/Gate**: Arrow keys adapt behavior based on active control, Shift for fine adjustment
- **Display**: F (freeze), P (peak hold), U (units), R (rectification), Z (zoom), D (DAC toggle), G (graticule)
- **Measurement**: M (mode cycle), Space (manual trigger), C (clear peak), T (TCG toggle)
- **Navigation**: Tab/Shift+Tab (control cycling), Escape (exit/cancel), Enter (apply/confirm)
- **Special**: Ctrl+C (auto-calibrate), S (save), Shift+R (reject adjust)
- **Help overlay**: Shows category-organized shortcuts with active control highlighting, compact bar + full panel modes

### Audio Feedback System

**Web Audio API synthesis** via `useInstrumentSounds`:
- **6 sound types**: gate-trigger (2400Hz square wave), alarm (880/660Hz two-tone siren), coupling-lost (1200Hz intermittent beep), button-click (dual-tone), gain-tick (subtle feedback), save-confirm (success tone)
- **ADSR envelopes**: Attack/sustain/decay timing per sound type
- **Looping patterns**: Alarm (0.3s+0.3s cycle), coupling-lost (beep-beep-pause 800ms)
- **Master volume control**: Exponential gain ramping, mute state, AudioContext lifecycle management

### Settings Persistence System

**React Context + localStorage** via `useSettings`:
- **5 settings sections**: Display (phosphor color, grid brightness, persistence, font size, amplitude scale, theme), Audio (8 sound controls), Control (gain/range/delay/gate step sizes), Measurement (averaging, stability threshold, alarm thresholds, decimal places, min/max tracking), Training (difficulty level, hints, scoring weights)
- **Debounced saves**: 500ms default to batch localStorage writes
- **Deep path updates**: Supports dot-notation like "gainSteps.fine"
- **Import/export**: JSON file download/upload with validation
- **Version migration**: SETTINGS_VERSION = 1 for forward compatibility

### Worker Pool System

**Web Worker orchestration** via `useSignalWorker` + `lib/ut-worker.ts`:
- **7 async operations**: generateAScan (full physics simulation), batchBScan (scan line generation), measureGate (peak detection), computeFFT (frequency analysis), averageSignals (signal averaging), envelopeDetect (RF envelope), crossCorrelate (signal correlation)
- **Main-thread fallback**: Graceful degradation when Workers unavailable
- **Request/response protocol**: Unique message IDs, timeout guards (5000ms), duration reporting
- **Performance**: Offloads heavy calculations from main thread, maintains 60fps UI

### Canvas Animation Framework

**Professional RAF loop** via `useAnimationFrame`:
- **Target FPS**: 60fps with adaptive frame skipping
- **Performance monitoring**: Rolling FPS calculation, avg/max/min frame time, dropped frame detection
- **Double-buffering helper**: Flicker-free rendering with offscreen canvas
- **Dirty rectangle tracking**: Partial redraws for static regions
- **Lifecycle**: Pause/resume tied to frozen state

### Data Logging & Export

**Grid-based measurement recording**:
- **Two implementations**: `ut-datalog.ts` (structured job-based logging with grid patterns) + `ut-datalogger.ts` (38DL PLUS-style file management)
- **Grid patterns**: uniform (regular spacing), manual (custom positions), adaptive (density-based), boiler (tube sheet), sequence (numbered locations)
- **Statistics**: min/max/mean/median/stdev/coefficient of variation, thickness trend analysis
- **Export formats**: CSV (flat readings), Grid CSV (spatial view), JSON (structured with metadata), PDF (report with charts/statistics)
- **Job metadata**: Part name, description, material, inspector info, certification level, calibration block, acceptance criteria, inspection date

### Code Standards Evaluation

**Built-in acceptance criteria** via `lib/ut-codes.ts`:
- **6 major standards**: AWS D1.1 (weld inspection joint types, scan surfaces), ASME V Article 4 (shear wave angle beam) & Article 5 (straight beam), EN 1712 (DGS evaluation levels 1/2/3) & EN 17640 (weld quality levels B/C/D), API 5UE (pipe manufacturing), API 570 (in-service piping inspection)
- **Automated evaluation**: Unified input/output for cross-standard comparison
- **Report generation**: Human-readable acceptance/rejection with criteria details

### Corrosion Analysis

**API 570/510 compliance** via `lib/ut-corrosion.ts`:
- **CML tracking**: Corrosion Monitoring Location points with thickness history, corrosion rate calculation, trend direction
- **Remaining life prediction**: Linear extrapolation to minimum allowable thickness, safety margin calculation
- **MAWP calculation**: Maximum Allowable Working Pressure from wall thickness, safety factor, inspection interval recommendation
- **FCA (Future Corrosion Allowance)**: Fitness-for-Continued-Service assessment
- **Pit analysis**: Pit depth, density per cm², pit area, pitting rate
- **Severity zones**: safe/monitor/alert/action/critical classification with color-coded contour maps
- **Statistical analysis**: Area-based assessment with min/max/avg thickness, coefficient of variation

### TOFD System

**Time-of-Flight Diffraction** via `lib/ut-tofd.ts`:
- **BS EN ISO 10863 compliance**: Dual-probe geometry, PCS (Probe Center Separation) configuration
- **Signal types**: Lateral wave (surface wave between probes), crack tip diffraction (upper/lower tip signals), backwall reflection
- **Depth calculation**: Time-of-flight to depth conversion, ligament calculation
- **SAFT processing**: Synthetic Aperture Focusing Technique for enhanced resolution
- **Defect characterization**: Crack height, tilt/skew angle, diffraction efficiency, upper/lower tip depth

### Weld Inspection System

**Comprehensive angle beam** via `lib/ut-weld.ts`:
- **4 groove types**: V-groove, U-groove, double-V, J-groove with configurable bevel angle, root gap/face, cap width/height
- **10 flaw types**: lack-of-fusion, lack-of-penetration, porosity, slag-inclusion, transverse/longitudinal cracks, root/cap undercut, hot-crack, hydrogen-crack
- **Skip geometry**: 1st/2nd skip distance calculation, beam entry/exit points, skip path visualization
- **HAZ modeling**: Heat-Affected Zone properties (velocity, attenuation, grain size, hardness)
- **Geometric echoes**: Root, cap, boundary reflections with expected amplitude
- **Scan patterns**: Transverse, longitudinal, tandem scanning with probe side selection

### DGS Flaw Sizing

**Distance-Gain-Size methodology** via `lib/ut-dgs.ts`:
- **Reference reflectors**: FBH (Flat-Bottom Hole), SDH (Side-Drilled Hole), notch, backwall
- **Lommel diffraction integrals**: Phase-accurate scattering calculations
- **Near-field corrections**: Amplitude correction in Fresnel zone
- **Material attenuation**: Frequency-dependent path loss compensation
- **Evaluation levels**: EN 1712 Level 1/2/3 acceptance curves (0dB, -6dB, -14dB)
- **ERS (Equivalent Reflector Size)**: Converts echo amplitude to equivalent FBH diameter, acceptance decision

## Conventions

- All custom components are **named exports** (never default exports from component files)
- Path alias: `@/*` maps to project root
- Dark theme is the default (configurable via ThemeProvider: attribute="class", defaultTheme="dark", enableSystem={false})
- Canvas waveform: bright teal/cyan (#00d4aa / #00ffcc) in dark mode, darker teal (#0891b2) in light mode
- Gate A: gold/amber (#f0a030 dark, #d97706 light); Gate B: blue/periwinkle (#4488cc dark, #7c3aed light)
- Units toggle between mm and inches; Imperial is default on thickness page
- `components/ui/` contains ~70 shadcn/ui components — do not edit manually, use shadcn CLI
- **Performance patterns**: Extensive use of useRef (stale closure prevention), useMemo (expensive calculations), useCallback (stable callbacks), worker offloading (heavy physics), RAF throttling (60fps target), debounced saves (settings persistence)

## Domain Concepts

- **A-Scan**: Amplitude vs. time waveform (primary visualization)
- **B-Scan**: Time-history strip chart showing waveform evolution
- **C-Scan**: Top-view color-mapped thickness area scan
- **TOFD**: Time-of-flight diffraction for crack sizing
- **Gates**: Time windows with thresholds for automated measurement
- **Rectification**: RF (bipolar), half-wave, full-wave signal processing
- **TOF**: Time-of-flight — used to calculate thickness from echo arrival time
- **FSH**: Full Scale Height — normalized 0-100% amplitude scale
- **PRF**: Pulse Repetition Frequency — controls simulation refresh rate
- **Dead Zone**: Initial pulse ringdown area where near-surface echoes are obscured
- **DAC**: Distance Amplitude Correction — compensates for beam spread + attenuation
- **TCG**: Time Corrected Gain — applies gain vs. time to flatten DAC curve
- **DGS**: Distance-Gain-Size — flaw sizing methodology
- **Dual Element**: Separate TX/RX crystals — no initial pulse, V-path correction needed
- **Echo-Echo**: Measurement between consecutive backwall echoes (eliminates probe delay)

## Additional Features Not Mentioned Above

### Calibration & Auto-Calibration

- **7-step guided wizard**: Equipment selection, zero offset (two-point), velocity (single/two-point), range, sensitivity (DAC setup), verification, save with expiration tracking
- **Epoch 650-style auto-cal**: One-touch zero/velocity/range/gain with IIW block references
- **DAC/TCG setup**: Distance Amplitude Correction curves with -6dB/-14dB warning curves, Time-Corrected Gain with multi-point time/gain pairs
- **Drift detection**: Periodic verification checks with tolerance monitoring, calibration validation against equipment match and temporal validity
- **Report generation**: PDF/CSV export with calibration parameters, measured vs. expected values, error percentages, tolerance status

### Advanced Display Features

- **AScanDisplay zoom modes**: Gate-A zoom, Gate-B zoom, custom factor, cycling with Z key
- **Display modes**: normal (live waveform), peak-memory (amber accumulated peak trace), peak-envelope (peak memory + gradient fill), fill (gradient under live waveform)
- **Grid styles**: dots, lines, off — with major/minor graticule lines
- **Persistence afterglow**: 40% opacity composite for CRT phosphor simulation
- **Cursors**: Reference cursor (crosshair), measurement cursors, peak markers
- **Overlays**: DAC curve (primary, -6dB, -14dB), TCG badge, rejection band, gate flash on trigger, initial pulse "IP" label

### Training System

- **6 specimen library**: Configurable defects (type, depth, size, orientation)
- **Grading system**: Accuracy/speed/technique weighted scoring
- **Difficulty levels**: 1-5 scale with adaptive hints
- **Guided calibration**: Step-by-step workflow with feedback
- **Show/hide answers**: Toggle for self-assessment

### Multi-Standard Support

- **AWS D1.1**: Joint types (butt, fillet, spot, combination), scan surfaces (A/B/C/D), reference block setup
- **ASME V**: Article 4 (shear wave), Article 5 (straight beam), exemption handling
- **EN Standards**: EN 1712 (DGS evaluation), EN 17640 (weld quality levels)
- **API Standards**: API 5UE (pipe manufacturing), API 570 (in-service piping), API 510 (pressure vessels)
- **ISO 10863**: TOFD compliance

## Known Gaps

- No automated tests (no Jest/Vitest/Cypress)
- No CI/CD pipeline
- No git repo initialized
- No explicit ESLint config file (relies on Next.js defaults)
- TypeScript build errors are suppressed in next.config.mjs
- Two data logging implementations (ut-datalog.ts vs ut-datalogger.ts) — consider consolidating
