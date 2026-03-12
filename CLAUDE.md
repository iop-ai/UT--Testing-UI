# Ultrasonic Testing UI

> **Environment:** This project runs on **macOS** (darwin). Node.js/pnpm are available. Build commands can be run directly.

## Project Overview

Professional NDT (Non-Destructive Testing) training platform simulating real-world UT instruments with interactive A-scan visualization, thickness gauging, and real-time corrosion specimen scanning. Primarily client-side with a Next.js API route for scan physics computation.

**Naming Convention:** Generic terminology used throughout (e.g., "TG" for Thickness Gauge) to avoid trademark issues and maintain flexibility. Avoid "38DL PLUS", "Epoch 650" or other branded instrument names in UI text.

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

### Page Routes (4 Active)

| Route | Component | Description |
|-------|-----------|-------------|
| `/` | `Home` | Landing page with 2 mode cards (Thickness + Profile) |
| `/thickness` | `ThicknessPage` | Thickness gauge — A-scan dominant with 4-column info panels, softkey menus, calibration |
| `/scan` | `ScanPage` | Real-time Wacom pen tracking over corrosion specimen — probe footprint sampling via API route |
| `/profile` | `ProfilePage` | Inspector profile, global units preference (localStorage persistence) |

### API Routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/scan` | POST | Physics computation — probe footprint sampling + TOF model over corrosion specimen CSV. Request: `{ xMm, yMm, mode? }`. Response: `{ displayedThicknessMm, effectiveMetalThicknessMm, stability, confidence, mode, probeKey }` |

**Deleted Pages (2026-02-10):** `/instrument`, `/flaw-detection`, `/training`, `/tofd`, `/weld-inspection` — all removed. Full backups in `Revisions/backup_2026-02-10_11-32-33/`.

### Navigation

- **`app/layout.tsx`** — Top navbar with 4 links: Home, Thickness, Scan, Profile + ThemeToggle + profile icon
- **`components/app-nav.tsx`** — Alternative nav component with 3 items: Home, Thickness, Profile
- **`app/page.tsx`** — Home page with 2 mode cards (Thickness Gauging + Inspector Profile)

### Key Files

#### Core Libraries (lib/) — Actively Used

| File | Lines | Imported By | Purpose |
|------|-------|-------------|---------|
| `lib/ut-signal.ts` | 2,740 | thickness page, ascan-display, + 20 components | Physics engine — waveform generation, echo simulation, gate measurement, TOF, DAC/TCG, 70+ material database |
| `lib/ut-calibration.ts` | 1,682 | thickness page, calibration-wizard | Calibration — zero offset, velocity, range, DAC, TCG, drift validation |
| `lib/ut-materials.ts` | 1,407 | thickness page, material-panel, transducer-panel | Materials & transducers — 70+ materials, 4 couplants, beam calculations |
| `lib/ut-settings.ts` | 711 | useSettings hook | Settings persistence — localStorage with versioning |
| `lib/ut-worker.ts` | 1,080 | useSignalWorker hook | Web Worker — offload heavy physics calculations |
| `lib/utils.ts` | 6 | ~51 shadcn/ui components | `cn()` helper for class merging (clsx + tailwind-merge) |

#### Scan Domain Libraries (lib/scan/) — Actively Used

Separate domain from the A-scan waveform engine. Ported from `sonata-reference/`. All types consolidated in `lib/scan/types.ts`.

| File | Purpose |
|------|---------|
| `lib/scan/types.ts` | All scan domain types (Material, Probe, Specimen, ScanPosition, ReadingMode, CalibrationState, etc.) |
| `lib/scan/probeFootprint.ts` | Gaussian-weighted probe footprint sampling over thickness map |
| `lib/scan/tofModel.ts` | Time-of-flight pipeline — layer transit times, probe delays (dual=0.35us, single=0.15us) |
| `lib/scan/simulateReading.ts` | Combines footprint + TOF + confidence scoring into SimulatedReadingResult |
| `lib/scan/coatingCompensation.ts` | Coating delta computation (pulse-echo vs echo-echo) |
| `lib/scan/specimens/parseCsvGrid.ts` | CSV thickness map parser |
| `lib/scan/specimens/normalize.ts` | Nearest-neighbor resampling to target resolution |
| `lib/scan/specimens/loadSpecimen.ts` | Specimen loader — reads from `scan-data/` via fs |
| `lib/scan/calibration/applyCalibration.ts` | Calibration applicability check + interval correction |
| `lib/scan/calibration/solveCalibration.ts` | Calibration solver + validation |
| `lib/scan/calibration/blocks.ts` | 3 calibration block definitions |

