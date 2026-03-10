# Ultrasonic Thickness Gauge UI — Instrument-Centered Refactor Plan

## Context

The current thickness gauge UI (`/app/thickness/page.tsx`, 2,666 lines) uses a full-width vertical stack layout with 8 sections: status bar, dockable info panels, thickness readout, A-scan canvas, calibration panel, parameter panel, 7-key softkey bar, quick params bar, and keyboard hints bar. Controls are spread across separate panels with plus/minus button pairs for gain, thickness, and probe cycling.

The goal is to reorganize the UI so the **instrument itself becomes the main embedded control surface** — a realistic handheld gauge occupying no more than 40% of screen width, with all controls consolidated on the instrument body. The remaining 60% is reserved empty workspace for future features. This eliminates detached floating panels and replaces them with an instrument-centered interaction model matching the Olympus 38DL Plus behavioral spec.

---

## 1. Findings from Current UI and Docs

### What Exists Now

**Main page** (`app/thickness/page.tsx`, 2,666 lines):
- 8-section vertical layout filling full screen width
- 25+ useState hooks at page root, no external state management
- 7 inline sub-components: `QuickParam`, `CalValue`, `CalBlockSVG`, `DockButtons`, `InfoPanelsBar` (with Material/Probe/Beam panels)
- Softkey system with 7 context-sensitive buttons (GAIN, RANGE, PULSER, RCVR, BEAM, MEAS, SETUP)
- Calibration workflow state machine (SELECT BLOCK → DO ZERO → CAL VEL → CAL ZERO → APPLY)
- Arrow key + keyboard shortcut navigation (40+ shortcuts via stateRef pattern)

**A-scan display** (`components/ascan-display.tsx`, 1,500+ lines):
- Canvas 2D oscilloscope with 10-stage rendering pipeline
- Accepts all config via props — fully reusable as-is
- Theme-aware (dark/light), responsive to container size
- Gates, persistence, rectification, peak hold, CRT effects

**CSS system** (`app/globals.css`, 1,001 lines, 166 CSS custom properties):
- Already has instrument chrome classes: `.instrument-bezel`, `.instrument-inset`, `.instrument-display`, `.instrument-btn`, `.instrument-btn-primary`, `.instrument-label`
- LED indicators with glow animations
- CRT effect/glow classes
- Softkey styling

**Physics/calibration libraries**: `ut-signal.ts` (2,740 lines), `ut-calibration.ts` (1,682 lines), `ut-materials.ts` (1,407 lines) — all fully functional, no changes needed.

**Orphaned instrument components**: `ut-gauge.tsx`, `ut-instrument.tsx`, `softkey-menu.tsx`, `calibration-wizard.tsx` — all deleted from disk (only in backups). Cannot be reused; must build fresh.

### Sections to DELETE from Main Composition

| Section | Lines | Reason |
|---------|-------|--------|
| Standalone thickness readout | 1788-1812 | Moves inside instrument LCD screen |
| Calibration panel | 1846-1990 | Moves inside instrument LCD as screen overlay |
| Parameter panel | 1995-2033 | Moves inside instrument LCD as screen overlay |
| Softkey bar (7 keys) | 2039-2056 | Replaced by instrument softkeys (4 keys matching real gauge) |
| Quick params bar | 2061-2071 | Replaced by status line inside LCD |
| Keyboard hints bar | 2112-2119 | Removed; buttons are self-documenting |

### Sections to KEEP (Not in Removal List)

| Section | Lines | New Location |
|---------|-------|-------------|
| Top status bar (TG badge, instrument title) | 1470-1485 | Full-width bar spanning above everything |
| Info panels bar (Material/Probe/Beam) | 2073-2107 + 2313-2459 | Full-width bar below status bar, above the instrument+workspace split; dock controls removed (fixed position) |

### What Must Be Preserved

- All A-scan rendering behavior (Canvas 2D component, unchanged)
- All physics/calibration computation (library files, unchanged)
- State management pattern (useState at page root, stateRef for keyboard)
- Measurement modes (P-E, Auto-EE, Manual-EE)
- Calibration workflow state machine
- Theme system (CSS custom properties, dark/light)
- Transducer presets and material database
- Gate tracking with EMA smoothing

