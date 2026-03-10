# Gauge Button Implementation Specification

Exact behavioral specification for every button, menu, screen state, and function. Every behavior described here must match how a real Olympus/Evident 38DL Plus operates. Data management buttons (SAVE/SEND, ID#, NOTE, FILE) are excluded.

---

## Table of Contents

1. [Measurement Screen Layout](#1-measurement-screen-layout)
2. [ON/OFF](#2-onoff)
3. [MEAS](#3-meas)
4. [ENTER](#4-enter)
5. [Arrow Keys](#5-arrow-keys)
6. [2nd F](#6-2nd-f)
7. [CAL ZERO / DO ZERO](#7-cal-zero--do-zero)
8. [CAL VEL / VEL](#8-cal-vel--vel)
9. [GAIN](#9-gain)
10. [XDCR RECALL / REF](#10-xdcr-recall--ref)
11. [FREEZE](#11-freeze)
12. [WAVE ADJ](#12-wave-adj)
13. [DISPLAY](#13-display)
14. [RANGE / DELAY](#14-range--delay)
15. [ZOOM / EtoE](#15-zoom--etoe)
16. [SETUP MENU / SP MENU](#16-setup-menu--sp-menu)
17. [SETUP > MEAS](#17-setup--meas)
18. [SETUP > SYSTEM](#18-setup--system)
19. [SETUP > ALARM](#19-setup--alarm)
20. [SETUP > DIFF](#20-setup--diff)
21. [SETUP > COMM](#21-setup--comm)
22. [SETUP > B-SCAN](#22-setup--b-scan)
23. [SETUP > DB GRID](#23-setup--db-grid)
24. [SETUP > AVG/MIN](#24-setup--avgmin)
25. [SETUP > TEMP COMP](#25-setup--temp-comp)
26. [SETUP > OXIDE](#26-setup--oxide)
27. [SETUP > MULTI MEAS](#27-setup--multi-meas)
28. [SETUP > PASSWORD SET](#28-setup--password-set)
29. [SETUP > INSTRUMENT LOCK](#29-setup--instrument-lock)
30. [SP MENU > CLOCK](#30-sp-menu--clock)
31. [SP MENU > OPTIONS](#31-sp-menu--options)
32. [SP MENU > RESETS](#32-sp-menu--resets)
33. [SP MENU > TESTS](#33-sp-menu--tests)
34. [SP MENU > SW DIAG](#34-sp-menu--sw-diag)
35. [SP MENU > STATUS](#35-sp-menu--status)
36. [Calibration Procedures](#36-calibration-procedures)
37. [Technical Specifications](#37-technical-specifications)

---

## 1. Measurement Screen Layout

The measurement screen is the home screen. It must display the following elements in these positions:

### Top: ID Bar
- Full-width horizontal strip at the very top
- Left: `ID` label + current ID number (e.g., `ID 004`)
- Center: `THK:` label + previously stored thickness at that ID (e.g., `THK: 0.046`)
- Right: comment note flags, external SD card icon (if inserted)

### Center: Waveform Display (A-scan)
- Occupies the large central area below the ID bar
- Real-time ultrasonic waveform trace
- Background: dotted graticule grid lines for amplitude (vertical) and time (horizontal) reference
- Left edge (vertical text): rectification mode indicator — `FULL`, `POS`, `NEG`, or no label for `RF`
- Right edge: `Z` flag when zoom is active; `F` flag when frozen
- Bottom edge of waveform: echo detection marker — small upward-pointing triangle at the detected echo position
- Below waveform left: delay value (e.g., `0.00`)
- Below waveform right: range value (e.g., `1.00`)

### Between Waveform and Thickness
- WAVE ADJ parameter name + value when active (e.g., `EXT BLANK 1.80 us`)
- `CURRENT TEMP +540 °F` when temp compensation is enabled
- MIN/MAX values when enabled: `MIN 0.485` / `MAX 0.485` stacked vertically, to the left of the main reading

### Bottom: Thickness Reading
- Large font, centered — the dominant visual element (e.g., `0.500`)
- Units immediately to the right in smaller text (`in` or `mm`)
- Bottom-left: echo detection mode + update rate (e.g., `DE-STD:4Hz`, `SE-M1:Max`)
- Bottom-right: `GAIN` label + dB value (e.g., `40dB`); blank when in automatic mode
- `ALARM` label + `HIGH`/`LOW`/`GRN`/`YEL`/`RED` indicator when alarm is triggered
- `LOS` text when loss of signal occurs

### Right Edge: Power Indicator
- Battery level (vertical bar, each graduation = 12.5% charge)
- Lightning bolt icon when charging; `AC` when on AC power with no battery
- Flashes when battery is low

### Bottom Strip: Help Text Bar
- Context-sensitive key hints for the current mode
- One or two lines of text (e.g., `← → to change value, then ENTER or ↑`)

---

## 2. ON/OFF

| Behavior | Detail |
|----------|--------|
| Press | Toggle instrument power on or off |
| Power on | Boot to measurement screen. VGA OUTPUT resets to OFF. Clock continues running. |
| Power off during calibration | Calibration values are NOT saved — previous values are retained |
| Auto power-off | When INACTIVE TIME = ON, powers off after ~6 minutes of no key press and no measurement |

---

## 3. MEAS

| Behavior | Detail |
|----------|--------|
| From any screen | Immediately returns to the measurement screen. Works from anywhere in the software. |
| During calibration | Completes calibration and applies new values if all steps were finished. Cancels and discards if mid-procedure. |
| Unsaved menu changes | Parameters changed via left/right arrows are already applied. Text/numeric fields not confirmed with ENTER are discarded. |
| During active B-scan | First press: returns to measurement with B-scan active. Second press: resets/clears the B-scan and starts a new one. |
| While frozen | Unfreezes the display and returns to live measurement |
| In MIN/MAX mode | Resets the captured min/max values (display blanks) |

---

## 4. ENTER

| Context | Behavior |
|---------|----------|
| In menus | Selects/opens the highlighted menu item |
| In parameter screens | Confirms current value, moves highlight to next parameter |
| In numeric editing | Accepts the entered value |
| During calibration | Captures the current stable reading for the calibration step |
| In virtual keyboard | Inserts the highlighted character; `DONE` completes editing; `CANCEL` discards; `DELETE` removes character; `INSERT` adds space |
| In traditional text edit | Accepts entire character string and moves to next parameter |

---

## 5. Arrow Keys

### Up Arrow
| Context | Behavior |
|---------|----------|
| Menus/lists | Move to previous (upper) item |
| Parameter screens | Move to previous parameter; also confirms current value |
| Gain adjustment | Increase gain by 1 dB |
| WAVE ADJ active | Cycle to previous adjustable parameter |
| Virtual keyboard | Move cursor up one row |
| Traditional text edit | Cycle forward through characters (A→B→C...Z→symbols) |

### Down Arrow
| Context | Behavior |
|---------|----------|
| Menus/lists | Move to next (lower) item |
| Parameter screens | Move to next parameter |
| Gain adjustment | Decrease gain by 1 dB |
| WAVE ADJ active | Cycle to next adjustable parameter |
| Virtual keyboard | Move cursor down one row |
| Traditional text edit | Cycle backward through characters |

### Left Arrow
| Context | Behavior |
|---------|----------|
| Parameter screens | Select previous available value for current parameter |
| Text edit | Move cursor one position left |
| Virtual keyboard | Move cursor left one column |
| WAVE ADJ active | Decrease the current parameter value |
| B-scan freeze review | Move review marker one position left |

### Right Arrow
| Context | Behavior |
|---------|----------|
| Parameter screens | Select next available value for current parameter |
| Menus | Move from menu column to submenu column |
| Text edit | Move cursor one position right; in traditional mode, advance to next character position |
| Virtual keyboard | Move cursor right one column |
| WAVE ADJ active | Increase the current parameter value |
| B-scan freeze review | Move review marker one position right |

---

## 6. 2nd F

| Behavior | Detail |
|----------|--------|
| Press | Activates secondary function mode. The next key pressed triggers its secondary function instead of primary. |
| On-screen indicator | No persistent visual indicator is shown on the measurement screen |
| Double press | Cancels/toggles off the secondary function state |
| Invalid key after 2nd F | Key press is ignored (no action, no error) |
| In virtual keyboard | `2nd F + ↑` = DONE (complete editing); `2nd F + ↓` = leave embedded list |

### Complete 2nd F Key Combinations

| Sequence | Function |
|----------|----------|
| 2nd F + XDCR RECALL | **REF** — enter reference value (differential mode or temp comp) |
| 2nd F + CAL VEL | **VEL** — manually view/change sound velocity |
| 2nd F + CAL ZERO | **DO ZERO** — transducer delay compensation |
| 2nd F + SETUP MENU | **SP MENU** — special menu (clock, language, options, resets, tests, diagnostics, status) |
| 2nd F + RANGE | **DELAY** — edit waveform display start position |
| 2nd F + ZOOM | **EtoE** — echo-to-echo measurement mode selection |
| 2nd F + ↑ (single element, QUICK SETUP RECALL ON) | Recall SE-USER-1 |
| 2nd F + → (single element, QUICK SETUP RECALL ON) | Recall SE-USER-2 |
| 2nd F + ↓ (single element, QUICK SETUP RECALL ON) | Recall SE-USER-3 |
| 2nd F + ← (single element, QUICK SETUP RECALL ON) | Recall SE-USER-4 |

---

## 7. CAL ZERO / DO ZERO

### CAL ZERO — Two-Point Zero Calibration

#### Screen Flow (Dual Element)

**Prerequisite:** DO ZERO must be performed first. If not done, screen shows `Do--` in thickness area and help text: `Please wipe couplant off probe; then press 2nd F CAL ZERO.`

**Step 1 — Thick Standard:**
- Help text: `Measure THICK STANDARD; then press ENTER to continue; or press MEAS to cancel.`
- Couple to thick sample. Live thickness and waveform display.
- Press ENTER when stable — captures the reading.

**Step 2 — Enter Thick Value:**
- Value entry field appears.
- Help text: `Enter thick standard value; then CAL ZERO to measure a thin standard or MEAS to skip that step.`
- Edit value with arrow keys to match known thickness.
- Press CAL ZERO to continue to thin standard, or MEAS to skip (one-point cal — velocity only, zero unchanged).

**Step 3 — Thin Standard:**
- Help text: `Measure THIN STANDARD; then press ENTER to continue; or press MEAS to cancel.`
- Couple to thin sample. Live thickness and waveform display.
- Press ENTER when stable.

**Step 4 — Enter Thin Value:**
- Edit value to match known thin thickness.
- Press MEAS to complete calibration.

#### Formulas

```
Velocity = 2 × (T_thick - T_thin) / (t_thick - t_thin)
Zero = t_thick - (2 × T_thick / Velocity)
Displayed Thickness = Velocity × (TOF_measured - Zero) / 2
```

Where T = known thickness, t = measured time-of-flight.

#### Error Conditions

| Error | Message | Result |
|-------|---------|--------|
| Doubling detected | `Potential wrong echo detected!` | Velocity NOT updated. Reduce gain and repeat. |
| Out of range | `Invalid calibration results!` | Neither velocity nor zero updated. |
| Calibration locked | `CALIBRATION (NOT DO ZERO) ON: Key locked!` | No calibration initiated. |

#### Cancellation
- MEAS mid-procedure: discards incomplete calibration, values unchanged
- Power off mid-procedure: values NOT saved, previous values retained

### DO ZERO (2nd F + CAL ZERO)

| Step | Action |
|------|--------|
| 1 | Wipe ALL couplant off transducer face |
| 2 | Hold transducer in air (not coupled to anything) |
| 3 | Press 2nd F, then CAL ZERO |
| 4 | Gauge fires transmitter, measures interface echo time |
| 5 | Stores delay compensation value |
| 6 | Returns to measurement mode |

#### When DO ZERO Must Be Redone
- Every time a transducer is connected (D79X auto-prompts with `Do--`)
- When ambient temperature changes significantly
- When transducer wear occurs (delay line erosion)
- After changing echo detection modes (standard ↔ E-to-E)

#### THRU-COAT DO ZERO
- When pressed in THRU-COAT mode, displays: `Enable THRU COAT? YES / NO`
- YES: performs DO ZERO with THRU-COAT processing enabled
- NO: performs standard DO ZERO

#### DO ZERO Is Never Locked
- Even when CALIBRATION is locked via INSTRUMENT LOCK, DO ZERO remains available
- The lock label explicitly reads: `CALIBRATION (NOT DO ZERO)`

---

## 8. CAL VEL / VEL

### CAL VEL — Velocity Calibration

#### Screen Flow

1. Couple transducer to sample of known thickness
2. Press CAL VEL
3. Live waveform and thickness display
4. When stable, press ENTER — captures reading
5. Edit displayed value to match known thickness using arrow keys
6. Press MEAS to complete — velocity is updated

#### V-Path Calibration (when VPATH CAL ENABLE = ON)
- Pressing CAL VEL shows prompt: `VPath Calibration? YES / NO`
- YES: enters multi-point V-path calibration mode
- V-PATH CALIBRATION screen shows 10 point slots
- Minimum 3 points, maximum 10 points
- For each point: couple to step block → press CAL VEL → press ENTER → enter known thickness
- Press MEAS when all points entered
- Builds custom V-path correction curve stored with the transducer setup

#### THRU-COAT Velocity Calibration
1. First CAL VEL press: calibrates metal velocity (on thick uncoated sample)
2. CAL ZERO: zero calibration (on thin uncoated sample)
3. Second CAL VEL press: enters coating velocity calibration
   - Couple to coated sample
   - Press ENTER when stable
   - Edit to match known coating thickness
4. MEAS to complete

#### Error Conditions
- Same as CAL ZERO: `Potential wrong echo detected!` and `Invalid calibration results!`
- GAIN OPT out of range: message that transducer may not be functioning correctly

### VEL — Direct Velocity Entry (2nd F + CAL VEL)

| Behavior | Detail |
|----------|--------|
| Screen | VELOCITY screen showing current calibrated velocity value |
| Input | Arrow keys: ↑/↓ change selected digit; ←/→ move between digit positions |
| Range (dual element) | 0.762–13.999 mm/µs (0.0300–0.5511 in/µs) |
| Range (single element) | 0.508–18.699 mm/µs (0.0200–0.7362 in/µs) |
| Resolution | 0.001 mm/µs (0.0001 in/µs) |
| Confirm | Press MEAS to apply and return to measurement screen |
| THRU-COAT | Second press of 2nd F + CAL VEL opens coating/oxide velocity screen |

---

## 9. GAIN

### Three-Press Cycle

| Press | State | Behavior |
|-------|-------|----------|
| 1st | View auto gain | Current automatic gain value appears in dB at bottom-right. Waveform switches to amplitude-proportional mode. Arrow keys become active. |
| 2nd | Restore previous | Restores the last previously set manual gain value. |
| 3rd | Return to auto | Returns to automatic gain mode. Gain field becomes blank. |

### Arrow Key Adjustment
- ↑: increase gain by 1 dB
- ↓: decrease gain by 1 dB
- Changes are reflected in waveform echo heights in real-time

### Range
- 0 dB to 99 dB (manual mode)
- Step size: 1 dB per key press

### Detection Threshold
- 20% of full screen height (FSH) — the first graticule line above the baseline
- Echo peaks must reach or exceed 20% FSH to be detected for thickness calculation
- Increase gain when echo is below 20% (prevents doubling)
- Reduce gain when noise peaks are above 20% (prevents false detection)

### Display Modes

| Mode | Echo Heights | Gain Field |
|------|-------------|------------|
| Automatic (default) | Auto-scaled to consistent visible position regardless of actual amplitude | Blank (no dB shown) |
| Manual (after pressing GAIN) | Proportional to actual echo amplitude at receiver output | Shows dB value |

### AGC (Single Element Only)
- Enabled/disabled in SETUP > MEAS > AGC
- When ON: automatically brings all back-wall echoes to the same amplitude
- Default: ON
- Turn OFF when gain is at or near maximum to prevent reading instability

### GAIN OPT (Dual Element Only)
- Enabled/disabled in SETUP > MEAS > GAIN OPT
- When ON: performs material gain optimization during velocity calibration
- Evaluates signal from test block and auto-sets starting default gain

### TDG (Time-Dependent Gain) — Single Element Only

Three parameters define the TDG curve:

| Parameter | Range | Description |
|-----------|-------|-------------|
| INIT GAIN | 0 dB to MAX GAIN | Starting gain level near transducer surface |
| TDG SLOPE | 0.0–39.95 dB/µs | Rate of gain increase over time |
| MAX GAIN | 0.0–99.0 dB (0.3 dB steps) | Maximum gain level at greater depths |

**Three zones on the TDG curve (in time order):**
1. INIT GAIN zone — from time zero to MB BLANK (Mode 1) or IF BLANK (Modes 2/3)
2. TDG SLOPE zone — gain ramps from INIT GAIN toward MAX GAIN at set dB/µs rate
3. MAX GAIN zone — gain plateaus at MAX GAIN for remainder of echo window

When adjusting any TDG parameter, a black time-dependent gain curve is displayed on the waveform.

**Constraint:** MAX GAIN can never be lower than INIT GAIN. Setting INIT GAIN = MAX GAIN produces a flat gain curve (no slope effect).

---

## 10. XDCR RECALL / REF

### XDCR RECALL — Transducer Setup Recall

#### Menu Structure

Pressing XDCR RECALL opens the RECALL MENU with these items:

| Item | Contents |
|------|----------|
| ACTIVE | Currently active setup parameters (read-only view) |
| DEFAULT DUAL ELEMENT | Predefined D79X setups + generic frequency setups |
| CUSTOM DUAL ELEMENT | 10 user slots: DE-USER-1 through DE-USER-10 |
| DEFAULT SINGLE ELEMENT | 22 predefined + 2 oxide setups |
| DEFAULT HP SINGLE ELEMENT | 7 high-penetration presets (only visible with HP option) |
| CUSTOM SINGLE ELEMENT | 35 user slots: SE-USER-1 through SE-USER-35 |

#### Default Dual Element Transducers

| Transducer | Frequency | Tip Diameter |
|------------|-----------|-------------|
| D790/791/D799 | 5 MHz | 11.0 mm |
| D792/D793 | 5 MHz | 7.2 mm |
| D794/D795 | 10 MHz | 7.2 mm |
| D797 | 2 MHz | 22.9 mm |
| D798/D7226 | 7.5 MHz | 7.2 mm |
| D7912/D7913 | 10 MHz | 7.5 mm |
| MTD705 | 5 MHz | 5.1 mm |
| D7906 (THRU-COAT) | 5 MHz | 11.0 mm |
| D7908 | 7.5 MHz | 7.2 mm |

Generic setups: DEF-DE-1MHZ, DEF-DE-2MHZ, DEF-DE-3.5MHZ, DEF-DE-5MHZ, DEF-DE-7.5MHZ, DEF-DE-10MHZ

#### Auto-Recognition
- D79X series transducers are auto-recognized via identification pin in the molded plug
- Instrument auto-loads V-path correction, default gain, and probe parameters
- Non-recognized dual element transducers trigger the GENERIC SETUP SELECTION screen

#### Recall Behavior
- No confirmation dialog — pressing MEAS immediately activates the recalled setup
- All stored parameters are loaded into the active configuration
- Previous unsaved setup data is lost

#### ACTIVE Screen — Dual Element

| Parameter | Example Value |
|-----------|--------------|
| MEAS OPTION | STANDARD / AUTO E-TO-E / MANUAL E-TO-E |
| SETUP NAME | (editable text) |
| PROBE TYPE | D790/791 |
| VELOCITY | 0.2257 IN/µs |
| MAX GAIN | 52.4 dB |
| EXT BLANK | 70.00 ns |

#### ACTIVE Screen — Single Element

| Parameter | Example Value |
|-----------|--------------|
| DET MODE | MODE 1 / MODE 2 / MODE 3 |
| SETUP NAME | (editable text) |
| MEAS TYPE | STANDARD / OXIDE LAYER / BARRIER LAYER / FIRST PEAK |
| PROBE TYPE | M112 |
| VELOCITY | 0.2260 IN/µs |
| ZERO VALUE | 643.0 |
| PULSER POWER | 200 VOLTS |
| MAX GAIN | 53.9 dB |
| INIT GAIN | 33.9 dB |
| TDG SLOPE | 1.07 dB/µs |
| MB BLANK | 0.25 µs |
| ECHO WINDOW | 199.65 µs |
| ECHO 1 DETECT | -SLOPE |

### REF — Reference Value Entry (2nd F + XDCR RECALL)

| Context | Behavior |
|---------|----------|
| Differential mode (NORMAL or % RATIO) | Opens screen to enter REF VALUE (nominal reference thickness) |
| Temperature compensation | Opens CURRENT TEMPERATURE screen for quick temp entry |
| Does NOT open transducer recall menu | Completely separate function |

### Quick Setup Recall (Single Element Only, QUICK SETUP RECALL = ON)

| Key Sequence | Recalls |
|-------------|---------|
| 2nd F + ↑ | SE-USER-1 |
| 2nd F + → | SE-USER-2 |
| 2nd F + ↓ | SE-USER-3 |
| 2nd F + ← | SE-USER-4 |

---

## 11. FREEZE

### Behavior

| Action | Result |
|--------|--------|
| Press FREEZE | Freezes waveform AND thickness reading simultaneously. `F` icon appears at right side of waveform. |
| Press FREEZE again | Unfreezes — returns to live measurement |
| Press MEAS while frozen | Unfreezes and returns to live measurement |
| Press SAVE/SEND while frozen | Saves frozen reading, then unfreezes |
| Remove transducer while frozen | Frozen display remains intact — by design |

### What Can Be Done While Frozen
- Adjust gain (press GAIN, use ↑/↓ arrows) — this is an intended use case
- Review B-scan data in review mode

### What Cannot Change While Frozen
- Waveform does not update
- Thickness reading does not update

### B-Scan Freeze Review Mode (B-SCAN FREEZE REVIEW = ON)

| Feature | Behavior |
|---------|----------|
| Activate | Press FREEZE while B-scan is running |
| Review marker | Vertical line appears on B-scan at current position |
| Navigation | ← / → arrows move marker left/right through B-scan |
| Display | Thickness value and A-scan waveform update to match marker position |
| Initial position | Determined by B-SCAN FREEZE MODE: SHOW MINIMUM, SHOW MAXIMUM, or SHOW CURRENT |
| Re-center | Press FREEZE again to re-center on min/max if marker moved off screen |
| MIN indicator | Separate marker shows where minimum occurred in the B-scan |

### Interaction with MIN/MAX Mode
- Freeze before uncoupling to prevent false min/max readings from transducer-lift artifacts
- The last valid reading is held, preventing spurious values

### FREEZE Is Never Lockable
- Not listed in INSTRUMENT LOCK — always available regardless of lock state

---

## 12. WAVE ADJ

### UI Behavior
- Press WAVE ADJ: parameter name + value appear between waveform and thickness reading
- ↑/↓: cycle through available parameters
- ←/→: change value of currently selected parameter
- ENTER or ↑: confirm
- Press WAVE ADJ again: hide parameter display, return to normal view
- Waveform updates in real-time as parameters change

### Dual Element Parameters — Standard Mode

| Parameter | Description |
|-----------|-------------|
| EXT BLANK | Extended blank — zone from left edge where no signals detected. Displayed as horizontal bar above waveform. Value in µs. 0 = off. |

### Dual Element Parameters — Manual E-to-E Mode

| Parameter | Description |
|-----------|-------------|
| EXT BLANK | Same as above |
| E1 BLANK | Interval following first detected echo. Excludes unwanted peaks between first and second back-wall echoes. Value in µs. Displayed as E1 blank bar on waveform. |
| GAIN | Manual gain adjustment |

### Dual Element Parameters — Auto E-to-E Mode

| Parameter | Description |
|-----------|-------------|
| EXT BLANK | Same as above (gain is automatic in this mode) |

### Single Element Parameters (cycled via ↑/↓)

Parameters appear/disappear based on DET MODE:

| Parameter | Mode 1 | Mode 2 | Mode 3 | Range / Options |
|-----------|--------|--------|--------|----------------|
| DET MODE | ✓ | ✓ | ✓ | MODE 1, MODE 2, MODE 3 |
| M3 BLANK | — | — | ✓ | Blank after first back-wall echo |
| IF BLANK | — | ✓ | ✓ | Interface blank, up to 20 µs |
| ECHO 2 DETECT | — | ✓ | ✓ | +SLOPE, -SLOPE |
| ECHO 1 DETECT | ✓ | ✓ | ✓ | +SLOPE, -SLOPE |
| ECHO WINDOW | ✓ | ✓ | ✓ | 0 ns to 224.71 µs |
| MB BLANK | ✓ | ✓ | ✓ | 0 ns to 225 µs |
| TDG SLOPE | ✓ | ✓ | ✓ | 0.0–39.95 dB/µs |
| INIT GAIN | ✓ | ✓ | ✓ | 0 dB to MAX GAIN |
| MAX GAIN | ✓ | ✓ | ✓ | 0.0–99.0 dB (0.3 dB steps) |
| PULSER POWER | ✓ | ✓ | ✓ | 60V, 110V, 150V, 200V |
| PROBE TYPE | ✓ | ✓ | ✓ | Dual element, Direct contact, Delay line, Immersion, EMAT |
| MEAS TYPE | ✓ | ✓ | ✓ | STANDARD, OXIDE LAYER, BARRIER LAYER, FIRST PEAK |

### EXT BLANK Behavior
- Creates blanked zone from left edge of waveform
- No signals detected within this zone
- Displayed as horizontal bar above waveform
- Adjusted with ←/→ arrows
- Setting to zero turns off the extended blank
- When moved, echoes can change height as instrument re-adjusts
- CAUTION: recommended for experienced operators only — incorrect use can cause misreadings

### Pulser Power Behavior
| Voltage | Penetration | Near-Surface Resolution |
|---------|------------|------------------------|
| 60V | Less | Better |
| 110V | Good (recommended for most) | Good |
| 150V | More | Reduced |
| 200V | Most | Least |

### Detection Modes — Single Element

**Mode 1 (Contact):**
- Measures TOF from main bang to first back-wall echo
- Screen indicator: `SE-M1`
- Detection marker: downward-pointing triangle below waveform at detected echo
- Use with direct contact transducers

**Mode 2 (Delay Line / Immersion):**
- Measures TOF from interface (delay line) echo to first back-wall echo
- Screen indicator: `SE-M2`
- Detection marker: horizontal bar between interface and back-wall echo
- Additional parameters: IF BLANK, ECHO 2 DETECT

**Mode 3 (Echo-to-Echo):**
- Measures TOF between two consecutive back-wall echoes
- Screen indicator: `SE-M3`
- Detection marker: horizontal bar between two back-wall echoes
- Additional parameters: M3 BLANK, IF BLANK, ECHO 2 DETECT
- Excludes coating from measurement

### DET MODE Switching Effects
- Status bar prefix changes immediately (SE-M1 → SE-M2 → SE-M3)
- Detection marker type changes (triangle vs horizontal bar)
- Available WAVE ADJ parameters change dynamically
- Waveform recalculates measurement point
- Zero calibration should be repeated after switching

---

## 13. DISPLAY

### Parameters (in order, top to bottom)

#### COLOR SCHEME
| Option | Description |
|--------|-------------|
| INDOOR (default) | Green characters/waveform on black background. Alarm-state thickness values displayed in color (red). |
| OUTDOOR | Black characters/waveform on white background. For high ambient light. No colored alarm values. |

#### DISPLAY BRIGHTNESS
| Option | Detail |
|--------|--------|
| 0% | Backlight off. Display still visible via transflective reflection of ambient light. |
| 25% (default) | Low backlight |
| 50% | Medium (battery life specs based on this) |
| 75% | High |
| 100% | Maximum |

#### WAVEFORM RECTIFICATION
| Option | Default For | Visual |
|--------|------------|--------|
| FULL | Dual element | Negative half-cycles folded to positive side. All-positive waveform. |
| HALF+ | — | Only positive half-cycles shown. Indicator: `POS` on left edge. |
| HALF- | — | Negative lobes shown as positive, positive suppressed. Indicator: `NEG` on left edge. |
| RF | Single element | True bipolar waveform, both sides of baseline. |

#### WAVEFORM TRACE
| Option | Description |
|--------|-------------|
| OUTLINE | Line trace of signal envelope |
| FILLED | Solid filled area under waveform. Only works with FULL, HALF+, or HALF-. RF always uses OUTLINE. |

#### VGA OUTPUT
| Option | Description |
|--------|-------------|
| OFF (default) | Normal internal display |
| ON | Internal display goes blank. All content routes to external VGA monitor. Always resets to OFF on power-up. |

---

## 14. RANGE / DELAY

### RANGE

| Behavior | Detail |
|----------|--------|
| Press RANGE | Cycles to next higher available fixed range value |
| After maximum | Wraps back to smallest range |
| Press and hold | Resets delay to zero |
| During ZOOM | RANGE has no effect — blocked while zoom is active |
| Available values | Fixed per transducer frequency and material velocity. Not continuously adjustable. |
| Affects | Waveform display only — measurements still made outside displayed range |

### DELAY (2nd F + RANGE)

| Behavior | Detail |
|----------|--------|
| Press 2nd F + RANGE | Opens delay value for editing |
| Arrow keys | Adjust the start position of the waveform display |
| Effect | Shifts the waveform display window without changing range width |

---

## 15. ZOOM / EtoE

### ZOOM

| Behavior | Detail |
|----------|--------|
| Press ZOOM | Toggle on/off |
| Indicator | `Z` flag appears at right side of waveform area |
| Tracking | Dynamic — automatically repositions to follow echo in real-time |
| RANGE interaction | RANGE key is blocked while zoom is active |

#### Zoom Behavior Per Mode

| Mode | What Zoom Centers On |
|------|---------------------|
| Mode 1 / D79X dual / Standard | First back-wall echo |
| Mode 2 | Interface echo + first back-wall echo (both visible) |
| Mode 3 | Interface echo + second back-wall echo (both visible) |

### EtoE — Echo-to-Echo Mode (2nd F + ZOOM)

Opens menu to select dual element detection mode:

#### Standard (DE-STD)
- Measures TOF from main bang to first back-wall echo
- For uncoated materials with good echo waveforms
- Detection marker: triangular marker at back-wall echo
- Datalogger flag: `M`
- LOS flag: `L`

#### Auto Echo-to-Echo (DE-AEtoE)
- Measures TOF between two consecutive back-wall echoes
- Excludes paint/coating/resin layer from measurement
- Echo height automatically adjusted to preset level
- Detection marker: echo-to-echo detection bar indicating echo pair used
- Datalogger flag: `E`
- LOS flag: `I`

#### Manual Echo-to-Echo (DE-MEtoE)
- Same principle as Auto E-to-E
- Allows manual control of gain, EXT BLANK, and E1 BLANK via WAVE ADJ
- For materials with noisy signals where auto mode struggles
- E1 blank bar shown on waveform
- Detection threshold: 20% FSH
- Datalogger flag: `e`
- LOS flag: `n`

#### Recommended Transducers for E-to-E

| Transducer | Thickness Range |
|------------|----------------|
| D798 | 1.5–7.6 mm (0.060–0.300 in) |
| D790/791 | 2.5–51 mm (0.100–2.000 in) |
| D797 | 12.7–127 mm (0.500–5.000 in) |
| D7906 | 2.5–51 mm (0.100–2.000 in) |

#### LOS Behavior in E-to-E
- When only one echo is detected, the detection bar extends indefinitely to the right
- `LOS` indicator appears on screen

---

## 16. SETUP MENU / SP MENU

### SETUP MENU

| Behavior | Detail |
|----------|--------|
| Press SETUP MENU | Opens vertical menu list on left side of screen |
| Navigation | ↑/↓ to highlight, ENTER or → to open submenu |
| Exit | Press MEAS to return to measurement screen |

#### Menu Items (varies by transducer type and software options)

1. MEAS
2. SYSTEM
3. ALARM
4. DIFF
5. COMM
6. B-SCAN
7. DB GRID
8. AVG/MIN
9. TEMP COMP
10. MULTI (requires multi-measurement option)
11. OXIDE (requires oxide layer option)
12. PASSWORD SET
13. INSTRUMENT LOCK

### SP MENU (2nd F + SETUP MENU)

| Item | Description |
|------|-------------|
| CLOCK | Date/time settings |
| OPTIONS | Software option licensing |
| RESETS | Factory resets |
| TESTS | Hardware diagnostics |
| SW DIAG | Software error log |
| STATUS | Instrument info |
| REGULATORY | Compliance info |

---

## 17. SETUP > MEAS

Parameters differ based on transducer type.

### Common Parameters (Both Transducer Types)

#### MEASUREMENT MODE
| Option | Display | Description |
|--------|---------|-------------|
| THICKNESS | Thickness in units | Measures part thickness (default) |
| VELOCIMETER | Velocity in mm/µs or in/µs | Measures sound velocity (requires known thickness) |
| TIME OF FLIGHT | TOF in µs | Measures round-trip time (always µs regardless of unit setting) |

#### UNIT TYPE
| Option | Effect |
|--------|--------|
| INCH | All values in inches |
| MILLIMETER | All values in mm |

#### RESOLUTION
| Option | Metric | Imperial | Notes |
|--------|--------|----------|-------|
| STANDARD (default) | 0.01 mm | 0.001 in | Available for all transducers |
| LOW | 0.1 mm | 0.01 in | Available for all transducers |
| HIGH | 0.001 mm | 0.0001 in | Requires HR option. Single element only, ≥2.25 MHz, thickness <100mm. Not available for dual element. |

#### MIN/MAX
| Option | Display | Behavior |
|--------|---------|----------|
| OFF | Normal thickness only | Standard operation |
| MIN | MIN value left of main reading | Captures minimum thickness |
| MAX | MAX value left of main reading | Captures maximum thickness |
| BOTH | Both MIN and MAX shown | Captures both |

- Fastest update rate auto-activated when MIN/MAX is enabled
- Press MEAS to reset captured values
- MIN/MAX and HOLD BLANK are mutually exclusive

#### HOLD BLANK
| Option | During LOS |
|--------|-----------|
| HOLD | Continues displaying last measured thickness and waveform |
| BLANK | Display clears — shows `LOS`, no thickness, blank waveform |

Requires MIN/MAX = OFF to change.

#### MEASURE RATE
| Option | Readings/sec |
|--------|-------------|
| 4 Hz (default) | 4 |
| 8 Hz | 8 |
| 16 Hz | 16 |
| 20 Hz | 20 |
| MAX | Up to 30 |

### Single Element Only

#### AGC (Automatic Gain Control)
| Option | Behavior |
|--------|----------|
| ON (default) | Auto-brings all back-wall echoes to same amplitude |
| OFF | Turn off when gain is near maximum to prevent instability |

#### AVERAGING
| Option | Behavior |
|--------|----------|
| OFF | No averaging |
| ON | Running average of last 5 readings |
| On-QBar | Running average + Q-bar stability indicator on screen |

#### QUICK SETUP RECALL
| Option | Behavior |
|--------|----------|
| ON | Enables 2nd F + arrow shortcuts for first 4 custom SE setups |
| OFF | Shortcuts disabled |

### Dual Element Only

#### GAIN OPT
| Option | Behavior |
|--------|----------|
| ON | Gain optimization during zero/velocity calibrations |
| OFF | No optimization |

#### VPATH CAL ENABLE
| Option | Behavior |
|--------|----------|
| ON | Pressing CAL VEL prompts `VPath Calibration? YES/NO` |
| OFF | Standard velocity calibration only |

---

## 18. SETUP > SYSTEM

| Parameter | Options | Description |
|-----------|---------|-------------|
| BEEPER | ON / OFF | Beep on key press and alarm conditions |
| INACTIVE TIME | ON / OFF | Auto power-off after ~6 min of inactivity |
| LANGUAGE | English, German, French, Spanish, Japanese, Chinese, Russian, Swedish, Italian, Norwegian, Portuguese, Czech, Custom | Requires restart |
| RADIX TYPE | Period (.) / Comma (,) | Decimal separator |
| DEFAULT FILE DATA MODE | THICKNESS, THRU COAT, TEMP COMP, OXIDE LAYER, VELOCITY, MIN/MAX, TIME OF FLT, REDUCTION RT, SOFT CONTACT, % TOTAL THK | Default data type for new files |
| TEXT EDIT MODE | VIRTUAL / TRADITIONAL | Virtual keyboard vs legacy character wheel |
| PRINT SCREEN TO SD CARD | ON / OFF | Screenshot capture to microSD |

### Virtual vs Traditional Text Edit

**VIRTUAL:** On-screen keyboard with A-Z, 0-9, symbols. Navigate with arrows, select with ENTER. Buttons: INSERT, DELETE, DONE, CANCEL, SPACE, ←/→.

**TRADITIONAL:** Hidden circular character list. ↑/↓ cycle through characters (A-Z, 0-9, symbols — uppercase only). →moves to next position. CAL ZERO inserts character. CAL VEL deletes character. ENTER accepts entire string.

---

## 19. SETUP > ALARM

### Parameters

| Parameter | Options |
|-----------|---------|
| ALARM ENABLE | OFF / ON |
| ALARM MODE | STANDARD, PREVIOUS THK, B-SCAN, REDUCTION RT |

B-SCAN only appears when B-scan is active. REDUCTION RT only appears when file data mode = REDUCTION RT.

### STANDARD / B-SCAN Mode

| Parameter | Range |
|-----------|-------|
| LOW ALARM | 0.00–635.00 mm (0.000–25.000 in) |
| HIGH ALARM | 0.00–635.00 mm (0.000–25.000 in) |

### PREVIOUS THK Mode

| Sub-mode | Parameters |
|----------|-----------|
| ABSOLUTE DIFF | ABSOLUTE LOSS (thickness), ABSOLUTE GROWTH (thickness) |
| % DIFF | % LOSS (percentage), % GROWTH (percentage) |

**Formulas:**
- Absolute: Low alarm when `(Previous - Actual) >= ABSOLUTE LOSS`
- Absolute: High alarm when `(Actual - Previous) > ABSOLUTE GROWTH`
- %: Low alarm when `((Previous - Actual) / Previous) × 100 >= % LOSS`
- %: High alarm when `((Actual - Previous) / Previous) × 100 > % GROWTH`

### REDUCTION RT Mode

| Parameter | Description |
|-----------|-------------|
| YELLOW ALARM | Reduction percentage for moderate (yellow) alarm |
| RED ALARM | Reduction percentage for severe (red) alarm |

Three-tier indicators:
- **GRN**: reduction rate below YELLOW ALARM
- **YEL**: between YELLOW and RED
- **RED**: at or above RED ALARM

### Alarm Visual/Audio Behavior

| Indicator | Position | Condition |
|-----------|----------|-----------|
| `ALARM` label | Bottom-right of measurement screen | Always shown when enabled |
| `HIGH` / `LOW` | Flashes with red background next to ALARM | When threshold breached |
| Thickness color | Turns red | Indoor color scheme only |
| Audible | Long beep | When BEEPER = ON |
| B-scan lines | Red horizontal lines at alarm positions | B-SCAN alarm mode only |

### Alarm Behavior
- Real-time: alarm activates when threshold is breached, clears when reading returns within limits
- No latching — no acknowledge/silence mechanism
- Datalogger flags: `A` (alarm active), `L` (low), `H` (high)
- HOLD mode during LOS: alarm persists on held value
- BLANK mode during LOS: no alarm comparison occurs

---

## 20. SETUP > DIFF

### Parameters

| Parameter | Options |
|-----------|---------|
| DIFF ENABLE | OFF / ON |
| DIFF MODE | NORMAL, % RATIO, REDUCTION RT |

#### NORMAL / % RATIO Mode
| Parameter | Description |
|-----------|-------------|
| REF VALUE | Reference thickness value |

#### REDUCTION RT Mode
| Parameter | Description |
|-----------|-------------|
| FORMER THICKNESS | Original thickness before bending/thinning |
| LARGE FONT | THICKNESS or REDUCTION RT — which gets large display |

### Formulas

| Mode | Formula | Sign Convention |
|------|---------|----------------|
| NORMAL | `Current - Reference` | Positive = thicker than reference |
| % RATIO | `((Current - Reference) / Reference) × 100` | Positive = thicker |
| REDUCTION RT | `((Former - Current) / Former) × 100` | Always positive when thinning |

### Measurement Screen When DIFF Is Active
- Main thickness: normal large font position (center-bottom)
- Differential value: `DIFF 0.086` displayed left of thickness, between waveform and reading
- `THK:` in header shows reference/stored thickness
- REDUCTION RT: shows `FORMER THK` value and `RR` (reduction rate %) above waveform

### Quick REF Change
- Press 2nd F + XDCR RECALL (REF) to edit reference value without entering the full DIFF menu

### DIFF + Alarm Interaction
- Both can operate simultaneously
- Alarm compares actual thickness (not differential value) against thresholds
- DIFF and ALARM occupy different screen positions
- Both flags stored in datalogger: `D` (diff active) + `A`/`L`/`H` (alarm)

---

## 21. SETUP > COMM

### Parameters (USB mode)

| Parameter | Options |
|-----------|---------|
| COMM PROTOCOL | MULTI CHAR (for GageView), SINGLE CHAR (remote keystroke control) |
| SEND FORMAT | F1–F10 (10 output format variants) |
| DATABASE TRACKING | OFF / ON |
| B-SCAN OUTPUT | OFF / ON |
| 37DL PLUS OUTPUT | OFF / ON (legacy format compatibility) |
| CONNECTION TYPE | USB / RS-232 |

### Additional RS-232 Parameters (when CONNECTION TYPE = RS-232)

| Parameter | Options |
|-----------|---------|
| RS-232 DEVICE | PRINTER, TERMINAL, CALIPER, FISHER |
| BAUD RATE | 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200 |
| CONTINUOUS OUTPUT | OFF, ON, 5 SEC AVERAGE, 10 SEC AVERAGE |

Fixed RS-232: Word length=8, Stop bits=1, Parity=None.

### DATABASE TRACKING Auto-Adjusted Parameters

When ON, moving between IDs auto-loads:
- Alarm mode/set points
- Differential mode/reference
- Min/max mode
- Extended blank
- Resolution, Units
- Gain, Velocity
- Transducer type
- Range, Zoom
- Extended blank position
- Rectification mode

### SINGLE CHAR Protocol
- Each ASCII character sent over serial/USB acts as a front panel key press
- Enables remote control of instrument from external computer

---

## 22. SETUP > B-SCAN

### Parameters

| Parameter | Options |
|-----------|---------|
| B-SCAN ENABLE | OFF / ON |
| GRID SIZE | HALF SIZE / FULL SIZE |
| B-SCAN DIRECTION | LEFT TO RIGHT / RIGHT TO LEFT |
| B-SCAN LOS MODE | STOP ON LOS / CONTINUE ON LOS |
| B-SCAN FREEZE MODE | SHOW MINIMUM / SHOW MAXIMUM / SHOW CURRENT |
| B-SCAN FREEZE REVIEW | OFF / ON |
| B-SCAN MAX THK MODE | A-SCAN RANGE / SPECIFIED THK |
| B-SCAN MAX THICKNESS | 0.00–635.00 mm (when SPECIFIED THK) |

### Screen Layout

**HALF SIZE:**
- Top half: half-height A-scan waveform
- Bottom half: half-height B-scan cross-section
- Divider bar between with range values

**FULL SIZE:**
- B-scan fills entire waveform area — no A-scan visible

### B-Scan Building
- Each pixel column = one thickness reading
- Thickness plotted as vertical position within B-scan area
- Material cross-section appears as silhouette profile
- Up to 600 readings visible on screen at once
- Total buffer: 10,000 readings (prompts to save when full)

### Direction
- LEFT TO RIGHT: data appears at right, scrolls left (arrow → shown)
- RIGHT TO LEFT: data appears at left, scrolls right

### LOS Mode
- STOP ON LOS: B-scan stops scrolling. Thin blank vertical line inserted when signal regains.
- CONTINUE ON LOS: B-scan keeps scrolling with empty gap during LOS.

### Max Thickness Mode
- A-SCAN RANGE: vertical scale matches A-scan display range (not recommended with zoom)
- SPECIFIED THK: fixed scale from 0 to specified thickness value

### Clear/Restart
- Press MEAS to reset B-scan and begin new one

---

## 23. SETUP > DB GRID

### Parameters

| Parameter | Options |
|-----------|---------|
| DB GRID ENABLE | OFF / ON |
| GRID SIZE | HALF SIZE (up to 5 rows + A-scan) / FULL SIZE (up to 11 rows, no A-scan) |
| TRANSPOSE GRID | OFF / ON |
| LINEARIZE GRID | OFF / ON |
| DATA CELL FLAG | NONE / MIN/MAX / ALARM / A-SCAN |
| GRID COLOR OPTION | OFF / ON |
| LO RANGE COLOR | RED / YELLOW / GREEN |
| LO RANGE VALUE | Thickness boundary (low ↔ mid) |
| MID RANGE COLOR | RED / YELLOW / GREEN |
| HI RANGE VALUE | Thickness boundary (mid ↔ high) |
| HI RANGE COLOR | RED / YELLOW / GREEN |

### Cell Display
- Numeric thickness value (e.g., `0.104`, `0.295`)
- Empty cells: `---.---`
- Data cell flag letter in small box to right of value (if enabled)
- Background color per range when GRID COLOR OPTION = ON

### Data Cell Flag Characters

| Flag Setting | Character | Meaning |
|-------------|-----------|---------|
| MIN/MAX | `m` | Minimum reading |
| MIN/MAX | `M` | Maximum reading |
| ALARM | `L` | Low alarm condition |
| ALARM | `H` | High alarm condition |
| A-SCAN | `W` | Waveform stored with this reading |

### TRANSPOSE
- OFF: row labels (A, B, C...) on left, column labels (01, 02...) across top
- ON: rows and columns visually interchanged (display only, not data order)

### LINEARIZE
- OFF: normal 2D grid
- ON: two-column list (ID | THICKNESS)

### Color Mapping
- Cell thickness < LO RANGE VALUE → LO RANGE COLOR background
- Cell thickness between LO and HI → MID RANGE COLOR background
- Cell thickness > HI RANGE VALUE → HI RANGE COLOR background

### Grid Navigation
- Arrow keys move through cells
- 2nd F + ↑: jump to last ID
- 2nd F + ↓: jump to first ID
- MEAS: return to measurement with selected ID as current
- Currently active cell is highlighted/inverted

---

## 24. SETUP > AVG/MIN

| Parameter | Options |
|-----------|---------|
| AVG/MIN ENABLE | OFF / ON |
| MODE | AVERAGE / MINIMUM |
| # OF READINGS | 2, 3, 4 |

### Behavior
- `A` on screen: average mode active
- `M` on screen: minimum mode active
- Individual readings can be replaced before final save

---

## 25. SETUP > TEMP COMP

### Parameters

| Parameter | Options / Range |
|-----------|----------------|
| TEMP COMP ENABLE | OFF / ON |
| DEGREE UNITS | FAHRENHEIT / CELSIUS |
| CALIBRATION TEMP | -10°C to 500°C (14°F to 932°F) |
| TEMP COEFFICIENT | Typically -0.00018 (°C) or -0.00010 (°F) for steel. User-editable with +/- sign. |
| CURRENT TEMP | Temperature of actual test piece |

### Formula

```
Corrected thickness = MTI × V₀ × (1 + (k × (T₁ - T₀)))
```

Where: MTI = measured time interval, V₀ = calibrated velocity, T₁ = material temp, T₀ = calibration temp, k = coefficient.

### Measurement Screen
- `CURRENT TEMP +540 °F` displayed between waveform and thickness reading
- Temperature shown continuously during measurement

### Quick Temperature Change
- Press 2nd F + XDCR RECALL (REF) to open CURRENT TEMPERATURE screen
- Change temperature without navigating full TEMP COMP menu

### Sign Entry
- Move cursor to leftmost +/- character
- ↑/↓ to toggle between + and -

### Saved Data
- Both corrected thickness AND current temperature are stored per measurement point

---

## 26. SETUP > OXIDE

Requires OXIDE LAYER software option.

### Parameters

| Parameter | Options |
|-----------|---------|
| OXIDE MEAS TYPE | THICKNESS / TIME OF FLIGHT |
| MATERIAL MEAS TYPE | THICKNESS / TIME OF FLIGHT |
| LARGE FONT | MATERIAL / OXIDE LAYER |

### Compatible Transducers

| Transducer | Min Oxide Thickness |
|------------|-------------------|
| M2017 | 0.254 mm (0.010 in) |
| M2091 | 0.152 mm (0.006 in) — requires shear wave couplant |

### Measurement Screen

**LARGE FONT = OXIDE LAYER:**
- Small: `MATERIAL 0.111`
- Large: `0.022 in` (oxide)

**LARGE FONT = MATERIAL:**
- Small: `OXIDE LAYER 0.022`
- Large: `0.111 in` (material)

Mode indicator: `SE-OX2:4Hz`

### Below-Minimum or Disbonded Oxide
- Only material thickness displayed
- `OXI:` shown with no value

### Calibration (4-step)
1. CAL VEL on thick, oxide-free sample
2. CAL ZERO on thin, oxide-free sample
3. CAL VEL again on sample with known oxide thickness
4. MEAS to begin measuring

### Requirements
- Must remove external oxide/coatings from outside surface before coupling

---

## 27. SETUP > MULTI MEAS

Requires MULTI-MEASUREMENT software option.

### Parameters

| Parameter | Options |
|-----------|---------|
| MULTI ENABLE | ON |
| MULTI MODE | NORMAL / SOFT CONTACT / % TOTAL THK |

### NORMAL Mode
- Up to 4 layers (SUM MODE OFF) or 3 layers + sum (SUM MODE ON)
- SETUP 1–4: assign custom setup per layer
- All setups must use the same PROBE TYPE
- DISPLAY MODE: WAVEFORM (horizontal row below waveform) or LARGE FONT (5 rows, no waveform)
- SAVE/SEND KEY: ACTIVE (save current layer only) or AUTO-INCR ACTIVE (save and advance to next layer)

### SOFT CONTACT Mode
- For contact lens measurement
- Measures: sagittal height, lens thickness
- Entered: pedestal diameter
- Calculates: radius of curvature

### % TOTAL THK Mode
- Up to 3 layers
- Selected layers shown as percentage of total
- SHOW TOTAL: OFF / ON
- SHOW AS %: checkboxes per layer

---

## 28. SETUP > PASSWORD SET

| Field | Description |
|-------|-------------|
| INSTRUMENT PASSWORD | Up to 8 alphanumeric characters |
| SET button | Activates the password |

### Input Method
- Uses the configured text edit mode (VIRTUAL or TRADITIONAL)

### Master Password
- `OLY38DLP` — overrides any user password
- Enter master password to deactivate current password, then set a new one

---

## 29. SETUP > INSTRUMENT LOCK

### Screen Layout

```
PASSWORD                [________]

CALIBRATION (NOT DO ZERO)    OFF  ON
SETUP/SP MENU                OFF  ON
XDCR RECALL                 OFF  ON
DATALOGGER (NOT SAVE/SEND)  OFF  ON
GAIN                        OFF  ON
WAVE ADJUST                 OFF  ON

      [ SET ]  [ CANCEL ]
```

### Lockable Functions

| Function | What's Locked | Exception |
|----------|--------------|-----------|
| CALIBRATION (NOT DO ZERO) | CAL VEL, CAL ZERO | DO ZERO always available |
| SETUP/SP MENU | SETUP MENU, SP MENU | — |
| XDCR RECALL | Transducer recall | — |
| DATALOGGER (NOT SAVE/SEND) | Datalogger operations | SAVE/SEND always available |
| GAIN | Gain adjustment | — |
| WAVE ADJUST | Waveform adjustment | — |

### Locked Key Behavior
- Message in help bar: `XDCR RECALL ON: Key locked!` (name varies by function)
- Instrument continues operating normally otherwise

### Unlocking
1. SETUP MENU > INSTRUMENT LOCK
2. Enter password in PASSWORD field
3. Set functions to OFF
4. Select SET

---

## 30. SP MENU > CLOCK

### Parameters

| Parameter | Options |
|-----------|---------|
| MONTH | 1–12 |
| DAY | 1–31 |
| YEAR | Numeric |
| DATE MODE | MM/DD/YYYY (and other standard formats) |
| HOUR | 1–12 (12-hour) or 0–23 (24-hour) |
| MINUTE | 0–59 |
| HOUR MODE | 12 HOUR / 24 HOUR |

### Buttons
- SET: apply changes
- CANCEL: discard changes

### Default After Reset
- 01/01/2010, 12:00AM, 12-hour, MM/DD/YYYY

---

## 31. SP MENU > OPTIONS

### Screen Layout
- Option list showing each option and its status (Licensed / unlicensed)
- S/N: 16-digit alphanumeric serial number (unique per instrument)
- Enter option key: text field for activation code
- ACTIVATE / CANCEL buttons

### Available Options

| Option | Part Number |
|--------|------------|
| HIGH RESOLUTION | 38DLP-HR [U8147015] |
| OXIDE LAYER | 38DLP-OXIDE [U8147014] |
| MULTI-MEASUREMENT | 38DLP-MM [U8147016] |
| HIGH PENETRATION | 38DLP-HP [U8147017] |

A single activation key can unlock one, several, or all options at once.

---

## 32. SP MENU > RESETS

### Reset Types

| Type | Behavior | Confirmation |
|------|----------|-------------|
| MEASUREMENT RESET | Returns measurement params to factory defaults | `!!! WARNING !!! MEASUREMENT data will be RESET!` RESET / CANCEL |
| INTERNAL MEMORY RESET | Deletes all stored data, reformats internal microSD. Does NOT delete transducer setups. | Warning prompt, RESET / CANCEL |
| CLOCK RESET | Resets to 01/01/2010, 12:00AM, 12-hour, MM/DD/YYYY | Warning prompt, RESET / CANCEL |
| COMMUNICATION RESET | Returns comm params to factory defaults | Warning prompt, RESET / CANCEL |
| MASTER RESET | Measurement + Internal Memory reset combined | Warning prompt, RESET / CANCEL |

### Measurement Reset Default Values

| Parameter | Default |
|-----------|---------|
| Material sound velocity | 5.969 mm/µs (0.2350 in/µs) |
| Differential reference | 0.0 |
| Low alarm | 0.0 |
| High alarm | 635.0 mm (25.0 in) |
| Display update rate | 4 Hz |
| Zoom | Off |
| Range | Minimum |
| LOS condition | Blank |
| Resolution | Standard (0.01 mm / 0.001 in) |
| Min/max/alarms/differential | All off |

### Communication Reset Defaults

| Parameter | Default |
|-----------|---------|
| COMM PROTOCOL | Multi Character |
| OUTPUT FORMAT | F1 |
| DATABASE TRACKING | Off |
| B-SCAN OUTPUT | Off |
| 37DL PLUS OUTPUT | Off |
| CONNECTION TYPE | USB |

---

## 33. SP MENU > TESTS

### KEYPAD TEST
- Press any key — name appears in `Last key pressed:` field
- Press ENTER to exit

### VIDEO TEST
- Press DISPLAY to start
- Shows 3 vertical color strips darkening to black
- Disruptions indicate display problems
- Press ENTER to exit

### INTERNAL SD CARD TEST
- Press DISPLAY to start
- Result: PASS or FAIL
- FAIL: contact manufacturer for service

### EXTERNAL SD CARD TEST
- Press DISPLAY to start
- Result: PASS or FAIL
- FAIL: re-install or replace card, restart instrument

### DUAL XDCR TEST
- Press DISPLAY to start
- Shows: TYPE (transducer type), Tx (transmitter time), Rx (receiver time), ZERO VALUE

| Result | Meaning |
|--------|---------|
| Similar Tx and Rx | Normal — both delay lines in similar condition |
| Difference between Tx and Rx | Uneven delay line wear |
| Missing value | Broken cable or non-functioning element |

---

## 34. SP MENU > SW DIAG

Displays scrollable log of errors:

```
sys_storage  03684 00000000 14:14 05/17/10
STRMGR       00193 0000000A 09:32 05/17/10
```

Columns: error source, error code, hex data, time, date.
Navigate with ↑/↓. Press MEAS to exit.

---

## 35. SP MENU > STATUS

| Field | Example |
|-------|---------|
| INTERNAL TEMPERATURE | 31.5 C |
| BATTERY LEVEL | 100% |
| MODEL NAME | 38DLP |
| BUILD DATE | 02/19/2010 |
| S/W VERSION | 1.02n |
| H/W VERSION | PCB:0/GLUE:4/DAS:11 |
| S/N | 0148-5262-019A-58C3 |

---

## 36. Calibration Procedures

### Two-Point Calibration (Standard)

1. Perform DO ZERO (dual element only — wipe couplant, hold in air, 2nd F + CAL ZERO)
2. Couple to **thick** sample of known thickness
3. Press CAL VEL
4. When stable, press ENTER
5. Edit to match known thick thickness
6. Couple to **thin** sample of known thickness
7. Press CAL ZERO
8. When stable, press ENTER
9. Edit to match known thin thickness
10. Press MEAS to complete

**Order matters:** DO ZERO → CAL VEL → CAL ZERO (recommended). Reverse order is allowed but less accurate.

### One-Point Calibration
- Skip step 7–9 by pressing MEAS after step 5
- Only velocity is updated; zero offset unchanged

### Direct Velocity Entry
1. Press 2nd F + CAL VEL (VEL)
2. Enter velocity value with arrow keys
3. Press MEAS to apply

### V-Path Calibration (Dual Element, Non-D79X)
1. Enable VPATH CAL ENABLE in MEAS settings
2. DO ZERO
3. Verify echo detection on all step block thicknesses
4. Press CAL VEL → YES at V-Path prompt
5. For each point (3–10): couple → ENTER → enter known thickness → CAL VEL
6. Press MEAS when done

### THRU-COAT Calibration
1. CAL VEL on thick uncoated sample (metal velocity)
2. CAL ZERO on thin uncoated sample (zero)
3. CAL VEL again on coated sample (coating velocity)
4. MEAS to complete

### Oxide Calibration (4-Step)
1. CAL VEL on thick, oxide-free sample
2. CAL ZERO on thin, oxide-free sample
3. CAL VEL on sample with known oxide thickness
4. MEAS to begin

---

## 37. Technical Specifications

| Specification | Value |
|---------------|-------|
| Thickness range (single element) | 0.1–635.0 mm (0.004–25 in) |
| Thickness range (dual element) | 0.5–635.0 mm (0.020–25 in) |
| Gain range | 0–99 dB (manual) or automatic |
| Gain step | 1 dB |
| Pulser voltage | 60V, 110V, 150V, 200V |
| Frequency range | 0.5–24 MHz |
| PRF | 1 kHz burst |
| Measurement rates | 4, 8, 16, 20, 30 Hz |
| Velocity range (dual) | 0.762–13.999 mm/µs |
| Velocity range (single) | 0.508–18.699 mm/µs |
| Velocity resolution | 0.001 mm/µs |
| Alarm set points | 0.00–635.00 mm |
| Custom transducer setups | 35 single + 10 dual |
| B-scan capacity | 10,000 readings per scan, 600 visible |
| Display | Color TFT LCD, 640×480 px |
| Detection threshold | 20% FSH |
| Default velocity (steel) | 5.969 mm/µs (0.2350 in/µs) |
| Temp coefficient (steel) | -0.00018 per °C (-0.0001 per °F) |