#### Core Libraries (lib/) — Orphaned (Used Only by Deleted Page Components)

| File | Lines | Purpose | Status |
|------|-------|---------|--------|
| `lib/ut-autocal.ts` | 982 | Auto-calibration with IIW block references | Used by orphaned autocal-dialog |
| `lib/ut-weld.ts` | 2,075 | Weld inspection geometry, flaw classification | Used by orphaned weld-overlay |
| `lib/ut-anglebeam.ts` | 1,545 | Angle beam physics, Snell's law, skip tables | 0 imports — fully orphaned |
| `lib/ut-probes.ts` | 1,021 | Olympus probe library specifications | 0 imports — fully orphaned |
| `lib/ut-tofd.ts` | 1,288 | TOFD simulation, BS EN ISO 10863 | Used by orphaned tofd-display |
| `lib/ut-codes.ts` | 1,592 | Code standards (AWS D1.1, ASME V, etc.) | Used by orphaned code-compliance-panel |
| `lib/ut-dgs.ts` | 1,086 | DGS flaw sizing methodology | Used by orphaned dgs-diagram |
| `lib/ut-datalog.ts` | 1,150 | Grid-based measurement recording | Used by orphaned data-log-panel |
| `lib/ut-datalogger.ts` | 1,275 | File management, grid patterns | Used by orphaned datalogger-panel |
| `lib/ut-corrosion.ts` | 1,544 | API 570/510 corrosion analysis | Used by orphaned corrosion-map |
| `lib/ut-export.ts` | 1,070 | CSV, JSON, PDF export | Used by orphaned data-log-panel |

#### Untracked / Not Yet Integrated

| File | Lines | Purpose | Status |
|------|-------|---------|--------|
| `lib/global-units.ts` | 56 | Global units management (pub/sub, localStorage) | Created but never committed or imported |

#### Pages

| File | Lines | Purpose |
|------|-------|---------|
| `app/thickness/page.tsx` | 2,146 | Thickness gauge — 7 transducer presets, 3 measurement modes, 8 material presets, 4-column expandable info panels, softkey menu system, calibration workflow, auto-gate tracking, K-Value beam spread, Info dialogs |
| `app/profile/page.tsx` | ~150 | Inspector profile — name, certification, notes, localStorage persistence |
| `app/scan/page.tsx` | ~50 | Scan — real-time probe tracking with ScanSurface + ScanReadout, mode cycling (P-E / A-EE / M-EE / T-C) |
| `app/api/scan/route.ts` | ~80 | Scan API — POST handler, lazy singleton specimen loading, Y-flip, clamping, footprint + reading |
| `app/page.tsx` | ~40 | Home — 2 mode cards (Thickness + Profile) |

#### Components — Actively Used

| File | Lines | Purpose |
|------|-------|---------|
| `components/ascan-display.tsx` | 1,500+ | A-scan Canvas 2D oscilloscope — neumorphic rendering, theme-aware, zoom, DAC/TCG, persistence |
| `components/theme-provider.tsx` | — | next-themes wrapper |
| `components/theme-toggle.tsx` | — | Light/dark toggle button |
| `components/scan-surface.tsx` | ~75 | Pointer-to-mm hit area (101.6mm grid, Y-flipped, touchAction:none) |
| `components/scan-readout.tsx` | ~80 | Thickness display + stability badge + confidence + mode button |
| `components/app-nav.tsx` | ~40 | Navigation (Home, Thickness, Profile) |
| `components/ui/` | ~70 files | shadcn/ui base components (do not edit — use shadcn CLI) |

#### Components — Orphaned (21 files, not imported by active pages)

