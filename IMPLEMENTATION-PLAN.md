# Plan: Instrument-Centered UI Refactor

## Context

The user wants to transform the ultrasonic testing UI from a softkey-based web dashboard into a realistic physical instrument simulator matching the Olympus/Evident 38DL Plus thickness gauge. The user has written clear Instructions.md specifying: delete 6 UI sections, replace with the physical instrument from the Figma UI directory, instrument ≤40% screen width, merge +/- buttons, keep A-scan config inside the instrument, regroup buttons logically.

This plan follows the exact output structure specified in Instructions.md.

---

## 1. Findings from Current UI and Docs

### What exists now

**Thickness page** (`app/thickness/page.tsx`, 2,146 lines):
- 8-section vertical layout: status bar → info panels → thickness readout → A-scan display → calibration panel → parameter panel → softkey bar → quick params → keyboard hints
- 7 softkeys (GAIN, RANGE, PULSER, RCVR, BEAM, MEAS, SETUP) with sub-menus
- Plus/minus button pairs: GAIN +/- (lines 1866-1876), RANGE +/- (via softkey arrow adjustment), probe cycling ◀/▶ (lines 2406-2415), calibration thickness ◀/▶ (lines 1916-1938)
- 25+ state variables managing physics, gates, calibration, menus, panels
- Canvas 2D A-scan via `AScanDisplay` component (1,991 lines)
- Physics pipeline: generateAScan → applyRectification → measureGate → calculateThickness
- Auto-gate tracking with EMA smoothing (findEchoPeaks, computeAutoGates)
- 3 measurement modes: P-E, Auto E-E, Manual E-E
- 3 calibration blocks (5-Step Wedge, 4-Step Block, Tipsey Block)
- Dockable info panels (Probe, Material, Beam Info) with educational dialogs

**Figma instrument** (`Ultrasonic Thickness Gauge UI/src/app/components/ThicknessGauge.tsx`, 364 lines):
- `HardKey` component: 3D button with 4 color variants (gray, blue, red, yellow), press animation via translate-y, title label
- `AScan` component: placeholder SVG waveform (NOT real physics — must be replaced with Canvas 2D)
- `ThicknessGauge` component: device body (max-w-468px), rubber bumpers, brand bar "IOP-PULSE", bezel, 4 rows of buttons
- Current button layout has GAIN+/GAIN- and RANGE+/RANGE- as separate buttons
- State: measurement, gain (0-110), range (10-500), isOn, isFrozen, secondFMode

**Spec docs**:
- GAUGE-IMPLEMENTATION-SPEC.md: 37 sections defining every button behavior, menu, screen state, calibration workflow
- GAUGE-BUTTONS.md: 15 buttons with primary and 2nd F functions

### Components/panels to DELETE from thickness page

| Section | Lines | Why |
|---------|-------|-----|
| Thickness readout | 1788-1812 | Moves inside instrument display |
| Calibration panel | 1846-1990 | Moves inside instrument display/menus |
| Parameter panel | 1992-2033 | Replaced by instrument button interaction |
| Softkey bar | 2035-2056 | Replaced by hardware buttons |
| Quick params bar | 2058-2071 | Replaced by instrument status bar |
| Keyboard hints bar | 2109-2119 | Replaced by instrument help text |
| Sub-components (partial) | 2129-2152 | QuickParam, CalValue (used only by deleted panels) |

**KEEP (not deleted):**
- Top status bar (lines 1694-1703) — TG badge + title
- Info panels bar (lines 1708-1741, 1746-1779, 2074-2107) — Probe, Material, Beam Info panels
- Supporting sub-components: CalBlockSVG, DockButtons, InfoPanelsBar

### Instrument elements that can be reused

| Element | Source | Reuse |
|---------|--------|-------|
| HardKey component | ThicknessGauge.tsx:7-29 | Direct reuse — 3D button with colors and press animation |
| Device body shell | ThicknessGauge.tsx:160-214 | Reuse — outer housing, bumpers, brand bar |
| Display bezel | ThicknessGauge.tsx:215-228 | Reuse — but replace SVG AScan with Canvas 2D AScanDisplay |
| Button layout grid | ThicknessGauge.tsx:230-363 | Modify — consolidate GAIN+/- and RANGE+/-, add proper handlers |
| 2nd F mode toggle | ThicknessGauge.tsx:175 | Reuse — amber label overlay system |

