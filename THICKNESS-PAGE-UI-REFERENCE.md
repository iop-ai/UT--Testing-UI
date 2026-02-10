# Thickness Page UI Element Reference

Use these labels when discussing specific parts of the thickness page.

**File:** `app/thickness/page.tsx` (2,146 lines)
**Last Updated:** 2026-02-10

---

## Main Layout (Top to Bottom)

```
┌─────────────────────────────────────────────────────────────┐
│ 1. TOP STATUS BAR (38DL+ badge + CAL/FRZ indicators)       │
├────────────┬────────────┬────────────┬──────────────────────┤
│ 2. INFO PANELS BAR (4 columns @ 25% each, independently    │
│    expandable)                                              │
│ [PROBE ▶]  │[MATERIAL▶] │[BEAM INFO▶]│[  placeholder  ]    │
├────────────┴────────────┴────────────┴──────────────────────┤
│ 3. THICKNESS READOUT PANEL (large reading + stability)      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ 4. A-SCAN DISPLAY (primary waveform visualization)          │
│    (flex-grows to fill available space)                     │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│ 5. CALIBRATION PANEL (when calibrating)                     │
│    OR                                                       │
│    PARAMETER PANEL (when menu open)                         │
├─────────────────────────────────────────────────────────────┤
│ 6. SOFTKEY BAR (4 buttons: GAIN, RANGE, MEAS, SETUP)       │
├─────────────────────────────────────────────────────────────┤
│ 7. QUICK PARAMS BAR (when menu closed, not calibrating)     │
├─────────────────────────────────────────────────────────────┤
│ 8. KEYBOARD HINTS BAR                                       │
└─────────────────────────────────────────────────────────────┘
```

---

## 1. TOP STATUS BAR (Simplified)
**Lines:** 1459–1468
**Comment:** `{/* ===== STATUS BAR (simplified) ===== */}`
**Purpose:** Minimal header — instrument branding + critical status indicators only

**Elements:**
- **Left:** "38DL+" badge — instrument identifier (Line 1462)
  - `text-[var(--inst-accent)]`, `font-bold`, `text-base`, `tracking-wider`
- **Right:**
  - **CAL Indicator** (Line 1465): Pulsing green badge when `calActive` is true
  - **FRZ Indicator** (Line 1466): Pulsing red badge when `frozen` is true

**What was removed (moved to INFO PANELS BAR):**
- Probe name, type, frequency
- Material name, velocity
- Mode indicators (P-E / A-E-E / M-E-E)
- Gain/Range displays

---

## 2. INFO PANELS BAR (4-Column Expandable Layout)
**Lines:** 1470–1761
**Comment:** `{/* ===== INFO TABS BAR (25% width each, individually expandable) ===== */}`
**Purpose:** Progressive disclosure panels for probe, material, and beam characteristics

**Layout:**
- 4 panels in a horizontal `flex` row
- Each panel `w-1/4` (25% width)
- Independently expandable (not mutually exclusive)
- `border-r border-[var(--inst-border)]` between panels

### Panel 1: PROBE (Lines 1472–1503)

**Header (Lines 1474–1480):**
- Click to toggle `probeExpanded`
- Label: "PROBE"
- Chevron indicator: ▶ (collapsed) / ▼ (expanded)
- Hover effect: `hover:bg-[var(--inst-bg-hover)]`

**Expanded Content (Lines 1481–1501):**
| Field | Lines | Display |
|-------|-------|---------|
| Name | 1484–1485 | Transducer preset name |
| Type | 1487–1491 | DUAL or SE badge (color-coded) |
| Freq | 1493–1495 | Frequency in MHz |
| Size | 1497–1499 | Element size (units-aware: mm or in) |

**Badge styling:**
- DUAL: `bg-[var(--inst-accent)]` with accent text
- SE: `bg-[var(--inst-bg-alt)]` with muted text

### Panel 2: MATERIAL (Lines 1505–1543)

**Header (Lines 1507–1512):**
- Click to toggle `materialExpanded`
- Label: "MATERIAL"
- Chevron indicator

**Expanded Content (Lines 1514–1541):**
| Field | Lines | Display |
|-------|-------|---------|
| Name | 1516–1518 | Material preset name |
| Vel | 1520–1522 | Velocity (m/s or in/µs — units-aware) |
| Thk | 1524–1526 | Thickness (mm or in — units-aware) |
| Coat | 1528–1539 | Toggle button: COAT / NONE |