| Component | File | Was Used By |
|-----------|------|-------------|
| `UTGauge` | ut-gauge.tsx | /instrument page |
| `UTInstrument` | ut-instrument.tsx | /instrument page |
| `SoftkeyMenu` | softkey-menu.tsx | /instrument page |
| `CalibrationWizard` | calibration-wizard.tsx | /instrument page |
| `AutoCalDialog` | autocal-dialog.tsx | /instrument page |
| `TrainingPlatform` | training-platform.tsx | /training page |
| `TrainingPanel` | training-panel.tsx | /training page |
| `TOFDDisplay` | tofd-display.tsx | /tofd page |
| `WeldOverlay` | weld-overlay.tsx | /weld-inspection page |
| `FlawDetectorReadout` | flaw-detector-readout.tsx | /flaw-detection page |
| `ThicknessReadout` | thickness-readout.tsx | /instrument page |
| `MeasurementReadout` | measurement-readout.tsx | /training page |
| `BScanDisplay` | bscan-display.tsx | /instrument page |
| `CScanDisplay` | cscan-display.tsx | /instrument page |
| `SpectrumDisplay` | spectrum-display.tsx | /instrument page |
| `DGSDiagram` | dgs-diagram.tsx | /instrument page |
| `CorrosionMap` | corrosion-map.tsx | /instrument page |
| `CodeCompliancePanel` | code-compliance-panel.tsx | /instrument page |
| `DataLogPanel` | data-log-panel.tsx | /instrument page |
| `DataloggerPanel` | datalogger-panel.tsx | /instrument page |
| `PlanView` | plan-view.tsx | /training page |

**Note:** These components are preserved in case pages are re-added. Full backups exist in `Revisions/`.

#### Documentation

- `CLAUDE.md` — This file
- `THICKNESS-PAGE-UI-REFERENCE.md` — UI element reference with line numbers
- `docs/archive/` — Archived protocol files (CHANGELOG, WORKFLOW-SAFEGUARDS, MANDATORY-PROTOCOL, etc.)

#### Scan Data (scan-data/ — server-side only, not in public/)

| File | Purpose |
|------|---------|
| `scan-data/specimens/corrosion-001/truth.csv` | 207x208 thickness grid (mm), corrosion specimen |
| `scan-data/specimens/corrosion-001/metadata.json` | Specimen metadata — 7.95mm nominal, carbon-steel, polyurethane coating (0.9mm) |
| `scan-data/materials/materials.json` | Material catalog (carbon-steel: 5900 m/s) |
| `scan-data/probes/probes.json` | Probe catalog (D790, D7908, D7906, C109-RM) |
| `scan-data/coatings/coatings.json` | Coating catalog (epoxy, polyurethane) |

#### Scan Coordinate System

```
Browser pixel (0,0 = top-left)
  -> ScanSurface: v = 1 - yPx/height (flip Y, 0,0 = bottom-left)
  -> mm: xMm = u * 101.6, yMm = v * 101.6
  -> API route: mappedY = 101.6 - yMm (flip to map coords, row 0 = top)
  -> Net: browser top-left = map row 0 col 0 = specimen top-left
```

#### Styling

| File | Lines | Purpose |
|------|-------|---------|
| `app/globals.css` | 1,001 | All CSS variables and Tailwind theme — 166 CSS custom properties for light/dark modes |

### State Management

Pure React hooks (useState, useMemo, useCallback, useEffect). No Redux/Zustand. State lives at root page components and flows down via props + `on*Change` callbacks. Stale closure prevention via `useRef` pattern for keyboard handlers.

### Custom Hooks (hooks/)

| Hook | Lines | Purpose |
|------|-------|---------|
| `useKeyboardControls` | 900+ | Context-aware keyboard control system — 40+ shortcuts, modifier support, help overlay |
| `useInstrumentSounds` | 430+ | Web Audio API synthesis — 6 sound types, ADSR envelopes, looping, volume control |
| `useSettings` | 370+ | Settings persistence — React Context, debounced localStorage, import/export |
| `useSignalWorker` | 340+ | Web Worker wrapper — lazy init, message tracking, main-thread fallback |
| `useAnimationFrame` | 400+ | Canvas animation — RAF throttling (60fps), performance monitoring, dirty rectangles |
| `useToast` | 190 | Toast notifications — reducer-based, pub/sub, auto-cleanup |
| `useScanReading` | ~70 | Throttled scan fetch — 100ms time gate, 0.5mm distance gate, AbortController for stale requests |