### Plus/Minus Pairs to Consolidate

| Current Control | Location | New Approach |
|----------------|----------|--------------|
| Gain −/+ buttons | Cal panel lines 1866-1877 | GAIN button → arrows adjust ±1 dB |
| Thickness ◀/▶ + input | Cal panel lines 1916-1939 | Arrow LEFT/RIGHT adjusts; no input field |
| Probe ◀/▶ buttons | InfoPanelsBar | XDCR RECALL button → list with arrow navigation |

---

## 2. ASCII Layout Proposal

```
+=========================================================================================+
| TOP STATUS BAR (full width, flex-shrink-0)                                              |
| [TG] Ultrasonic Thickness Testing (UTT)                                                 |
+=========================================================================================+
| INFO PANELS BAR (full width, flex-shrink-0)                                             |
| ┌─────────────────────────┐┌─────────────────────────┐┌─────────────────────────┐       |
| │ MATERIAL              ▶ ││ PROBE                 ▶ ││ BEAM INFO             ▶ │       |
| │ Steel      5920 m/s     ││ D790-SM    5 MHz        ││ NF: 12mm   Sprd: 4°    │       |
| │ 10mm       FLAT         ││ DUAL       6.35mm       ││ λ: 1.2mm   K: 1.22     │       |
| └─────────────────────────┘└─────────────────────────┘└─────────────────────────┘       |
+===========================================+=============================================+
|         INSTRUMENT (max 40% width)        |     WORKSPACE (min 60% width)               |
|                                           |                                             |
| +---------------------------------------+ | +─────────────────────────────────────────+ |
| |          instrument-bezel             | | |                                         | |
| |                                       | | |    (Reserved empty space                | |
| | +-----------------------------------+ | | |     for future features:                | |
| | | INSTRUMENT TITLE                  | | | |                                         | |
| | | [TG]  ─────── [2F LED]           | | | |     - B-scan display                    | |
| | +-----------------------------------+ | | |     - Data logging                      | |
| | |                                   | | | |     - Report generation                 | |
| | | +──────── LCD SCREEN ───────────+ | | | |     - Training content                  | |
| | | | instrument-display            | | | | |     - Additional config panels          | |
| | | |                               | | | | |                                         | |
| | | | ┌───────────────────────────┐ | | | | |    Subtle grid/branding                 | |
| | | | │                           │ | | | | |    placeholder displayed                | |
| | | | │      A-SCAN CANVAS        │ | | | | |                                         | |
| | | | │      (flex-grows)          │ | | | | |                                         | |
| | | | │                           │ | | | | |                                         | |
| | | | │  [gates, waveform]        │ | | | | |                                         | |
| | | | │                           │ | | | | |                                         | |
| | | | └───────────────────────────┘ | | | | |                                         | |
| | | |                               | | | | |                                         | |
| | | | ┌───────────────────────────┐ | | | | |                                         | |
| | | | │ THICKNESS READOUT         │ | | | | |                                         | |
| | | | │   0.4821 in   STABLE     │ | | | | |                                         | |
| | | | └───────────────────────────┘ | | | | |                                         | |
| | | |                               | | | | |                                         | |
| | | | ┌───────────────────────────┐ | | | | |                                         | |
| | | | │ STATUS: 40dB 5900m/s P-E │ | | | | |                                         | |
| | | | └───────────────────────────┘ | | | | |                                         | |
| | | |                               | | | | |                                         | |
| | | | [SK1]  [SK2]  [SK3]  [SK4]   | | | | |                                         | |
| | | +──────────────────────────────+ | | | | |                                         | |
| | +-----------------------------------+ | | |                                         | |
| |                                       | | |                                         | |
| | +── BUTTON PANEL ───────────────────+ | | |                                         | |
| | |                                   | | | |                                         | |
| | |  [ON/OFF]               [MEAS]   | | | |                                         | |
| | |                                   | | | |                                         | |
| | |  ── CALIBRATION ─────────────     | | | |                                         | |
| | |  [CAL ZERO]        [CAL VEL]     | | | |                                         | |
| | |  [GAIN]         [XDCR RECALL]    | | | |                                         | |
| | |                                   | | | |                                         | |
| | |  ── NAVIGATION ──────────────     | | | |                                         | |
| | |              [ ▲ ]                | | | |                                         | |
| | |        [ ◄ ][ENTER][ ► ]         | | | |                                         | |
| | |              [ ▼ ]                | | | |                                         | |
| | |                                   | | | |                                         | |
| | |  ── MEASUREMENT ─────────────     | | | |                                         | |
| | |  [FREEZE]     [WAVE ADJ]         | | | |                                         | |
| | |               [ALARM]            | | | |                                         | |
| | |                                   | | | |                                         | |
| | |  ── DISPLAY ─────────────────     | | | |                                         | |
| | |  [DISPLAY]         [RANGE]       | | | |                                         | |
| | |  [ZOOM]       [SETUP MENU]       | | | |                                         | |
| | |                                   | | | |                                         | |
| | |  ── MODIFIER ────────────────     | | | |                                         | |
| | |             [2nd F]              | | | |                                         | |
| | +----------------------------------+ | | |                                         | |
| +---------------------------------------+ | +─────────────────────────────────────────+ |
+============================================+=============================================+
```