**Coating Toggle (Lines 1528–1539):**
- Click toggles `isCoated` state
- COAT: `bg-[var(--inst-accent)]` with checkmark (✓)
- NONE: `bg-[var(--inst-bg-alt)]` muted
- Currently visual-only (no calculation effect yet)

### Panel 3: BEAM INFO (Lines 1545–1752)

**Header (Lines 1547–1552):**
- Click to toggle `beamExpanded`
- Label: "BEAM INFO"
- Chevron indicator

**Expanded Content (Lines 1554–1751):**
| Field | Lines | Display | Info Dialog |
|-------|-------|---------|-------------|
| Near Field (NF) | 1556–1634 | Distance in mm/in | ✅ Lines 1565–1633 |
| Beam Spread | 1636–1638 | Angle in degrees | ❌ |
| Wavelength (λ) | 1640–1731 | Length in mm/in | ✅ Lines 1649–1730 |
| K-Value | 1733–1750 | Selector grid | ❌ (controls only) |

**Near Field Info Dialog (Lines 1565–1633):**
- Formula: N = D² × f / (4 × v)
- Fresnel zone characteristics
- Spurious tone bursts explanation
- Measurement implications (unstable within NF)
- Trade-offs (element size vs. NF length)
- Current calculated value (units-aware: Lines 1585, 1587)

**Wavelength Info Dialog (Lines 1649–1730):**
- Formula: λ = v / f
- Flaw detection regions:
  - Rayleigh (d < λ/2): Minimal reflection
  - Stochastic (λ/2 < d < λ): Partial reflection
  - Geometric (d > λ): Strong reflection
- Practical guidelines (frequency vs. resolution vs. penetration)
- Current calculated value (units-aware: Lines 1668, 1669, 1689)

**K-Value Selector (Lines 1733–1750):**
- 2×2 grid of buttons
- 4 presets:
  | K | Label | Beam Edge Definition |
  |---|-------|---------------------|
  | 0.44 | -3 dB | Half-power edge |
  | 0.51 | -6 dB | Common industry standard |
  | 0.88 | -12 dB | Extended beam edge |
  | 1.22 | -20 dB | Full beam (null-to-null) |
- Active button: `bg-[var(--inst-accent)]` highlighted
- Formula: sin(θ) = K × λ / D
- Updates `beamSpreadKValue` state → recalculates `beamInfo.beamSpread`

### Panel 4: PLACEHOLDER (Lines 1755–1760)
- Reserved for future features
- Empty background panel
- Candidates: display settings, probe advanced settings, measurement statistics

---

## 3. THICKNESS READOUT PANEL
**Lines:** 1763–1788
**Comment:** `{/* ===== THICKNESS READOUT ===== */}`
**Purpose:** Large primary measurement display

**Left Side:**
- **Main Reading** (Lines 1766–1768): Large thickness value
  - Color-coded by stability:
    - Stable: `text-[var(--inst-readout-stable)]` (green)
    - Unstable: `text-[var(--inst-readout-unstable)]` (amber)
    - Lost signal: `text-[var(--inst-readout-los)]` (red)
- **Unit Label** (Line 1769): "mm" or "in"

**Right Side:**
- **Stability Badge** (Lines 1773–1775): STABLE / UNSTABLE / LOST SIGNAL
- **Amp Display** (Lines 1776–1779): Current amplitude % or "OL" (overload)
- **Echo-Echo Status** (Lines 1781–1786): Shows when in A-E-E or M-E-E mode

---

## 4. A-SCAN DISPLAY
**Lines:** 1790–1809
**Comment:** `{/* ===== A-SCAN (PRIMARY DISPLAY) ===== */}`
**Component:** `<AScanDisplay />`
**Purpose:** Primary oscilloscope waveform visualization (flex-grows to fill space)

**Key Props:**
| Prop | Line | Value |
|------|------|-------|
| `waveform` | — | RF signal array |
| `gateA` | — | Gate A config (when enabled) |
| `gateB` | — | Gate B config (when in echo-echo mode) |
| `frozen` | — | Display freeze state |
| `units` | 1807 | Global units (mm/in) |
| `showInitialPulse` | — | `{!isDualElement}` — hides IP for dual probes |
| `rectification` | — | Current rectification mode |

**Displays:**
- Waveform trace (teal/cyan)
- Gate A (gold/amber — always when enabled)
- Gate B (blue — echo-echo modes only)
- Grid lines (graticule)
- Initial pulse label "IP" (single-element probes only)
- Peak markers

### 4A. A-SCAN STATUS BAR (Built into AScanDisplay component)
**Location:** `components/ascan-display.tsx` lines 1590–1806
**Position:** Bottom edge of A-scan canvas
**Purpose:** Measurement parameters and status indicators

