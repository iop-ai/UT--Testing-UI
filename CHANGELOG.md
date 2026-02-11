# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

### Changed
- **Info Panels Bar header layout** — DockButtons moved from 4th column to far-right toolbar in top/bottom dock modes:
  - Panels now use CSS Grid `1fr` columns instead of fixed 25% width (3 equal columns fill available space)
  - DockButtons pinned right via new `.info-panels-dock-toolbar` class (flex-shrink: 0)
  - Left-dock mode unchanged (dock buttons remain in sidebar header)
  - Panels truncate on narrow widths rather than pushing dock buttons off-screen
- **Left-dock scroll for Info Panels Bar** — panels now scroll independently below pinned header:
  - Added `.info-panels-body` wrapper around all 3 panel columns + dock toolbar
  - Left-dock body uses `flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden` for scroll
  - "Panels" header + dock buttons stay pinned at sidebar top while panels scroll
  - Top/bottom dock: grid layout moved from outer container to `.info-panels-body`
- **Fix Info Panels Bar content clipping** — Beam Spread + K-Value row no longer cut off:
  - Switched top/bottom dock from `display: flex` to `display: grid` (`grid-template-columns: 1fr 1fr 1fr auto`)
  - Grid avoids the flex-basis: 0% cross-axis sizing issue that caused incorrect container height
  - Removed `transition: all 0.2s ease` from `.info-panels-container` (prevented height animation clipping)
  - Columns retain `overflow: visible` and `min-width: 0`
  - Left-dock flex layout unchanged (`overflow-y: auto` for sidebar scroll)
- **Complete rewrite of THICKNESS-PAGE-UI-REFERENCE.md** — expanded from 1,325 to 1,645 lines with extreme detail:
  - Added table of contents with 25 linked sections
  - Documented new docking system (top/left/bottom) with sessionStorage persistence, DockButtons component, layout behavior
  - Documented extracted InfoPanelsBar sub-component with full 31-property props interface
  - Updated info panels from 4-column inline to 3-panel dockable layout (MATERIAL, PROBE, BEAM INFO + dock controls)
  - Added PROBE panel with navigation arrows, wave mode, element size, bandwidth fields
  - Updated BEAM INFO panel: K-Value changed from 2x2 button grid to range slider
  - Added curvature field (FLAT) to MATERIAL panel
  - Updated title from "Thickness Gauge" to "Ultrasonic Thickness Testing (UTT) Simulator"
  - Updated SETUP submenu: 4 items (removed Probe — now in info panel arrows)
  - Corrected SetupSub type (removed "probe" value)
  - Added mount guard and dock initialization to effects pipeline
  - Updated all line numbers to match current codebase (~2,662 lines)
  - Added DockButtons and InfoPanelsBar to sub-components section

### Added
- **Comprehensive code comments across all 12 active files** — file headers, section markers, and inline annotations explaining intent, physics, data flow, and assumptions. No code changes. Files commented:
  - `app/thickness/page.tsx` — page purpose, 25+ state variables, signal pipeline, measurement modes, calibration workflow, softkey system, auto-gate tracking, keyboard controls
  - `lib/ut-signal.ts` — full signal chain, 17 physics models, material database legend, waveform generation, gate measurement, noise models
  - `lib/ut-calibration.ts` — zero offset math, velocity calibration, DAC/TCG, drift validation, calibration workflow (5-step)
  - `lib/ut-materials.ts` — material/couplant/transducer databases, beam physics (near field, spread, wavelength)
  - `components/ascan-display.tsx` — 10-stage rendering pipeline, theme awareness, UT display concepts
  - `app/globals.css` — 18 CSS sections, theme variable strategy, instrument chrome classes
  - `app/layout.tsx`, `app/page.tsx`, `app/profile/page.tsx` — page purpose, data flow
  - `components/theme-provider.tsx`, `components/theme-toggle.tsx` — mount guard, theme config
  - `components/ui/dialog.tsx`, `lib/utils.ts` — shadcn/ui usage note, cn() helper