### Interactions to preserve

- All physics engine pipeline (signal generation, rectification, gate measurement, thickness calculation)
- Auto-gate tracking (findEchoPeaks, computeAutoGates, EMA smoothing)
- Calibration state machine (enterCalibration, exitCalibration, applyCalibration, calCapture)
- Measurement mode switching (P-E, Auto E-E, Manual E-E)
- Parameter adjustment via doAdjust() callback
- Keyboard handler (onKey) — remap to instrument buttons
- PRF-based update timer
- Echo stability tracking

---

## 2. ASCII Layout Proposal

### Page Layout (40/60 split)

```
┌──────────────────────────────────────────────────────────────────────────┐
│  NAV BAR (Home | Thickness | Profile)                                    │
├──────────────────────────────────────────────────────────────────────────┤
│  TOP STATUS BAR  [TG]  Ultrasonic Thickness Testing                      │
├──────────────────────────────────────────────────────────────────────────┤
│  INFO PANELS BAR (4 columns @ 25% each)                                  │
│  [PROBE ▶]  │  [MATERIAL ▶]  │  [BEAM INFO ▶]  │  [placeholder]        │
│  D790-SM    │  Carbon Steel   │  NF: 12.3mm     │                        │
│  5MHz DUAL  │  5920 m/s       │  Spread: 4.2°   │                        │
├──────────────────────────┬───────────────────────────────────────────────┤
│                          │                                               │
│    INSTRUMENT (40%)      │         RESERVED AREA (60%)                   │
│                          │                                               │
│  ┌────────────────────┐  │    (Empty. To be configured later.)           │
│  │  ● IOP-PULSE       │  │                                               │
│  ├────────────────────┤  │                                               │
│  │┌──────────────────┐│  │                                               │
│  ││  A-SCAN DISPLAY  ││  │                                               │
│  ││ (Canvas 2D with  ││  │                                               │
│  ││  full physics    ││  │                                               │
│  ││  engine)         ││  │                                               │
│  ││                  ││  │                                               │
│  ││ ┌──────────────┐ ││  │                                               │
│  ││ │  15.240  mm  │ ││  │                                               │
│  ││ │ DE-STD:4Hz   │ ││  │                                               │
│  ││ └──────────────┘ ││  │                                               │
│  │└──────────────────┘│  │                                               │
│  ├────────────────────┤  │                                               │
│  │   HARDWARE BUTTONS │  │                                               │
│  │                    │  │                                               │
│  │ [ON/OFF] [2ndF ]  │  │                                               │
│  │ [MEAS  ] [FREEZ]  │  │                                               │
│  │                    │  │                                               │
│  │ [CAL 0] [CAL V]   │  │                                               │
│  │ [XDCR ] [SETUP]   │  │                                               │
│  │                    │  │                                               │
│  │ [GAIN]  [ ↑ ] [RANGE]│                                               │
│  │ [WADJ]  [←●→] [ZOOM] │                                               │
│  │ [ALARM] [ ↓ ] [DISP] │                                               │
│  │                    │  │                                               │
│  │      [ENTER]       │  │                                               │
│  └────────────────────┘  │                                               │
│                          │                                               │
├──────────────────────────┴───────────────────────────────────────────────┤
└──────────────────────────────────────────────────────────────────────────┘
```

### Button Layout (consolidated — no +/- pairs)

