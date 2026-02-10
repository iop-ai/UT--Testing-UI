"use client"

import { useState, useEffect, useCallback, useRef } from "react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Active control groups matching real UT instrument front-panel knobs */
export type ActiveControl =
  | "gain"
  | "range"
  | "delay"
  | "gate-a"
  | "gate-b"
  | "none"

/** Sub-mode when a gate is the active control */
export type GateSubMode = "start" | "threshold" | "width"

/** Rectification cycle order matching instrument R key behavior */
export type RectificationMode = "rf" | "half-wave" | "full-wave"

/** Zoom modes cycled by Z key */
export type ZoomMode = "off" | "gate-a" | "gate-b" | "custom"

/** All keyboard actions that can be dispatched */
export type KeyboardAction =
  | { type: "gain-change"; delta: number }
  | { type: "range-change"; delta: number }
  | { type: "delay-change"; delta: number }
  | { type: "gate-start-change"; gate: "a" | "b"; delta: number }
  | { type: "gate-threshold-change"; gate: "a" | "b"; delta: number }
  | { type: "gate-width-change"; gate: "a" | "b"; delta: number }
  | { type: "freeze-toggle" }
  | { type: "peak-hold-toggle" }
  | { type: "clear-peak" }
  | { type: "units-toggle" }
  | { type: "rectification-cycle" }
  | { type: "zoom-cycle" }
  | { type: "save-reading" }
  | { type: "auto-calibrate" }
  | { type: "reject-toggle" }
  | { type: "dac-add-point" }
  | { type: "print-export" }
  | { type: "show-help" }

/** Callback signature the consumer provides to handle actions */
export type KeyboardActionHandler = (action: KeyboardAction) => void

/** Configuration options for the hook */
export interface UseKeyboardControlsOptions {
  /** Called whenever a keyboard shortcut triggers an action */
  onAction: KeyboardActionHandler
  /** Whether keyboard controls are enabled (default true) */
  enabled?: boolean
  /** Step sizes for gain adjustment (dB) */
  gainSteps?: {
    normal: number  // default 1
    coarse: number  // shift, default 6
    fine: number    // ctrl, default 0.1
  }
  /** Step size for range adjustment (mm) */
  rangeStep?: number
  /** Step size for delay adjustment (us) */
  delayStep?: number
  /** Step size for gate start adjustment (us) */
  gateStartStep?: number
  /** Step size for gate threshold adjustment (% FSH) */
  gateThresholdStep?: number
  /** Step size for gate width adjustment (us) */
  gateWidthStep?: number
}

/** State returned by the hook for UI display */
export interface KeyboardControlsState {
  /** Currently active control group */
  activeControl: ActiveControl
  /** Sub-mode for gate adjustment */
  gateSubMode: GateSubMode
  /** Whether help overlay should be shown */
  helpVisible: boolean
  /** Last action description (for transient display) */
  lastAction: string
  /** Timestamp of last action (for fade-out timing) */
  lastActionTime: number
  /** Set the active control programmatically */
  setActiveControl: (control: ActiveControl) => void
  /** Set gate sub-mode programmatically */
  setGateSubMode: (mode: GateSubMode) => void
  /** Toggle help visibility */
  toggleHelp: () => void
  /** Dismiss help overlay */
  dismissHelp: () => void
}

// ---------------------------------------------------------------------------
// Input field detection -- suppress shortcuts when user is typing
// ---------------------------------------------------------------------------

function isInputFocused(): boolean {
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  if (tag === "input" || tag === "textarea" || tag === "select") return true
  if ((el as HTMLElement).isContentEditable) return true
  return false
}

// ---------------------------------------------------------------------------
// Default step sizes matching professional UT instruments
// ---------------------------------------------------------------------------

const DEFAULT_GAIN_STEPS = { normal: 1, coarse: 6, fine: 0.1 }
const DEFAULT_RANGE_STEP = 5        // mm per press
const DEFAULT_DELAY_STEP = 0.5      // us per press
const DEFAULT_GATE_START_STEP = 0.5 // us per press
const DEFAULT_GATE_THRESHOLD_STEP = 2 // % FSH per press
const DEFAULT_GATE_WIDTH_STEP = 0.5 // us per press

// ---------------------------------------------------------------------------
// Hook implementation
// ---------------------------------------------------------------------------