**Left Side (Settings):**
- Range Badge (mm/in)
- Delay Badge (μs)
- Velocity Badge (m/s)
- SNR Badge (dB — green >20dB, amber >12dB, red <12dB)

**Right Side (Status Indicators):**
- TCG Badge (Time-Corrected Gain enabled)
- DAC Badge (Distance Amplitude Correction active)
- ZOOM Badge (zoom mode and factor)
- REJ Badge (reject level %)
- Rectification Badge (RF / HALF+ / FULL)
- Amplitude Scale Badge (%FSH or dB)
- Gain Badge (current gain in dB)

**Note:** Rendered by AScanDisplay component, not by the thickness page.

---

## 5A. CALIBRATION PANEL (When Calibrating)
**Lines:** 1812–1956
**Comment:** `{/* ===== CALIBRATION PANEL ===== */}`
**Visibility:** Only when `calActive && calState.mode`

**Header (Lines 1815–1825):**
- Mode label: CALIBRATION > SELECT BLOCK / DO ZERO / CAL VEL / CAL ZERO / COMPLETE
- EXIT button

**Content:**
- Gain Control Row (Lines 1829–1843): +/- buttons with current value
- Block SVG Visualization (Lines 1844–1856): Visual representation of steps
- Instruction Text (Lines 1912–1914)
- Echo Status Row (Lines 1917–1930): Stability and amplitude
- Captured Values Grid (Lines 1933–1953): TOF, delay, velocity, zero offset

**Helper Components:**
- `CalValue()`: Lines 2062–2072 — label/value/unit display row
- `CalBlockSVG()`: Lines 2075–2146 — SVG block step visualization

---

## 5B. PARAMETER PANEL (When Menu Open, Not Calibrating)
**Lines:** 1958–1997
**Comment:** `{/* ===== PARAMETER PANEL ===== */}`
**Visibility:** Only when `showParams` (menu open)

**Header (Lines 1962–1973):**
- Breadcrumb: Menu path (e.g., "SETUP > MEAS > MODE")
- Back/Close button (context-aware)

**Content (Lines 1976–1995):**
- Scrollable parameter list (maxHeight: 180)
- Each row: label, value, unit
- Selected parameter: accent border + background, arrow indicators (◀ ▶)
- Adjusted via arrow keys (Up/Down=select, Left/Right=adjust, Shift=fine)

---

## 6. SOFTKEY BAR
**Lines:** 1999–2017
**Comment:** `{/* ===== SOFTKEY BAR ===== */}`
**Purpose:** 4 programmable function keys (thickness gauge simplified menu)

**Normal Mode Keys:**
1. **GAIN** — Gain value + step selector
2. **RANGE** — Discrete range presets
3. **MEAS** — Measurement submenus (Mode, Res, Rate, Blank, Rect)
4. **SETUP** — Configuration submenus (Probe, Cal, Units)

**Calibration Mode Keys:**
1. 5-STEP (select 5-step calibration block)
2. 4-STEP (select 4-step calibration block)
3. TIPSEY (select Tipsey calibration block)
4. (varies by calibration stage)

**Visual States:**
- Active: `bg-[var(--inst-accent)]`, bottom border highlight
- Inactive: Normal text
- Disabled/Empty: Grayed out

---

## 7. QUICK PARAMS BAR
**Lines:** 2019–2030
**Comment:** `{/* ===== QUICK STATUS BAR ===== */}`
**Visibility:** Only when `!menuOpen && !calActive`
**Purpose:** At-a-glance view of 5 key parameters

**Displays (5-column grid):**
| # | Label | Line | Value |
|---|-------|------|-------|
| 1 | Gain | 2023 | Current gain in dB |
| 2 | Range | 2024 | Range in mm/in (units-aware) |
| 3 | Vel | 2025 | Velocity in m/s or in/µs (units-aware) |
| 4 | PRF | 2026 | Pulse repetition frequency in Hz |
| 5 | Mode | 2027 | P-E / A-E-E / M-E-E |

**Helper Component:**
- `QuickParam()`: Lines 2049–2059 — label/value/unit column layout

---

## 8. KEYBOARD HINTS BAR
**Lines:** 2032–2040
**Comment:** `{/* ===== KEY HINTS ===== */}`
**Purpose:** Contextual keyboard shortcut reference

**Calibration Mode (Line 2035):**
`1-7 Softkeys | ↑↓ Step | ←→ Thickness | Shift=Fine | G/g Gain | ESC Exit | F Freeze`