```
Row 1 — Power & Control (grid-cols-4):
┌─────────┬─────────┬─────────┬─────────┐
│  ON/OFF │  2nd F  │  MEAS   │ FREEZE  │
│  (red)  │(yel/gry)│ (blue)  │(yellow) │
└─────────┴─────────┴─────────┴─────────┘

Row 2 — Calibration & Setup (grid-cols-4):
┌─────────┬─────────┬─────────┬─────────┐
│   CAL   │   CAL   │  XDCR   │  SETUP  │
│   ZERO  │   VEL   │ RECALL  │  MENU   │
│(DO ZERO)│  (VEL)  │  (REF)  │(SP MENU)│
└─────────┴─────────┴─────────┴─────────┘

Row 3 — Main Controls (3-column with D-pad center):
┌────────┐ ┌───┬───┬───┐ ┌────────┐
│  GAIN  │ │   │ ↑ │   │ │ RANGE  │
│        │ ├───┼───┼───┤ │(DELAY) │
├────────┤ │ ← │ ● │ → │ ├────────┤
│  WAVE  │ ├───┼───┼───┤ │  ZOOM  │
│  ADJ   │ │   │ ↓ │   │ │ (EtoE) │
├────────┤ └───┴───┴───┘ ├────────┤
│ ALARM  │               │DISPLAY │
└────────┘               └────────┘

Row 4 — Confirm (centered):
         ┌───────────┐
         │   ENTER   │
         └───────────┘
```

### Instrument Display (inside bezel)

```
┌──────────────────────────────────────┐
│ GN:40.5dB  RNG:50.0  VEL:5920  P-E  │ ← Status bar
├──────────────────────────────────────┤
│  FULL                           Z F  │ ← Rect label / flags
│     ╱\                              │
│    ╱  \    ╱\                        │ ← Canvas 2D waveform
│   ╱    \  ╱  \                       │   (physics engine)
│──╱──────\╱────\──────────────────────│
│  ├──▲──┤                             │ ← Gate + detection marker
│  0.00                          1.00  │ ← Delay / Range labels
├──────────────────────────────────────┤
│              15.240                  │ ← Large thickness reading
│                mm                    │
│  DE-STD:4Hz              GAIN 40dB   │ ← Mode / Gain
├──────────────────────────────────────┤
│  ← → to change value, ENTER to set  │ ← Context help text
└──────────────────────────────────────┘
```

---

## 3. Implementation Plan

### A. Current-State Audit

See Section 1 above. Summary:
- **Delete**: 6 UI sections + 5 sub-components (~880 lines of JSX)
- **Keep**: Physics pipeline, state management, calibration logic, auto-gate tracking, keyboard handler core logic (~1,200 lines)
- **Reuse from Figma**: HardKey, device body, bezel, 2nd F overlay system
- **Replace**: Figma's SVG AScan with Canvas 2D AScanDisplay

### B. Target-State Architecture

**Top-level layout:**
```
app/thickness/page.tsx
├── <div className="flex flex-col h-full">  // Full page
│   ├── <TopStatusBar/>                     // TG badge + title
│   ├── <InfoPanelsBar/>                    // 4-column: Probe, Material, Beam, placeholder
│   ├── <div className="flex flex-1">       // Main content row
│   │   ├── <InstrumentContainer>           // w-[40%] max
│   │   ├── <DeviceBody>                    // From ThicknessGauge
│   │   │   ├── <BrandBar/>                 // IOP-PULSE logo
│   │   │   ├── <DisplayBezel>              // Bezel chrome
│   │   │   │   ├── <InstrumentStatusBar/>  // GN/RNG/VEL/MODE
│   │   │   │   ├── <AScanDisplay/>         // Canvas 2D (existing)
│   │   │   │   ├── <ThicknessReadout/>     // Reading + mode + help
│   │   │   │   └── <ContextHelpBar/>       // "← → to change..."
│   │   │   └── <ButtonPanel>              // All hardware buttons
│   │   │       ├── Row1: ON/OFF, 2ndF, MEAS, FREEZE
│   │   │       ├── Row2: CAL ZERO, CAL VEL, XDCR RECALL, SETUP
│   │   │       ├── Row3: GAIN | D-PAD | RANGE
│   │   │       │         WAVE ADJ |     | ZOOM
│   │   │       │         ALARM   |     | DISPLAY
│   │   │       └── Row4: ENTER (centered)
│   │   └── </DeviceBody>
│   └── <ReservedArea>                      // w-[60%], empty
│       └── placeholder text or empty
└── </div>
```