export function useKeyboardControls(
  options: UseKeyboardControlsOptions,
): KeyboardControlsState {
  const {
    onAction,
    enabled = true,
    gainSteps = DEFAULT_GAIN_STEPS,
    rangeStep = DEFAULT_RANGE_STEP,
    delayStep = DEFAULT_DELAY_STEP,
    gateStartStep = DEFAULT_GATE_START_STEP,
    gateThresholdStep = DEFAULT_GATE_THRESHOLD_STEP,
    gateWidthStep = DEFAULT_GATE_WIDTH_STEP,
  } = options

  // Refs to avoid stale closures in the event handler
  const onActionRef = useRef(onAction)
  onActionRef.current = onAction

  const enabledRef = useRef(enabled)
  enabledRef.current = enabled

  // State
  const [activeControl, setActiveControl] = useState<ActiveControl>("gain")
  const [gateSubMode, setGateSubMode] = useState<GateSubMode>("start")
  const [helpVisible, setHelpVisible] = useState(false)
  const [lastAction, setLastAction] = useState("")
  const [lastActionTime, setLastActionTime] = useState(0)

  // Refs for state values used inside keydown handler (avoid re-registering)
  const activeControlRef = useRef(activeControl)
  activeControlRef.current = activeControl
  const gateSubModeRef = useRef(gateSubMode)
  gateSubModeRef.current = gateSubMode
  const helpVisibleRef = useRef(helpVisible)
  helpVisibleRef.current = helpVisible

  // Stable refs for step config
  const gainStepsRef = useRef(gainSteps)
  gainStepsRef.current = gainSteps
  const rangeStepRef = useRef(rangeStep)
  rangeStepRef.current = rangeStep
  const delayStepRef = useRef(delayStep)
  delayStepRef.current = delayStep
  const gateStartStepRef = useRef(gateStartStep)
  gateStartStepRef.current = gateStartStep
  const gateThresholdStepRef = useRef(gateThresholdStep)
  gateThresholdStepRef.current = gateThresholdStep
  const gateWidthStepRef = useRef(gateWidthStep)
  gateWidthStepRef.current = gateWidthStep

  const dispatch = useCallback((action: KeyboardAction, description: string) => {
    onActionRef.current(action)
    setLastAction(description)
    setLastActionTime(Date.now())
  }, [])

  const toggleHelp = useCallback(() => {
    setHelpVisible((v) => !v)
  }, [])

  const dismissHelp = useCallback(() => {
    setHelpVisible(false)
  }, [])

  // -----------------------------------------------------------------------
  // Main keydown handler
  // -----------------------------------------------------------------------

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!enabledRef.current) return

      // Allow Escape to always work (dismiss help)
      if (e.key === "Escape") {
        if (helpVisibleRef.current) {
          setHelpVisible(false)
          e.preventDefault()
        }
        return
      }

      // Suppress when typing in input fields
      if (isInputFocused()) return

      const ctrl = e.ctrlKey || e.metaKey
      const shift = e.shiftKey
      const key = e.key.toLowerCase()

      // ----- Help: ? or H -----
      if (key === "?" || (key === "h" && !ctrl && !shift)) {
        e.preventDefault()
        setHelpVisible((v) => !v)
        return
      }

      // ----- Gate selection: A / B -----
      if (key === "a" && !ctrl && !shift) {
        e.preventDefault()
        setActiveControl("gate-a")
        setGateSubMode("start")
        setLastAction("Gate A selected")
        setLastActionTime(Date.now())
        return
      }

      if (key === "b" && !ctrl && !shift) {
        e.preventDefault()
        setActiveControl("gate-b")
        setGateSubMode("start")
        setLastAction("Gate B selected")
        setLastActionTime(Date.now())
        return
      }

      // ----- Gate width: W = widen, N = narrow -----
      if (key === "w" && !ctrl && !shift) {
        const ac = activeControlRef.current
        if (ac === "gate-a" || ac === "gate-b") {
          e.preventDefault()
          const gate = ac === "gate-a" ? "a" : "b"
          setGateSubMode("width")
          dispatch(
            { type: "gate-width-change", gate, delta: gateWidthStepRef.current },
            `Gate ${gate.toUpperCase()} widen +${gateWidthStepRef.current} us`,
          )
          return
        }
      }

      if (key === "n" && !ctrl && !shift) {
        const ac = activeControlRef.current
        if (ac === "gate-a" || ac === "gate-b") {
          e.preventDefault()
          const gate = ac === "gate-a" ? "a" : "b"
          setGateSubMode("width")
          dispatch(
            { type: "gate-width-change", gate, delta: -gateWidthStepRef.current },
            `Gate ${gate.toUpperCase()} narrow -${gateWidthStepRef.current} us`,
          )
          return
        }
      }

      // ----- Freeze: F -----
      if (key === "f" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "freeze-toggle" }, "Freeze toggle")
        return
      }

      // ----- Peak Hold: P -----
      if (key === "p" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "peak-hold-toggle" }, "Peak hold toggle")
        return
      }

      // ----- Clear: C (no modifier) -----
      if (key === "c" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "clear-peak" }, "Clear peak hold")
        return
      }

      // ----- Auto-calibrate: Ctrl+C -----
      if (key === "c" && ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "auto-calibrate" }, "Auto-calibrate")
        return
      }

      // ----- Units: U -----
      if (key === "u" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "units-toggle" }, "Units toggle mm/in")
        return
      }

      // ----- Rectification: R (no modifier) -----
      if (key === "r" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "rectification-cycle" }, "Rectification cycle")
        return
      }

      // ----- Reject: Shift+R -----
      if (key === "r" && shift && !ctrl) {
        e.preventDefault()
        dispatch({ type: "reject-toggle" }, "Reject toggle")
        return
      }

      // ----- Zoom: Z -----
      if (key === "z" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "zoom-cycle" }, "Zoom mode cycle")
        return
      }

      // ----- Save: S -----
      if (key === "s" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "save-reading" }, "Save reading")
        return
      }

      // ----- DAC: D -----
      if (key === "d" && !ctrl && !shift) {
        e.preventDefault()
        dispatch({ type: "dac-add-point" }, "Add DAC point")
        return
      }

      // ----- Print/Export: Ctrl+P -----
      if (key === "p" && ctrl) {
        e.preventDefault()
        dispatch({ type: "print-export" }, "Print / Export")
        return
      }

      // ----- Arrow keys: context-dependent -----

      // Up arrow
      if (e.key === "ArrowUp") {
        e.preventDefault()
        const ac = activeControlRef.current

        if (ac === "gate-a" || ac === "gate-b") {
          // In gate mode, Up/Down = threshold
          const gate = ac === "gate-a" ? "a" : "b"
          setGateSubMode("threshold")
          dispatch(
            { type: "gate-threshold-change", gate, delta: gateThresholdStepRef.current },
            `Gate ${gate.toUpperCase()} threshold +${gateThresholdStepRef.current}%`,
          )
          return
        }

        // Default: gain control
        setActiveControl("gain")
        const step = ctrl
          ? gainStepsRef.current.fine
          : shift
            ? gainStepsRef.current.coarse
            : gainStepsRef.current.normal
        const label = ctrl ? "(fine)" : shift ? "(coarse)" : ""
        dispatch(
          { type: "gain-change", delta: step },
          `Gain +${step} dB ${label}`.trim(),
        )
        return
      }

      // Down arrow
      if (e.key === "ArrowDown") {
        e.preventDefault()
        const ac = activeControlRef.current

        if (ac === "gate-a" || ac === "gate-b") {
          const gate = ac === "gate-a" ? "a" : "b"
          setGateSubMode("threshold")
          dispatch(
            { type: "gate-threshold-change", gate, delta: -gateThresholdStepRef.current },
            `Gate ${gate.toUpperCase()} threshold -${gateThresholdStepRef.current}%`,
          )
          return
        }

        setActiveControl("gain")
        const step = ctrl
          ? gainStepsRef.current.fine
          : shift
            ? gainStepsRef.current.coarse
            : gainStepsRef.current.normal
        const label = ctrl ? "(fine)" : shift ? "(coarse)" : ""
        dispatch(
          { type: "gain-change", delta: -step },
          `Gain -${step} dB ${label}`.trim(),
        )
        return
      }

      // Left arrow
      if (e.key === "ArrowLeft") {
        e.preventDefault()
        const ac = activeControlRef.current

        // Shift+Left/Right = delay (regardless of active control)
        if (shift && !ctrl) {
          setActiveControl("delay")
          dispatch(
            { type: "delay-change", delta: -delayStepRef.current },
            `Delay -${delayStepRef.current} us`,
          )
          return
        }

        // In gate mode: move gate start
        if (ac === "gate-a" || ac === "gate-b") {
          const gate = ac === "gate-a" ? "a" : "b"
          setGateSubMode("start")
          dispatch(
            { type: "gate-start-change", gate, delta: -gateStartStepRef.current },
            `Gate ${gate.toUpperCase()} start -${gateStartStepRef.current} us`,
          )
          return
        }

        // Default: range
        setActiveControl("range")
        dispatch(
          { type: "range-change", delta: -rangeStepRef.current },
          `Range -${rangeStepRef.current} mm`,
        )
        return
      }

      // Right arrow
      if (e.key === "ArrowRight") {
        e.preventDefault()
        const ac = activeControlRef.current

        if (shift && !ctrl) {
          setActiveControl("delay")
          dispatch(
            { type: "delay-change", delta: delayStepRef.current },
            `Delay +${delayStepRef.current} us`,
          )
          return
        }

        if (ac === "gate-a" || ac === "gate-b") {
          const gate = ac === "gate-a" ? "a" : "b"
          setGateSubMode("start")
          dispatch(
            { type: "gate-start-change", gate, delta: gateStartStepRef.current },
            `Gate ${gate.toUpperCase()} start +${gateStartStepRef.current} us`,
          )
          return
        }

        setActiveControl("range")
        dispatch(
          { type: "range-change", delta: rangeStepRef.current },
          `Range +${rangeStepRef.current} mm`,
        )
        return
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [dispatch]) // stable deps only -- all mutable state accessed via refs

  return {
    activeControl,
    gateSubMode,
    helpVisible,
    lastAction,
    lastActionTime,
    setActiveControl,
    setGateSubMode,
    toggleHelp,
    dismissHelp,
  }
}

