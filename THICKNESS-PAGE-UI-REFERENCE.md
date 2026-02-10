# Thickness Page UI Element Reference

Use these labels when discussing specific parts of the thickness page.

**File:** `app/thickness/page.tsx` (2,146 lines)
**Last Updated:** 2026-02-10

---

## Main Layout (Top to Bottom)

```
+-------------------------------------------------------------+
| 1. TOP STATUS BAR (TG badge + CAL/FRZ indicators)           |
+------------+------------+------------+----------------------+
| 2. INFO PANELS BAR (4 columns @ 25% each, independently     |
|    expandable)                                               |
| [PROBE >>] |[MATERIAL>>]|[BEAM INFO>>]|[  placeholder  ]   |
+------------+------------+------------+----------------------+
| 3. THICKNESS READOUT PANEL (large reading + stability)       |
+-------------------------------------------------------------+
|                                                              |
| 4. A-SCAN DISPLAY (primary waveform visualization)           |
|    (flex-grows to fill available space)                      |
|                                                              |
+-------------------------------------------------------------+
| 5. CALIBRATION PANEL (when calibrating)                      |
|    OR                                                        |
|    PARAMETER PANEL (when menu open)                          |
+-------------------------------------------------------------+
| 6. SOFTKEY BAR (7 keys: GAIN RANGE PULSER RCVR BEAM MEAS   |
|    SETUP)                                                    |
+-------------------------------------------------------------+
| 7. QUICK PARAMS BAR (when menu closed, not calibrating)      |
+-------------------------------------------------------------+
| 8. KEYBOARD HINTS BAR                                        |
+-------------------------------------------------------------+
```

**Root Container (Line 1457):**
`flex flex-col h-full bg-[var(--inst-bg)] text-[var(--inst-text)] font-mono select-none overflow-hidden`

---

## 1. TOP STATUS BAR (Simplified)
**Lines:** 1459-1468
**Comment:** `{/* ===== STATUS BAR (simplified) ===== */}`
**Purpose:** Minimal header -- instrument branding + critical status indicators only
**CSS:** `flex-shrink-0 flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-alt)] border-b border-[var(--inst-border)] text-[11px]`

**Elements:**
- **Left:** "Thickness Gauge" badge -- instrument identifier (Line 1462)
  - `text-[var(--inst-accent)]`, `font-bold`, `text-base`, `tracking-wider`
- **Right:**
  - **CAL Indicator** (Line 1465): Pulsing green badge when `calActive` is true
    - `px-2 py-0.5 rounded bg-[var(--inst-stable-bg)] text-[var(--inst-accent)] font-bold animate-pulse`
  - **FRZ Indicator** (Line 1466): Pulsing red badge when `frozen` is true
    - `px-2 py-0.5 rounded bg-[var(--inst-error-bg)] text-[var(--inst-error)] font-bold animate-pulse`

**What was removed (moved to INFO PANELS BAR):**
- Probe name, type, frequency
- Material name, velocity
- Mode indicators (P-E / A-E-E / M-E-E)
- Gain/Range displays

---

## 2. INFO PANELS BAR (4-Column Expandable Layout)
**Lines:** 1470-1761
**Comment:** `{/* ===== INFO TABS BAR (25% width each, individually expandable) ===== */}`
**Purpose:** Progressive disclosure panels for probe, material, and beam characteristics
**CSS:** `flex-shrink-0 flex border-b border-[var(--inst-border)]`

**Layout:**
- 4 panels in a horizontal `flex` row
- Each panel `w-1/4` (25% width)
- Independently expandable (not mutually exclusive)
- `border-r border-[var(--inst-border)]` between panels

### Panel 1: PROBE (Lines 1472-1503)

**Header (Lines 1474-1480):**
- Click to toggle `probeExpanded`
- Label: "PROBE"
- Chevron indicator: >> (collapsed) / v (expanded)
- Hover effect: `hover:bg-[var(--inst-hover)]`
- Header CSS: `w-full flex items-center justify-between px-3 py-1.5 bg-[var(--inst-bg-panel)] hover:bg-[var(--inst-hover)] transition-colors text-[11px] font-bold text-[var(--inst-text-muted)]`

**Expanded Content (Lines 1481-1501):**
- Container: `px-3 py-2 bg-[var(--inst-bg-inset)] text-[10px] space-y-1`

| Field | Lines | Display | Source |
|-------|-------|---------|--------|
| Name | 1484-1485 | Transducer preset name | `TRANSDUCER_PRESETS[probePresetIdx]?.name` |
| Type | 1487-1491 | DUAL or SE badge (color-coded) | `isDualElement` boolean |
| Freq | 1493-1495 | Frequency in MHz | `transducer.frequency` |
| Size | 1497-1499 | Element size (units-aware: mm or in) | `toDisplay(transducer.elementSize)` |

**Badge styling:**
- DUAL: `bg-[var(--inst-accent-15)] text-[var(--inst-accent)]`
- SE: `bg-[var(--inst-tag-bg)] text-[var(--inst-text-muted)]`

### Panel 2: MATERIAL (Lines 1505-1543)

**Header (Lines 1507-1512):**
- Click to toggle `materialExpanded`
- Label: "MATERIAL"
- Chevron indicator
- Same CSS pattern as PROBE header

**Expanded Content (Lines 1514-1541):**
- Container: `px-3 py-2 bg-[var(--inst-bg-inset)] text-[10px] space-y-1`

| Field | Lines | Display | Source |
|-------|-------|---------|--------|
| Name | 1516-1518 | Material preset name | `MATERIAL_PRESETS[materialPresetIdx]?.name` |
| Vel | 1520-1522 | Velocity (m/s or in/us -- units-aware) | `velDisplay` (m/s or material.velocity/25400) |
| Thk | 1524-1526 | Thickness (mm or in -- units-aware) | `toDisplay(material.thickness)` |
| Coat | 1528-1539 | Toggle button: COAT / NONE | `isCoated` state |

**Coating Toggle (Lines 1528-1539):**
- Click toggles `isCoated` state
- COAT: `bg-[var(--inst-accent-15)]` with accent text
- NONE: `bg-[var(--inst-tag-bg)]` muted
- Currently visual-only (no calculation effect yet)

### Panel 3: BEAM INFO (Lines 1545-1752)

**Header (Lines 1547-1552):**
- Click to toggle `beamExpanded`
- Label: "BEAM INFO"
- Chevron indicator

**Expanded Content (Lines 1554-1751):**
- Container: `px-3 py-2 bg-[var(--inst-bg-inset)] text-[10px] space-y-1.5`

| Field | Lines | Display | Info Dialog | Source |
|-------|-------|---------|-------------|--------|
| Near Field (NF) | 1556-1634 | Distance in mm/in | Yes (Lines 1565-1633) | `beamInfo.nearField` |
| Beam Spread | 1636-1638 | Angle in degrees | No | `beamInfo.beamSpread` |
| Wavelength (l) | 1640-1731 | Length in mm/in | Yes (Lines 1649-1730) | `beamInfo.wavelength` |
| K-Value | 1733-1750 | Selector grid | No (controls only) | `beamSpreadKValue` |

**Info Icon Buttons:** Both NF and Wavelength have an `<Info>` icon (lucide-react) that opens a Dialog.
- Icon CSS: `ml-auto text-[var(--inst-accent)] hover:text-[var(--inst-accent-bright)] transition-colors`
- Icon size: `w-3 h-3`

