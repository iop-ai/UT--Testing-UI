# Claude Instructions

You are working inside the **ultrasonic thickness gauge UI** project.

Your job is to review the existing UI implementation in that directory together with **GAUGE-BUTTONS.md** and **GAUGE-IMPLEMENTATION-SPEC.md**, then produce a concrete implementation plan that reorganizes the UI around a more realistic instrument-centered ultrasonic thickness gauge experience.

## Primary Objective

Create a plan to refactor the current UI so the **instrument itself becomes the main embedded control surface**, while preserving and correctly mapping the real A-scan and gauge behaviors described in the requirements documents.

## Files You Must Review

1. The entire **ultrasonic thickness gauge UI** directory
2. **GAUGE-BUTTONS.md**
3. **GAUGE-IMPLEMENTATION-SPEC.md**

Do not guess. Inspect the existing implementation first, then base the plan on:
- what already exists in the UI directory,
- the button inventory and expected functions,
- the behavioral spec for screen states, navigation, calibration, waveform display, and A-scan interactions.

## Required Design Direction

### 1) Replace the current screen composition
You must remove these current UI sections from the main composition:
- Thickness read out
- A-scan display calibration panel
- Parameter panel
- Soft key panel
- Quick params
- Keyboard bar

Replace those sections with the **instrument UI found in the project directory**.

### 2) Instrument footprint
The instrument must occupy **no more than 40% of the total screen width**.
The remaining screen area should be left available for future configuration.
Do not invent the future layout beyond reserving space for it.

### 3) Button consolidation rule
Any control that currently exists as separate **plus** and **minus** buttons must be redesigned into **one logical button/control** that adjusts the value from the **A-scan bezel / instrument interaction model**.

This applies consistently across the UI.

The goal is:
- no separate floating plus/minus control pairs,
- a more realistic instrument-style interaction pattern,
- value changes driven by the instrument controls and A-scan bezel logic.

### 4) A-scan ownership rule
All A-scan-related configuration and behavior must remain attached to, and implemented through, the **instrument A-scan experience**.
Do not split A-scan configuration into detached side panels.

### 5) Logical control regrouping
Reconfigure the button layout so the controls make operational sense.
Group them by workflow and operator intent, such as:
- navigation,
- measurement,
- calibration,
- waveform adjustment,
- display/range/zoom,
- setup and secondary functions.

The grouping should feel like a real handheld thickness gauge, not a generic software dashboard.

## Planning Requirements

Before proposing implementation steps, you must first produce an **ASCII layout mockup** of the planned screen.

The ASCII must show:
- overall screen structure,
- the instrument positioned within the 40% width limit,
- the reserved empty/future workspace area,
- major instrument sections,
- where the A-scan lives,
- where the physical-style controls/buttons will live.

Do this **before** the implementation plan.

## Plan Output Requirements

After the ASCII layout, provide a structured implementation plan that includes:

### A. Current-state audit
Summarize:
- what exists now,
- which components/panels must be deleted,
- which instrument elements already exist and can be reused,
- which interactions already exist and should be preserved.

### B. Target-state architecture
Define the target UI architecture, including:
- top-level layout containers,
- instrument container,
- reserved workspace area,
- A-scan rendering ownership,
- control/input model,
- state boundaries,
- reusable components,
- removal or migration of obsolete panels.

### C. Button/control mapping
Create a mapping from:
- current buttons and controls,
- to new instrument-centered controls,
- including which plus/minus pairs are merged,
- and how each merged control changes values.

Be explicit about interaction behavior.

### D. Behavior preservation checklist
Identify which behaviors from the spec must remain accurate, including at minimum:
- MEAS behavior,
- ENTER behavior,
- arrow key behavior,
- 2nd F behavior,
- CAL ZERO / DO ZERO,
- CAL VEL / VEL,
- GAIN,
- XDCR RECALL / REF,
- FREEZE,
- WAVE ADJ,
- DISPLAY,
- RANGE / DELAY,
- ZOOM / EtoE,
- measurement screen behavior,
- waveform/A-scan indicators and status labels.

### E. Implementation phases
Break the work into phases, for example:
1. Layout restructuring
2. Panel removal
3. Instrument insertion and sizing
4. Button remapping and consolidation
5. A-scan migration into instrument
6. State and event refactor
7. Spec-alignment pass
8. QA and regression checklist

### F. Agent-based execution plan
Create a plan using a small team of specialized agents. For each agent, define:
- role,
- scope,
- inputs,
- outputs,
- dependencies,
- risks to watch.

Use a practical team structure such as:
- **UI Audit Agent**
- **Layout Refactor Agent**
- **Instrument Integration Agent**
- **Controls Mapping Agent**
- **A-Scan Behavior Agent**
- **Spec Compliance QA Agent**

### G. Risk log
Call out likely implementation risks, such as:
- breaking existing state flow,
- losing real button semantics,
- duplicating A-scan settings,
- instrument exceeding the 40% width constraint,
- mismatches between current mock UI and spec behavior.

### H. Approval gate
End with a concise section titled **Needs Approval Before Build** that clearly lists:
- the layout changes,
- the deletions,
- the button consolidation approach,
- the instrument sizing rule,
- and any assumptions that must be confirmed before coding begins.

## Important Constraints

- Do **not** start coding yet.
- Do **not** skip the ASCII layout.
- Do **not** preserve obsolete side panels just because they already exist.
- Do **not** separate A-scan settings from the instrument.
- Do **not** keep separate plus/minus buttons where one consolidated instrument control should exist.
- Do **not** exceed the 40% screen allocation for the instrument.
- Do **not** produce a vague plan. Make it implementation-ready.

## Output Style

Your response must be organized in this exact order:

1. **Findings from current UI and docs**
2. **ASCII layout proposal**
3. **Implementation plan**
4. **Agent team plan**
5. **Risks and assumptions**
6. **Needs Approval Before Build**

Be precise, critical, and implementation-oriented.