**Component boundaries:**
- `InstrumentShell` — new component wrapping device body + bezel + buttons (ported from ThicknessGauge.tsx)
- `InstrumentDisplay` — new component for bezel contents (status bar + AScanDisplay + readout + help)
- `ButtonPanel` — new component for all hardware buttons (uses HardKey)
- `AScanDisplay` — existing component, adapted to fit inside instrument bezel
- Physics/state stays in `page.tsx` and passes down via props

**State boundaries:**
- All physics state remains in page.tsx (signal generation, gates, calibration, measurement)
- Instrument shell is presentational — receives props, fires callbacks
- Button presses map to the same handler functions that currently back the softkey system + keyboard handler

**Files to create:**
- `components/instrument/instrument-shell.tsx` — device body + bezel + button panel
- `components/instrument/hard-key.tsx` — HardKey component (ported from Figma)
- `components/instrument/button-panel.tsx` — button layout with consolidated controls
- `components/instrument/instrument-display.tsx` — bezel contents (status + A-scan + readout)

**Files to modify:**
- `app/thickness/page.tsx` — delete 6 sections, replace JSX with InstrumentShell, rewire handlers
- `components/ascan-display.tsx` — adapt sizing for instrument bezel (responsive to container)
- `app/globals.css` — add instrument-specific CSS variables (device colors, display colors)

**Files to keep unchanged:**
- `lib/ut-signal.ts`, `lib/ut-calibration.ts`, `lib/ut-materials.ts`

### C. Button/Control Mapping

| Current Control | New Control | Interaction Behavior |
|----------------|-------------|---------------------|
| GAIN softkey + Left/Right arrows (±2dB) | Single GAIN button | Press → activates gain adjustment mode. D-pad ↑/↓ adjusts ±1dB. 3-press cycle: auto → manual → restore (spec §9) |
| RANGE softkey + Left/Right arrows | Single RANGE button | Press → cycles to next fixed range value per transducer frequency (spec §14). 2nd F + RANGE = DELAY mode (edit waveform start position) |
| Softkey 3 (PULSER) | SETUP MENU → submenu | Pulser params accessed via SETUP MENU navigation |
| Softkey 4 (RCVR) | SETUP MENU → submenu | Receiver params accessed via SETUP MENU navigation |
| Softkey 5 (BEAM) | SETUP MENU → submenu | Beam params accessed via SETUP MENU navigation |
| Softkey 6 (MEAS) | 2nd F + ZOOM = EtoE | Measurement mode selection: P-E, Auto E-E, Manual E-E (spec §15) |
| Softkey 7 (SETUP) | SETUP MENU button | Opens full setup menu with 13 items (spec §16) |
| Probe cycling ◀/▶ | XDCR RECALL button | Opens transducer recall screen, arrows navigate (spec §10) |
| Cal thickness ◀/▶ | D-pad ←/→ during cal | Arrows adjust value during calibration workflow |
| Quick params display | Instrument status bar | GN/RNG/VEL/MODE shown in instrument display header |
| Info panels bar | KEPT | Remains above instrument as page-level element (Probe, Material, Beam Info) |
| Top status bar | KEPT | Remains at top with TG badge + title |

**Plus/minus consolidation:**
- GAIN+ and GAIN- (2 buttons) → single GAIN (1 button). Value adjusted by D-pad ↑↓ when gain mode active.
- RANGE+ and RANGE- (2 buttons) → single RANGE (1 button). Press cycles fixed values; no +/- needed.

### D. Behavior Preservation Checklist