// ---------------------------------------------------------------------------
// Shortcut definitions for the overlay display
// ---------------------------------------------------------------------------

export interface ShortcutDef {
  keys: string[]
  description: string
  group: "gain" | "range" | "delay" | "gate" | "display" | "measurement" | "navigation"
}

export const SHORTCUT_DEFINITIONS: ShortcutDef[] = [
  // Gain group
  { keys: ["\u2191", "\u2193"], description: "Gain \u00b11 dB", group: "gain" },
  { keys: ["Shift+\u2191", "Shift+\u2193"], description: "Gain \u00b16 dB (coarse)", group: "gain" },
  { keys: ["Ctrl+\u2191", "Ctrl+\u2193"], description: "Gain \u00b10.1 dB (fine)", group: "gain" },

  // Range group
  { keys: ["\u2190", "\u2192"], description: "Adjust range", group: "range" },

  // Delay group
  { keys: ["Shift+\u2190", "Shift+\u2192"], description: "Adjust delay", group: "delay" },

  // Gate group
  { keys: ["A"], description: "Select Gate A", group: "gate" },
  { keys: ["B"], description: "Select Gate B", group: "gate" },
  { keys: ["\u2190", "\u2192"], description: "Move gate start (when selected)", group: "gate" },
  { keys: ["\u2191", "\u2193"], description: "Adjust gate threshold (when selected)", group: "gate" },
  { keys: ["W"], description: "Widen gate", group: "gate" },
  { keys: ["N"], description: "Narrow gate", group: "gate" },

  // Display group
  { keys: ["F"], description: "Toggle freeze", group: "display" },
  { keys: ["P"], description: "Toggle peak hold", group: "display" },
  { keys: ["C"], description: "Clear peak hold", group: "display" },
  { keys: ["R"], description: "Cycle rectification (RF / Half / Full)", group: "display" },
  { keys: ["Z"], description: "Cycle zoom modes", group: "display" },

  // Measurement group
  { keys: ["U"], description: "Toggle units (mm / in)", group: "measurement" },
  { keys: ["S"], description: "Save current reading", group: "measurement" },
  { keys: ["D"], description: "Add DAC point at gate", group: "measurement" },
  { keys: ["Shift+R"], description: "Toggle reject", group: "measurement" },
  { keys: ["Ctrl+C"], description: "Auto-calibrate", group: "measurement" },
  { keys: ["Ctrl+P"], description: "Print / Export screenshot", group: "measurement" },

  // Navigation
  { keys: ["?", "H"], description: "Toggle help overlay", group: "navigation" },
  { keys: ["Esc"], description: "Dismiss help", group: "navigation" },
]