## Thickness Page (`/thickness`) — UI Structure

**File:** `app/thickness/page.tsx` (2,146 lines)
**Reference:** See `THICKNESS-PAGE-UI-REFERENCE.md` for complete line-by-line documentation

### Layout (8 Sections, Top to Bottom)

```
┌─────────────────────────────────────────────────────────────┐
│ 1. TOP STATUS BAR (TG badge + CAL/FRZ indicators)          │
├────────────┬────────────┬────────────┬──────────────────────┤
│ 2. INFO PANELS BAR (4 columns @ 25% each)                  │
│ [PROBE ▶]  │[MATERIAL▶] │[BEAM INFO▶]│[  placeholder  ]    │
├────────────┴────────────┴────────────┴──────────────────────┤
│ 3. THICKNESS READOUT (large reading + stability + amp)      │
├─────────────────────────────────────────────────────────────┤
│ 4. A-SCAN DISPLAY (primary waveform, flex-grows)            │
├─────────────────────────────────────────────────────────────┤
│ 5. CALIBRATION PANEL / PARAMETER PANEL (context-dependent)  │
├─────────────────────────────────────────────────────────────┤
│ 6. SOFTKEY BAR (7 programmable keys)                        │
├─────────────────────────────────────────────────────────────┤
│ 7. QUICK PARAMS BAR (when menu closed)                      │
├─────────────────────────────────────────────────────────────┤
│ 8. KEYBOARD HINTS BAR                                       │
└─────────────────────────────────────────────────────────────┘
```

### Info Panels Bar (4-Column Expandable Layout)
**Lines:** 1470–1761

| Panel | Width | State Variable | Content |
|-------|-------|----------------|---------|
| PROBE | 25% | `probeExpanded` | Name, Type (DUAL/SE badge), Freq (MHz), Size (mm/in) |
| MATERIAL | 25% | `materialExpanded` | Name, Velocity, Thickness, Coating toggle (COAT/NONE) |
| BEAM INFO | 25% | `beamExpanded` | Near Field + Info dialog, Spread, Wavelength + Info dialog, K-Value selector |
| PLACEHOLDER | 25% | — | Reserved for future features |

- Panels expand/collapse independently (non-mutually exclusive)
- Chevron indicators: ▶ (collapsed) / ▼ (expanded)
- All measurements units-aware (mm/in, m/s or in/µs)

### K-Value Beam Spread Customization
**Lines:** 1733–1750

| K | Label | Beam Edge Definition |
|---|-------|---------------------|
| 0.44 | -3 dB | Half-power edge |
| 0.51 | -6 dB | Common industry standard |
| 0.88 | -12 dB | Extended beam edge |
| 1.22 | -20 dB | Full beam (null-to-null, default) |

Formula: sin(θ) = K × λ / D

### Educational Info Dialogs

**Near Field Dialog (Lines 1565–1633):**
- Formula: N = D² × f / (4 × v)
- Fresnel zone characteristics, spurious tone bursts
- Trade-offs (element size vs. NF length)
- Units-aware calculated values

**Wavelength Dialog (Lines 1649–1730):**
- Formula: λ = v / f
- Flaw detection regions: Rayleigh (d < λ/2), Stochastic (λ/2 < d < λ), Geometric (d > λ)
- Practical guidelines (frequency vs. resolution vs. penetration)
- Units-aware calculated values

### State Variables (25 total)

Key UI state (Lines 418–426):
- `probeExpanded`, `materialExpanded`, `beamExpanded` — Panel toggle booleans
- `isCoated` — Coating status toggle (visual only, no calculation effect yet)
- `beamSpreadKValue` — K-Value for beam spread (default: 1.22)
- `wavelengthDialogOpen`, `nearFieldDialogOpen` — Info dialog visibility

### Probe Library

7 transducer presets with `isDual` flag (Lines 71–79):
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

### Measurement Modes