**Near Field Info Dialog (Lines 1565-1633):**
- Component: `<Dialog>` from shadcn/ui wrapping `<DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">`
- State: `nearFieldDialogOpen` / `setNearFieldDialogOpen`
- Formula: N = D^2 * f / (4 * v)
- Sections: Formula + current calculation, Spurious Tone Bursts, Effects on Testing, Far Field, Practical Guidelines
- Current calculated value (units-aware: Lines 1585, 1587)
- Trade-offs (element size vs. NF length)

**Wavelength Info Dialog (Lines 1649-1730):**
- Component: Same Dialog pattern
- State: `wavelengthDialogOpen` / `setWavelengthDialogOpen`
- Formula: l = v / f
- Sections: Formula + current calculation, Flaw Sizing, What Can Be Detected, Frequency Trade-offs, Beam Characteristics, Practical Guidelines
- Flaw detection regions:
  - Rayleigh (d < l/10): Minimal reflection, d^6 dependency
  - Stochastic (l/10 < d < l): Complex phase, grain scattering
  - Geometric (d > l): Geometric reflection
- l/2 Rule: minimum detectable flaw size
- Current calculated value (units-aware: Lines 1668, 1669, 1689)
- Trade-off cards: Green card (high freq advantages/disadvantages), Amber card (low freq advantages/disadvantages)

**K-Value Selector (Lines 1733-1750):**
- Separated by: `border-t border-[var(--inst-border-subtle)] pt-1.5 mt-1.5`
- Layout: `grid grid-cols-2 gap-1` (2x2 grid of buttons)
- 4 presets:
  | K | Label | Beam Edge Definition |
  |---|-------|---------------------|
  | 0.44 | -3 dB | Half-power edge |
  | 0.51 | -6 dB | Common industry standard |
  | 0.88 | -12 dB | Extended beam edge |
  | 1.22 | -20 dB | Full beam (null-to-null) |
- Active button: `bg-[var(--inst-accent-15)] text-[var(--inst-accent)]`
- Inactive button: `bg-[var(--inst-tag-bg)] text-[var(--inst-text-muted)] hover:bg-[var(--inst-hover)]`
- Button text size: `text-[8px] font-bold`
- Formula: sin(theta) = K * l / D
- Updates `beamSpreadKValue` state -> recalculates `beamInfo.beamSpread`

### Panel 4: PLACEHOLDER (Lines 1755-1760)
- Reserved for future features
- Empty background panel (`bg-[var(--inst-bg-panel)]`)
- Candidates: display settings, probe advanced settings, measurement statistics

---

## 3. THICKNESS READOUT PANEL
**Lines:** 1763-1788
**Comment:** `{/* ===== THICKNESS READOUT ===== */}`
**Purpose:** Large primary measurement display
**CSS:** `flex-shrink-0 flex items-baseline justify-between px-4 py-2 bg-[var(--inst-bg-panel)] border-b border-[var(--inst-border)]`

**Left Side:**
- **Main Reading** (Lines 1766-1768): Large thickness value
  - CSS: `text-4xl font-bold tabular-nums tracking-tight`
  - Color-coded by stability:
    - Stable: `text-[var(--inst-readout-stable)]` (green)
    - Unstable: `text-[var(--inst-readout-unstable)]` (amber)
    - Lost signal: `text-[var(--inst-readout-los)]` (red)
  - Shows "---" when no echo detected (`!thkMeas.stable`)
  - Value source: `toDisplay(displayThk)` formatted to `decimals` decimal places
  - `displayThk` = E-E measurement if valid AND in E-E mode, otherwise P-E measurement
- **Unit Label** (Line 1769): "mm" or "in"
  - CSS: `text-lg text-[var(--inst-text-muted)]`

**Right Side:**
- **Stability Badge** (Lines 1773-1775): STABLE / UNSTABLE / LOS
  - CSS: `px-1.5 py-0.5 rounded-sm font-bold` + color-coded backgrounds
  - STABLE: `bg-[var(--inst-stable-bg)] text-[var(--inst-accent)]`
  - UNSTABLE: `bg-[var(--inst-unstable-bg)] text-[var(--inst-warning)]`
  - LOS: `bg-[var(--inst-los-bg)] text-[var(--inst-readout-los)]`
- **Amp Display** (Lines 1776-1779): Current amplitude % or "OL" (overload at >110%)
  - Source: `currentAmpPct` (gate A reading if triggered, else waveform peak scan)
  - Overload: `text-[var(--inst-error)] font-bold` "OL"
  - Normal: `text-[var(--inst-text-secondary)]` "{value}%"
- **Echo-Echo Status** (Lines 1781-1786): Shows when in A-E-E or M-E-E mode
  - Only rendered when `measMode === "auto-ee" || measMode === "manual-ee"`
  - Mode badge: `bg-[var(--inst-warning-bg)] text-[var(--inst-warning)] font-bold`
  - Status: ACTIVE (when `eeThk.valid`) or NO ECHO

---

## 4. A-SCAN DISPLAY
**Lines:** 1790-1809
**Comment:** `{/* ===== A-SCAN (PRIMARY DISPLAY) ===== */}`
**Component:** `<AScanDisplay />` from `@/components/ascan-display`
**Purpose:** Primary oscilloscope waveform visualization (flex-grows to fill space)
**Container CSS:** `flex-1 min-h-0`

**Key Props:**
| Prop | Line | Value | Source |
|------|------|-------|--------|
| `waveform` | 1793 | Rectified signal array | `waveform` (rectified cleanWaveform) |
| `signal` | 1794 | Full signal config | `signal` state |
| `gateA` | 1795 | Gate A config (when enabled) | `gateA.enabled ? gateA : undefined` |
| `gateB` | 1796 | Gate B config (echo-echo modes + enabled) | Enabled only when `(measMode === "auto-ee" || "manual-ee") && gateB.enabled` |
| `gateAMeasurement` | 1797 | Gate A measurement results | `gateAMeas` (from `measureGate`) |
| `gateBMeasurement` | 1798 | Gate B measurement results | `gateBMeas` (from `measureGate`) |
| `frozen` | 1799 | Display freeze state | `frozen` state |
| `peakHold` | 1800 | `false` | Always false |
| `rectification` | 1801 | Current rectification mode | `signal.rectification` |
| `effectiveVelocity` | 1802 | Calculated velocity | `effectiveVelocity` (via `getVelocity`) |
| `units` | 1803 | Global units (mm/in) | `units` state |
| `rejectLevel` | 1804 | Signal reject level | `signal.reject` |
| `displayMode` | 1805 | Display mode (normal/peak-memory/etc) | `signal.displayMode` |
| `gridStyle` | 1806 | `"lines"` | Always "lines" |
| `showInitialPulse` | 1807 | `{!isDualElement}` -- hides IP for dual probes | `!isDualElement` |

**Displays:**
- Waveform trace (teal/cyan)
- Gate A (gold/amber -- always when enabled)
- Gate B (blue -- echo-echo modes only)
- Grid lines (graticule)
- Initial pulse label "IP" (single-element probes only)
- Peak markers

### 4A. A-SCAN STATUS BAR (Built into AScanDisplay component)
**Location:** `components/ascan-display.tsx`
**Position:** Bottom edge of A-scan canvas
**Purpose:** Measurement parameters and status indicators

**Left Side (Settings):**
- Range Badge (mm/in)
- Delay Badge (us)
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

**Note:** Rendered by AScanDisplay component, not by the thickness page.

---