### Removed
- **Dead code cleanup**: Removed 113 orphaned/unused files (~46,000 lines) left behind from deleted pages
  - 13 lib files: ut-settings, ut-worker, ut-autocal, ut-weld, ut-anglebeam, ut-probes, ut-tofd, ut-codes, ut-dgs, ut-datalog, ut-datalogger, ut-corrosion, ut-export
  - 7 hooks: use-keyboard-controls, use-instrument-sounds, use-settings, use-signal-worker, use-animation-frame, use-toast, use-mobile
  - 37 orphaned components: ut-gauge, ut-instrument, softkey-menu, calibration-wizard, autocal-dialog, training-platform, training-panel, tofd-display, weld-overlay, flaw-detector-readout, thickness-readout, measurement-readout, bscan-display, cscan-display, spectrum-display, dgs-diagram, corrosion-map, code-compliance-panel, data-log-panel, datalogger-panel, plan-view, app-nav, collapsible-panel, control-panel, display-controls, gate-panel, instrument-controls, instrument-header, instrument-status-bar, keyboard-overlay, material-panel, mode-switch, preset-selector, readout-bar, settings-panel, status-bar, transducer-panel
  - 56 unused shadcn/ui components (kept only dialog.tsx)
  - Empty hooks/ directory removed
- Full backup preserved in `Revisions/backup_2026-02-10_19-07-26/`

### Added
- **Dockable Info Panels Bar**: Info panels (Material, Probe, Beam Info) can now be docked to 3 positions: top (default, horizontal), left (vertical sidebar, 220px), or bottom (horizontal). Dock position is persisted to sessionStorage across page reloads.
- **Dock control buttons**: Two icon buttons (using lucide-react PanelTop/PanelLeft/PanelBottom) allow switching between dock positions. Buttons appear in the 4th column (top/bottom) or in a sidebar header (left).
- **Neumorphic panel styling**: New CSS utility classes for info panels — `.info-tab-header` with outer shadow, top-edge highlight, expanded state via `data-expanded` attribute, animated chevron rotation; `.info-panel-content` with inset shadow; `.info-panel-field` / `-label` / `-value` for consistent field layout.
- **CSS variables**: 4 new `--inst-panel-*` tokens in both light and dark themes: `--inst-panel-shadow-outer`, `--inst-panel-shadow-inset`, `--inst-panel-highlight`, `--inst-panel-tab-active-bg`.

### Changed
- **Info Panels Bar extracted**: Moved ~300 lines of inline panel JSX into a separate `InfoPanelsBar` sub-component with typed props interface for cleaner architecture.
- **Layout restructured**: Page layout now wraps thickness readout + A-scan in a "middle section" div that switches between `flex-col` (top/bottom dock) and `flex-row` (left dock) for proper sidebar layout.
- **Panel styling upgraded**: Replaced inline Tailwind classes on tab headers, content areas, and field rows with semantic CSS classes (`.info-tab-header`, `.info-panel-content`, `.info-panel-field`, etc.).
- **Chevron animation**: Panel expand/collapse indicator now uses CSS `transition-transform` with 90deg rotation instead of swapping between ▶/▼ characters.

### Changed
- **Probe selection moved to info panel**: Probe cycling (prev/next buttons) now lives in the PROBE info panel header instead of SETUP > Probe submenu. Removed "Probe" from SETUP softkey menu and parameter panel. Probe panel label changed from "Name:" to "Probe:" with ◀/▶ navigation buttons.
- **Probe panel fields**: Renamed "Freq" to "Frequency", "Size" to "Element Size". Added Wave Mode and Bandwidth fields. Removed frequency from probe preset names (e.g., "D790-SM 5 MHz" → "D790-SM"). Reordered: Probe → Frequency → Type → Wave Mode → Element Size → Bandwidth. Decoupled probe selection from rectification — changing probe no longer resets rectification.
- **Info panel tab icons**: Added lucide-react icons to tab headers — Radio for PROBE, Layers for MATERIAL, Radar for BEAM INFO. Icons are 12px (w-3 h-3) and aligned inline with tab titles.
- **Info panel tab order**: Reordered left-to-right: Material → Probe → Beam Info → Placeholder.
- **Status bar badge**: Changed "Thickness Gauge" to "Ultrasonic Thickness Testing (UTT) Simulator"
- **Beam Info panel labels and order**: Renamed "NF:" to "Near Field:", "Spread:" to "Beam Spread Half-Angle (θ):", "λ:" to "Wavelength (λ):". Reordered fields: Wavelength → Near Field → Beam Spread
- **Material panel labels**: Renamed "Name:" to "Material:", "Vel:" to "Sound Velocity:", "Thk:" to "Thickness:", "Coat:" to "Coating:". Added new "Curvature:" field (displays FLAT) below Thickness. Thickness display limited to 3 decimal places (thousandths) for imperial. Sound Velocity moved from Material tab to top of Beam Info tab.
- **K-Value slider**: Replaced the 2x2 button grid with a compact discrete range slider (4 stops: -3dB to -20dB) inline on a single row: `Beam Spread (Half-Angle): 4.2°  K-Value: [slider] -6 dB`.

