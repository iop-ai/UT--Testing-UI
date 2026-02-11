# Thickness Page UI Element Reference

Use these labels when discussing specific parts of the thickness page.

**File:** `app/thickness/page.tsx` (~2,662 lines including sub-components)
**Last Updated:** 2026-02-10

---

## Table of Contents

1. [Main Layout](#main-layout-top-to-bottom)
2. [Top Status Bar](#1-top-status-bar)
3. [Info Panels Bar (Dockable)](#2-info-panels-bar-dockable-3-panel-layout--dock-controls)
   - [Material Panel](#panel-1-material)
   - [Probe Panel](#panel-2-probe)
   - [Beam Info Panel](#panel-3-beam-info)
   - [Dock Controls](#panel-4-dock-controls)
   - [Docking System](#docking-system)
4. [Thickness Readout Panel](#3-thickness-readout-panel)
5. [A-Scan Display](#4-a-scan-display)
6. [Calibration Panel](#5a-calibration-panel-when-calibrating)
7. [Parameter Panel](#5b-parameter-panel-when-menu-open-not-calibrating)
8. [Softkey Bar](#6-softkey-bar)
9. [Quick Params Bar](#7-quick-params-bar)
10. [Keyboard Hints Bar](#8-keyboard-hints-bar)
11. [Signal Processing Pipeline](#signal-processing-pipeline)
12. [Measurement Computation](#measurement-computation)
13. [Unit Conversion System](#unit-conversion-system)
14. [Effects Pipeline](#effects-useeffect-hooks)
15. [Calibration State Machine](#calibration-state-machine)
16. [Keyboard Controls](#keyboard-controls)
17. [Menu Navigation](#menu-navigation)
18. [State Variables](#state-variables-summary)
19. [Sub-Components](#sub-components)
20. [Constants](#constants)
21. [Type Definitions](#type-definitions)
22. [Key Functions](#key-functions)
23. [CSS Variable Tokens](#colorstyle-variables)
24. [Visibility Conditions](#visibility-conditions-summary)
25. [Usage Examples](#usage-examples)

---

## Main Layout (Top to Bottom)

```
+-------------------------------------------------------------+
| 1. TOP STATUS BAR (UTT Simulator badge + CAL/FRZ indicators)|
+-------------------------------------------------------------+
| 2. INFO PANELS BAR [DOCKABLE: top / left / bottom]          |
|    3 expandable panels + dock control buttons                |
|    [MATERIAL >>] | [PROBE >>] | [BEAM INFO >>] | [Dock]    |
+-------------------------------------------------------------+
| 3. THICKNESS READOUT (large reading + stability + amplitude) |
+-------------------------------------------------------------+
|                                                              |
| 4. A-SCAN DISPLAY (primary waveform, flex-grows to fill)    |
|                                                              |
+-------------------------------------------------------------+
| 5. CALIBRATION PANEL / PARAMETER PANEL (context-dependent)  |
+-------------------------------------------------------------+
| 6. SOFTKEY BAR (7 programmable keys: 1-7)                   |
+-------------------------------------------------------------+
| 7. QUICK PARAMS BAR (when menu closed, not calibrating)     |
+-------------------------------------------------------------+
| 8. INFO PANELS BAR [if bottom-docked]                       |
+-------------------------------------------------------------+
| 9. KEYBOARD HINTS BAR                                       |
+-------------------------------------------------------------+
```

**Note:** Sections 2 and 8 are mutually exclusive based on dock position. The info panels bar renders in exactly one of three positions: top (before thickness readout), left (side-by-side with A-scan), or bottom (after quick params bar).

**Root Container (Line 1692):**
```
flex flex-col h-full bg-[var(--inst-bg)] text-[var(--inst-text)] font-mono select-none overflow-hidden
```

---

## 1. TOP STATUS BAR

**Lines:** 1694-1703
**Comment:** `{/* ===== STATUS BAR — instrument title + CAL/FRZ status indicators ===== */}`
**Purpose:** Minimal header -- instrument title + critical status indicators
**CSS:** `flex-shrink-0 flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-alt)] border-b border-[var(--inst-border)] text-[11px]`

### Elements

**Left Side (Line 1696-1698):**
- **Title Badge:** "Ultrasonic Thickness Testing (UTT) Simulator"
  - CSS: `font-bold text-[var(--inst-accent)] text-base tracking-wider`
  - Previously read "Thickness Gauge" -- renamed for clarity

**Right Side (Lines 1699-1702):**
- **CAL Indicator** (Line 1700): Pulsing green badge when `calActive` is true
  - CSS: `px-2 py-0.5 rounded bg-[var(--inst-stable-bg)] text-[var(--inst-accent)] font-bold animate-pulse`
  - Text: "CAL"
- **FRZ Indicator** (Line 1701): Pulsing red badge when `frozen` is true
  - CSS: `px-2 py-0.5 rounded bg-[var(--inst-error-bg)] text-[var(--inst-error)] font-bold animate-pulse`
  - Text: "FRZ"

---

## 2. INFO PANELS BAR (Dockable 3-Panel Layout + Dock Controls)

**Lines:** 2313-2662 (InfoPanelsBar component), rendered at lines 1708-1741 (top), 1746-1779 (left), 2074-2107 (bottom)
**Component:** `InfoPanelsBar` (sub-component, defined at line 2313)
**Comment:** `{/* ===== INFO PANELS (dockable: top / left / bottom) ===== */}`
**Purpose:** Progressive disclosure panels for material, probe, and beam characteristics with dockable layout

### Docking System

**State:** `dockPosition` (type `DockPosition = "top" | "left" | "bottom"`)
**Default:** `"top"`
**Persistence:** `sessionStorage` key `"infoPanelsDock"` (Lines 560-572)
**Initialization:** Reads from sessionStorage on mount via `dockInitRef` guard (Lines 560-568)

**Layout Behavior:**
| Position | CSS Class | Layout | Container |
|----------|-----------|--------|-----------|
| `top` | `info-panels-dock-top` | Horizontal row | Above thickness readout |
| `left` | `info-panels-dock-left` | Vertical sidebar | Left of A-scan (flex-row) |
| `bottom` | `info-panels-dock-bottom` | Horizontal row | Below quick params bar |

**Middle Section Layout (Line 1744):**
```
<div className={`flex-1 min-h-0 flex ${dockPosition === "left" ? "flex-row" : "flex-col"}`}>
```
When left-docked, the info panels bar and main content area are arranged side-by-side.

**DockButtons Component (Lines 2237-2264):**
- Shows 2 dock position buttons (excluding the current position)
- Icons: `PanelTop` (top), `PanelLeft` (left), `PanelBottom` (bottom) from lucide-react
- CSS class: `dock-control-btn` (defined in globals.css)
- In left-dock mode: buttons appear in a sidebar header row
- In top/bottom-dock mode: buttons appear in the 4th column

### InfoPanelsBar Props Interface (Lines 2280-2311)

```typescript
interface InfoPanelsBarProps {
  dock: DockPosition
  onDockChange: (pos: DockPosition) => void
  materialExpanded: boolean
  setMaterialExpanded: (v: boolean) => void
  probeExpanded: boolean
  setProbeExpanded: (v: boolean) => void
  beamExpanded: boolean
  setBeamExpanded: (v: boolean) => void
  isCoated: boolean
  setIsCoated: (v: boolean) => void
  materialPresetIdx: number
  probePresetIdx: number
  cycleProbe: (dir: number) => void
  isDualElement: boolean
  transducer: TransducerConfig
  material: MaterialConfig
  beamInfo: { nearField: number; beamSpread: number; wavelength: number }
  beamSpreadKValue: number
  setBeamSpreadKValue: (v: number) => void
  wavelengthDialogOpen: boolean
  setWavelengthDialogOpen: (v: boolean) => void
  nearFieldDialogOpen: boolean
  setNearFieldDialogOpen: (v: boolean) => void
  units: "mm" | "in"
  unitLabel: string
  velDisplay: number
  velUnit: string
  velDec: number
  toDisplay: (v: number) => number
  fmt: (val: number, dec: number) => string
}
```

### Container (Lines 2327-2335)

```
<div className={`info-panels-container ${dockClass}`}>
```
- `info-panels-container` and `info-panels-dock-*` classes defined in `app/globals.css`
- Left dock adds a sidebar header with "Panels" label + dock buttons (Lines 2337-2342)

### Panel 1: MATERIAL (Lines 2346-2384)

**Header (Lines 2347-2354):**
- Click toggles `materialExpanded`
- Icon: `<Layers>` from lucide-react (w-3 h-3)
- Label: "MATERIAL"
- CSS class: `info-tab-header`
- `data-expanded` attribute: `{materialExpanded}` (used by CSS for chevron rotation)
- Chevron indicator: `▶` (rotates via CSS when expanded)

**Expanded Content (Lines 2355-2383):**
- Container: `info-panel-content text-[10px] space-y-1`

| Field | Lines | Display | Source |
|-------|-------|---------|--------|
| Material | 2357-2360 | Material preset name | `MATERIAL_PRESETS[materialPresetIdx]?.name ?? "Custom"` |
| Thickness | 2361-2364 | Thickness (units-aware: mm or in) | `fmt(toDisplay(material.thickness), units === "in" ? 3 : 2)` |
| Curvature | 2365-2368 | Fixed "FLAT" | Hardcoded (not adjustable) |
| Coating | 2369-2381 | Toggle button: COAT / NONE | `isCoated` state |

**Coating Toggle (Lines 2371-2380):**
- Click toggles `isCoated` state (uses `e.stopPropagation()` to prevent panel collapse)
- COAT state: `bg-[var(--inst-accent-15)] text-[var(--inst-accent)]`
- NONE state: `bg-[var(--inst-tag-bg)] text-[var(--inst-text-muted)]`
- Font: `text-[9px] font-bold`
- **Currently visual-only** (no calculation effect yet)

### Panel 2: PROBE (Lines 2386-2449)

**Header (Lines 2388-2395):**
- Click toggles `probeExpanded`
- Icon: `<Radio>` from lucide-react (w-3 h-3)
- Label: "PROBE"
- CSS class: `info-tab-header`

**Expanded Content (Lines 2396-2448):**
- Container: `info-panel-content text-[10px] space-y-1`

| Field | Lines | Display | Source |
|-------|-------|---------|--------|
| Probe | 2398-2411 | Name with ◀/▶ navigation arrows | `TRANSDUCER_PRESETS[probePresetIdx]?.name` |
| Frequency | 2412-2415 | Frequency in MHz | `fmt(transducer.frequency, 1)` |
| Type | 2416-2422 | DUAL or SE badge (color-coded) | `isDualElement` boolean |
| Wave Mode | 2423-2426 | "Longitudinal" or "Shear" | `transducer.waveMode` |
| Element Size | 2427-2430 | Size (units-aware: mm or in) | `fmt(toDisplay(transducer.elementSize), ...)` |
| Bandwidth | 2431-2434 | "Narrow", "Medium", or "Wide" | `transducer.bandwidth` (capitalized) |

**Probe Navigation Arrows (Lines 2400-2410):**
- ◀ button: `cycleProbe(-1)`, disabled when `probePresetIdx === 0`
- ▶ button: `cycleProbe(1)`, disabled when `probePresetIdx === TRANSDUCER_PRESETS.length - 1`
- Disabled state: `opacity-30 cursor-default`
- Button CSS: `px-1 text-[9px] font-bold rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] ...`
- Cycling probes triggers auto-rectification: dual→full-wave, single→rf (via `cycleProbe` callback, Lines 1182-1188)

**Type Badge Styling:**
- DUAL: `bg-[var(--inst-accent-15)] text-[var(--inst-accent)]`
- SE: `bg-[var(--inst-tag-bg)] text-[var(--inst-text-muted)]`

### Panel 3: BEAM INFO (Lines 2451-2549)

**Header (Lines 2453-2459):**
- Click toggles `beamExpanded`
- Icon: `<Radar>` from lucide-react (w-3 h-3)
- Label: "BEAM INFO"
- CSS class: `info-tab-header`

**Expanded Content (Lines 2461-2548):**
- Container: `info-panel-content text-[10px] space-y-1.5`

| Field | Lines | Display | Info Dialog | Source |
|-------|-------|---------|-------------|--------|
| Sound Velocity | 2462-2465 | Velocity in m/s or in/µs | No | `velDisplay` |
| Wavelength (λ) | 2466-2508 | Length in mm/in | Yes (Wavelength Dialog) | `beamInfo.wavelength` |
| Near Field | 2509-2532 | Distance in mm/in | Yes (Near Field Dialog) | `beamInfo.nearField` |
| Beam Spread + K-Value | 2533-2547 | Angle in degrees + slider | No (slider control) | `beamInfo.beamSpread` + `beamSpreadKValue` |

**Info Icon Buttons:** Both Wavelength and Near Field have an `<Info>` icon (lucide-react)
- Icon CSS: `ml-auto text-[var(--inst-accent)] hover:text-[var(--inst-accent-bright)] transition-colors`
- Icon size: `w-3 h-3`

**Wavelength Info Dialog:**
- Component: `<Dialog>` from shadcn/ui wrapping `<DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">`
- State: `wavelengthDialogOpen` / `setWavelengthDialogOpen`
- Title: "Wavelength (λ) and Its Effects"
- Description: "How wavelength affects flaw detection, resolution, and beam characteristics"
- Formula: λ = V / f
- Sections: Formula + current calculation, Flaw Sizing, What Can Be Detected, Frequency Trade-offs, Beam Characteristics, Practical Guidelines
- Flaw detection regions:
  - Rayleigh (d < λ/10): Minimal reflection, d^6 dependency
  - Stochastic (λ/10 < d < λ): Complex phase, grain scattering
  - Geometric (d > λ): Geometric reflection
- λ/2 Rule: minimum detectable flaw size
- Current calculated value (units-aware)
- Trade-off cards: Green card (high freq advantages/disadvantages), Amber card (low freq advantages/disadvantages)

**Near Field Info Dialog:**
- Component: Same `<Dialog>` pattern
- State: `nearFieldDialogOpen` / `setNearFieldDialogOpen`
- Title: "Near Field (Fresnel Zone)"
- Description: "Understanding the near field zone and its effects on ultrasonic testing"
- Formula: N = D²f / (4V) and N = D² / (4λ)
- Sections: Formula + current calculation, Spurious Tone Bursts, Effects on Testing, Far Field, Practical Guidelines
- Current calculated value (units-aware)
- Trade-offs (element size vs. NF length)

**Beam Spread + K-Value Slider (Lines 2533-2547):**
- Separated by: `border-t border-[var(--inst-border-subtle)] pt-1.5 mt-1.5`
- Layout: Single row with label, value, slider, and K-value label
- Beam Spread display: `{fmt(beamInfo.beamSpread, 1)}°`
- **K-Value Slider:** `<input type="range">` with:
  - `min={0} max={3} step={1}` (indices into K_VALUES array)
  - Value: `K_VALUES.indexOf(beamSpreadKValue)`
  - CSS: `h-0.5 accent-[var(--inst-accent)] cursor-pointer`
  - Width: `40px`
  - Label: `text-[8px] font-bold text-[var(--inst-accent)]`
- 4 K-Value presets:
  | K | Label | Beam Edge Definition |
  |---|-------|---------------------|
  | 0.44 | -3 dB | Half-power edge |
  | 0.51 | -6 dB | Common industry standard |
  | 0.88 | -12 dB | Extended beam edge |
  | 1.22 | -20 dB | Full beam (null-to-null, default) |
- Formula: sin(θ) = K × λ / D
- Updates `beamSpreadKValue` state → recalculates `beamInfo.beamSpread`

### Panel 4: Dock Controls (top/bottom dock only)

**Lines:** ~2550-2556
- In **top/bottom dock**: Shows `DockButtons` component in the 4th column
- In **left dock**: Dock buttons appear in the sidebar header instead
- Container: `info-panel-column` with `info-tab-header` styling, `cursor: default`
- Only shows positions not matching current dock (e.g., if top-docked, shows left + bottom)

---

## 3. THICKNESS READOUT PANEL

**Lines:** 1784-1812
**Comment:** `{/* ===== THICKNESS READOUT — large numeric display ===== */}`
**Purpose:** Large primary measurement display with stability status and amplitude
**CSS:** `flex-shrink-0 flex items-baseline justify-between px-4 py-2 bg-[var(--inst-bg-panel)] border-b border-[var(--inst-border)]`

### Left Side (Lines 1789-1793)

**Main Reading (Line 1790-1792):**
- CSS: `text-4xl font-bold tabular-nums tracking-tight`
- Color-coded by stability:
  - Stable: `text-[var(--inst-readout-stable)]` (green)
  - Unstable: `text-[var(--inst-readout-unstable)]` (amber)
  - Lost signal: `text-[var(--inst-readout-los)]` (red)
- Shows `"---"` when no echo detected (`!thkMeas.stable`)
- Value source: `fmt(toDisplay(displayThk), decimals)`
- `displayThk` = E-E measurement if valid AND in E-E mode, otherwise P-E measurement

**Unit Label (Line 1793):**
- Text: "mm" or "in"
- CSS: `text-lg text-[var(--inst-text-muted)]`

### Right Side (Lines 1795-1811)

**Stability Badge (Lines 1797-1799):**
- Text: `thkMeas.stability` ("STABLE" / "UNSTABLE" / "LOS")
- CSS: `px-1.5 py-0.5 rounded-sm font-bold` + color-coded backgrounds
- STABLE: `bg-[var(--inst-stable-bg)] text-[var(--inst-accent)]`
- UNSTABLE: `bg-[var(--inst-unstable-bg)] text-[var(--inst-warning)]`
- LOS: `bg-[var(--inst-los-bg)] text-[var(--inst-readout-los)]`

**Amplitude Display (Lines 1800-1803):**
- Label: "Amp:"
- Source: `currentAmpPct` (gate A reading if triggered, else waveform peak scan)
- Overload (>110%): `text-[var(--inst-error)] font-bold` showing "OL"
- Normal: `text-[var(--inst-text-secondary)]` showing `"{value}%"`

**Echo-Echo Status (Lines 1805-1810):**
- Only rendered when `measMode === "auto-ee" || measMode === "manual-ee"`
- Mode badge: `px-1.5 py-0.5 rounded-sm bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold`
  - Shows `MEAS_MODE_LABELS[measMode]` ("A-E-E" or "M-E-E")
- Status text: "ACTIVE" (when `eeThk.valid`) or "NO ECHO"

---

## 4. A-SCAN DISPLAY

**Lines:** 1814-1836
**Comment:** `{/* ===== A-SCAN (PRIMARY DISPLAY) — Canvas 2D oscilloscope ===== */}`
**Component:** `<AScanDisplay />` from `@/components/ascan-display`
**Purpose:** Primary oscilloscope waveform visualization (flex-grows to fill space)
**Container CSS:** `flex-1 min-h-0`

### Props Passed to AScanDisplay

| Prop | Line | Value | Source |
|------|------|-------|--------|
| `waveform` | 1820 | Rectified signal array | `waveform` (rectified cleanWaveform) |
| `signal` | 1821 | Full signal config | `signal` state |
| `gateA` | 1822 | Gate A config (when enabled) | `gateA.enabled ? gateA : undefined` |
| `gateB` | 1823 | Gate B config (E-E modes + enabled) | `(measMode === "auto-ee" || "manual-ee") && gateB.enabled ? gateB : undefined` |
| `gateAMeasurement` | 1824 | Gate A measurement results | `gateAMeas` (from `measureGate`) |
| `gateBMeasurement` | 1825 | Gate B measurement results | `gateBMeas` (from `measureGate`) |
| `frozen` | 1826 | Display freeze state | `frozen` state |
| `peakHold` | 1827 | `false` | Always false |
| `rectification` | 1828 | Current rectification mode | `signal.rectification` |
| `effectiveVelocity` | 1829 | Calculated velocity | `effectiveVelocity` (via `getVelocity`) |
| `units` | 1830 | Global units (mm/in) | `units` state |
| `rejectLevel` | 1831 | Signal reject level | `signal.reject` |
| `displayMode` | 1832 | Display mode | `signal.displayMode` |
| `gridStyle` | 1833 | `"lines"` | Always "lines" |
| `showInitialPulse` | 1834 | `{!isDualElement}` -- hides IP for dual probes | `!isDualElement` |

### What the A-Scan Renders

- Waveform trace (teal/cyan in dark, darker teal in light)
- Gate A (gold/amber -- always when enabled)
- Gate B (blue -- echo-echo modes only)
- Grid lines (graticule)
- Initial pulse label "IP" (single-element probes only)
- Peak markers

### A-SCAN STATUS BAR (Built into AScanDisplay component)

**Location:** `components/ascan-display.tsx` (rendered by AScanDisplay, not by thickness page)
**Position:** Bottom edge of A-scan canvas

**Left Side (Settings):**
- Range Badge (mm/in)
- Delay Badge (µs)
- Velocity Badge (m/s)
- SNR Badge (dB -- green >20dB, amber >12dB, red <12dB)

**Right Side (Status Indicators):**
- TCG Badge (Time-Corrected Gain enabled)
- DAC Badge (Distance Amplitude Correction active)
- ZOOM Badge (zoom mode and factor)
- REJ Badge (reject level %)
- Rectification Badge (RF / HALF+ / FULL)
- Amplitude Scale Badge (%FSH or dB)
- Gain Badge (current gain in dB)

---

## 5A. CALIBRATION PANEL (When Calibrating)

**Lines:** 1841-1990
**Comment:** `{/* ===== CALIBRATION PANEL (replaces parameter panel when calActive) ===== */}`
**Visibility:** Only when `calActive && calState.mode`
**Container CSS:** `flex-shrink-0 bg-[var(--inst-bg-panel)] border-t-2 border-[var(--inst-accent-border)]`
**Max Height:** 320px (inline style)

### Header (Lines 1848-1859)

- CSS: `flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]`
- Mode label: `CALIBRATION > {mode}` (shows breadcrumb for active modes)
  - CSS: `text-xs text-[var(--inst-accent)] font-bold tracking-wider`
  - Source: `calModeLabel[calState.mode]` — maps to "SELECT BLOCK", "DO ZERO", "CAL VEL", "CAL ZERO", "COMPLETE"
- ✕ EXIT button (Line 1853-1858)
  - CSS: `text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold`

### Content (Lines 1861-1988)

Container: `overflow-y-auto px-4 py-2 space-y-2` with `maxHeight: 280px`

#### Gain Control Row (Lines 1862-1878)

- Container: `flex items-center justify-between bg-[var(--inst-bg-alt)] rounded px-3 py-1.5`
- "GAIN" label: `text-[11px] text-[var(--inst-text-muted)] font-bold`
- `−` / `+` buttons with current gain value in dB
- Button CSS: `w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold`
- Value display: `text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums w-14 text-center`
- dB unit: `text-[10px] text-[var(--inst-text-muted)]`
- Adjustment: ±2 dB per click, clamped 0-110

#### Block Name Display (Lines 1880-1883)

- Shows: "Block: **{name}**"
- CSS: `text-xs text-[var(--inst-text-muted)]`
- Name: `text-[var(--inst-text-secondary)] font-bold`

#### SVG Block Visualization (Lines 1885-1890)

- `<CalBlockSVG>` component (see [Sub-Components](#calblocksvg))
- Props: `block={calBlock}`, `activeStep={activeStepIdx}`, `units={units}`
- Active step highlighted with pulsing dot

#### Editable Thickness Section (Lines 1892-1943)

- Visible during DO ZERO, CAL VEL, CAL ZERO (not select-block or done)
- **Step indicator** (Lines 1904-1907): shows `▶ Step N: {label} (↑↓ to change)`
  - CSS: `text-[10px] text-[var(--inst-text-muted)]`
- **Thickness editor row** (Lines 1909-1940):
  - Container: `flex items-center justify-between bg-[var(--inst-accent-10)] rounded px-3 py-1.5 border border-[var(--inst-accent-border)]`
  - Label changes by mode:
    - DO ZERO thin: "THIN THK"
    - DO ZERO thick: "THICK THK"
    - CAL VEL: "VEL THK"
    - CAL ZERO: "ZERO THK"
  - Label CSS: `text-[11px] text-[var(--inst-accent)] font-bold`
  - ◀/▶ arrow buttons for manual adjustment (±0.001"/0.1mm per click)
  - Numeric input field:
    - CSS: `w-20 text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums text-center bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] rounded px-1 py-0.5 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none ...`
    - `onKeyDown={(e) => e.stopPropagation()}` — prevents instrument keyboard shortcuts from firing
    - Converts between display units and internal mm storage
    - Focus style: `focus:outline-none focus:border-[var(--inst-accent)]`
  - Unit label: `text-[10px] text-[var(--inst-text-muted)]`

#### Instruction Text (Lines 1945-1948)

- Source: `getCalInstruction()` (Lines 1005-1036)
- CSS: `text-xs text-[var(--inst-text)] leading-relaxed`

**Instruction text by calibration mode:**

| Mode | State | Instruction |
|------|-------|-------------|
| select-block | -- | "Select a calibration block, then press DO ZERO to begin." |
| do-zero | thin, not captured | "Couple probe on THIN step. ↑↓ select step, ←→ fine-tune thickness. Press CAPTURE when stable." |
| do-zero | thin, captured | "Thin captured. Press THICK to switch, or recapture." |
| do-zero | thick, not captured | "Couple probe on THICK step. ↑↓ select step, ←→ fine-tune thickness. Press CAPTURE when stable." |
| do-zero | thick, captured | "Both captured. Press ACCEPT to compute probe delay." |
| cal-vel | not captured | "Couple probe on step. ↑↓ select step, ←→ fine-tune thickness. Press CAPTURE to calibrate velocity." |
| cal-vel | captured | "Velocity refined. Press ACCEPT to continue." |
| cal-zero | not captured | "Couple probe on step. ↑↓ select step, ←→ fine-tune thickness. Press CAPTURE for zero offset." |
| cal-zero | captured | "Zero offset computed. Press ACCEPT to finish." |
| done | -- | "Calibration complete. Press APPLY to save, REDO to repeat, or EXIT to discard." |

#### Echo Status Row (Lines 1950-1964)

- Visible during active measurement steps (not select-block or done)
- Container: `flex items-center gap-4 text-[11px]`
- **Echo status**: STABLE / UNSTABLE / NO ECHO
  - STABLE (captured + stable): `text-[var(--inst-accent)]` + solid circle `●` indicator
  - UNSTABLE (captured, not stable): `text-[var(--inst-warning)]`
  - NO ECHO (not captured): `text-[var(--inst-readout-los)]`
  - Source: `echoStability` (from `isEchoCaptured()` in ut-calibration.ts)
- **Amplitude display**: percentage or OL
  - Source: `echoStability.averageAmplitude`
  - OL threshold: >110%

#### Captured Values Grid (Lines 1966-1987)

- Container: `grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]`
- Uses `<CalValue>` helper component

**Values shown per mode:**

| Mode | Values Displayed |
|------|-----------------|
| do-zero | Thin Thk, Thick Thk, Thin TOF, Thick TOF, Probe Delay, Velocity |
| cal-vel | Probe Delay, Velocity |
| cal-zero | Probe Delay, Velocity, Zero Offset |
| done | Thin Step, Thick Step, Probe Delay, Velocity, Zero Offset |

- Values show "---" when null
- All values are units-aware (converted via `toDisplay` for lengths, `/25400` for velocity in imperial)

---

## 5B. PARAMETER PANEL (When Menu Open, Not Calibrating)

**Lines:** 1992-2033
**Comment:** `{/* ===== PARAMETER PANEL — shows adjustable parameters for active menu ===== */}`
**Visibility:** Only when `showParams` (`!calActive && menuOpen && params.length > 0`)
**Container CSS:** `flex-shrink-0 bg-[var(--inst-bg-panel)] border-t-2 border-[var(--inst-accent-border)]`
**Max Height:** 220px (inline style)

### Header (Lines 1997-2009)

- CSS: `flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]`
- Breadcrumb: Menu path (e.g., "SETUP > MATERIAL")
  - Source: `breadcrumb` = `setupSub ? "SETUP > ${setupSub.toUpperCase()}" : activeMenu`
  - CSS: `text-xs text-[var(--inst-accent)] font-bold tracking-wider`
- Back/Close button (context-aware):
  - BACK (when in setupSub): `← BACK` -- sets `setupSub=null`, resets `paramIdx`
  - CLOSE (when at top level): `✕ CLOSE` -- sets `activeMenu=null`, resets `paramIdx`

### Content (Lines 2011-2031)

- Scrollable parameter list: `overflow-y-auto` with `maxHeight: 180px`
- Each row (Lines 2013-2030):
  - Clickable: `onClick={() => setParamIdx(i)}`
  - Selected: `bg-[var(--inst-accent-10)] border-l-[var(--inst-accent)] text-[var(--inst-accent-bright)]`
  - Unselected: `border-l-transparent text-[var(--inst-text-secondary)] hover:bg-[var(--inst-hover)]`
  - Border: `border-l-3` (3px left border for selection indicator)
  - Arrow indicators: `◀ ▶` shown when `i === paramIdx`
  - Label: `text-sm font-medium`
  - Value: `text-sm font-bold tabular-nums`
  - Unit: `text-xs text-[var(--inst-text-muted)]`

### Parameter Lists by Menu

**GAIN (Line 1573-1575):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Gain | dB | `signal.gain` | ±2 dB (fine: ±0.5 dB) |

**RANGE (Lines 1576-1578):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Range | mm/in | `toDisplay(signal.range)` | ±10mm/1" (fine: ±1mm/0.1") |

**PULSER (Lines 1579-1588):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Pulser Mode | -- | `signal.pulserMode` | SPIKE / SQUARE-WAVE toggle |
| Voltage | V | `signal.pulserVoltage` | ±100V (100-400) |
| Energy | -- | `signal.pulserEnergy` | LOW / MEDIUM / HIGH cycle |
| Damping | % | `transducer.damping * 100` | ±5% (0-100%) |
| PRF | Hz | `signal.prf` | ±100 Hz (fine: ±10 Hz) |
| Impedance | Ω | `signal.pulserImpedance` | 50 / 75 toggle |

**RCVR (Lines 1589-1598):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Rectification | -- | `signal.rectification` | RF / HALF+ / FULL cycle |
| Filter | -- | `signal.filter` | OFF / BROADBAND / 1-5MHz / 2-10MHz / 5-15MHz |
| Filter Low | MHz | `signal.filterLow` | ±0.5 (fine: ±0.1) |
| Filter High | MHz | `signal.filterHigh` | ±0.5 (fine: ±0.1) |
| Reject | % | `signal.reject` | ±1% (0-80) |
| Noise Floor | % | `signal.noiseFloor * 100` | ±0.5% |

**BEAM (Lines 1599-1608):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Frequency | MHz | `transducer.frequency` | ±0.5 (fine: ±0.1) |
| Element Size | mm/in | `toDisplay(transducer.elementSize)` | ±1mm (fine: ±0.5mm) |
| Bandwidth | -- | `transducer.bandwidth` | NARROW / MEDIUM / WIDE cycle |
| Wave Mode | -- | `transducer.waveMode` | LONG / SHEAR toggle |
| Near Field | mm/in | `toDisplay(beamInfo.nearField)` | **Read-only** |
| Beam Spread | ° | `beamInfo.beamSpread` | **Read-only** |
| Wavelength | mm/in | `toDisplay(beamInfo.wavelength)` | **Read-only** |

**MEAS (Manual E-E mode only, Lines 1610-1619):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Gate A Start | µs | `gateA.start` | ±1 (fine: ±0.1) |
| Gate A Width | µs | `gateA.width` | ±1 (fine: ±0.1) |
| Gate A Thresh | % | `gateA.threshold` | ±5% (fine: ±1%) |
| Gate B Start | µs | `gateB.start` | ±1 (fine: ±0.1) |
| Gate B Width | µs | `gateB.width` | ±1 (fine: ±0.1) |
| Gate B Thresh | % | `gateB.threshold` | ±5% (fine: ±1%) |

**SETUP > Material (Lines 1621-1628):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Material | -- | `MATERIAL_PRESETS[materialPresetIdx]?.name` | Cycle through 8 presets |
| Velocity | m/s or in/µs | `velDisplay` | ±10 (fine: ±1) |
| Thickness | mm/in | `toDisplay(material.thickness)` | ±0.1mm/0.01" (fine: ±0.01mm/0.001") |
| Attenuation | dB/mm or dB/in | `material.attenuation` (×25.4 for imperial) | ±0.005 |
| Temperature | °C | `material.temperature` | ±5 (fine: ±1) |

**SETUP > Calibration (Lines 1630-1637):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Start Cal Wizard | -- | "PRESS ▶" (static label) | Press Right to activate |
| Zero Offset | mm/in | `toDisplay(zeroOffset)` | ±0.1mm/0.01" (fine: ±0.01mm/0.001") |
| Velocity Cal | m/s or in/µs | `velDisplay` | ±10 (fine: ±1) |
| Range | mm/in | `toDisplay(signal.range)` | ±10mm/1" (fine: ±1mm/0.1") |
| Delay | µs | `signal.delay` | ±0.1 (fine: ±0.01) |

**SETUP > Units (Lines 1639-1641):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Length Units | -- | `units` | Metric (mm) / Imperial (in) toggle |

**SETUP > Display (Lines 1642-1647):**

| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Freeze | -- | `frozen` | ON / OFF toggle |
| Display Mode | -- | `signal.displayMode` | NORMAL / PEAK-MEMORY / PEAK-ENVELOPE / FILL |

---

## 6. SOFTKEY BAR

**Lines:** 2035-2056
**Comment:** `{/* ===== SOFTKEY BAR — 7 programmable buttons (keys 1-7) ===== */}`
**Purpose:** 7 programmable function keys (thickness gauge menu system)
**Container CSS:** `flex-shrink-0 flex border-t border-[var(--inst-border)] bg-[var(--inst-bg-alt)]`

### Button CSS (per key, Lines 2045-2051)

- Base: `flex-1 py-2.5 text-xs font-bold tracking-wide border-r last:border-r-0 border-[var(--inst-border)] transition-colors`
- Empty buttons show non-breaking space (`\u00a0`) and are `disabled`

### Visual States

- **Active:** `text-[var(--inst-accent-bright)] bg-[var(--inst-accent-15)] border-b-2 border-b-[var(--inst-accent)]`
- **Inactive:** `text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] active:bg-[var(--inst-accent-10)]`
- **Disabled/Empty:** `text-[var(--inst-hint-text)]`, non-breaking space content

### Normal Mode Keys (top-level, Line 1537)

| # | Key | Label | Action |
|---|-----|-------|--------|
| 1 | GAIN | GAIN | Open gain adjustment |
| 2 | RANGE | RANGE | Open range adjustment |
| 3 | PULSER | PULSER | Pulser parameters |
| 4 | RCVR | RCVR | Receiver parameters |
| 5 | BEAM | BEAM | Beam parameters |
| 6 | MEAS | MEAS | Measurement mode submenu |
| 7 | SETUP | SETUP | Setup submenu |

### MEAS Submenu (Line 1538)

| # | Label | Action |
|---|-------|--------|
| 1 | P-E | Pulse-Echo mode (closes menu) |
| 2 | A-E-E | Auto Echo-Echo mode (closes menu) |
| 3 | M-E-E | Manual Echo-Echo mode (keeps menu open for gate params) |

### SETUP Submenu (Line 1539)

| # | Label | Action |
|---|-------|--------|
| 1 | Matl | Material settings |
| 2 | Cal | Calibration |
| 3 | Units | Unit system |
| 4 | Display | Display settings |

**Note:** SETUP submenu has 4 items (not 5). The "Probe" item was removed; probe cycling is now done via the Info Panels Bar probe panel arrows.

**When a top-level menu is active (GAIN/RANGE/PULSER/RCVR/BEAM):**
Labels revert to the full 7-key set so user can switch between menus (Line 1541).
Pressing the already-active key toggles the menu closed.

### Calibration Mode Keys (Lines 994-1001, `getCalSoftkeyLabels`)

| Cal Mode | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|----------|---|---|---|---|---|---|---|
| select-block | 5-STEP | 4-STEP | TIPSEY | -- | DO ZERO | -- | EXIT |
| do-zero | THIN | THICK | -- | CAPTURE | -- | ACCEPT* | BACK |
| cal-vel | STEP | -- | -- | CAPTURE | -- | ACCEPT* | BACK |
| cal-zero | STEP | -- | -- | CAPTURE | -- | ACCEPT* | BACK |
| done | -- | -- | -- | APPLY | -- | REDO | EXIT |

*ACCEPT only shown when required data has been captured:
- do-zero: `calState.computedProbeDelay != null` (both thin + thick captured)
- cal-vel: `calState.velTOF != null`
- cal-zero: `calState.calZeroTOF != null`

### Active Softkey Index Logic (Lines 1544-1556, `getActiveSoftkeyIdx`)

- No menu: -1 (nothing highlighted)
- MEAS submenu: index matching current `measMode` in `["pe","auto-ee","manual-ee"]`
- SETUP submenu: index matching current `setupSub` in `["material","calibration","units","display"]`
- Other menus: index matching current `activeMenu` in the 7-key array
- Calibration select-block: `calState.blockIdx` (highlights selected block)

---

## 7. QUICK PARAMS BAR

**Lines:** 2058-2071
**Comment:** `{/* ===== QUICK STATUS BAR — 5-column summary of key instrument params ===== */}`
**Visibility:** Only when `!menuOpen && !calActive`
**Purpose:** At-a-glance view of 5 key parameters
**Container CSS:** `flex-shrink-0 bg-[var(--inst-bg-panel)] border-t border-[var(--inst-border)] px-4 py-2`
**Grid:** `grid grid-cols-5 gap-3 text-center`

### Displays (5-column grid)

| # | Label | Line | Value | Source |
|---|-------|------|-------|--------|
| 1 | Gain | 2064 | Current gain in dB | `signal.gain` |
| 2 | Range | 2065 | Range in mm/in (units-aware) | `toDisplay(signal.range)` |
| 3 | Vel | 2066 | Velocity in m/s or in/µs (units-aware) | `velDisplay` |
| 4 | PRF | 2067 | Pulse repetition frequency in Hz | `signal.prf` |
| 5 | Mode | 2068 | P-E / A-E-E / M-E-E | `MEAS_MODE_LABELS[measMode]` |

**Helper Component:** `QuickParam()` (see [Sub-Components](#quickparam))

---

## 8. KEYBOARD HINTS BAR

**Lines:** 2109-2119
**Comment:** `{/* ===== KEY HINTS BAR — keyboard shortcut reference at bottom of screen ===== */}`
**Purpose:** Contextual keyboard shortcut reference
**CSS:** `flex-shrink-0 flex items-center justify-between px-4 py-1 bg-[var(--inst-bg-hint)] border-t border-[var(--inst-border-subtle)] text-[10px] text-[var(--inst-hint-text)]`

**Calibration Mode (Line 2114):**
`1-7 Softkeys | ↑↓ Step | ←→ Thickness | Shift=Fine | G/g Gain | ESC Exit | F Freeze`

**Normal Mode (Line 2116):**
`1-7 Softkeys | ↑↓ Select | ←→ Adjust | Shift=Fine | G/g Gain | ESC Back | F Freeze`

**Right Side (Line 2118):**
- Wave mode indicator: "L-wave" or "S-wave"
- Source: `transducer.waveMode === "longitudinal" ? "L" : "S"`

---

## Signal Processing Pipeline

The waveform displayed in the A-scan goes through a multi-stage memoized pipeline:

```
generateAScan()  →  cleanWaveform  →  applyRectification()  →  waveform (displayed)
   (raw signal)      (dual-element        (RF/half/full)
                      IP suppression)
```

### Stage 1: Raw Waveform Generation (Lines 603-607)

```typescript
rawWaveform = useMemo(() => mounted ? generateAScan(transducer, material, signal, []) : [])
```
- Only generates after hydration (`mounted === true`) to avoid SSR mismatch (noise is random)
- Regenerates on: `transducer`, `material`, `signal`, `updateKey` (PRF tick), `mounted`
- Returns: `WaveformPoint[]` with `{time, amplitude}` pairs

### Stage 2: Dual Element Cleanup (Lines 612-617)

```typescript
cleanWaveform = useMemo(() => {
  if (!isDualElement) return rawWaveform
  const dz = calculateDeadZone(transducer, effectiveVelocity)
  const blankEnd = dz.deadZoneUs * 1.5
  return rawWaveform.map(p => p.time < blankEnd ? {...p, amplitude: 0} : p)
})
```
- Only active for dual-element probes (`isDualElement`)
- Zeros out amplitude within 1.5× dead zone to suppress initial pulse
- Simulates separate TX/RX crystal behavior

### Stage 3: Rectification (Lines 620-623)

```typescript
waveform = useMemo(() => applyRectification(cleanWaveform, signal.rectification))
```
- RF: no change (bipolar signal)
- Half-wave: positive half only
- Full-wave: absolute value (always positive)
- Dual-element probes default to "full-wave"; single-element to "rf"

### Stage 4: Gate Measurements (Lines 627-635)

```typescript
gateAMeas = useMemo(() => measureGate(waveform, gateA, material, effectiveVelocity))
gateBMeas = useMemo(() => measureGate(waveform, gateB, material, effectiveVelocity))
```
- Finds peak time, amplitude, and threshold crossings within each gate's time window
- Returns: `{ triggered, peakTime, peakAmplitude, ... }`

### Stage 5: Thickness Calculation (Lines 638-658)

```typescript
thkMeas = useMemo(() => { ... })
```
See [Measurement Computation](#measurement-computation) below.

---

## Measurement Computation

### Primary Thickness (P-E Mode) — Lines 638-658

**When gate A is triggered (preferred path):**
1. `calculateThickness(gateAMeas.peakTime, effectiveVelocity)` -- converts TOF to thickness
2. Subtract `zeroOffset` (calibration correction)
3. Stability from amplitude: >30% = STABLE, 15-30% = UNSTABLE, <15% = LOS

**Fallback (no gate lock):**
1. Scan entire waveform for max peak after 1µs (skip initial pulse)
2. Same thickness calculation
3. Stability from amplitude: echo found if >2% amplitude

**Returns:** `{ thickness, amplitude, stable, stability }`

### Echo-Echo Thickness — Lines 663-668

```typescript
eeThk = useMemo(() => { ... })
```
- Only computed when in auto-ee or manual-ee mode AND both gates triggered
- Formula: `thickness = |gateB.peakTime - gateA.peakTime| × velocity / 2 / 1000`
- Returns: `{ value, valid }`

### Display Thickness Selection — Line 687

```typescript
displayThk = (E-E mode && eeThk.valid) ? eeThk.value : thkMeas.thickness
```

### Current Amplitude — Lines 671-681

```typescript
currentAmpPct = useMemo(() => { ... })
```
- If gate A triggered with >0 amplitude: use `gateAMeas.peakAmplitude`
- Otherwise: scan waveform for max amplitude (skip < 1µs)

---

## Unit Conversion System

### Core Converter (Line 688)

```typescript
toDisplay = useCallback((v: number) => units === "in" ? v / 25.4 : v, [units])
```
All internal values stored in mm. `toDisplay()` converts to inches when imperial.

### Display Helpers (Lines 689-695)

| Variable | Value (Imperial) | Value (Metric) | Purpose |
|----------|-----------------|----------------|---------|
| `unitLabel` | "in" | "mm" | Unit suffix |
| `decimals` | 4 | 2 | Thickness decimal places |
| `rangeDec` | 2 | 0 | Range decimal places |
| `velDisplay` | `material.velocity / 25400` | `material.velocity` | Velocity in display units |
| `velUnit` | "in/µs" | "m/s" | Velocity unit suffix |
| `velDec` | 4 | 0 | Velocity decimal places |

### Formatting (Lines 152-158)

```typescript
fmt(val: number, dec: number): string  // val.toFixed(dec)
clamp(val: number, min: number, max: number): number  // Math.max/min
```

---

## Effects (useEffect Hooks)

### 1. Mount Guard (Line 479)

- Sets `mounted = true` on first render
- Prevents SSR hydration mismatch (generateAScan uses random noise)

### 2. Dock Position Initialization (Lines 560-568)

- Reads `sessionStorage.getItem("infoPanelsDock")` on mount
- Uses `dockInitRef` guard to run only once
- Restores "left" or "bottom" positions; defaults to "top"

### 3. PRF Update Timer (Lines 1051-1055)

- Interval: `(1000 / signal.prf) * 50` ms (e.g., ~50ms at 1000 Hz PRF)
- Increments `updateKey` to trigger waveform regeneration
- Paused when `frozen`
- Dependencies: `[frozen, signal.prf]`

### 4. Echo Stability Tracking for Calibration (Lines 1058-1066)

- Appends `gateAMeas.peakAmplitude` to `calState.recentAmplitudes[]` (keeps last 10)
- Only runs during active calibration measurement steps (not select-block or done)
- Fed into `isEchoCaptured()` from ut-calibration.ts to derive `echoStability`

### 5. Gate Auto-Position for Calibration (Lines 1071-1094)

- Uses `suggestGatePosition(thkMm, velocity, probeDelay)` from ut-calibration.ts
- Positions Gate A where backwall echo is expected for the user-entered thickness
- Sets gate mode to `"first-crossing"` during calibration (lock onto first echo, not max)
- Does NOT override `material.thickness` (separate effect does that)

### 6. Material Thickness Sync for Calibration (Lines 1097-1119)

- Sets `material.thickness` to the user-editable thickness for the current cal step
- This makes `generateAScan()` produce echoes at the expected position
- Auto-adjusts `signal.range` if echo would be off-screen (range = thickness × 2.5)

### 7. Auto-Gate Tracking (Lines 1125-1160)

- Runs every waveform update (not when frozen, manual-ee, or calibrating)
- Pipeline: `findEchoPeaks()` → `computeAutoGates()` → update gate state
- P-E mode: tracks first echo with Gate A, disables Gate B
- Auto-EE mode: tracks first two echoes with Gates A and B
- EMA smoothing for smooth gate movement (alpha = 0.3)
- Holds last position up to 10 cycles when echo lost

### 8. Mode-Switch Reset (Lines 1162-1176)

- Resets gate tracking refs when `measMode` changes
- Manual-EE: initializes both gates at reasonable default positions
- P-E: disables Gate B
- Auto-EE: lets auto-gate effect handle it

---

## Calibration State Machine

### State Flow Diagram

```
                    enterCalibration()
                          |
                    select-block
                    /    |    \
                5-STEP 4-STEP TIPSEY
                          |
                    DO ZERO (softkey 5)
                    /           \
               THIN step     THICK step
               (CAPTURE)     (CAPTURE)
                    \           /
                     ACCEPT (softkey 6)
                          |
                       cal-vel
                      (CAPTURE → ACCEPT)
                          |
                       cal-zero
                      (CAPTURE → ACCEPT)
                          |
                        done
                   /     |     \
                APPLY   REDO   EXIT
                  |       |      |
               (saves)  (restart) (discard)
```

### enterCalibration() (Lines 765-795)

1. Saves pre-cal state: thickness, gateA, gain, noiseFloor
2. Lowers noise floor to 0.005 (quieter baseline)
3. Auto-adjusts gain: detects first backwall peak, targets ~80% FSH
4. Sets `calActive = true`, mode = "select-block"
5. Closes any open menus

### exitCalibration() (Lines 798-809)

1. Restores saved thickness, gateA, gain, noiseFloor
2. Sets `calActive = false`, resets calState

### applyCalibration() (Lines 812-840)

1. Applies computed velocity to material
2. Applies computed probe delay to signal
3. Applies computed zero offset
4. Restores pre-cal thickness/gate/gain/noiseFloor
5. Keeps the computed delay

### calCapture() (Lines 843-875)

- **do-zero thin:** Stores `peakTime` as `zeroThinTOF`, switches capture target to thick
- **do-zero thick:** Computes two-point result using `calculateZeroOffsetTwoPoint()`
- **cal-vel:** Computes velocity using `calculateVelocitySinglePoint()`
- **cal-zero:** Computes zero offset using `calculateZeroOffsetSinglePoint()`

### handleCalSoftkey() (Lines 878-979)

Routes softkey presses through the calibration state machine:
- Each mode has specific softkey mappings (see Softkey Bar section)
- BACK buttons go to previous mode; EXIT calls `exitCalibration()`
- ACCEPT buttons advance to next mode (only if required data captured)
- STEP buttons cycle through block steps (wraps around)

---

## Keyboard Controls

### Handler Setup (Lines 1357-1441)

- Registered via `window.addEventListener("keydown", onKey)` in a useEffect
- Dependency: `[doAdjust]` (stable callback — never recreated)
- Uses `stateRef.current` for fresh state access (avoids stale closures)
- All key handling uses `e.preventDefault()` where appropriate

### Calibration Mode Keys (Lines 1362-1412)

All other keys are swallowed; only these are processed:

| Key | Action | Details |
|-----|--------|---------|
| Escape | Exit calibration | Calls `exitCalibration()` |
| F/f | Toggle freeze | `setFrozen(f => !f)` |
| g | Decrease gain | -2 dB |
| G (Shift+g) | Increase gain | +2 dB |
| ArrowLeft/Right | Adjust editable thickness | ±0.1mm (Shift: ±0.01mm) |
| ArrowUp/Down | Cycle step selection | For current capture target; wraps within block |
| 1-7 | Softkey press | Routes to `handleCalSoftkeyRef.current(idx)` |

### Normal Mode Keys (Lines 1415-1437)

| Key | Action | Details |
|-----|--------|---------|
| Escape | Back/close | If setupSub: close submenu. Else if menu: close menu |
| F/f | Toggle freeze | `setFrozen(f => !f)` |
| g | Decrease gain | -2 dB (works without opening menu) |
| G (Shift+g) | Increase gain | +2 dB (works without opening menu) |
| ArrowUp | Select prev param | `setParamIdx(i => Math.max(0, i-1))` |
| ArrowDown | Select next param | `setParamIdx(i => i+1)` |
| ArrowLeft | Adjust param down | Calls `doAdjust(-1, shiftKey)` |
| ArrowRight | Adjust param up | Calls `doAdjust(1, shiftKey)` |
| 1-7 | Softkey press | Routes to `handleSoftkeyByRef(idx)` |

---

## Menu Navigation

Two handler paths for softkey presses exist:

### handleSoftkeyByRef (Lines 1468-1499) — keyboard handler (uses stateRef)

- No active menu: opens the corresponding top-level menu
- MEAS active: selects measurement mode (P-E and A-E-E close menu, M-E-E keeps open)
- SETUP active: opens the corresponding submenu
- Other menu active: switches between top-level menus; pressing same key toggles off

### handleSoftkey (Lines 1501-1530) — click handler (uses closure state)

- Same logic but reads from React state directly (not refs)

### handleMeasSelect (Lines 1459-1466) — shared helper

- Sets `measMode` to selected mode
- Resets `paramIdx` to 0
- Closes menu if `closeMenu` is true (P-E and A-E-E close; M-E-E stays open)

---

## State Variables Summary

### Core State (Lines 471-586)

**Simulation State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `mounted` | 478 | `boolean` | `false` | Hydration guard (SSR mismatch prevention) |
| `frozen` | 481 | `boolean` | `false` | Display freeze toggle |
| `updateKey` | 482 | `number` | `0` | PRF-based re-render trigger |
| `measMode` | 483 | `MeasMode` | `"pe"` | Measurement mode (pe/auto-ee/manual-ee) |

**Transducer State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `transducer` | 486-492 | `TransducerConfig` | 5MHz, 10mm, longitudinal, 0.5 damp, medium BW | Transducer configuration |
| `probePresetIdx` | 493 | `number` | `0` | Selected probe preset index (D790-SM) |

**Material State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `material` | 496-500 | `MaterialConfig` | 5900 m/s, 25mm, 0.03 atten | Material configuration |
| `materialPresetIdx` | 501 | `number` | `0` | Selected material preset index (Carbon Steel) |

**Signal State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `signal` | 504-519 | `SignalConfig` | 40dB gain, 100mm range, 0 delay, 0.02 noise, full-wave rect, 1000Hz PRF, medium energy, spike mode, 200V, 50Ω, pe receiver, broadband filter, 1-10MHz range | Signal/pulser/receiver config |

**Gate State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `gateA` | 524-526 | `GateConfig` | enabled, 2µs start, 80µs width, 20% thresh, peak mode | Gate A config |
| `gateB` | 527-529 | `GateConfig` | disabled, 30µs start, 40µs width, 20% thresh, peak mode | Gate B config |

**Units & Calibration:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `units` | 531 | `"mm" \| "in"` | `"in"` | Display unit system |
| `zeroOffset` | 532 | `number` | `0` | Calibrated zero offset (mm) |

**Menu State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `activeMenu` | 535 | `TopMenu` | `null` | Active top-level menu |
| `setupSub` | 536 | `SetupSub` | `null` | Active SETUP submenu |
| `paramIdx` | 537 | `number` | `0` | Selected parameter index |

**Calibration State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `calActive` | 541 | `boolean` | `false` | Calibration mode active |
| `calState` | 542 | `CalState` | `initialCalState()` | Full calibration state object |
| `calStepHighlight` | 543 | `number \| null` | `null` | Highlighted step in SVG |
| `preCalRef` | 544 | `Ref` | `null` | Pre-cal state backup: `{thickness, gateA, gain, noiseFloor}` |

**UI Panel State:**

| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `probeExpanded` | 547 | `boolean` | `false` | PROBE panel toggle |
| `materialExpanded` | 548 | `boolean` | `false` | MATERIAL panel toggle |
| `beamExpanded` | 549 | `boolean` | `false` | BEAM INFO panel toggle |
| `isCoated` | 550 | `boolean` | `false` | Coating status toggle |
| `beamSpreadKValue` | 551 | `number` | `1.22` | K-Value for beam spread |
| `wavelengthDialogOpen` | 554 | `boolean` | `false` | Wavelength info dialog |
| `nearFieldDialogOpen` | 555 | `boolean` | `false` | Near Field info dialog |
| `dockPosition` | 558 | `DockPosition` | `"top"` | Info panels dock position |

**Auto-Gate Tracking Refs (Lines 575-577):**

| Ref | Type | Purpose |
|-----|------|---------|
| `lastGateARef` | `{start, width} \| null` | Last computed Gate A position for EMA smoothing |
| `lastGateBRef` | `{start, width} \| null` | Last computed Gate B position for EMA smoothing |
| `echoLostCounterRef` | `number` | Cycles since last echo detected (holds gate up to 10 cycles) |

**Stale Closure Ref (Lines 585-586):**

| Ref | Purpose |
|-----|---------|
| `stateRef` | Combined ref containing all state + indices. Updated every render. Used by keyboard handler and `doAdjust` to access fresh state. |

### Derived State (useMemo)

| Variable | Line | Dependencies | Value |
|----------|------|-------------|-------|
| `effectiveVelocity` | 598 | transducer, material | `getVelocity(transducer, material)` (m/s, mode-aware) |
| `isDualElement` | 599 | probePresetIdx | `TRANSDUCER_PRESETS[idx]?.isDual ?? false` |
| `rawWaveform` | 603-607 | transducer, material, signal, updateKey, mounted | `generateAScan()` output |
| `cleanWaveform` | 612-617 | rawWaveform, isDualElement, transducer, effectiveVelocity | IP-suppressed waveform |
| `waveform` | 620-623 | cleanWaveform, signal.rectification | Rectified display waveform |
| `gateAMeas` | 627-630 | waveform, gateA, material, effectiveVelocity | Gate A measurement results |
| `gateBMeas` | 632-635 | waveform, gateB, material, effectiveVelocity | Gate B measurement results |
| `thkMeas` | 638-658 | measMode, waveform, gateAMeas, effectiveVelocity, zeroOffset | P-E thickness + stability |
| `eeThk` | 663-668 | measMode, gateAMeas, gateBMeas, effectiveVelocity | Echo-echo thickness |
| `currentAmpPct` | 671-681 | gateAMeas, waveform | Current amplitude % |
| `beamInfo` | 699-708 | elementSize, frequency, velocity, beamSpreadKValue | `{nearField, beamSpread, wavelength}` |
| `echoStability` | 1039-1042 | calActive, calState.recentAmplitudes | `{captured, stable, averageAmplitude}` |

### Render-Time Derived Values (Lines 1652-1671)

| Variable | Line | Value |
|----------|------|-------|
| `params` | 1652 | `getParams()` — array of `{label, value, unit}` for current menu |
| `softkeyLabels` | 1653 | `calActive ? getCalSoftkeyLabels() : getSoftkeyLabels()` |
| `activeSoftkeyIdx` | 1654-1656 | Index of currently active softkey (for highlighting) |
| `menuOpen` | 1657 | `activeMenu !== null` |
| `showParams` | 1658 | `!calActive && menuOpen && params.length > 0` |
| `breadcrumb` | 1661 | Menu path string (e.g., "SETUP > MATERIAL") |
| `calModeLabel` | 1664-1670 | Map of CalMode to display label |
| `activeStepIdx` | 1671 | `getActiveStepIdx()` — resolved step index for SVG highlight |
| `displayThk` | 687 | E-E value if valid and in E-E mode, else P-E thickness |
| `toDisplay` | 688 | Unit conversion callback (mm to inches if imperial) |

---

## Sub-Components

### QuickParam (Lines 2129-2138)

**Purpose:** Single parameter display cell for Quick Params Bar
**Props:** `{ label: string, value: string, unit?: string }`
**Layout:** `flex flex-col items-center`
- Label: `text-[10px] text-[var(--inst-text-muted)] uppercase tracking-wider`
- Value: `text-sm text-[var(--inst-text)] font-bold tabular-nums`
- Unit: `text-[10px] text-[var(--inst-text-muted)] ml-0.5` (inline with value)

### CalValue (Lines 2142-2152)

**Purpose:** Calibration value display row — shows "---" when null
**Props:** `{ label: string, value: number | null, unit: string, dec: number }`
**Layout:** `flex items-center justify-between`
- Label: `text-[var(--inst-text-muted)]` with colon
- Value: `text-[var(--inst-text-secondary)] font-bold tabular-nums`
- Unit: `text-[var(--inst-text-muted)] ml-0.5`
- Null handling: shows "---" instead of number

### CalBlockSVG (Lines 2158-2229)

**Purpose:** SVG calibration block step visualization
**Props:** `{ block: CalBlock, activeStep: number | null, units: "mm" | "in" }`

**Dimensions:**

| Block Type | SVG Width | SVG Height | Step Gap | Step Width |
|------------|-----------|------------|----------|------------|
| Normal (5-step, 4-step) | 260 | 80 | 4px | min(40, calculated) |
| Tipsey | 320 | 90 | 12px | min(40, calculated) |

**Rendering:**
- Each step is a `<rect>` with height proportional to `thicknessMm / maxThk`
- Base Y position: `svgH - 18` (leaves room for labels below)
- Min height: 6px
- Rounded corners: `rx={2}`

**Step Styling:**
- **Active step:** `fill="var(--inst-accent-15)"`, `stroke="var(--inst-accent)"`, `strokeWidth={2}`, pulsing center dot
  - Pulsing dot: `<circle>` with `<animate attributeName="opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite" />`
- **Inactive step:** `fill="var(--inst-bg-alt)"`, `stroke="var(--inst-border)"`, `strokeWidth={1}`

**Labels:**
- Below each step: `<text>` with step label, `text-[7px]`, monospace
- Active label: `fill="var(--inst-accent)"`
- Inactive label: `fill="var(--inst-text-muted)"`

**Tipsey Block Special Layout (Lines 2215-2226):**
- Split into two groups with a dashed divider line
- Left side: "REGULAR (in)" label — 4 imperial steps
- Right side: "FLIPPED (mm)" label — 4 metric steps
- 16px gap between groups
- Divider: `<line>` with `strokeDasharray="3,2"`

### DockButtons (Lines 2242-2264)

**Purpose:** Dock position toggle buttons for info panels bar
**Props:** `{ current: DockPosition, onChange: (pos: DockPosition) => void }`
- Shows 2 buttons (excluding current position)
- Icons: `PanelTop`, `PanelLeft`, `PanelBottom` from lucide-react
- CSS class: `dock-control-btn` (defined in globals.css)

### InfoPanelsBar (Lines 2313-2662)

**Purpose:** Dockable container for Material, Probe, and Beam Info panels
**Props:** See [InfoPanelsBar Props Interface](#infopanelsbar-props-interface-lines-2280-2311)
- Renders differently based on `dock` prop (top/left/bottom)
- Contains 3 expandable panels + dock controls
- Houses both educational dialogs (Wavelength + Near Field)
- See [Panel 1: MATERIAL](#panel-1-material), [Panel 2: PROBE](#panel-2-probe), [Panel 3: BEAM INFO](#panel-3-beam-info) for details

---

## Constants

### K-Value Presets (Lines 172-173)

```typescript
K_VALUES = [0.44, 0.51, 0.88, 1.22] as const
K_VALUE_LABELS = ["-3 dB", "-6 dB", "-12 dB", "-20 dB"] as const
```

### Transducer Presets (Lines 122-130)

7 probes:

| Index | Name | Dual? | Freq (MHz) | Size (mm) | Bandwidth |
|-------|------|-------|------------|-----------|-----------|
| 0 | D790-SM | Yes | 5 | 10 | medium |
| 1 | D791 | Yes | 10 | 6 | wide |
| 2 | D797-SM | Yes | 7.5 | 6 | wide |
| 3 | M2017 | No | 2.25 | 13 | medium |
| 4 | M1036 | No | 4 | 10 | medium |
| 5 | V260-SM | No | 15 | 3 | wide |
| 6 | M1020 | No | 1 | 25 | narrow |

**Probe switch side effects (cycleProbe callback, Lines 1182-1188):**
- Dual → "full-wave" rectification
- Single → "rf" rectification

### Material Presets (Lines 95-104)

| Index | Key | Name | Velocity (m/s) | Attenuation (dB/mm) |
|-------|-----|------|---------------|---------------------|
| 0 | steel | Carbon Steel | 5900 | 0.04 |
| 1 | stainless | Stainless 304 | 5800 | 0.06 |
| 2 | aluminum | Aluminum | 6320 | 0.02 |
| 3 | copper | Copper | 4700 | 0.08 |
| 4 | titanium | Titanium | 6100 | 0.03 |
| 5 | cast-iron | Cast Iron | 4600 | 0.15 |
| 6 | plastic | HDPE | 2400 | 0.50 |
| 7 | glass | Glass | 5640 | 0.01 |

### Calibration Blocks (Lines 200-236)

**5-Step Wedge:**

| Step | Label | Thickness (mm) | Thickness (in) |
|------|-------|---------------|----------------|
| 1 | 1 | 2.54 | 0.100 |
| 2 | 2 | 5.08 | 0.200 |
| 3 | 3 | 7.62 | 0.300 |
| 4 | 4 | 10.16 | 0.400 |
| 5 | 5 | 12.70 | 0.500 |

**4-Step Block:**

| Step | Label | Thickness (mm) | Thickness (in) |
|------|-------|---------------|----------------|
| 1 | 1 | 6.35 | 0.250 |
| 2 | 2 | 12.70 | 0.500 |
| 3 | 3 | 19.05 | 0.750 |
| 4 | 4 | 25.40 | 1.000 |

**Tipsey Block:**

| Step | Label | Thickness (mm) | Thickness (in) | Side |
|------|-------|---------------|----------------|------|
| 1 | 1" | 25.40 | 1.000 | Regular (in) |
| 2 | 2" | 50.80 | 2.000 | Regular (in) |
| 3 | 3" | 76.20 | 3.000 | Regular (in) |
| 4 | 4" | 101.60 | 4.000 | Regular (in) |
| 5 | 25mm | 25.00 | 0.984 | Flipped (mm) |
| 6 | 50mm | 50.00 | 1.969 | Flipped (mm) |
| 7 | 75mm | 75.00 | 2.953 | Flipped (mm) |
| 8 | 100mm | 100.00 | 3.937 | Flipped (mm) |

### Auto-Gate Constants (Lines 313-318)

| Constant | Value | Purpose |
|----------|-------|---------|
| `MIN_PEAK` | 0.05 | 5% FSH minimum for peak detection |
| `MARGIN_FACTOR` | 0.5 | Half pulse-width margin each side of gate |
| `MIN_GATE_WIDTH` | 1.0 µs | Minimum gate width |
| `GATE_THRESHOLD` | 10% | Default gate threshold |
| `TRACKING_ALPHA` | 0.3 | EMA smoothing factor (0=no update, 1=instant snap) |
| `MAX_LOST_CYCLES` | 10 | Hold last gate position this many cycles when echo lost |

---

## Type Definitions

### Menu Types (Lines 144-146)

```typescript
type TopMenu = null | "GAIN" | "RANGE" | "PULSER" | "RCVR" | "BEAM" | "SETUP" | "MEAS"
type SetupSub = null | "material" | "calibration" | "units" | "display"
type DockPosition = "top" | "left" | "bottom"
```

**Note:** `SetupSub` has 4 values (not 5). "probe" was removed — probe cycling is handled via info panel arrows.

### Measurement Types (Lines 81-87)

```typescript
type MeasMode = "pe" | "auto-ee" | "manual-ee"
MEAS_MODE_LABELS = { pe: "P-E", "auto-ee": "A-E-E", "manual-ee": "M-E-E" }
```

### Calibration Types (Lines 254-255)

```typescript
type CalMode = "select-block" | "do-zero" | "cal-vel" | "cal-zero" | "done" | null
type CaptureTarget = "thin" | "thick" | "vel" | "zero"
```

### CalState Interface (Lines 257-277)

| Field | Type | Default | Purpose |
|-------|------|---------|---------|
| `mode` | `CalMode` | `null` | Current calibration phase |
| `blockIdx` | `number` | `0` | Selected calibration block index |
| `zeroThinStep` | `number` | `0` | Step index for thin zero measurement |
| `zeroThickStep` | `number` | `-1` | Step index for thick zero (-1 = last) |
| `zeroThinTOF` | `number \| null` | `null` | Captured thin TOF (µs) |
| `zeroThickTOF` | `number \| null` | `null` | Captured thick TOF (µs) |
| `zeroThinThk` | `number` | First step mm | User-editable thin thickness (mm) |
| `zeroThickThk` | `number` | Last step mm | User-editable thick thickness (mm) |
| `velStep` | `number` | `-1` | Step index for velocity cal |
| `velTOF` | `number \| null` | `null` | Captured velocity TOF (µs) |
| `velThk` | `number` | Last step mm | User-editable velocity thickness (mm) |
| `calZeroStep` | `number` | `0` | Step index for zero offset cal |
| `calZeroTOF` | `number \| null` | `null` | Captured zero offset TOF (µs) |
| `calZeroThk` | `number` | First step mm | User-editable zero offset thickness (mm) |
| `computedProbeDelay` | `number \| null` | `null` | Calculated probe delay (µs) |
| `computedVelocity` | `number \| null` | `null` | Calculated velocity (m/s) |
| `computedZeroOffset` | `number \| null` | `null` | Calculated zero offset (mm) |
| `recentAmplitudes` | `number[]` | `[]` | Last 10 amplitude readings for stability |
| `captureTarget` | `CaptureTarget` | `"thin"` | Current capture target |

### EchoPeak Interface (Lines 330-334)

```typescript
interface EchoPeak {
  time: number       // µs — peak location
  amplitude: number  // 0-1 rectified amplitude
  pulseWidth: number // µs — estimated width at half-amplitude
}
```

### CalBlock/CalBlockStep Interfaces (Lines 188-198)

```typescript
interface CalBlockStep { label: string; thicknessMm: number; thicknessIn: number }
interface CalBlock { id: string; name: string; steps: CalBlockStep[] }
```

### Param Interface (Line 1569)

```typescript
interface Param { label: string; value: string; unit?: string }
```

---

## Key Functions

### Echo Detection: findEchoPeaks() (Lines 336-384)

**Signature:** `findEchoPeaks(waveform, deadZoneUs, minPeak, frequency) → EchoPeak[]`
**Algorithm:**
1. Skip samples before dead zone
2. For each sample with amplitude > minPeak: check if local maximum (≥ both neighbors)
3. Estimate pulse width from half-amplitude crossings (scan left/right for amplitude < peak × 0.5)
4. Merge closely-spaced peaks within `3 × period` window (keep strongest)
5. Return sorted by time

### Auto-Gate Computation: computeAutoGates() (Lines 400-454)

**Signature:** `computeAutoGates(peaks, mode, lastA, lastB, lostCounter) → {gateA, gateB}`
**Internal helpers:**
- `gateFromPeak(pk)`: Computes gate start/width from echo peak + margin
- `smooth(newPos, prev)`: EMA smoothing with alpha=0.3
- `holdOrNull(prev)`: Returns previous position if lostCounter < 10, else null

**Mode behavior:**

| Mode | Peaks >= 2 | Peaks == 1 | Peaks == 0 |
|------|-----------|-----------|-----------|
| pe | gateA = first peak | gateA = first peak | gateA = hold/null |
| auto-ee | gateA + gateB = first two | gateA = first, gateB = hold | both hold/null |
| manual-ee | no auto (returns null, null) | -- | -- |

### Parameter Adjustment: doAdjust() (Lines 1204-1337)

**Signature:** `doAdjust(dir: number, fine: boolean) → void`
**Pattern:** `useCallback([])` with `stateRef` for fresh state access
**Routing:** Reads `stateRef.current.activeMenu` + `paramIdx` to determine which parameter to adjust
**Fine mode:** Shift key halves or quarters the step size

### Calibration Helpers (Lines 714-761)

| Function | Lines | Purpose |
|----------|-------|---------|
| `resolveStep(idx, block)` | 717-719 | Convert -1 to last step index |
| `stepThkMm(idx, block)` | 722-724 | Get thickness (mm) for step index |
| `getCalEditableThk()` | 727-733 | Get current editable thickness based on cal mode + target |
| `setCalEditableThk(thkMm)` | 736-747 | Set editable thickness (clamped to ≥ 0.01mm) |
| `getActiveStepIdx()` | 750-761 | Get currently active step index for SVG highlighting |

### Probe Cycling: cycleProbe() (Lines 1182-1188)

**Signature:** `cycleProbe(dir: number) → void`
- Clamps index within `[0, TRANSDUCER_PRESETS.length - 1]`
- Updates both `probePresetIdx` and `transducer` state
- Auto-rectification happens via probe switch side effects elsewhere

---

## Color/Style Variables

All UI uses CSS variables from `app/globals.css`:

### Backgrounds

| Variable | Usage |
|----------|-------|
| `--inst-bg` | Main page background |
| `--inst-bg-alt` | Status bar, softkey bar, gain control row |
| `--inst-bg-panel` | Info panels, readout, parameter panel, quick params |
| `--inst-bg-inset` | Expanded panel content (legacy, now `info-panel-content` class) |
| `--inst-bg-header` | Cal panel header, param panel header, left-dock sidebar header |
| `--inst-bg-hint` | Keyboard hints bar background |
| `--inst-hover` | Hover state for interactive elements |

### Text

| Variable | Usage |
|----------|-------|
| `--inst-text` | Primary text |
| `--inst-text-secondary` | Values, bold content |
| `--inst-text-muted` | Labels, units, hints |
| `--inst-hint-text` | Hint bar text, disabled softkey text |
| `--inst-accent` | Accent color (teal) — headers, active states, badges |
| `--inst-accent-bright` | Bright accent — parameter values, gain display |

### Readout States

| Variable | Usage |
|----------|-------|
| `--inst-readout-stable` | Green (stable reading) |
| `--inst-readout-unstable` | Amber (unstable reading) |
| `--inst-readout-los` | Red (lost signal) |
| `--inst-stable-bg` | Stable background (CAL badge, stability badge) |
| `--inst-unstable-bg` | Unstable background |
| `--inst-los-bg` | Lost signal background |
| `--inst-error-bg` | Error background (FRZ badge) |
| `--inst-error` | Error text (FRZ text, OL text) |
| `--inst-warning` | Warning text (unstable, E-E mode badge) |
| `--inst-warning-bg` | Warning background (E-E mode badge) |

### Borders

| Variable | Usage |
|----------|-------|
| `--inst-border` | Main borders (panels, softkeys, dividers) |
| `--inst-border-subtle` | Subtle borders (hint bar, K-value divider) |
| `--inst-accent-border` | Accent borders (cal/param panel top, editable thickness row) |

### Component Tokens

| Variable | Usage |
|----------|-------|
| `--inst-accent-10` | 10% accent opacity (selected param row, active softkey press) |
| `--inst-accent-15` | 15% accent opacity (active buttons, badges, K-value active, DUAL badge, COAT badge, cal step active) |
| `--inst-tag-bg` | Tag/badge background (inactive K-value, SE badge, NONE badge) |

---

## Visibility Conditions Summary

| Element | Condition |
|---------|-----------|
| CAL badge | `calActive` |
| FRZ badge | `frozen` |
| Info Panels Bar (top) | `dockPosition === "top"` |
| Info Panels Bar (left) | `dockPosition === "left"` |
| Info Panels Bar (bottom) | `dockPosition === "bottom"` |
| MATERIAL expanded | `materialExpanded` |
| PROBE expanded | `probeExpanded` |
| BEAM INFO expanded | `beamExpanded` |
| Near Field dialog | `nearFieldDialogOpen` |
| Wavelength dialog | `wavelengthDialogOpen` |
| E-E status in readout | `measMode === "auto-ee" \|\| measMode === "manual-ee"` |
| Gate B on A-scan | `(measMode === "auto-ee" \|\| "manual-ee") && gateB.enabled` |
| Initial Pulse label | `!isDualElement` |
| Calibration Panel | `calActive && calState.mode` |
| Editable Thickness | `calState.mode !== "select-block" && !== "done"` |
| Echo Status Row | `calState.mode !== "select-block" && !== "done"` |
| Parameter Panel | `!calActive && menuOpen && params.length > 0` |
| Quick Params Bar | `!menuOpen && !calActive` |
| Dock Buttons (in 4th column) | `dock !== "left"` (top/bottom dock) |
| Dock Buttons (in sidebar header) | `dock === "left"` |

---

## Usage Examples

### Referring to elements:
- "Change the background color of the **TOP STATUS BAR**"
- "Add a new field to the **MATERIAL panel** in the **INFO PANELS BAR**"
- "Adjust the **SOFTKEY BAR** button spacing"
- "Modify the **BEAM INFO panel** K-Value slider"
- "Update the **CALIBRATION PANEL** header"
- "Change the **A-SCAN DISPLAY** grid color"
- "Dock the info panels to the **left sidebar**"
- "Move the **INFO PANELS BAR** to the **bottom** position"

### Referring to sub-elements:
- "Change the **UTT Simulator badge** in the **TOP STATUS BAR**"
- "Modify the **Main Reading** size in the **THICKNESS READOUT PANEL**"
- "Update the **K-Value slider** in the **BEAM INFO panel**"
- "Edit the **Wavelength Info Dialog** in the **BEAM INFO panel**"
- "Change the **Coating Toggle** in the **MATERIAL panel**"
- "Modify the **Probe navigation arrows** in the **PROBE panel**"
- "Update the **Block SVG Visualization** in the **CALIBRATION PANEL**"
- "Change the **Editable Thickness** row in the **CALIBRATION PANEL**"
- "Modify the **PULSER** parameters in the **PARAMETER PANEL**"
- "Update the **DockButtons** component icons"

### Referring to internal systems:
- "Modify the **signal processing pipeline** (Stage 2: dual element cleanup)"
- "Change the **P-E measurement computation** in the **thkMeas** useMemo"
- "Update the **auto-gate tracking** EMA alpha constant"
- "Adjust the **calibration state machine** do-zero flow"
- "Change the **echo detection** merge window in findEchoPeaks"
- "Update the **dock position persistence** in sessionStorage"

---

**Created:** 2026-02-10
**Updated:** 2026-02-10 (Complete rewrite: added docking system documentation, InfoPanelsBar component reference with full prop interface, DockButtons component, probe navigation arrows, K-Value slider, curvature field, all sub-component details with accurate line numbers, table of contents, signal processing pipeline, measurement computation, unit conversion, effects pipeline, calibration state machine, keyboard controls, menu navigation, state variables, constants, type definitions, key functions, CSS tokens, visibility conditions)
**File:** `C:\Users\steve\OneDrive\Dev\VSCode\ultrasonic-testing-ui\THICKNESS-PAGE-UI-REFERENCE.md`