| Behavior | Spec Section | Implementation |
|----------|-------------|----------------|
| **MEAS** | §3 | MEAS button (blue) returns to measurement screen from any menu. Clears activeMenu, calActive. |
| **ENTER** | §4 | ENTER button confirms selection, accepts entered value. In menus: selects item. In cal: captures echo. |
| **Arrow keys** | §5 | D-pad ↑↓: navigate menu items, adjust parameter values. ←→: select parameter values, move cursor. |
| **2nd F** | §6 | Toggle mode. When active, next button press triggers secondary function (amber label). Auto-resets after one use. |
| **CAL ZERO / DO ZERO** | §7 | CAL ZERO: initiate step block zero calibration. 2nd F → DO ZERO: execute zero compensation for DE transducers. |
| **CAL VEL / VEL** | §8 | CAL VEL: semi-auto velocity calibration. 2nd F → VEL: manual velocity entry screen. |
| **GAIN** | §9 | 3-press cycle: auto gain → manual gain (arrows ±1dB) → restore auto → repeat. Display updates GN: value. |
| **XDCR RECALL / REF** | §10 | XDCR RECALL: recall transducer setups. 2nd F → REF: enter reference value for differential mode. |
| **FREEZE** | §11 | Toggle waveform freeze. Display shows FRZ indicator. No measurement updates while frozen. |
| **WAVE ADJ** | §12 | Cycle through selectable waveform parameters. Mode-dependent parameter set. Arrows adjust current param. |
| **DISPLAY** | §13 | Access brightness, rectification, waveform trace settings. |
| **RANGE / DELAY** | §14 | RANGE: cycle fixed range values. 2nd F → DELAY: edit waveform display start position. |
| **ZOOM / EtoE** | §15 | ZOOM: max magnification around measured echo. 2nd F → EtoE: select measurement mode (P-E, Auto E-E, Manual E-E). |
| **SETUP MENU / SP MENU** | §16 | SETUP: 13-item menu (measurement, system, alarm, diff, comm, B-scan, grid, avg/min, temp, multilayer, oxide, password, lock). 2nd F → SP MENU: 7-item special menu. |
| **Measurement screen** | §1 | Status bar (gain, range, velocity, mode), waveform area, thickness reading, mode indicator, stability. |
| **Waveform indicators** | §1 | Rectification label (RF/HW/FW), freeze flag (F), zoom flag (Z), gate markers, detection threshold (20% FSH). |

### E. Implementation Phases

**Phase 1: Create instrument component shell**
- Port HardKey from ThicknessGauge.tsx → `components/instrument/hard-key.tsx`
- Create InstrumentShell with device body, bumpers, brand bar, bezel from ThicknessGauge.tsx
- Create ButtonPanel with consolidated layout (no +/- pairs)
- Create InstrumentDisplay wrapper for bezel contents
- All components are presentational (props in, callbacks out)

**Phase 2: Delete obsolete sections from thickness page**
- Remove thickness readout (lines 1788-1812)
- Remove calibration panel UI (lines 1846-1990)
- Remove parameter panel (lines 1992-2033)
- Remove softkey bar (lines 2035-2056)
- Remove quick params bar (lines 2058-2071)
- Remove keyboard hints bar (lines 2109-2119)
- Remove info panels bar (all 3 dock positions)
- Remove sub-components (QuickParam, CalValue, CalBlockSVG, DockButtons, InfoPanelsBar)
- Remove orphaned imports (Dialog, Lucide icons for panels, dock-related)

**Phase 3: Wire instrument into page**
- Replace deleted JSX with `<InstrumentShell>` component
- Apply 40/60 flex layout (instrument left, reserved right)
- Pass physics state as props to InstrumentDisplay
- Pass AScanDisplay inside instrument bezel
- Wire button onClick handlers to existing logic functions (doAdjust, handleSoftkey, etc.)

**Phase 4: Implement button behaviors per spec**
- Map each HardKey to its spec-defined behavior
- Implement 2nd F modifier system (toggle → next press uses alt function → auto-reset)
- Implement GAIN 3-press cycle (spec §9)
- Implement RANGE fixed-value cycling (spec §14)
- Implement WAVE ADJ parameter cycling (spec §12)
- Implement SETUP MENU navigation with D-pad (spec §16)
- Implement all 2nd F functions: DO ZERO, VEL, REF, DELAY, EtoE, SP MENU

**Phase 5: Migrate A-scan into instrument display**
- Adapt AScanDisplay sizing to fit inside bezel (use ResizeObserver, already built in)
- Add instrument status bar above A-scan (GN/RNG/VEL/MODE)
- Add thickness readout below A-scan (inside bezel)
- Add context help text bar at bottom of display
- Apply instrument color scheme (dark blue background, amber waveform per Figma)