### Fixed
- **Unit conversion in educational dialogs**: Near Field and Wavelength info dialogs now display velocity in the selected unit system (m/s or in/µs) instead of always showing m/s. Lines 1586, 1668 in page.tsx.

### Changed
- **Trademark Cleanup**: Replaced all "38DL+", "38DL PLUS", "Epoch 650" brand names with generic "Thickness Gauge" / "Flaw Detector" across all files
  - UI badge: "38DL+" -> "Thickness Gauge" in thickness page status bar
  - Comments: "38DL Plus/PLUS" -> "Thickness Gauge", "Epoch 650" -> "Flaw Detector"
  - Removed "Olympus" from non-probe-catalog comments
  - Files affected: page.tsx, ascan-display.tsx, softkey-menu.tsx, ut-gauge.tsx, ut-signal.ts, ut-autocal.ts, ut-datalogger.ts, ut-anglebeam.ts, ut-codes.ts, ut-probes.ts, datalogger-panel.tsx, autocal-dialog.tsx
- **Updated THICKNESS-PAGE-UI-REFERENCE.md**: Comprehensive rewrite with corrected 7-key softkey bar, full parameter lists by menu, calibration key matrix, all state variables with line numbers, type definitions, key functions, auto-gate constants
- **Enhanced THICKNESS-PAGE-UI-REFERENCE.md** (741 -> 1325 lines): Added signal processing pipeline (3-stage waveform chain), measurement computation (P-E + E-E), unit conversion system, effects pipeline (6 useEffect hooks), calibration state machine flow diagram, keyboard controls detail, derived state table (12 useMemo), visibility conditions summary, CalBlockSVG internals, CalState interface (19 fields), CSS details for all sections, value sources for all displays, expanded parameter lists with sources, instruction text table, sub-component props/CSS

### Added (previous session)
- CHANGELOG.md file to track all changes going forward
- Comprehensive "Recent Changes (2026-02-10)" section in CLAUDE.md documenting UI restructuring

### Changed (previous session)
- Updated CLAUDE.md with 15 detailed sections covering thickness page restructuring

## [2026-02-10] - Session 2 (UI Restructuring)

### Added
- **Info Panels Bar** - 4-column expandable panel layout (25% width each):
  - PROBE panel: name, type (DUAL/SE), frequency, element size
  - MATERIAL panel: name, velocity, thickness, coating toggle (COAT/NONE)
  - BEAM INFO panel: Near Field, Spread, Wavelength, K-Value selector
  - Placeholder panel for future features
- **K-Value Beam Spread Customization**:
  - 4 presets: 0.44 (-3 dB), 0.51 (-6 dB), 0.88 (-12 dB), 1.22 (-20 dB)
  - Formula: sin(θ) = K × λ / D
  - 2×2 button grid in BEAM INFO panel
- **Educational Info Dialogs**:
  - Wavelength dialog: Formula, flaw detection effects (Rayleigh/Stochastic/Geometric regions), practical guidelines
  - Near Field dialog: Formula, Fresnel zone characteristics, spurious tone bursts, measurement implications
  - Both dialogs units-aware (imperial/metric)