## 5A. CALIBRATION PANEL (When Calibrating)
**Lines:** 1811-1956
**Comment:** `{/* ===== CALIBRATION PANEL (replaces parameter panel when calActive) ===== */}`
**Visibility:** Only when `calActive && calState.mode`
**Container CSS:** `flex-shrink-0 bg-[var(--inst-bg-panel)] border-t-2 border-[var(--inst-accent-border)]`
**Max Height:** 320px (style attribute)

**Header (Lines 1815-1825):**
- CSS: `flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]`
- Mode label: `CALIBRATION > SELECT BLOCK / DO ZERO / CAL VEL / CAL ZERO / COMPLETE`
  - CSS: `text-xs text-[var(--inst-accent)] font-bold tracking-wider`
  - Source: `calModeLabel[calState.mode]`
- X EXIT button
  - CSS: `text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold`

**Content (Lines 1827-1954):**
- Container: `overflow-y-auto px-4 py-2 space-y-2` with `maxHeight: 280px`

### Gain Control Row (Lines 1829-1844)
- Container: `flex items-center justify-between bg-[var(--inst-bg-alt)] rounded px-3 py-1.5`
- `-` / `+` buttons with current gain value in dB
- Button CSS: `w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold`
- Value display: `text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums w-14 text-center`
- Adjustment: +/- 2 dB per click, clamped 0-110

### Block Name Display (Lines 1847-1849)
- Shows current block: "Block: {name}"
- CSS: `text-xs text-[var(--inst-text-muted)]`
- Name in: `text-[var(--inst-text-secondary)] font-bold`

### SVG Block Visualization (Lines 1852-1856)
- `<CalBlockSVG>` component showing step heights (see Sub-Components section)
- Props: `block={calBlock}`, `activeStep={activeStepIdx}`, `units={units}`
- Active step highlighted with pulsing dot

### Editable Thickness Section (Lines 1858-1909)
- Visible during DO ZERO, CAL VEL, CAL ZERO (not select-block or done)
- **Step indicator** (Lines 1870-1873): shows current step number + label with up/down hint
  - Format: ">> Step N: {label} (arrows to change)"
  - CSS: `text-[10px] text-[var(--inst-text-muted)]`
- **Thickness editor row** (Lines 1875-1906):
  - Container: `flex items-center justify-between bg-[var(--inst-accent-10)] rounded px-3 py-1.5 border border-[var(--inst-accent-border)]`
  - Label changes by mode:
    - DO ZERO thin: "THIN THK"
    - DO ZERO thick: "THICK THK"
    - CAL VEL: "VEL THK"
    - CAL ZERO: "ZERO THK"
  - Label CSS: `text-[11px] text-[var(--inst-accent)] font-bold`
  - Left/Right arrow buttons for manual adjustment (+/- 0.001"/0.1mm per click)
  - Numeric input field:
    - CSS: `w-20 text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums text-center bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] rounded px-1 py-0.5`
    - `onKeyDown={(e) => e.stopPropagation()}` — stops keyboard event propagation to prevent instrument shortcuts
    - Converts between display units and internal mm storage
  - Unit label

### Instruction Text (Lines 1912-1914)
- Context-aware instruction string from `getCalInstruction()` (Lines 828-858)
- CSS: `text-xs text-[var(--inst-text)] leading-relaxed`

**Instruction text by calibration mode:**
| Mode | State | Instruction |
|------|-------|-------------|
| select-block | -- | "Select a calibration block, then press DO ZERO to begin." |
| do-zero | thin, not captured | "Couple probe on THIN step. Up/Down select step, Left/Right fine-tune thickness. Press CAPTURE when stable." |
| do-zero | thin, captured | "Thin captured. Press THICK to switch, or recapture." |
| do-zero | thick, not captured | "Couple probe on THICK step..." |
| do-zero | thick, captured | "Both captured. Press ACCEPT to compute probe delay." |
| cal-vel | not captured | "Couple probe on step... Press CAPTURE to calibrate velocity." |
| cal-vel | captured | "Velocity refined. Press ACCEPT to continue." |
| cal-zero | not captured | "Couple probe on step... Press CAPTURE for zero offset." |
| cal-zero | captured | "Zero offset computed. Press ACCEPT to finish." |
| done | -- | "Calibration complete. Press APPLY to save, REDO to repeat, or EXIT to discard." |

### Echo Status Row (Lines 1917-1930)
- Visible during active measurement steps (not select-block or done)
- Container: `flex items-center gap-4 text-[11px]`
- **Echo status**: STABLE / UNSTABLE / NO ECHO
  - STABLE (captured + stable): `text-[var(--inst-accent)]` + pulsing dot (Unicode solid circle)
  - UNSTABLE (captured, not stable): `text-[var(--inst-warning)]`
  - NO ECHO (not captured): `text-[var(--inst-readout-los)]`
  - Source: `echoStability` (from `isEchoCaptured()` in ut-calibration.ts)
- **Amplitude display**: percentage or OL
  - Source: `echoStability.averageAmplitude`
  - OL threshold: >110%

### Captured Values Grid (Lines 1933-1953)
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
**Lines:** 1958-1997
**Comment:** `{/* ===== PARAMETER PANEL (visible, readable when menu open) ===== */}`
**Visibility:** Only when `showParams` (`!calActive && menuOpen && params.length > 0`)
**Container CSS:** `flex-shrink-0 bg-[var(--inst-bg-panel)] border-t-2 border-[var(--inst-accent-border)]`
**Max Height:** 220px (style attribute)

**Header (Lines 1962-1973):**
- CSS: `flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]`
- Breadcrumb: Menu path (e.g., "SETUP > MATERIAL")
  - Source: `breadcrumb` = `setupSub ? "SETUP > ${setupSub.toUpperCase()}" : activeMenu`
  - CSS: `text-xs text-[var(--inst-accent)] font-bold tracking-wider`
- Back/Close button (context-aware: BACK when in setupSub, CLOSE otherwise)
  - BACK: `<- BACK` (sets `setupSub=null`, resets `paramIdx`)
  - CLOSE: `X CLOSE` (sets `activeMenu=null`, resets `paramIdx`)

**Content (Lines 1976-1995):**
- Scrollable parameter list: `overflow-y-auto` with `maxHeight: 180px`
- Each row (Lines 1978-1994):
  - Clickable: `onClick={() => setParamIdx(i)}`
  - Selected: `bg-[var(--inst-accent-10)] border-l-[var(--inst-accent)] text-[var(--inst-accent-bright)]`
  - Unselected: `border-l-transparent text-[var(--inst-text-secondary)] hover:bg-[var(--inst-hover)]`
  - Border: `border-l-3` (3px left border for selection indicator)
  - Arrow indicators: `< >` shown when `i === paramIdx`
  - Label: `text-sm font-medium`
  - Value: `text-sm font-bold tabular-nums`
  - Unit: `text-xs text-[var(--inst-text-muted)]`

### Parameter Lists by Menu

**GAIN (Line 1347-1349):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Gain | dB | `signal.gain` | +/- 2 dB (fine: 0.5 dB) |

**RANGE (Lines 1350-1352):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Range | mm/in | `toDisplay(signal.range)` | +/- 10mm/1" (fine: 1mm/0.1") |

**PULSER (Lines 1353-1362):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Pulser Mode | -- | `signal.pulserMode` | SPIKE / SQUARE-WAVE toggle |
| Voltage | V | `signal.pulserVoltage` | +/- 100V (100-400) |
| Energy | -- | `signal.pulserEnergy` | LOW / MEDIUM / HIGH cycle |
| Damping | % | `transducer.damping * 100` | +/- 5% (0-100) |
| PRF | Hz | `signal.prf` | +/- 100 Hz (fine: 10 Hz) |
| Impedance | ohm | `signal.pulserImpedance` | 50 / 75 toggle |