| Mode | Label | Gates | Description |
|------|-------|-------|-------------|
| `pe` | P-E | Gate A only | Pulse-Echo: first backwall measurement |
| `auto-ee` | A-E-E | Gates A+B auto | Auto Echo-Echo: between consecutive echoes |
| `manual-ee` | M-E-E | Gates A+B manual | Manual Echo-Echo: user-positioned gates |

### Softkey Menu System

7 softkeys: GAIN, RANGE, PULSER, RCVR, BEAM, MEAS, SETUP

**Type definition (Line 85):**
```typescript
type TopMenu = null | "GAIN" | "RANGE" | "PULSER" | "RCVR" | "BEAM" | "SETUP" | "MEAS"
```

**MEAS submenu:** P-E, A-E-E, M-E-E
**SETUP submenus:** Material, Probe, Calibration, Units, Display

Parameters adjusted via Arrow keys (Up/Down=select, Left/Right=adjust, Shift=fine).

### Calibration System

3 calibration blocks (Lines 123–159):
- **5-Step Wedge** — 5 steps (0.100"–0.500")
- **4-Step Block** — 4 steps (0.250"–1.000")
- **Tipsey Block** — 8 steps (4 imperial inches + 4 metric mm)

Workflow: SELECT BLOCK → DO ZERO (thin+thick two-point) → CAL VEL → CAL ZERO → APPLY

### Auto-Gate Tracking

- `findEchoPeaks()` — scans waveform for local maxima above 5% FSH after dead zone
- `computeAutoGates()` — EMA smoothing (α=0.3), holds position up to 10 cycles when echo lost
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
- **Light** (`NEU_COLORS_LIGHT`): Waveform #0891b2, Gate A #d97706, Gate B #2563eb, BG #f0f2f5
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
- Beam spread: sin(θ) = Kλ/D (K-value selectable: 0.44, 0.51, 0.88, 1.22)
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

**70+ materials** in `MATERIAL_DATABASE`: carbon steels, stainless steels, aluminum alloys, titanium, nickel alloys, copper alloys, cast irons, plastics, ceramics, glass, composites

**4 couplants** with viscosity, velocity, max temperature, typical thickness

**20+ Olympus transducers** (M-series contact, A-series angle beam, V-series immersion, D7xx dual element)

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

## Conventions

- All custom components are **named exports** (never default exports from component files)
- Path alias: `@/*` maps to project root
- Dark theme is the default
- Canvas waveform: bright teal/cyan (#00d4aa / #00ffcc) in dark mode, darker teal (#0891b2) in light mode
- Gate A: gold/amber (#f0a030 dark, #d97706 light); Gate B: blue/periwinkle (#4488cc dark, #7c3aed light)
- Units toggle between mm and inches; Imperial is default on thickness page
- `components/ui/` contains ~70 shadcn/ui components — do not edit manually, use shadcn CLI
- **Performance patterns**: useRef (stale closure prevention), useMemo (expensive calculations), useCallback (stable callbacks), worker offloading, RAF throttling (60fps), debounced saves
- **Generic naming**: Avoid trademarked instrument names in UI text and code comments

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
- **K-Value**: Beam spread constant — defines beam edge at specific dB drop level
- **Near Field (Fresnel Zone)**: Region near transducer with non-uniform sound pressure
- **Wavelength**: λ = v/f — determines minimum detectable flaw size (≥ λ/2)

## Git History

**Branch:** `ui-updates` (ahead of origin by 2 commits as of 2026-03-12)

### Untracked Directories
- `sonata-reference/` — Reference implementation (not part of the app, used as porting source)

## Known Gaps

- No automated tests (no Jest/Vitest/Cypress)
- No CI/CD pipeline
- No explicit ESLint config file (relies on Next.js defaults)
- TypeScript build errors are suppressed in next.config.mjs
- Two data logging implementations (ut-datalog.ts vs ut-datalogger.ts) — consider consolidating
- 21 orphaned components from deleted pages (preserved for potential re-addition)
- 11 orphaned lib files used only by orphaned components
- `lib/global-units.ts` created but never integrated
- Local and remote git branches have diverged (needs reconciliation)
- `isCoated` toggle is visual-only (no calculation effect yet)