**Phase 6: State and event refactor**
- Remove softkey-related state (activeMenu index-based system → button-press-based system)
- Convert parameter adjustment from arrow-key-driven to button-callback-driven
- Keep keyboard handler as secondary input (maps keyboard to button presses)
- Ensure stale closure prevention still works with new component tree

**Phase 7: Spec alignment pass**
- Walk through all 37 spec sections and verify each behavior
- Verify measurement screen layout matches spec §1
- Verify all button functions match GAUGE-BUTTONS.md
- Verify 2nd F labels appear in amber when secondFMode active
- Verify INDOOR/OUTDOOR color schemes if applicable

**Phase 8: QA and regression**
- `pnpm build` passes
- Instrument renders at ≤40% width
- All buttons respond correctly
- A-scan displays real physics waveform (not SVG placeholder)
- Calibration workflow still works through instrument buttons
- All 3 measurement modes work
- Gate tracking works
- Freeze/unfreeze works
- No console errors

### F. Agent-Based Execution Plan

#### Agent 1: UI Audit Agent
- **Role**: Inventory current state, confirm deletions
- **Scope**: Read thickness page, identify exact line ranges for deletion, list orphaned imports
- **Inputs**: thickness/page.tsx, ascan-display.tsx
- **Outputs**: Deletion manifest with line numbers, orphaned import list
- **Dependencies**: None
- **Risks**: Line numbers shift if file was edited since last read

#### Agent 2: Layout Refactor Agent
- **Role**: Create instrument component files, apply 40/60 layout
- **Scope**: Port HardKey, create InstrumentShell, ButtonPanel, InstrumentDisplay components
- **Inputs**: ThicknessGauge.tsx (Figma), button layout ASCII, spec §1 (screen layout)
- **Outputs**: 4 new component files in `components/instrument/`
- **Dependencies**: None (can work in parallel with Agent 1)
- **Risks**: Instrument exceeding 40% width on small screens, component prop interface mismatch

#### Agent 3: Controls Mapping Agent
- **Role**: Wire all button handlers, implement button behaviors per spec
- **Scope**: Map 15 buttons to handler functions, implement 2nd F system, GAIN cycle, RANGE cycling, WAVE ADJ, SETUP MENU navigation
- **Inputs**: GAUGE-BUTTONS.md, GAUGE-IMPLEMENTATION-SPEC.md (all sections), existing doAdjust/handleSoftkey logic
- **Outputs**: Updated button handlers in page.tsx, ButtonPanel with correct onClick wiring
- **Dependencies**: Agent 2 (needs component structure)
- **Risks**: Breaking existing parameter adjustment logic, incorrect 2nd F state transitions

#### Agent 4: A-Scan Behavior Agent
- **Role**: Migrate A-scan display into instrument bezel, add status/readout/help bars
- **Scope**: Adapt AScanDisplay sizing, create instrument status bar, thickness readout inside display, context help text
- **Inputs**: ascan-display.tsx, spec §1 (measurement screen layout), ThicknessGauge.tsx AScan colors
- **Outputs**: Modified AScanDisplay, InstrumentDisplay with status/readout/help
- **Dependencies**: Agent 2 (needs InstrumentDisplay component)
- **Risks**: Canvas sizing issues inside bezel, color scheme conflicts

#### Agent 5: Spec Compliance QA Agent
- **Role**: Verify all 37 spec sections, all button functions, run build
- **Scope**: Walk through every spec section, verify behavior, check GAUGE-BUTTONS.md compliance, run `pnpm build`
- **Inputs**: All modified files, GAUGE-IMPLEMENTATION-SPEC.md, GAUGE-BUTTONS.md
- **Outputs**: Compliance report, bug list, build status
- **Dependencies**: Agents 1-4 complete
- **Risks**: Spec ambiguities requiring interpretation

#### Agent 6: Integration & Cleanup Agent
- **Role**: Delete obsolete code, clean imports, verify 40% constraint, final integration
- **Scope**: Execute deletion manifest from Agent 1, remove orphaned files, update globals.css, verify layout
- **Inputs**: Deletion manifest, all new components, globals.css
- **Outputs**: Clean codebase, passing build
- **Dependencies**: Agents 1-4 complete
- **Risks**: Accidentally deleting needed code, CSS variable conflicts