**RCVR (Lines 1363-1372):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Rectification | -- | `signal.rectification` | RF / HALF+ / FULL cycle |
| Filter | -- | `signal.filter` | OFF / BROADBAND / 1-5MHz / 2-10MHz / 5-15MHz |
| Filter Low | MHz | `signal.filterLow` | +/- 0.5 (fine: 0.1) |
| Filter High | MHz | `signal.filterHigh` | +/- 0.5 (fine: 0.1) |
| Reject | % | `signal.reject` | +/- 1% (0-80) |
| Noise Floor | % | `signal.noiseFloor * 100` | +/- 0.5% |

**BEAM (Lines 1373-1383):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Frequency | MHz | `transducer.frequency` | +/- 0.5 (fine: 0.1) |
| Element Size | mm/in | `toDisplay(transducer.elementSize)` | +/- 1mm (fine: 0.5mm) |
| Bandwidth | -- | `transducer.bandwidth` | NARROW / MEDIUM / WIDE cycle |
| Wave Mode | -- | `transducer.waveMode` | LONG / SHEAR toggle |
| Near Field | mm/in | `toDisplay(beamInfo.nearField)` | Read-only display |
| Beam Spread | deg | `beamInfo.beamSpread` | Read-only display |
| Wavelength | mm/in | `toDisplay(beamInfo.wavelength)` | Read-only display |

**MEAS (Manual E-E mode only, Lines 1384-1393):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Gate A Start | us | `gateA.start` | +/- 1 (fine: 0.1) |
| Gate A Width | us | `gateA.width` | +/- 1 (fine: 0.1) |
| Gate A Thresh | % | `gateA.threshold` | +/- 5% (fine: 1%) |
| Gate B Start | us | `gateB.start` | +/- 1 (fine: 0.1) |
| Gate B Width | us | `gateB.width` | +/- 1 (fine: 0.1) |
| Gate B Thresh | % | `gateB.threshold` | +/- 5% (fine: 1%) |

**SETUP > Material (Lines 1395-1403):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Material | -- | `MATERIAL_PRESETS[materialPresetIdx]?.name` | Cycle through 8 presets |
| Velocity | m/s or in/us | `velDisplay` | +/- 10 (fine: 1) |
| Thickness | mm/in | `toDisplay(material.thickness)` | +/- 0.1mm/0.01" (fine: 0.01mm/0.001") |
| Attenuation | dB/mm or dB/in | `material.attenuation` (x25.4 for imperial) | +/- 0.005 |
| Temperature | C | `material.temperature` | +/- 5 (fine: 1) |

**SETUP > Probe (Lines 1404-1408):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Probe Preset | -- | `TRANSDUCER_PRESETS[probePresetIdx]?.name` | Cycle through 7 presets |

**SETUP > Calibration (Lines 1409-1417):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Start Cal Wizard | -- | "PRESS >" (static label) | Press Right to activate |
| Zero Offset | mm/in | `toDisplay(zeroOffset)` | +/- 0.1mm/0.01" (fine: 0.01mm/0.001") |
| Velocity Cal | m/s or in/us | `velDisplay` | +/- 10 (fine: 1) |
| Range | mm/in | `toDisplay(signal.range)` | +/- 10mm/1" (fine: 1mm/0.1") |
| Delay | us | `signal.delay` | +/- 0.1 (fine: 0.01) |

**SETUP > Units (Lines 1418-1420):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Length Units | -- | `units` | Metric (mm) / Imperial (in) toggle |

**SETUP > Display (Lines 1421-1426):**
| Param | Unit | Value Source | Adjustment |
|-------|------|-------------|------------|
| Freeze | -- | `frozen` | ON / OFF toggle |
| Display Mode | -- | `signal.displayMode` | NORMAL / PEAK-MEMORY / PEAK-ENVELOPE / FILL |

---

## 6. SOFTKEY BAR
**Lines:** 1999-2017
**Comment:** `{/* ===== SOFTKEY BAR ===== */}`
**Purpose:** 7 programmable function keys (thickness gauge menu system)
**Container CSS:** `flex-shrink-0 flex border-t border-[var(--inst-border)] bg-[var(--inst-bg-alt)]`

**Button CSS (per key, Line 2006):**
- Base: `flex-1 py-2.5 text-xs font-bold tracking-wide border-r last:border-r-0 border-[var(--inst-border)] transition-colors`
- Empty buttons show non-breaking space (`\u00a0`) and are disabled

**Normal Mode Keys (top-level, Line 1318):**
| # | Key | Label | Action |
|---|-----|-------|--------|
| 1 | GAIN | GAIN | Open gain adjustment |
| 2 | RANGE | RANGE | Open range adjustment |
| 3 | PULSER | PULSER | Pulser parameters |
| 4 | RCVR | RCVR | Receiver parameters |
| 5 | BEAM | BEAM | Beam parameters |
| 6 | MEAS | MEAS | Measurement mode submenu |
| 7 | SETUP | SETUP | Setup submenu |

**MEAS Submenu (Line 1319):**
| # | Label | Action |
|---|-------|--------|
| 1 | P-E | Pulse-Echo mode (closes menu) |
| 2 | A-E-E | Auto Echo-Echo mode (closes menu) |
| 3 | M-E-E | Manual Echo-Echo mode (keeps menu open for gate params) |

**SETUP Submenu (Line 1320):**
| # | Label | Action |
|---|-------|--------|
| 1 | Matl | Material settings |
| 2 | Probe | Probe selection |
| 3 | Cal | Calibration |
| 4 | Units | Unit system |
| 5 | Display | Display settings |

**When a top-level menu is active (GAIN/RANGE/PULSER/RCVR/BEAM):**
Labels revert to the full 7-key set so user can switch between menus (Line 1322).
Pressing the already-active key toggles the menu closed (Line 1306-1307).

**Calibration Mode Keys (Lines 817-825, `getCalSoftkeyLabels`):**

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

**Visual States:**
- Active: `text-[var(--inst-accent-bright)] bg-[var(--inst-accent-15)]`, bottom accent border (`border-b-2 border-b-[var(--inst-accent)]`)
- Inactive: `text-[var(--inst-text)]` with hover effects (`hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] active:bg-[var(--inst-accent-10)]`)
- Disabled/Empty: `text-[var(--inst-hint-text)]`, non-breaking space

**Active Softkey Index Logic (Lines 1325-1337, `getActiveSoftkeyIdx`):**
- No menu: -1 (nothing highlighted)
- MEAS submenu: index matching current `measMode` in `["pe","auto-ee","manual-ee"]`
- SETUP submenu: index matching current `setupSub` in `["material","probe","calibration","units","display"]`
- Other menus: index matching current `activeMenu` in the 7-key array
- Calibration select-block: `calState.blockIdx` (highlights selected block)

---

## 7. QUICK PARAMS BAR
**Lines:** 2019-2030
**Comment:** `{/* ===== QUICK STATUS BAR (when no menu open and not calibrating) ===== */}`
**Visibility:** Only when `!menuOpen && !calActive`
**Purpose:** At-a-glance view of 5 key parameters
**Container CSS:** `flex-shrink-0 bg-[var(--inst-bg-panel)] border-t border-[var(--inst-border)] px-4 py-2`
**Grid:** `grid grid-cols-5 gap-3 text-center`