**Normal Mode (Line 2037):**
`1-7 Softkeys | ↑↓ Select | ←→ Adjust | Shift=Fine | G/g Gain | ESC Back | F Freeze`

**Right Side (Line 2039):**
- Wave mode indicator: L-wave or S-wave

---

## State Variables Summary

**Lines 390–427 (component body)**

### UI State
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `probeExpanded` | 418 | `boolean` | `false` | PROBE panel toggle |
| `materialExpanded` | 419 | `boolean` | `false` | MATERIAL panel toggle |
| `beamExpanded` | 420 | `boolean` | `false` | BEAM INFO panel toggle |
| `isCoated` | 421 | `boolean` | `false` | Coating status toggle |
| `beamSpreadKValue` | 422 | `number` | `1.22` | K-Value for beam spread |
| `wavelengthDialogOpen` | — | `boolean` | `false` | Wavelength info dialog |
| `nearFieldDialogOpen` | — | `boolean` | `false` | Near Field info dialog |
| `resolution` | — | `number` | `0.01` | Measurement resolution (mm) |

### Beam Calculation (useMemo)
**Lines:** 522–535

```
beamInfo = useMemo(() => {
  wavelength = calculateWavelength(freq, velocity)
  beamSpread = asin(beamSpreadKValue * wavelength / elementSize) * 180/π
  nearField = calculateNearField(elementSize, freq, velocity)
}, [elementSize, freq, velocity, beamSpreadKValue])
```

---

## Constants

### K-Value Presets (Lines 104–105)
```
K_VALUES = [0.44, 0.51, 0.88, 1.22]
K_VALUE_LABELS = ["-3 dB", "-6 dB", "-12 dB", "-20 dB"]
```

### Transducer Presets (Lines 71–79)
7 probes: D790-SM 5MHz, D791 10MHz, D797-SM 7.5MHz (dual), M2017 2.25MHz, M1036 4MHz, V260-SM 15MHz, M1020 1MHz (single)

### Material Presets (Lines 56–65)
8 materials: Carbon Steel, Stainless 304, Aluminum, Copper, Titanium, Cast Iron, HDPE, Glass

---

## Color/Style Variables

All UI uses CSS variables from `app/globals.css`:

**Backgrounds:**
- `--inst-bg` — Main background
- `--inst-bg-alt` — Alternate/header background
- `--inst-bg-panel` — Panel background
- `--inst-bg-inset` — Inset/sunken areas
- `--inst-bg-hover` — Hover state

**Text:**
- `--inst-text` — Primary text
- `--inst-text-secondary` — Secondary text
- `--inst-text-muted` — Muted/hint text
- `--inst-accent` — Accent color (teal)
- `--inst-accent-bright` — Bright accent

**Readout States:**
- `--inst-readout-stable` — Green (stable reading)
- `--inst-readout-unstable` — Amber (unstable reading)
- `--inst-readout-los` — Red (lost signal)
- `--inst-stable-bg` — Stable background
- `--inst-unstable-bg` — Unstable background
- `--inst-los-bg` — Lost signal background

**Borders:**
- `--inst-border` — Main border
- `--inst-border-subtle` — Subtle border
- `--inst-accent-border` — Accent border

---

## Usage Examples

### Referring to elements:
- "Change the background color of the **TOP STATUS BAR**"
- "Add a new field to the **PROBE panel** in the **INFO PANELS BAR**"
- "Adjust the **SOFTKEY BAR** button spacing"
- "Modify the **BEAM INFO panel** K-Value layout"
- "Update the **CALIBRATION PANEL** header"
- "Change the **A-SCAN DISPLAY** grid color"
- "Add a new panel in the **INFO PANELS BAR** placeholder slot"

### Referring to sub-elements:
- "Change the **38DL+ badge** in the **TOP STATUS BAR**"
- "Modify the **Main Reading** size in the **THICKNESS READOUT PANEL**"
- "Update the **K-Value Selector** in the **BEAM INFO panel**"
- "Edit the **Wavelength Info Dialog** in the **BEAM INFO panel**"
- "Change the **Coating Toggle** in the **MATERIAL panel**"
- "Modify the **Block SVG Visualization** in the **CALIBRATION PANEL**"

---

**Created:** 2026-02-10
**Updated:** 2026-02-10 (UI restructuring: removed beam info bar, added 4-column info panels, K-Value, Info dialogs)
**File:** `C:\Users\steve\OneDrive\Dev\VSCode\ultrasonic-testing-ui\THICKNESS-PAGE-UI-REFERENCE.md`