### G. Risk Log

| Risk | Impact | Mitigation |
|------|--------|------------|
| Breaking physics pipeline during refactor | High — core product value | Keep all physics code in page.tsx untouched, only change JSX output |
| Instrument exceeds 40% width on narrow screens | Medium — layout requirement | Use `max-w-[40%]` with `min-w-[320px]` fallback, test at 1024px+ |
| Losing button semantics during consolidation | High — spec compliance | Map each button 1:1 to spec section, test each individually |
| A-scan Canvas sizing inside bezel | Medium — visual quality | AScanDisplay already uses ResizeObserver, will adapt to container |
| Stale closure bugs from new component tree | Medium — subtle bugs | Keep state in page.tsx, pass stable callbacks via useCallback |
| 2nd F state machine edge cases | Medium — UX bugs | Implement exactly per spec §6: toggle on → next press triggers alt → auto-reset |
| Calibration workflow breaks | High — training product | Test full cal workflow: SELECT BLOCK → DO ZERO → CAL VEL → CAL ZERO → APPLY |
| CSS conflicts between Figma styles and existing theme | Low — cosmetic | Instrument uses inline Tailwind classes, not global CSS vars |
| SVG placeholder not fully replaced | Medium — looks wrong | Verify Canvas 2D renders inside bezel, remove all SVG waveform code |

### H. Needs Approval Before Build

**Layout changes:**
- Page splits to 40% instrument (left) / 60% reserved (right)
- Instrument contains: brand bar → display bezel (status + A-scan + readout + help) → hardware buttons
- Reserved area is empty placeholder

**Deletions:**
- Thickness readout section (moves inside instrument display)
- Calibration panel UI (moves inside instrument display/menus)
- Parameter panel (replaced by instrument button interaction)
- Softkey bar (7 keys — replaced by hardware buttons)
- Quick params bar (replaced by instrument status bar)
- Keyboard hints bar (replaced by instrument context help)

**Kept (NOT deleted):**
- Top status bar (TG badge + title)
- Info panels bar (Probe, Material, Beam Info — 4 columns, expandable)

**Button consolidation:**
- GAIN+ / GAIN- → single GAIN button (D-pad ↑↓ adjusts ±1dB, 3-press cycle per spec §9)
- RANGE+ / RANGE- → single RANGE button (press cycles fixed values per spec §14)
- All other buttons are already single buttons in the spec

**Instrument sizing:**
- `max-w-[40%]` of viewport width
- Device body max-w-468px (from Figma)
- Responsive down to 320px minimum

**Assumptions requiring confirmation:**
1. PULSER, RCVR, BEAM parameters move into SETUP MENU submenus (they have no dedicated hardware buttons in the real instrument)
2. Info panels bar (Probe, Material, Beam Info) stays as a page-level element above the instrument, with educational dialogs intact
3. Dock position system stays (info panels can dock top/left/bottom)
4. Keyboard shortcuts remain as secondary input method (mapped to button presses)
5. B-scan and data management features are deferred (per prior user confirmation)
6. INDOOR/OUTDOOR color schemes are deferred to later

---

## Verification

After implementation:
1. `pnpm build` passes with no errors
2. Instrument renders on left ≤40% of screen width
3. Right 60% is empty/reserved
4. A-scan inside instrument uses Canvas 2D physics engine (not SVG placeholder)
5. All buttons are single buttons (no +/- pairs anywhere)
6. GAIN button: press activates gain mode, D-pad ↑↓ adjusts ±1dB, 3-press cycle works
7. RANGE button: press cycles fixed range values
8. 2nd F toggle works: amber labels appear, next press triggers alt function, auto-resets
9. All deleted sections are gone (no softkey bar, no info panels, no parameter panel, etc.)
10. Calibration workflow functions through instrument buttons
11. All 3 measurement modes work (P-E, Auto E-E, Manual E-E)
12. Freeze/unfreeze works via FREEZE button
13. MEAS button returns to measurement screen from any state