- **State Variables** (app/thickness/page.tsx lines 418-427):
  - `probeExpanded`, `materialExpanded`, `beamExpanded` - Panel expansion states
  - `isCoated` - Coating toggle state
  - `beamSpreadKValue` - Beam spread K-Value (default: 1.22)
  - `wavelengthDialogOpen`, `nearFieldDialogOpen` - Dialog visibility
  - `resolution` - Measurement resolution (0.01mm standard, 0.001mm high)

### Changed
- **Status Bar Simplified** (app/thickness/page.tsx lines 1459-1468):
  - Removed: probe info, material info, mode indicators, gain/range displays
  - Kept: TG badge, CAL indicator (pulsing green), FRZ indicator (pulsing red)
- **Beam Spread Calculation** (lines 522-535):
  - Now uses user-selectable `beamSpreadKValue` instead of hardcoded 1.22
  - Wrapped in `useMemo` for performance
- **Line Count**: 1,668 → 2,146 lines (+478 lines, +28.7%)

### Removed
- Beam info bar (content moved to BEAM INFO panel in info panels bar)
- Probe/material/mode indicators from top status bar
- Gain/Range displays from beam info bar (redundant with other sections)
- ~685 lines of orphaned Dialog content from previous session

### Fixed
- Runtime error: Added missing `resolution` state variable
- Parsing errors from orphaned Dialog JSX (~685 lines removed)
- Duplicate A-scan display (removed first instance)

## [2026-02-10] - Session 1 (Emergency Revert)

### Changed
- **Git Reset** to commit 12093f1 (pre-audit stable baseline)
  - Command: `git reset --hard 12093f1`
  - Reason: Accumulated parsing errors, runtime errors, duplicate components
  - Date: ~2:00 AM CST
  - Restored stable working version

### Context
- Previous session introduced multiple bugs during audit/cleanup
- Status: Successfully reverted to working state

## Revision Control Workflow (Going Forward)

### Before Making Changes

1. **Create timestamped backup**:
   ```powershell
   .\backup-revision.ps1
   ```
   This creates a backup in `Revisions/backup_YYYY-MM-DD_HH-mm-ss/`

2. **Create feature branch** (optional but recommended):
   ```bash
   git checkout -b feature/description-of-change
   ```

3. **Document planned changes** in CHANGELOG.md under `[Unreleased]`

### After Making Changes

1. **Update CHANGELOG.md** with actual changes made
2. **Test the changes** - verify build succeeds, no runtime errors
3. **Commit with descriptive message**:
   ```bash
   git add .
   git commit -m "Type: Brief description

   - Detailed change 1
   - Detailed change 2

   Files modified:
   - app/thickness/page.tsx (+123 lines)
   - components/new-component.tsx (new file)

   Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>"
   ```

4. **Tag stable versions**:
   ```bash
   git tag -a v0.1.0 -m "Stable version with XYZ feature"
   ```

### Emergency Recovery

If changes break the build or cause errors:

1. **Check recent commits**:
   ```bash
   git log --oneline -10
   ```

2. **Revert to last working commit**:
   ```bash
   git reset --hard <commit-hash>
   ```

3. **Restore from backup** (if needed):
   ```powershell
   # Copy files from Revisions/backup_YYYY-MM-DD_HH-mm-ss/
   ```

## File Locations

- **Backups**: `Revisions/backup_YYYY-MM-DD_HH-mm-ss/`
- **Backup script**: `backup-revision.ps1`
- **Revert instructions**: `REVERT-INSTRUCTIONS.md`
- **Project docs**: `CLAUDE.md`, `THICKNESS-PAGE-UI-REFERENCE.md`
- **Session transcripts**: `.claude/*.jsonl`

## Best Practices

1. **Commit frequently** - Small, focused commits are easier to understand and revert
2. **Test before committing** - Run `pnpm build` to catch errors early
3. **Document in CHANGELOG** - Update this file with every change
4. **Create backups** - Use backup-revision.ps1 before major refactoring
5. **Use branches** - Keep experimental work separate from stable code
6. **Tag releases** - Mark stable versions with git tags

---

**Note**: This CHANGELOG was created on 2026-02-10 after an 8-hour work loss incident. Going forward, ALL changes will be documented here before committing.