### Key Layout Decisions

1. **Top status bar** spans full width above everything — preserved from current UI (TG badge, instrument title)
2. **Info panels** (Material, Probe, Beam Info) span full page width below the status bar, above the instrument+workspace split — they remain independently expandable/collapsible but no longer dock to top/left/bottom; dock controls are removed
3. **LCD screen** contains: instrument title, A-scan canvas, thickness readout (below A-scan), status line (replaces quick params), and 4 softkeys at bottom of screen bezel
4. **Parameter panels and calibration UI** render INSIDE the LCD as screen overlays (semi-transparent or split-screen), mimicking how real instruments show menus on-screen
5. **4 softkeys** (not 7) — matches real 38DL Plus; context-sensitive labels change per active function
6. **Button panel** below LCD with 6 logical groups separated by silkscreen-style labels
7. **Arrow pad** is a D-pad with ENTER in center — the primary value adjustment mechanism
8. **Instrument constrained** to `max-w-[40%]` with `w-full` within that constraint

---

## 3. Implementation Plan

### A. Current-State Audit

**Exists and reusable (no changes):**
- `components/ascan-display.tsx` — A-scan Canvas 2D (pass as child into instrument screen)
- `lib/ut-signal.ts` — Physics engine
- `lib/ut-calibration.ts` — Calibration algorithms
- `lib/ut-materials.ts` — Materials and transducer database
- `app/globals.css` — CSS variables and `.instrument-*` classes (extend, don't replace)
- `CalBlockSVG` sub-component — extract from page, move into screen overlay component
- `CalValue` sub-component — extract from page, move into screen overlay component

**Exists but must be refactored:**
- `app/thickness/page.tsx` — Strip out 6 inline sections, restructure to flex-row layout, route state to new instrument component tree

**Must be deleted (from page composition only):**
- Standalone thickness readout section
- Standalone calibration panel
- Standalone parameter panel
- 7-key softkey bar
- Quick params bar
- Keyboard hints bar
- DockButtons + `dockPosition` state (info panels get fixed position in workspace)

**Kept and relocated:**
- Top status bar — remains full-width, above the instrument+workspace row
- InfoPanelsBar (Material/Probe/Beam) — moves into WorkspacePanel (top of right 60%)
- `probeExpanded`, `materialExpanded`, `beamExpanded`, `isCoated` state — retained

**Does NOT exist (must be created):**
- `InstrumentPanel` container component
- `InstrumentScreen` (LCD area wrapper)
- `ButtonPanel` (physical button area)
- `InstrumentButton` (individual button component)
- `ScreenOverlay` (conditional menu/cal/param rendering within LCD)
- `WorkspacePanel` (info panels + empty future workspace)

### B. Target-State Architecture

**Top-level layout:**
```
ThicknessPage (state owner)
├── TopStatusBar (full width, flex-shrink-0)
│   └── TG badge, instrument title
│
├── InfoPanelsBar (full width, flex-shrink-0)
│   ├── MaterialPanel (expandable: name, velocity, thickness, coating)
│   ├── ProbePanel (expandable: name, type, freq, size, bandwidth)
│   └── BeamInfoPanel (expandable: near field, spread, wavelength, K-value)
│
├── MainRow (flex-row, flex-1)
│   ├── InstrumentPanel (w-[40%] max-w-[600px], flex-shrink-0)
│   │   ├── InstrumentTitleBar (TG label, 2ndF LED indicator)
│   │   ├── InstrumentScreen (instrument-display wrapper)
│   │   │   ├── AScanDisplay (existing component, flex-grows)
│   │   │   ├── ThicknessReadout (readout, below A-scan)
│   │   │   ├── ScreenStatusBar (gain, velocity, mode, PRF — replaces QuickParams)
│   │   │   ├── ScreenOverlay (conditional: parameter lists, cal workflow, probe selection)
│   │   │   └── SoftkeyRow (4 context-sensitive softkeys at screen bottom)
│   │   └── ButtonPanel (below screen, instrument-btn styled)
│   │       ├── PowerRow: ON/OFF, MEAS
│   │       ├── CalibrationRow: CAL ZERO, CAL VEL, GAIN, XDCR RECALL
│   │       ├── ArrowPad: ▲/▼/◄/►/ENTER (D-pad layout)
│   │       ├── MeasurementRow: FREEZE, WAVE ADJ, ALARM
│   │       ├── DisplayRow: DISPLAY, RANGE, ZOOM, SETUP MENU
│   │       └── ModifierRow: 2nd F (with LED indicator)
│   │
│   └── WorkspacePanel (flex-1, min-w-[60%])
│       └── FutureWorkspace (empty placeholder)
```

**State boundaries:**
- All state stays at `ThicknessPage` root (same pattern as today)
- New state additions: `secondFActive` (boolean), `activeFunction` (union type replacing `activeMenu` + `calActive`)
- Kept state: `probeExpanded`, `materialExpanded`, `beamExpanded` (info panels preserved in workspace), `isCoated`
- Removed state: `dockPosition` (info panels have fixed position in workspace, no more docking)
- `InstrumentPanel` receives instrument state + handlers via props
- `InfoPanelsBar` receives panel state + handlers via props directly from page root

**A-scan rendering ownership:**
- `AScanDisplay` lives inside `InstrumentScreen`, receives same props as today
- All A-scan config (gates, rectification, display mode, gain, range) controlled via instrument buttons
- No A-scan settings exist outside the instrument

**Control/input model:**
- Physical buttons on instrument body trigger state changes
- Arrow pad is the universal value adjuster (no +/- pairs anywhere)
- ENTER confirms; MEAS escapes to measurement screen
- 2nd F modifies next button press (secondary function)
- Softkeys provide context-sensitive options within the LCD

### C. Button/Control Mapping

#### Consolidated Controls (Plus/Minus → Single Button)

| Current UI | Current Interaction | New Control | New Interaction |
|-----------|-------------------|-------------|-----------------|
| Gain − / + buttons (cal panel) | Click − or + for ±2 dB | GAIN button | Press GAIN to enter gain mode. Arrow ▲/▼ adjusts ±1 dB (per spec). Press GAIN again to toggle auto/manual. Press MEAS to exit. |
| Thickness ◀ / ▶ + number input (cal panel) | Click ◀/▶ or type number | Arrow ◄/► during calibration | During cal capture, Arrow ◄/► adjusts thickness value by step size. No text input field. ENTER confirms. |
| Probe ◀ / ▶ buttons (info panel) | Click to cycle through presets | XDCR RECALL button | Press XDCR RECALL → probe list appears on LCD. Arrow ▲/▼ navigates list. ENTER selects. MEAS cancels. |

#### Full Button Function Map

**Group 1: Power + Return**
| Button | Primary Function | 2nd F Function |
|--------|-----------------|----------------|
| ON/OFF | Toggle power state (visual) | — |
| MEAS | Return to measurement screen from any state | — |

**Group 2: Calibration + Instrument**
| Button | Primary Function | 2nd F Function |
|--------|-----------------|----------------|
| CAL ZERO | Start thin-standard zero calibration | DO ZERO (dual element probe delay compensation) |
| CAL VEL | Start velocity calibration on thick standard | VEL (direct velocity entry screen) |
| GAIN | Enter gain adjustment mode; 3-press cycle (view auto → restore manual → return to auto) | — |
| XDCR RECALL | Open transducer preset list on LCD | REF (reference value entry for differential/temp comp) |

**Group 3: Navigation (Arrow Pad)**
| Button | In Menus | In Parameters | In Calibration | In Gain Mode |
|--------|----------|---------------|----------------|--------------|
| ▲ Up | Previous item | Previous parameter | Previous cal step | +1 dB |
| ▼ Down | Next item | Next parameter | Next cal step | -1 dB |
| ◄ Left | — | Previous value | Decrease thickness | — |
| ► Right | Open submenu | Next value | Increase thickness | — |
| ENTER | Confirm/select | Accept value | Capture reading | — |

**Group 4: Measurement**
| Button | Primary Function | 2nd F Function |
|--------|-----------------|----------------|
| FREEZE | Toggle waveform + reading freeze (F indicator) | — |
| WAVE ADJ | Toggle waveform parameter display; arrows cycle and adjust | — |
| ALARM | Open alarm configuration | — |

**Group 5: Display**
| Button | Primary Function | 2nd F Function |
|--------|-----------------|----------------|
| DISPLAY | Open display parameters (color, brightness, rectification, trace) | — |
| RANGE | Cycle to next display range; hold to reset delay | DELAY (edit waveform display start position) |
| ZOOM | Toggle dynamic zoom tracking | EtoE (select echo-to-echo mode: DE-STD, DE-AEtoE, DE-MEtoE) |
| SETUP MENU | Open setup menu tree | SP MENU (special menus: clock, options, resets, tests) |

**Group 6: Modifier**
| Button | Function |
|--------|----------|
| 2nd F | Toggle secondary function flag; LED glows when active; next button press triggers 2nd function |

#### Softkey Context Labels (4 Softkeys)

| Active Function | SK1 | SK2 | SK3 | SK4 |
|----------------|-----|-----|-----|-----|
| Normal measurement | — | — | — | — |
| GAIN active | AUTO | MANUAL | — | EXIT |
| CAL ZERO / CAL VEL | CAPTURE | ACCEPT | BACK | EXIT |
| XDCR RECALL | DEFAULT | CUSTOM | — | EXIT |
| WAVE ADJ | — | — | — | EXIT |
| SETUP MENU | — | — | BACK | EXIT |
| DISPLAY | — | — | — | EXIT |
| ALARM | — | — | — | EXIT |

### D. Behavior Preservation Checklist

| Behavior | Spec Requirement | Preservation Approach |
|----------|-----------------|----------------------|
| **MEAS** | Return to measurement from anywhere; cancel mid-cal; unfreeze | `activeFunction = null`, `frozen = false` — same logic, routed through MEAS button |
| **ENTER** | Confirm selection, accept value, capture cal reading | Context-dependent via `activeFunction` state — same `handleEnter()` logic |
| **Arrow keys** | ▲/▼ navigate/adjust, ◄/► select values, context-dependent | Same `doAdjust()` and navigation logic; routed through `activeFunction` instead of `activeMenu` |
| **2nd F** | Toggle flag, modify next button press, double-press cancels | New `secondFActive` boolean state; resets after secondary function activates |
| **CAL ZERO / DO ZERO** | Two-point zero calibration / dual element delay compensation | Same `calState` machine; CAL ZERO button replaces softkey trigger; DO ZERO via 2ndF+CAL ZERO |
| **CAL VEL / VEL** | Velocity calibration / direct velocity entry | Same cal workflow; CAL VEL button replaces softkey trigger; VEL via 2ndF+CAL VEL |
| **GAIN** | 3-press cycle, ±1 dB via arrows, 0-99 dB range, 20% FSH threshold | Same gain logic; GAIN button replaces softkey; arrows replace +/- buttons; step changes from 2 to 1 dB per spec |
| **XDCR RECALL / REF** | Probe list navigation / reference value entry | Probe list renders as LCD overlay; arrow navigation replaces ◀/▶ buttons; REF via 2ndF+XDCR |
| **FREEZE** | Toggle freeze, F indicator, frozen reading held | Same `frozen` state toggle; FREEZE button replaces F key shortcut |
| **WAVE ADJ** | Toggle parameter display, arrows cycle/adjust, real-time update | Same parameter system; renders within LCD screen overlay |
| **DISPLAY** | Color scheme, brightness, rectification, trace mode | Parameters render in LCD overlay; same state variables |
| **RANGE / DELAY** | Cycle ranges, hold-to-reset, delay edit | RANGE button cycles; 2ndF+RANGE opens delay; same range/delay state |
| **ZOOM / EtoE** | Dynamic zoom toggle, mode selection | ZOOM button toggles; 2ndF+ZOOM opens mode selector; same zoom state |
| **Measurement screen** | Thickness readout + A-scan + status + indicators | All render within instrument LCD; same data flow, different layout container |
| **Waveform indicators** | Z (zoom), F (freeze), rectification mode badges | Same badges rendered by AScanDisplay component (unchanged) |
| **Stability/LOS** | Color-coded readout (green/amber/red), "---" on LOS | Same `thkMeas.stability` logic; rendered in ThicknessReadout |

### E. Implementation Phases

#### Phase 1: Component Scaffolding (no visible changes yet)
- Create `components/instrument-button.tsx` — single button with label, 2ndF label, LED, active/pressed states, using `.instrument-btn` CSS
- Create `components/button-panel.tsx` — all 6 button groups with layout grid
- Create `components/instrument-screen.tsx` — LCD wrapper with status bar, softkey row, overlay slot
- Create `components/screen-overlay.tsx` — conditional rendering of parameter lists, calibration UI, probe selection (extract from page.tsx cal panel + param panel)
- Create `components/instrument-panel.tsx` — bezel wrapper housing screen + buttons
- Create `components/workspace-panel.tsx` — empty placeholder with subtle styling

#### Phase 2: Layout Restructuring
- Modify `app/thickness/page.tsx` top-level layout from `flex-col h-full` to `flex-row h-full`
- Add `InstrumentPanel` (w-[40%]) and `WorkspacePanel` (flex-1) as children
- Keep all existing sections temporarily rendering alongside new components for comparison

#### Phase 3: Panel Removal + Migration
- Move thickness readout JSX into `InstrumentScreen` as `ThicknessReadout` (positioned below A-scan)
- Move calibration panel JSX into `ScreenOverlay`
- Move parameter panel JSX into `ScreenOverlay`
- Move quick params content into `ScreenStatusBar` (inside LCD)
- Extract `CalBlockSVG` and `CalValue` into `screen-overlay.tsx`
- Delete: DockButtons, keyboard hints bar, 7-key softkey bar
- Delete: `dockPosition` state variable
- Relocate: InfoPanelsBar stays full-width, positioned below status bar above instrument+workspace split
- Keep: Top status bar (full width, above instrument+workspace row)
- Keep: `probeExpanded`, `materialExpanded`, `beamExpanded`, `isCoated` state

#### Phase 4: Button Mapping + 2nd F System
- Add `secondFActive` state and `activeFunction` union type state
- Replace `activeMenu` / `calActive` with `activeFunction` routing
- Wire each `InstrumentButton` onClick to correct state transitions
- Implement 2nd F toggle + secondary function dispatch table
- Map 4 softkeys with context-sensitive labels per `activeFunction`

#### Phase 5: A-Scan Integration + Overlay System
- Ensure `AScanDisplay` renders correctly within narrower instrument LCD
- Implement screen overlay z-indexing (A-scan behind, overlays on top)
- Calibration workflow renders as overlay within LCD (not separate panel)
- Parameter menus render as overlay within LCD
- XDCR RECALL shows probe list as overlay

#### Phase 6: Keyboard Handler Refactor
- Update keyboard handler to map keys to instrument button presses
- Route through `activeFunction` + `secondFActive` instead of `activeMenu`
- Preserve stateRef pattern for stale closure prevention
- Update gain step from 2 dB to 1 dB per spec

#### Phase 7: Spec-Alignment Pass
- Verify GAIN 3-press cycle behavior
- Verify CAL ZERO prerequisite (DO ZERO must be done first for dual element)
- Verify MEAS cancels incomplete calibration
- Verify FREEZE blocks waveform + thickness updates
- Verify RANGE cycles correctly and blocks during ZOOM
- Verify all 2nd F combinations work correctly
- Verify arrow key behavior in each activeFunction context

#### Phase 8: QA + Regression
- Test at various viewport widths (instrument stays ≤40%)
- Test dark/light theme switching
- Test all 7 transducer presets
- Test all 3 measurement modes
- Test full calibration workflow end-to-end
- Test keyboard shortcuts still map correctly
- Verify no A-scan config leaks outside instrument

### F. Agent-Based Execution Plan

#### Agent 1: UI Audit Agent
- **Role**: Verify current state inventory and identify all code that needs moving/deleting
- **Scope**: `app/thickness/page.tsx` line-by-line audit
- **Inputs**: Current page.tsx, this plan
- **Outputs**: Precise line ranges for extraction, deletion, and preservation
- **Dependencies**: None (runs first)
- **Risks**: Missing state variable dependencies between sections

#### Agent 2: Layout Refactor Agent
- **Role**: Create new component files and restructure page layout (Phases 1-2)
- **Scope**: New component files + page.tsx top-level layout change
- **Inputs**: Audit agent output, component architecture from this plan
- **Outputs**: 6 new component files, refactored page.tsx layout
- **Dependencies**: Agent 1 (audit complete)
- **Risks**: Breaking existing rendering during transition; A-scan aspect ratio at narrow widths

#### Agent 3: Controls Mapping Agent
- **Role**: Implement button panel, 2nd F system, and activeFunction state (Phases 3-4)
- **Scope**: `button-panel.tsx`, `instrument-button.tsx`, state refactoring in page.tsx
- **Inputs**: Button mapping table from this plan, existing keyboard handler code
- **Outputs**: Working button panel with all 16 buttons, 2ndF toggle, activeFunction routing
- **Dependencies**: Agent 2 (layout structure exists)
- **Risks**: State routing regressions; losing existing softkey handler logic

#### Agent 4: A-Scan + Screen Overlay Agent
- **Role**: Migrate A-scan, calibration panel, parameter panel into instrument screen (Phase 5)
- **Scope**: `instrument-screen.tsx`, `screen-overlay.tsx`, A-scan integration
- **Inputs**: Extracted cal/param JSX from audit, AScanDisplay component API
- **Outputs**: Working LCD screen with overlays, thickness readout, status bar, softkeys
- **Dependencies**: Agent 2 (screen component exists)
- **Risks**: Z-index conflicts; overlay pointer events blocking A-scan; narrow-width rendering

#### Agent 5: Spec Compliance QA Agent
- **Role**: Verify all spec behaviors work correctly (Phases 7-8)
- **Scope**: All behavioral requirements from GAUGE-BUTTONS.md and GAUGE-IMPLEMENTATION-SPEC.md
- **Inputs**: Behavior preservation checklist from this plan, working UI
- **Outputs**: Pass/fail report for each behavior, list of deviations
- **Dependencies**: Agents 3 + 4 (all controls and overlays working)
- **Risks**: Spec ambiguities; behaviors that worked incidentally in old layout but need explicit handling

### G. Risk Log

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| **A-scan too narrow at 40% width** | Waveform hard to read on smaller screens | Medium | AScanDisplay already responsive; test at 1280px minimum viewport; consider 45% if 40% proves unusable |
| **Breaking existing state flow** | Calibration or measurement stops working | High | Refactor incrementally; keep old sections commented until new ones verified; test each phase |
| **Losing button semantics during remap** | Controls don't match spec behavior | Medium | Use behavior checklist as acceptance criteria; test each button individually |
| **Overlay z-index conflicts** | Menus appear behind A-scan or block interaction | Medium | Use explicit z-index layers; test pointer events on each overlay state |
| **Gain step size change (2→1 dB)** | Inconsistency with existing keyboard shortcuts (G/g = ±2 dB) | Low | Update all gain adjustment paths to use 1 dB step per spec |
| **Instrument exceeds 40% constraint** | Button panel too tall for viewport | Medium | Use compact button sizing (min 36px touch targets); scrollable button panel as fallback |
| **Softkey reduction (7→4)** | Lost quick access to some functions | Low | Functions now have dedicated physical buttons; softkeys only needed for context actions |
| **Material/Probe/Beam info access** | Panels now fixed full-width instead of dockable | Low | Still visible and expandable; just removed dock repositioning (top/left/bottom) |
| **2nd F state confusion** | Users forget 2ndF is active, press wrong button | Low | LED indicator on 2ndF button; auto-cancel after timeout or invalid press per spec |
| **Dual element DO ZERO prerequisite** | Spec requires DO ZERO before CAL ZERO; may not be enforced | Medium | Add prerequisite check: if !doZeroDone && isDualElement, show "Do--" prompt per spec |

### H. Needs Approval Before Build

**Layout Changes:**
- [ ] Switch from full-width vertical stack to flex-row: instrument (40%) + workspace (60%)
- [ ] Instrument LCD contains: title bar, A-scan, thickness readout (below A-scan), status line, 4 softkeys
- [ ] Button panel below LCD with 6 grouped rows of physical-style buttons

**Deletions:**
- [ ] Remove standalone thickness readout section (moves into LCD)
- [ ] Remove standalone calibration panel (moves into LCD overlay)
- [ ] Remove standalone parameter panel (moves into LCD overlay)
- [ ] Remove 7-key softkey bar (replaced by 4 instrument softkeys)
- [ ] Remove quick params bar (replaced by LCD status line)
- [ ] Remove keyboard hints bar (buttons self-documenting)
- [ ] Remove DockButtons + dockPosition logic (info panels get fixed position)

**Relocations (NOT deleted):**
- [ ] Top status bar remains full-width, above instrument+workspace row
- [ ] Info panels bar (Material/Probe/Beam) stays full-width, below status bar, above instrument+workspace split

**Button Consolidation:**
- [ ] Gain +/- buttons → GAIN button + arrow keys (±1 dB per spec)
- [ ] Thickness ◀/▶ + number input → arrow keys only during calibration
- [ ] Probe ◀/▶ cycling → XDCR RECALL button + list navigation

**Instrument Sizing:**
- [ ] Instrument container: `max-w-[40%]` of viewport width, `max-w-[600px]` absolute cap
- [ ] Workspace: `flex-1` fills remaining space (minimum 60%)

**New State Model:**
- [ ] Replace `activeMenu` + `calActive` with unified `activeFunction` union type
- [ ] Add `secondFActive` boolean for 2nd F modifier key
- [ ] Remove `dockPosition` state only (info panels keep their expand/collapse state)
- [ ] Keep `probeExpanded`, `materialExpanded`, `beamExpanded`, `isCoated` state

**Assumptions Requiring Confirmation:**
- [ ] 4 softkeys (not 7) matches desired UX — real 38DL Plus has 4 below the LCD
- [ ] Arrow-only value adjustment (no text input fields) is acceptable for calibration thickness entry
- [ ] Info panels (Material/Probe/Beam) fixed full-width below status bar (no more docking to left/bottom) is acceptable
- [ ] The workspace area below info panels should be empty with just a placeholder — no content designed for it now
- [ ] Gain step size should change from current 2 dB to spec-correct 1 dB