**Displays (5-column grid):**
| # | Label | Line | Value | Source |
|---|-------|------|-------|--------|
| 1 | Gain | 2023 | Current gain in dB | `signal.gain` |
| 2 | Range | 2024 | Range in mm/in (units-aware) | `toDisplay(signal.range)` |
| 3 | Vel | 2025 | Velocity in m/s or in/us (units-aware) | `velDisplay` |
| 4 | PRF | 2026 | Pulse repetition frequency in Hz | `signal.prf` |
| 5 | Mode | 2027 | P-E / A-E-E / M-E-E | `MEAS_MODE_LABELS[measMode]` |

**Helper Component:**
- `QuickParam()`: Lines 2049-2059 -- label/value/unit column layout (see Sub-Components)

---

## 8. KEYBOARD HINTS BAR
**Lines:** 2032-2040
**Comment:** `{/* ===== KEY HINTS ===== */}`
**Purpose:** Contextual keyboard shortcut reference
**CSS:** `flex-shrink-0 flex items-center justify-between px-4 py-1 bg-[var(--inst-bg-hint)] border-t border-[var(--inst-border-subtle)] text-[10px] text-[var(--inst-hint-text)]`

**Calibration Mode (Line 2035):**
`1-7 Softkeys | Up/Down Step | Left/Right Thickness | Shift=Fine | G/g Gain | ESC Exit | F Freeze`

**Normal Mode (Line 2037):**
`1-7 Softkeys | Up/Down Select | Left/Right Adjust | Shift=Fine | G/g Gain | ESC Back | F Freeze`

**Right Side (Line 2039):**
- Wave mode indicator: L-wave or S-wave
- Source: `transducer.waveMode === "longitudinal" ? "L" : "S"`

---

## Signal Processing Pipeline

The waveform displayed in the A-scan goes through a multi-stage pipeline:

```
generateAScan()  -->  cleanWaveform  -->  applyRectification()  -->  waveform (displayed)
   (raw signal)      (dual-element        (RF/half/full)
                      IP suppression)
```

### Stage 1: Raw Waveform Generation (Line 444-448)
```
rawWaveform = useMemo(() => mounted ? generateAScan(transducer, material, signal, []) : [])
```
- Only generates after hydration (`mounted === true`) to avoid SSR mismatch
- Regenerates on: `transducer`, `material`, `signal`, `updateKey` (PRF tick)
- Returns: `WaveformPoint[]` with `{time, amplitude}` pairs

### Stage 2: Dual Element Cleanup (Lines 451-456)
```
cleanWaveform = useMemo(() => {
  if (!isDualElement) return rawWaveform
  const blankEnd = deadZoneUs * 1.5
  return rawWaveform.map(p => p.time < blankEnd ? {...p, amplitude: 0} : p)
})
```
- Only active for dual-element probes (`isDualElement`)
- Zeros out amplitude within 1.5x dead zone to suppress initial pulse
- Simulates separate TX/RX crystal behavior

### Stage 3: Rectification (Lines 458-461)
```
waveform = useMemo(() => applyRectification(cleanWaveform, signal.rectification))
```
- RF: no change (bipolar signal)
- Half-wave: positive half only
- Full-wave: absolute value (always positive)
- Dual-element probes default to "full-wave"; single-element to "rf"

---

## Measurement Computation

### Primary Thickness (P-E Mode) — Lines 473-493
```
thkMeas = useMemo(() => { ... })
```

**When gate A is triggered (preferred path):**
1. `calculateThickness(gateAMeas.peakTime, effectiveVelocity)` -- converts TOF to thickness
2. Subtract `zeroOffset` (calibration correction)
3. Stability from amplitude: >30% = STABLE, 15-30% = UNSTABLE, <15% = LOS

**Fallback (no gate lock):**
1. Scan entire waveform for max peak after 1us (skip initial pulse)
2. Same thickness calculation
3. Stability from amplitude: echo found if >2% amplitude

**Returns:** `{ thickness, amplitude, stable, stability }`

### Echo-Echo Thickness — Lines 495-500
```
eeThk = useMemo(() => { ... })
```
- Only computed when in auto-ee or manual-ee mode AND both gates triggered
- Formula: `thickness = |gateB.peakTime - gateA.peakTime| * velocity / 2 / 1000`
- Returns: `{ value, valid }`

### Display Thickness Selection — Line 515
```
displayThk = (E-E mode && eeThk.valid) ? eeThk.value : thkMeas.thickness
```

### Current Amplitude — Lines 502-513
```
currentAmpPct = useMemo(() => { ... })
```
- If gate A triggered with >0 amplitude: use `gateAMeas.peakAmplitude`
- Otherwise: scan waveform for max amplitude (skip < 1us)

---

## Unit Conversion System

### Core Converter (Line 516)
```
toDisplay = useCallback((v: number) => units === "in" ? v / 25.4 : v, [units])
```
All internal values stored in mm. `toDisplay()` converts to inches when imperial.

### Display Helpers (Lines 517-523)
| Variable | Value (Imperial) | Value (Metric) | Purpose |
|----------|-----------------|----------------|---------|
| `unitLabel` | "in" | "mm" | Unit suffix |
| `decimals` | 4 | 2 | Thickness decimal places |
| `rangeDec` | 2 | 0 | Range decimal places |
| `velDisplay` | `material.velocity / 25400` | `material.velocity` | Velocity in display units |
| `velUnit` | "in/us" | "m/s" | Velocity unit suffix |
| `velDec` | 4 | 0 | Velocity decimal places |

### Formatting (Lines 96-98)
```
fmt(val: number, dec: number): string  // val.toFixed(dec)
clamp(val: number, min: number, max: number): number  // Math.max/min
```

---

## Effects (useEffect Hooks)

### 1. PRF Update Timer (Lines 872-876)
- Interval: `(1000 / signal.prf) * 50` ms (e.g., 50ms at 1000 Hz PRF)
- Increments `updateKey` to trigger waveform regeneration
- Paused when `frozen`
- Dependencies: `[frozen, signal.prf]`

### 2. Echo Stability Tracking for Calibration (Lines 879-887)
- Appends `gateAMeas.peakAmplitude` to `calState.recentAmplitudes[]` (keeps last 10)
- Only runs during active calibration measurement steps (not select-block or done)
- Fed into `isEchoCaptured()` from ut-calibration.ts to derive `echoStability`

### 3. Gate Auto-Position for Calibration (Lines 890-915)
- Uses `suggestGatePosition(thkMm, velocity, probeDelay)` from ut-calibration.ts
- Positions Gate A where backwall echo is expected for the user-entered thickness
- Sets gate mode to `"first-crossing"` during calibration (lock onto first echo, not max)
- Does NOT override `material.thickness` (separate effect does that)

### 4. Material Thickness Sync for Calibration (Lines 918-940)
- Sets `material.thickness` to the user-editable thickness for the current cal step
- This makes `generateAScan()` produce echoes at the expected position
- Auto-adjusts `signal.range` if echo would be off-screen (range = thickness * 2.5)

### 5. Auto-Gate Tracking (Lines 942-978)
- Runs every waveform update (not when frozen, manual-ee, or calibrating)
- Pipeline: `findEchoPeaks()` -> `computeAutoGates()` -> update gate state
- P-E mode: tracks first echo with Gate A, disables Gate B
- Auto-EE mode: tracks first two echoes with Gates A and B
- EMA smoothing for smooth gate movement
- Holds last position up to 10 cycles when echo lost

