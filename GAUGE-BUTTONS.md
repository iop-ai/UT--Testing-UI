# Gauge Buttons

Buttons and functions for the ultrasonic thickness gauge UI, derived from the Olympus/Evident 38DL Plus and 45MG instruments. Data management buttons (SAVE/SEND, ID#, NOTE, FILE) are excluded.

---

## Power

| Button | Function | 2nd F |
|--------|----------|-------|
| **ON/OFF** | Power the instrument on or off | — |

---

## Navigation

| Button | Function | 2nd F |
|--------|----------|-------|
| **MEAS** | Return to the measurement screen from any menu or parameter screen. Can be pressed at any time. | — |
| **ENTER** | Confirm a selection or accept an entered value | — |
| **↑** | Move to previous element in a list or menu. Increase parameter value. | — |
| **↓** | Move to next element in a list or menu. Decrease parameter value. | — |
| **←** | Select previous available value for a parameter. Move cursor left in text entry. | — |
| **→** | Select next available value for a parameter. Move cursor right in text entry. | — |
| **2nd F** | Activate the secondary function of the next key pressed | — |

---

## Calibration

| Button | Function | 2nd F |
|--------|----------|-------|
| **CAL ZERO** | Compensate for transducer zero offset. Initiate step block zero calibration. | **DO ZERO** — Execute zero compensation for dual element transducers. Wipe couplant off transducer tip first. Must redo when transducer temperature changes significantly. |
| **CAL VEL** | Enter semi-automatic step block velocity calibration. Couple to thick sample, press enter when stable, edit to known thickness. In THRU-COAT mode, press twice for coating velocity. | **VEL** — Open screen to manually view and change sound velocity. Range: 0.762–13.999 mm/µs (0.0300–0.5511 in/µs). Resolution: 0.001 mm/µs. In THRU-COAT mode, second press adjusts coating/oxide velocity. |
| **GAIN** | Adjust receiver gain. Press once to show current auto gain value. Arrows adjust ±1 dB. Press again to restore previous gain. Press again to return to automatic. Range: 0–99 dB. Detection threshold: 20% FSH. | — |
| **XDCR RECALL** | Recall default or custom transducer setups. Opens menu with: Default Dual Element, Custom Dual Element (10 slots), Default Single Element (22 standard + 7 high-pen + 2 oxide), Custom Single Element (35 slots). | **REF** — Enter a reference value for differential mode, temperature compensation, or other reference-based functions. |

### Transducer Setup Contents (what XDCR RECALL stores per setup)

| Parameter | Description |
|-----------|-------------|
| SETUP NAME | User-assigned name |
| MEAS TYPE | Standard, Oxide Layer, Barrier Layer, First Peak |
| PROBE TYPE | Dual element, Direct contact, Delay line, Immersion, EMAT |
| VELOCITY | Material sound velocity |
| ZERO VALUE | Calibrated zero offset |
| PULSER POWER | 60V, 110V, 150V, 200V |
| MAX GAIN | 0.0–99.0 dB (0.3 dB steps) |
| INIT GAIN | 0 dB to MAX GAIN (1 dB steps) |
| TDG SLOPE | 0.0–39.95 dB/µs |
| MB BLANK | Main bang blank (0–225 µs) |
| ECHO WINDOW | Detection gate (0–224.71 µs) |
| ECHO 1 DETECT | +SLOPE or -SLOPE |
| ECHO 2 DETECT | +SLOPE or -SLOPE (modes 2/3) |
| EXT BLANK | Extended blank value |
| V-Path correction data | Dual element custom setups only |

---

## Measurement

| Button | Function | 2nd F |
|--------|----------|-------|
| **FREEZE** | Hold the displayed waveform and thickness reading on screen. Press again, MEAS, or SAVE to unfreeze. Frozen indicator (snowflake) appears on waveform display. Use for reviewing gain parameters without coupling, high-temp measurements (minimize contact time), preventing false MIN/MAX when uncoupling. In B-scan with FREEZE REVIEW=ON, enters review mode with movable marker and arrow key navigation. | — |
| **WAVE ADJ** | Toggle display of selectable waveform parameters. Use arrows to cycle between parameters and adjust values. See WAVE ADJ Parameters section below. | — |
| **ALARM** | Access alarm configuration. See ALARM Parameters section below. | — |

### WAVE ADJ Parameters

#### With Dual Element Transducers

| Parameter | Description |
|-----------|-------------|
| EXT BLANK | Extended blank — creates blank zone from left edge where no signals are detected |
| E1 BLANK | Interval following first detected echo (Manual E-to-E mode only) |
| GAIN | Manual gain adjustment (Manual E-to-E mode only) |

#### With Single Element Transducers

| Parameter | Range / Options |
|-----------|----------------|
| DET MODE | Mode 1, Mode 2, Mode 3 |
| M3 BLANK | Blank after first back-wall echo (Mode 3 only) |
| IF BLANK | Interface blank, up to 20 µs (Modes 2 & 3 only) |
| ECHO 2 DETECT | +SLOPE, -SLOPE (Modes 2 & 3 only) |
| ECHO 1 DETECT | +SLOPE, -SLOPE |
| ECHO WINDOW | 0 ns to 224.71 µs |
| MB BLANK | Main bang blank, 0 ns to 225 µs |
| TDG SLOPE | 0.0–39.95 dB/µs |
| INIT GAIN | 0 dB to MAX GAIN |
| MAX GAIN | 0.0–99.0 dB (0.3 dB steps) |
| PULSER POWER | 60V, 110V, 150V, 200V |
| PROBE TYPE | Dual element, Direct contact, Delay line, Immersion, EMAT |
| MEAS TYPE | Standard, Oxide Layer, Barrier Layer, First Peak |

### ALARM Parameters

| Parameter | Options / Values |
|-----------|-----------------|
| ALARM ENABLE | ON, OFF |
| ALARM MODE | STANDARD, PREVIOUS THK, B-SCAN, REDUCTION RT |

#### STANDARD / B-SCAN Mode

| Parameter | Range |
|-----------|-------|
| LOW ALARM | 0.00–635.00 mm (0.000–25.000 in) |
| HIGH ALARM | 0.00–635.00 mm (0.000–25.000 in) |

#### PREVIOUS THK Mode

| Parameter | Options |
|-----------|---------|
| PREVIOUS THK MODE | ABSOLUTE DIFF, % DIFF |
| ABSOLUTE LOSS | Thickness value |
| ABSOLUTE GROWTH | Thickness value |
| % LOSS | Percentage value |
| % GROWTH | Percentage value |

#### REDUCTION RT Mode

| Parameter | Description |
|-----------|-------------|
| YELLOW ALARM | Reduction percentage for moderate alarm |
| RED ALARM | Reduction percentage for severe alarm |

#### Alarm Behavior

- HIGH or LOW indicator flashes at bottom-right of screen
- Thickness value changes color in indoor color scheme
- Audible beep when beeper is enabled
- B-SCAN mode shows alarm lines on B-scan grid
- REDUCTION RT uses three-tier color: green (below yellow), yellow (between), red (at or above)

---

## Display

| Button | Function | 2nd F |
|--------|----------|-------|
| **DISPLAY** | Access display parameters. See DISPLAY Parameters section below. | — |
| **RANGE** | Cycle waveform display range to next available value. Fixed ranges per transducer frequency and material velocity. Recycles to minimum after maximum. Press and hold to reset delay to zero. Affects display only — measurements still made outside displayed range. | **DELAY** — Edit the start position of the waveform display. |
| **ZOOM** | Toggle dynamic zoom. Automatically sets delay and range for maximum magnification around the measured echo. Zoom indicator appears on waveform. Standard mode: centers first back-wall echo. Mode 2: shows interface + first back-wall. Mode 3: shows interface + second back-wall. | **EtoE** — Select measurement mode: Standard (DE-STD), Auto Echo-to-Echo (DE-AEtoE), Manual Echo-to-Echo (DE-MEtoE). See Echo-to-Echo Modes section below. |

### DISPLAY Parameters

| Parameter | Options |
|-----------|---------|
| COLOR SCHEME | INDOOR (green on black), OUTDOOR (black on white) |
| DISPLAY BRIGHTNESS | 0%, 25%, 50%, 75%, 100% |
| WAVEFORM RECTIFICATION | FULL (negative folded around baseline), HALF- (negative lobes shown positive, positive suppressed), HALF+ (positive lobes shown, negative suppressed), RF (both lobes on either side of baseline) |
| WAVEFORM TRACE | OUTLINE (line trace), FILLED (solid area — only with FULL, HALF+, or HALF-) |
| VGA OUTPUT | ON, OFF (routes display to external screen, blanks internal) |

### Echo-to-Echo Modes (via 2nd F + ZOOM)

#### Standard (DE-STD)

- Measures time of flight from main bang to first back-wall echo
- For uncoated materials with good echo waveforms
- Triangular detection marker at back-wall echo

#### Auto Echo-to-Echo (DE-AEtoE)

- Measures time of flight between two consecutive back-wall echoes
- Excludes paint/coating/resin layer from measurement
- Echo height automatically adjusted to preset level
- Detection bar indicates the echo pair used

#### Manual Echo-to-Echo (DE-MEtoE)

- Same principle as Auto E-to-E
- Allows manual adjustment of gain, EXT BLANK, and E1 BLANK via WAVE ADJ
- For materials with noisy signals
- Detection threshold: 20% FSH

---

## Setup

| Button | Function | 2nd F |
|--------|----------|-------|
| **SETUP MENU** | Access instrument setup menus. See all submenus below. | **SP MENU** — Access special instrument menus. See Special Menu section below. |

---

### SETUP MENU Submenus

#### MEAS (Measurement)

| Parameter | Options / Values |
|-----------|-----------------|
| MEASUREMENT MODE | THICKNESS, VELOCIMETER, TIME OF FLIGHT |
| UNIT TYPE | INCH, MILLIMETER |
| RESOLUTION | STANDARD (0.01 mm / 0.001 in), LOW (0.1 mm / 0.01 in), HIGH (0.001 mm / 0.0001 in — requires HR option) |
| MIN/MAX | OFF, MIN, MAX, BOTH |
| HOLD BLANK | HOLD (hold last reading during LOS), BLANK (blank display during LOS). Requires MIN/MAX=OFF. |
| MEASURE RATE | 4 Hz, 8 Hz, 16 Hz, 20 Hz, MAX (up to 30 Hz) |
| ID OVERWRITE PROT | ON, OFF |
| QUICK SETUP RECALL | ON, OFF (single element only) |
| AGC | ON, OFF (single element only — Automatic Gain Control) |
| AVERAGING | OFF, ON (running average of last 5 readings), On-QBar (average + stability indicator) (single element only) |
| GAIN OPT | ON, OFF (dual element only — gain optimization during calibrations) |
| VPATH CAL ENABLE | ON, OFF (dual element only — enables V-Path calibration) |

#### SYSTEM

| Parameter | Options / Values |
|-----------|-----------------|
| BEEPER | ON, OFF |
| INACTIVE TIME | ON (auto power-off after ~6 min), OFF |
| LANGUAGE | English, German, French, Spanish, Japanese, Chinese, Russian, Swedish, Italian, Norwegian, Portuguese, Czech, Custom |
| RADIX TYPE | Period (.), Comma (,) |
| DEFAULT FILE DATA MODE | THICKNESS, THRU COAT, TEMP COMP, OXIDE LAYER, VELOCITY, MIN/MAX, TIME OF FLT, REDUCTION RT, SOFT CONTACT, % TOTAL THK |
| TEXT EDIT MODE | VIRTUAL (virtual keyboard), TRADITIONAL (character wheel) |
| PRINT SCREEN TO SD CARD | ON, OFF |

#### ALARM

See ALARM Parameters section above under the ALARM button.

#### DIFF (Differential Mode)

| Parameter | Options / Values |
|-----------|-----------------|
| DIFF ENABLE | ON, OFF |
| DIFF MODE | NORMAL, % RATIO, REDUCTION RT |
| REF VALUE | User-entered reference thickness (NORMAL or % RATIO mode) |
| FORMER THICKNESS | Original thickness before bending (REDUCTION RT mode) |
| LARGE FONT | THICKNESS, REDUCTION RT — which measurement appears in large font (REDUCTION RT mode) |

Formulas:
- NORMAL: Differential = Current thickness − Reference value
- % RATIO: Differential = ((Current − Reference) / Reference) × 100
- REDUCTION RT: Percentage of wall thinning vs former thickness

#### COMM (Communication)

| Parameter | Options / Values |
|-----------|-----------------|
| COMM PROTOCOL | MULTI CHAR, SINGLE CHAR |
| OUTPUT FORMAT | F1, F2, F3, F4, F5, F6, F7, F8, F9, F10 |
| DATABASE TRACKING | ON, OFF (auto-adjusts measurement params to match stored data at each ID) |
| B-SCAN OUTPUT | ON, OFF |
| 37DL PLUS OUTPUT | ON, OFF (legacy compatibility) |
| CONNECTION TYPE | USB, RS-232 |

RS-232 specific (when CONNECTION TYPE = RS-232):

| Parameter | Options / Values |
|-----------|-----------------|
| RS-232 DEVICE | PRINTER, TERMINAL, CALIPER, FISHER |
| BAUD RATE | Standard RS-232 rates |
| CONTINUOUS OUTPUT | OFF, ON, 5 SEC AVERAGE, 10 SEC AVERAGE |

Fixed RS-232: Word length=8, Stop bits=1, Parity=None.

#### B-SCAN

| Parameter | Options / Values |
|-----------|-----------------|
| B-SCAN ENABLE | ON, OFF |
| GRID SIZE | HALF SIZE (half A-scan + half B-scan), FULL SIZE (B-scan fills waveform area) |
| B-SCAN DIRECTION | LEFT TO RIGHT, RIGHT TO LEFT |
| B-SCAN LOS MODE | STOP ON LOS, CONTINUE ON LOS |
| B-SCAN FREEZE MODE | SHOW MINIMUM, SHOW MAXIMUM, SHOW CURRENT |
| B-SCAN FREEZE REVIEW | ON, OFF (enables review mode with movable marker) |
| B-SCAN MAX THK MODE | A-SCAN RANGE, SPECIFIED THK |
| B-SCAN MAX THICKNESS | 0.00–635.00 mm / 0.000–25.000 in (when SPECIFIED THK) |

Capacity: up to 10,000 readings per scan, 600 visible on screen.

#### DB GRID (Database Grid)

| Parameter | Options / Values |
|-----------|-----------------|
| DB GRID ENABLE | ON, OFF |
| GRID SIZE | HALF SIZE (up to 5 rows + A-scan), FULL SIZE (up to 11 rows, no A-scan) |
| TRANSPOSE GRID | ON, OFF |
| LINEARIZE GRID | ON, OFF |
| DATA CELL FLAG | NONE, MIN/MAX, ALARM, A-SCAN |
| GRID COLOR OPTION | ON, OFF |
| LO RANGE COLOR | RED, YELLOW, GREEN |
| LO RANGE VALUE | Thickness value (boundary between low and mid) |
| MID RANGE COLOR | RED, YELLOW, GREEN |
| HI RANGE VALUE | Thickness value (boundary between mid and high) |
| HI RANGE COLOR | RED, YELLOW, GREEN |

#### AVG/MIN (Average/Minimum)

| Parameter | Options / Values |
|-----------|-----------------|
| AVG/MIN ENABLE | ON, OFF |
| MODE | AVERAGE, MINIMUM |
| # OF READINGS | 2, 3, 4 |

"A" on screen indicates average mode, "M" indicates minimum mode.

#### TEMP COMP (Temperature Compensation)

| Parameter | Options / Values / Range |
|-----------|-------------------------|
| TEMP COMP ENABLE | ON, OFF |
| DEGREE UNITS | FAHRENHEIT, CELSIUS |
| CALIBRATION TEMP | -10°C to 500°C (14°F to 932°F) |
| TEMP COEFFICIENT | Typically -0.00018 (°C) or -0.00010 (°F) for steel. User-editable, supports +/- sign. |
| CURRENT TEMP | Temperature of the actual test piece |

Formula: Corrected thickness = MTI × V₀ × (1 + (k × (T₁ − T₀)))
Where: MTI=measured time interval, V₀=calibrated velocity, T₁=material temp, T₀=calibration temp, k=coefficient.

#### OXIDE (Oxide Layer — requires software option)

| Parameter | Options / Values |
|-----------|-----------------|
| OXIDE MEAS TYPE | THICKNESS, TIME OF FLIGHT |
| MATERIAL MEAS TYPE | THICKNESS, TIME OF FLIGHT |
| LARGE FONT | Selects which measurement (material or oxide) appears in larger font |

Compatible transducers: M2017 (min oxide 0.254 mm / 0.010 in), M2091 (min oxide 0.152 mm / 0.006 in).

#### MULTI MEAS (Multi-Measurement — requires software option)

| Parameter | Options |
|-----------|---------|
| MODE | NORMAL, SOFT CONTACT, % TOTAL THK |
| SETUP 1–4 | Select custom setups for each of up to 4 layers |

- NORMAL: Up to 4 layer thicknesses or 3 layers + sum
- SOFT CONTACT: Sagittal height, lens thickness, radius of curvature
- % TOTAL THK: Any layer as percentage of total thickness

#### PASSWORD SET

| Parameter | Description |
|-----------|-------------|
| INSTRUMENT PASSWORD | Up to 8 alphanumeric characters |
| SET | Activates the password |

Master override password: OLY38DLP

#### INSTRUMENT LOCK

| Lockable Function | ON/OFF |
|-------------------|--------|
| Calibration (CAL VEL and CAL ZERO) | ON/OFF (DO ZERO still available when locked) |
| Setup menus (SETUP MENU and SP MENU) | ON/OFF |
| Transducer setup recall (XDCR RECALL) | ON/OFF |
| Datalogger operations (except SAVE/SEND) | ON/OFF |
| Gain adjustment (GAIN) | ON/OFF |
| Waveform adjustment (WAVE ADJ) | ON/OFF |
| PASSWORD | Must enter password if one was set |

---

### SP MENU Submenus (via 2nd F + SETUP MENU)

#### CLOCK

| Parameter | Options / Values |
|-----------|-----------------|
| DATE | Editable date fields |
| TIME | Editable time fields |
| DATE MODE | MM/DD/YYYY and other standard formats |
| HOUR MODE | 12-hour, 24-hour |

Default after reset: 01/01/2010, MM/DD/YYYY, 12:00AM, 12-hour.

#### OPTIONS

| Field | Description |
|-------|-------------|
| S/N | 16-digit serial number (unique per instrument) |
| OPTION list | Shows licensed/unlicensed status of each option |
| Enter option key | Field to enter activation code |
| ACTIVATE | Activates the option |

Available software options:
- HIGH RESOLUTION
- OXIDE LAYER
- MULTI-MEASUREMENT
- HIGH PENETRATION (enables transducers as low as 0.5 MHz)

#### RESETS

| Reset Type | What It Does |
|------------|--------------|
| MEASUREMENT RESET | Returns measurement parameters to factory defaults (velocity: 5.969 mm/µs, alarms off, min/max off, rate: 4 Hz, zoom off, range: minimum, LOS: blank, resolution: standard) |
| INTERNAL MEMORY RESET | Deletes all stored data, reformats internal microSD. Does NOT delete transducer setups. |
| CLOCK RESET | Resets to 01/01/2010, 12:00AM, 12-hour, MM/DD/YYYY |
| COMMUNICATION RESET | Returns comm parameters to defaults (Multi Char, F1, USB, tracking off, B-scan output off) |
| MASTER RESET | Measurement reset + internal memory reset combined |

#### TESTS (Hardware Diagnostics)

| Test | Description |
|------|-------------|
| KEYPAD TEST | Press any key, name appears on screen. ENTER to exit. |
| VIDEO TEST | 3 vertical color strips darkening to black. Disruptions indicate display problems. |
| INTERNAL SD CARD TEST | Result: PASS or FAIL |
| EXTERNAL SD CARD TEST | Result: PASS or FAIL |
| DUAL XDCR TEST | Measures time-of-flight through each side (Tx, Rx). Similar values = normal, difference = uneven delay line wear, missing value = broken cable/element. Shows calculated ZERO VALUE. |

#### SW DIAG (Software Diagnostics)

Displays a log of errors that occurred during instrument operation.

#### STATUS

| Field | Description |
|-------|-------------|
| Internal temperature | Current instrument temp |
| Battery charge level | Current charge |
| Instrument model | Model identifier |
| Software release date | Build date |
| Software version | Version number |
| Hardware version | Version number |
| Options code | S/N for software activation |

#### REGULATORY

Displays regulatory information screen.

---

## Calibration Procedures

### Two-Point Calibration (CAL VEL + CAL ZERO)

1. Couple transducer to **thick** sample of known thickness
2. Press **CAL VEL**
3. When reading is stable, press **ENTER**
4. Edit displayed value to match known thick thickness
5. Couple transducer to **thin** sample of known thickness
6. Press **CAL ZERO**
7. When reading is stable, press **ENTER**
8. Edit displayed value to match known thin thickness
9. Press **MEAS** to complete

### Do Zero (Dual Element Only)

1. Wipe couplant from transducer tip
2. Press **2nd F** then **CAL ZERO** (DO ZERO)
3. Compensates for sound transit time in delay lines
4. Redo when transducer temperature changes significantly

### Direct Velocity Entry

1. Press **2nd F** then **CAL VEL** (VEL)
2. Enter velocity value directly
3. Range: 0.762–13.999 mm/µs (0.0300–0.5511 in/µs)
4. Resolution: 0.001 mm/µs (0.0001 in/µs)

### V-Path Calibration (Dual Element, Non-D79X)

1. Enable VPATH CAL ENABLE in MEAS settings
2. Requires multi-step test block: minimum 3 points, maximum 10
3. Builds custom V-path correction curve
4. Saved with custom dual element transducer setup

---

## Technical Specifications

| Specification | Value |
|---------------|-------|
| Thickness range (single element) | 0.1–635.0 mm (0.004–25 in) |
| Thickness range (dual element) | 0.5–635.0 mm (0.020–25 in) |
| Gain range | 0–99 dB (manual) or automatic |
| Gain step | 1 dB per key press |
| Pulser voltage | 60V, 110V, 150V, 200V |
| Frequency range | 0.5–24 MHz |
| PRF | 1 kHz burst |
| Measurement rates | 4, 8, 16, 20, 30 Hz |
| Velocity range | 0.762–13.999 mm/µs |
| Velocity resolution | 0.001 mm/µs |
| Alarm set points | 0.00–635.00 mm |
| Custom transducer setups | 35 single element + 10 dual element |
| Display | Color TFT LCD, 640×480 px |