### 6. Mode-Switch Reset (Lines 980-994)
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
                      (CAPTURE -> ACCEPT)
                          |
                       cal-zero
                      (CAPTURE -> ACCEPT)
                          |
                        done
                   /     |     \
                APPLY   REDO   EXIT
                  |       |      |
               (saves)  (restart) (discard)
```

### enterCalibration() (Lines 590-620)
1. Saves pre-cal state: thickness, gateA, gain, noiseFloor
2. Lowers noise floor to 0.005 (quieter baseline)
3. Auto-adjusts gain: targets first backwall at ~80% FSH
4. Sets `calActive = true`, mode = "select-block"
5. Closes any open menus

### exitCalibration() (Lines 623-634)
1. Restores saved thickness, gateA, gain, noiseFloor
2. Sets `calActive = false`, resets calState

### applyCalibration() (Lines 637-665)
1. Applies computed velocity to material
2. Applies computed probe delay to signal
3. Applies computed zero offset
4. Restores pre-cal thickness/gate/gain/noiseFloor
5. Keeps the computed delay

### calCapture() (Lines 668-700)
- **do-zero thin:** Stores `peakTime` as `zeroThinTOF`, switches to thick target
- **do-zero thick:** Computes two-point result using `calculateZeroOffsetTwoPoint()`
- **cal-vel:** Computes velocity using `calculateVelocitySinglePoint()`
- **cal-zero:** Computes zero offset using `calculateZeroOffsetSinglePoint()`

### handleCalSoftkey() (Lines 703-804)
Routes softkey presses through the calibration state machine:
- Each mode has specific softkey mappings (see Softkey Bar section)
- BACK buttons go to previous mode; EXIT calls `exitCalibration()`
- ACCEPT buttons advance to next mode (only if required data captured)
- STEP buttons cycle through block steps (wraps around)

---

## Keyboard Controls

### Handler Setup (Lines 1150-1234)
- Registered via `window.addEventListener("keydown", onKey)` in a useEffect
- Uses `stateRef.current` for fresh state access (avoids stale closures)
- All key handling uses `e.preventDefault()` where appropriate

### Calibration Mode Keys (Lines 1155-1206)
All other keys are swallowed; only these are processed:
| Key | Action | Details |
|-----|--------|---------|
| Escape | Exit calibration | Calls `exitCalibration()` |
| F/f | Toggle freeze | `setFrozen(f => !f)` |
| g | Decrease gain | -2 dB |
| G (Shift+g) | Increase gain | +2 dB |
| ArrowLeft/Right | Adjust editable thickness | +/- 0.1mm (Shift: 0.01mm) |
| ArrowUp/Down | Cycle step selection | For current capture target; wraps within block |
| 1-7 | Softkey press | Routes to `handleCalSoftkey(idx)` |

### Normal Mode Keys (Lines 1208-1231)
| Key | Action | Details |
|-----|--------|---------|
| Escape | Back/close | If setupSub: close submenu. Else if menu: close menu |
| F/f | Toggle freeze | `setFrozen(f => !f)` |
| g | Decrease gain | -2 dB (works without opening menu) |
| G (Shift+g) | Increase gain | +2 dB (works without opening menu) |
| ArrowUp | Select prev param | `setParamIdx(i => Math.max(0, i-1))` |
| ArrowDown | Select next param | `setParamIdx(i => i+1)` (no upper bound check in handler) |
| ArrowLeft | Adjust param down | Calls `doAdjust(-1, shiftKey)` |
| ArrowRight | Adjust param up | Calls `doAdjust(1, shiftKey)` |
| 1-7 | Softkey press | Routes to `handleSoftkeyByRef(idx)` |

### Menu Navigation (Lines 1240-1311)
Two handler paths for softkey presses:

**handleSoftkeyByRef (Lines 1249-1280)** — called from keyboard (uses `stateRef`):
- No active menu: opens the corresponding top-level menu
- MEAS active: selects measurement mode (P-E/A-E-E close menu, M-E-E keeps open)
- SETUP active: opens the corresponding submenu
- Other menu active: switches between top-level menus; pressing same key toggles off

**handleSoftkey (Lines 1282-1311)** — called from click handler:
- Same logic but reads from React state directly (not refs)

---

## State Variables Summary

### Core State (Lines 354-435)

**Simulation State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `mounted` | 356 | `boolean` | `false` | Hydration guard (SSR mismatch prevention) |
| `frozen` | 359 | `boolean` | `false` | Display freeze toggle |
| `updateKey` | 360 | `number` | `0` | PRF-based re-render trigger |
| `measMode` | 361 | `MeasMode` | `"pe"` | Measurement mode (pe/auto-ee/manual-ee) |

**Transducer State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `transducer` | 363-369 | `TransducerConfig` | 5MHz, 10mm, long, 0.5 damp, medium BW | Transducer configuration |
| `probePresetIdx` | 370 | `number` | `0` | Selected probe preset index (D790-SM) |

**Material State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `material` | 372-376 | `MaterialConfig` | 5900 m/s, 25mm, 0.03 atten | Material configuration |
| `materialPresetIdx` | 377 | `number` | `0` | Selected material preset index (Carbon Steel) |

**Signal State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `signal` | 379-394 | `SignalConfig` | 40dB gain, 100mm range, 0 delay, 0.02 noise, full-wave rect, 1000Hz PRF, medium energy, spike mode, 200V, 50ohm, pe receiver, broadband filter, 1-10MHz filter range | Signal/pulser/receiver config |

**Gate State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `gateA` | 396-398 | `GateConfig` | enabled, 2us start, 80us width, 20% thresh, peak mode | Gate A config |
| `gateB` | 399-401 | `GateConfig` | disabled, 30us start, 40us width, 20% thresh, peak mode | Gate B config |

**Units & Calibration:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `units` | 403 | `"mm" \| "in"` | `"in"` | Display unit system |
| `zeroOffset` | 404 | `number` | `0` | Calibrated zero offset (mm) |

**Menu State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `activeMenu` | 407 | `TopMenu` | `null` | Active top-level menu |
| `setupSub` | 408 | `SetupSub` | `null` | Active SETUP submenu |
| `paramIdx` | 409 | `number` | `0` | Selected parameter index |

**Calibration State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `calActive` | 412 | `boolean` | `false` | Calibration mode active |
| `calState` | 413 | `CalState` | `initialCalState()` | Full calibration state object (see CalState type) |
| `calStepHighlight` | 414 | `number \| null` | `null` | Highlighted step in SVG (select-block/done modes) |
| `preCalRef` | 415 | `Ref` | `null` | Pre-calibration state backup: `{thickness, gateA, gain, noiseFloor}` |

**UI Panel State:**
| Variable | Line | Type | Default | Purpose |
|----------|------|------|---------|---------|
| `probeExpanded` | 418 | `boolean` | `false` | PROBE panel toggle |
| `materialExpanded` | 419 | `boolean` | `false` | MATERIAL panel toggle |
| `beamExpanded` | 420 | `boolean` | `false` | BEAM INFO panel toggle |
| `isCoated` | 421 | `boolean` | `false` | Coating status toggle |
| `beamSpreadKValue` | 422 | `number` | `1.22` | K-Value for beam spread |
| `wavelengthDialogOpen` | 425 | `boolean` | `false` | Wavelength info dialog |
| `nearFieldDialogOpen` | 426 | `boolean` | `false` | Near Field info dialog |

**Auto-Gate Tracking Refs (Lines 429-431):**
| Ref | Type | Purpose |
|-----|------|---------|
| `lastGateARef` | `{start, width} \| null` | Last computed Gate A position for EMA smoothing |
| `lastGateBRef` | `{start, width} \| null` | Last computed Gate B position for EMA smoothing |
| `echoLostCounterRef` | `number` | Cycles since last echo detected (holds gate up to 10 cycles) |

**Stale Closure Ref (Lines 433-435):**
| Ref | Purpose |
|-----|---------|
| `stateRef` | Combined ref containing all state + indices. Updated every render. Used by keyboard handler and `doAdjust` to access fresh state without re-registering the event listener. |

### Derived State (useMemo)

| Variable | Line | Dependencies | Value |
|----------|------|-------------|-------|
| `effectiveVelocity` | 441 | transducer, material | `getVelocity(transducer, material)` (m/s, mode-aware) |
| `isDualElement` | 442 | probePresetIdx | `TRANSDUCER_PRESETS[idx]?.isDual ?? false` |
| `rawWaveform` | 444-448 | transducer, material, signal, updateKey, mounted | `generateAScan()` output |
| `cleanWaveform` | 451-456 | rawWaveform, isDualElement, transducer, effectiveVelocity | IP-suppressed waveform |
| `waveform` | 458-461 | cleanWaveform, signal.rectification | Rectified display waveform |
| `gateAMeas` | 463-466 | waveform, gateA, material, effectiveVelocity | Gate A measurement results |
| `gateBMeas` | 468-471 | waveform, gateB, material, effectiveVelocity | Gate B measurement results |
| `thkMeas` | 473-493 | measMode, waveform, gateAMeas, effectiveVelocity, zeroOffset | P-E thickness + stability |
| `eeThk` | 495-500 | measMode, gateAMeas, gateBMeas, effectiveVelocity | Echo-echo thickness |
| `currentAmpPct` | 502-513 | gateAMeas, waveform | Current amplitude % |
| `beamInfo` | 525-534 | elementSize, frequency, velocity, beamSpreadKValue | `{nearField, beamSpread, wavelength}` |
| `echoStability` | 862-865 | calActive, calState.recentAmplitudes | `{captured, stable, averageAmplitude}` |

### Render-Time Derived Values (Lines 1431-1450)

| Variable | Line | Value |
|----------|------|-------|
| `params` | 1431 | `getParams()` — array of `{label, value, unit}` for current menu |
| `softkeyLabels` | 1432 | `calActive ? getCalSoftkeyLabels() : getSoftkeyLabels()` |
| `activeSoftkeyIdx` | 1433-1435 | Index of currently active softkey (for highlighting) |
| `menuOpen` | 1436 | `activeMenu !== null` |
| `showParams` | 1437 | `!calActive && menuOpen && params.length > 0` |
| `breadcrumb` | 1440 | Menu path string (e.g., "SETUP > MATERIAL") |
| `calModeLabel` | 1443-1449 | Map of CalMode to display label |
| `activeStepIdx` | 1450 | `getActiveStepIdx()` — resolved step index for SVG highlight |
| `displayThk` | 515 | E-E value if valid and in E-E mode, else P-E thickness |
| `toDisplay` | 516 | Unit conversion callback (mm to inches if imperial) |

---

## Sub-Components

### QuickParam (Lines 2049-2059)
**Purpose:** Single parameter display column for Quick Params Bar
**Props:** `{ label: string, value: string, unit?: string }`
**Layout:** `flex flex-col items-center`
- Label: `text-[10px] text-[var(--inst-text-muted)] uppercase tracking-wider`
- Value: `text-sm text-[var(--inst-text)] font-bold tabular-nums`
- Unit: `text-[10px] text-[var(--inst-text-muted)] ml-0.5` (inline with value)

### CalValue (Lines 2062-2072)
**Purpose:** Calibration value display row — shows "---" when null
**Props:** `{ label: string, value: number | null, unit: string, dec: number }`
**Layout:** `flex items-center justify-between`
- Label: `text-[var(--inst-text-muted)]` with colon
- Value: `text-[var(--inst-text-secondary)] font-bold tabular-nums`
- Unit: `text-[var(--inst-text-muted)] ml-0.5`
- Null handling: shows "---" instead of number

### CalBlockSVG (Lines 2075-2146)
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

**Tipsey Block Special Layout (Lines 2132-2143):**
- Split into two groups with a dashed divider line
- Left side: "REGULAR (in)" label — 4 imperial steps
- Right side: "FLIPPED (mm)" label — 4 metric steps
- 16px gap between groups
- Divider: `<line>` with `strokeDasharray="3,2"`

---

## Constants

### K-Value Presets (Lines 104-105)
```
K_VALUES = [0.44, 0.51, 0.88, 1.22]
K_VALUE_LABELS = ["-3 dB", "-6 dB", "-12 dB", "-20 dB"]
```

### Transducer Presets (Lines 71-79)
7 probes:
| Index | Name | Dual? | Freq (MHz) | Size (mm) | Bandwidth |
|-------|------|-------|------------|-----------|-----------|
| 0 | D790-SM 5 MHz | Yes | 5 | 10 | medium |
| 1 | D791 10 MHz | Yes | 10 | 6 | wide |
| 2 | D797-SM 7.5MHz | Yes | 7.5 | 6 | wide |
| 3 | M2017 2.25 MHz | No | 2.25 | 13 | medium |
| 4 | M1036 4 MHz | No | 4 | 10 | medium |
| 5 | V260-SM 15 MHz | No | 15 | 3 | wide |
| 6 | M1020 1 MHz | No | 1 | 25 | narrow |

**Probe switch side effects (Line 1109-1111):**
- Dual -> "full-wave" rectification
- Single -> "rf" rectification

### Material Presets (Lines 56-65)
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

### Calibration Blocks (Lines 123-159)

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

### Auto-Gate Constants (Lines 218-223)
| Constant | Value | Purpose |
|----------|-------|---------|
| `MIN_PEAK` | 0.05 | 5% FSH minimum for peak detection |
| `MARGIN_FACTOR` | 0.5 | Half pulse-width margin for gate |
| `MIN_GATE_WIDTH` | 1.0 us | Minimum gate width |
| `GATE_THRESHOLD` | 10% | Default gate threshold |
| `TRACKING_ALPHA` | 0.3 | EMA smoothing for gate tracking |
| `MAX_LOST_CYCLES` | 10 | Hold position cycles when echo lost |

---

## Type Definitions

### Menu Types (Lines 85-86)
```
type TopMenu = null | "GAIN" | "RANGE" | "PULSER" | "RCVR" | "BEAM" | "SETUP" | "MEAS"
type SetupSub = null | "material" | "calibration" | "units" | "display" | "probe"
```

### Measurement Types (Lines 44-50)
```
type MeasMode = "pe" | "auto-ee" | "manual-ee"
MEAS_MODE_LABELS = { pe: "P-E", "auto-ee": "A-E-E", "manual-ee": "M-E-E" }
```

### Calibration Types (Lines 165-188)
```
type CalMode = "select-block" | "do-zero" | "cal-vel" | "cal-zero" | "done" | null
type CaptureTarget = "thin" | "thick" | "vel" | "zero"
```

### CalState Interface (Lines 168-188)
| Field | Type | Default | Purpose |
|-------|------|---------|---------|
| `mode` | `CalMode` | `null` | Current calibration phase |
| `blockIdx` | `number` | `0` | Selected calibration block index |
| `zeroThinStep` | `number` | `0` | Step index for thin zero measurement |
| `zeroThickStep` | `number` | `-1` | Step index for thick zero (-1 = last) |
| `zeroThinTOF` | `number \| null` | `null` | Captured thin TOF (us) |
| `zeroThickTOF` | `number \| null` | `null` | Captured thick TOF (us) |
| `zeroThinThk` | `number` | First step mm | User-editable thin thickness (mm) |
| `zeroThickThk` | `number` | Last step mm | User-editable thick thickness (mm) |
| `velStep` | `number` | `-1` | Step index for velocity cal |
| `velTOF` | `number \| null` | `null` | Captured velocity TOF (us) |
| `velThk` | `number` | Last step mm | User-editable velocity thickness (mm) |
| `calZeroStep` | `number` | `0` | Step index for zero offset cal |
| `calZeroTOF` | `number \| null` | `null` | Captured zero offset TOF (us) |
| `calZeroThk` | `number` | First step mm | User-editable zero offset thickness (mm) |
| `computedProbeDelay` | `number \| null` | `null` | Calculated probe delay (us) |
| `computedVelocity` | `number \| null` | `null` | Calculated velocity (m/s) |
| `computedZeroOffset` | `number \| null` | `null` | Calculated zero offset (mm) |
| `recentAmplitudes` | `number[]` | `[]` | Last 10 amplitude readings for stability |
| `captureTarget` | `CaptureTarget` | `"thin"` | Current capture target |

### EchoPeak Interface (Lines 229-233)
```
interface EchoPeak {
  time: number       // us - peak location
  amplitude: number  // 0-1 rectified amplitude
  pulseWidth: number // us - estimated width at half-amplitude
}
```

### CalBlock/CalBlockStep Interfaces (Lines 111-121)
```
interface CalBlockStep { label: string; thicknessMm: number; thicknessIn: number }
interface CalBlock { id: string; name: string; steps: CalBlockStep[] }
```

### Param Interface (Line 1343)
```
interface Param { label: string; value: string; unit?: string }
```

---

## Key Functions

### Echo Detection: findEchoPeaks() (Lines 235-283)
**Signature:** `findEchoPeaks(waveform, deadZoneUs, minPeak, frequency) -> EchoPeak[]`
**Algorithm:**
1. Skip samples before dead zone
2. For each sample with amplitude > minPeak: check if local maximum (greater than both neighbors)
3. Estimate pulse width from half-amplitude crossings (scan left/right for amplitude < peak * 0.5)
4. Merge closely-spaced peaks within `3 * period` window (keep strongest)
5. Return sorted by time

### Auto-Gate Computation: computeAutoGates() (Lines 289-343)
**Signature:** `computeAutoGates(peaks, mode, lastA, lastB, lostCounter) -> {gateA, gateB}`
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

### Parameter Adjustment: doAdjust() (Lines 1000-1144)
**Signature:** `doAdjust(dir: number, fine: boolean) -> void`
**Pattern:** `useCallback` with `stateRef` for fresh state access
**Routing:** Reads `stateRef.current.activeMenu` + `paramIdx` to determine which parameter to adjust
**Fine mode:** Shift key halves or quarters the step size

### Calibration Helpers (Lines 536-588)
| Function | Lines | Purpose |
|----------|-------|---------|
| `resolveStep(idx, block)` | 543-545 | Convert -1 to last step index |
| `stepThkMm(idx, block)` | 548-550 | Get thickness (mm) for step index |
| `getCalEditableThk()` | 553-559 | Get current editable thickness based on cal mode + target |
| `setCalEditableThk(thkMm)` | 562-573 | Set editable thickness (clamped to >= 0.01mm) |
| `getActiveStepIdx()` | 576-587 | Get currently active step index for SVG highlighting |

---

## Color/Style Variables

All UI uses CSS variables from `app/globals.css`:

**Backgrounds:**
- `--inst-bg` -- Main background
- `--inst-bg-alt` -- Alternate/header background (status bar, softkey bar, gain control row)
- `--inst-bg-panel` -- Panel background (info panels, readout, parameter panel, quick params)
- `--inst-bg-inset` -- Inset/sunken areas (expanded panel content)
- `--inst-bg-header` -- Header areas (cal panel header, param panel header)
- `--inst-bg-hint` -- Hint bar background
- `--inst-hover` -- Hover state

**Text:**
- `--inst-text` -- Primary text
- `--inst-text-secondary` -- Secondary text (values, bold content)
- `--inst-text-muted` -- Muted/hint text (labels, units)
- `--inst-hint-text` -- Hint bar text
- `--inst-accent` -- Accent color (teal) — headers, active states, badges
- `--inst-accent-bright` -- Bright accent — parameter values, gain display

**Readout States:**
- `--inst-readout-stable` -- Green (stable reading)
- `--inst-readout-unstable` -- Amber (unstable reading)
- `--inst-readout-los` -- Red (lost signal)
- `--inst-stable-bg` -- Stable background (CAL badge, stability badge)
- `--inst-unstable-bg` -- Unstable background
- `--inst-los-bg` -- Lost signal background
- `--inst-error-bg` -- Error background (FRZ badge)

**Borders:**
- `--inst-border` -- Main border (panels, softkeys, dividers)
- `--inst-border-subtle` -- Subtle border (hint bar, K-value divider)
- `--inst-accent-border` -- Accent border (cal panel top, param panel top, editable thickness row)

**Component Tokens:**
- `--inst-accent-10` -- 10% accent opacity (selected param row, active softkey press)
- `--inst-accent-15` -- 15% accent opacity (active buttons, badges, K-value active, DUAL badge, COAT badge, cal step active)
- `--inst-tag-bg` -- Tag/badge background (inactive K-value, SE badge, NONE badge)
- `--inst-error` -- Error text color (FRZ text, OL text)
- `--inst-warning` -- Warning text color (unstable, E-E mode badge)
- `--inst-warning-bg` -- Warning background (E-E mode badge)

---

## Visibility Conditions Summary

| Element | Condition |
|---------|-----------|
| CAL badge | `calActive` |
| FRZ badge | `frozen` |
| PROBE expanded | `probeExpanded` |
| MATERIAL expanded | `materialExpanded` |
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
- "Change the **TG badge** in the **TOP STATUS BAR**"
- "Modify the **Main Reading** size in the **THICKNESS READOUT PANEL**"
- "Update the **K-Value Selector** in the **BEAM INFO panel**"
- "Edit the **Wavelength Info Dialog** in the **BEAM INFO panel**"
- "Change the **Coating Toggle** in the **MATERIAL panel**"
- "Modify the **Block SVG Visualization** in the **CALIBRATION PANEL**"
- "Update the **Editable Thickness** row in the **CALIBRATION PANEL**"
- "Change the **PULSER** parameters in the **PARAMETER PANEL**"

### Referring to internal systems:
- "Modify the **signal processing pipeline** (Stage 2: dual element cleanup)"
- "Change the **P-E measurement computation** in the **thkMeas** useMemo"
- "Update the **auto-gate tracking** EMA alpha constant"
- "Adjust the **calibration state machine** do-zero flow"
- "Change the **echo detection** merge window in findEchoPeaks"

---

**Created:** 2026-02-10
**Updated:** 2026-02-10 (Comprehensive update: added signal processing pipeline, measurement computation, unit conversion system, effects pipeline, calibration state machine flow, keyboard controls detail, derived state table, visibility conditions summary, CalBlockSVG internals, CalState interface, CSS details for all sections, value sources for all displays, expanded parameter lists with sources)
**File:** `C:\Users\steve\OneDrive\Dev\VSCode\ultrasonic-testing-ui\THICKNESS-PAGE-UI-REFERENCE.md`
