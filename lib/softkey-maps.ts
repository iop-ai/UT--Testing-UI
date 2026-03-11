import { type ActiveFunction, type SetupSub, type SoftkeyLabels } from "@/lib/thickness-types"

export function getSoftkeyLabels(activeFunction: ActiveFunction, setupSub: SetupSub): SoftkeyLabels {
  switch (activeFunction) {
    case null:
      return ["", "", "", ""]  // measurement screen -- no softkeys needed
    case "GAIN":
      return ["AUTO", "MANUAL", "", "EXIT"]
    case "MEAS":
      return ["P-E", "A-E-E", "M-E-E", "EXIT"]
    case "SETUP":
      if (setupSub) return ["", "", "BACK", "EXIT"]
      return ["MEAS", "SYSTEM", "ALARM", "EXIT"]
    case "CAL_SELECT_BLOCK":
      return ["5-STEP", "4-STEP", "TIPSEY", "EXIT"]
    case "CAL_DO_ZERO":
      return ["CAPTURE", "ACCEPT", "BACK", "EXIT"]
    case "CAL_VEL":
      return ["CAPTURE", "ACCEPT", "BACK", "EXIT"]
    case "CAL_ZERO":
      return ["CAPTURE", "ACCEPT", "BACK", "EXIT"]
    case "CAL_DONE":
      return ["APPLY", "REDO", "", "EXIT"]
    case "XDCR_RECALL":
      return ["DEFAULT", "CUSTOM", "", "EXIT"]
    case "WAVE_ADJ":
      return ["", "", "", "EXIT"]
    case "DISPLAY":
      return ["", "", "", "EXIT"]
    case "ALARM":
      return ["", "", "", "EXIT"]
    case "RANGE":
    case "PULSER":
    case "RCVR":
    case "BEAM":
      return ["", "", "", "EXIT"]
    default:
      return ["", "", "", "EXIT"]
  }
}

export type ButtonAction =
  | { type: "SET_ACTIVE_FUNCTION"; fn: ActiveFunction }
  | { type: "MEAS_RETURN" }
  | { type: "TOGGLE_FREEZE" }
  | { type: "TOGGLE_2NDF" }
  | { type: "TOGGLE_ZOOM" }
  | { type: "ARROW"; direction: "up" | "down" | "left" | "right" }
  | { type: "ENTER" }
  | { type: "SOFTKEY"; index: number }
  | { type: "POWER_TOGGLE" }
  | { type: "NONE" }

export function getButtonAction(buttonId: string, secondFActive: boolean): ButtonAction {
  // If 2nd F is active, check for secondary functions first
  if (secondFActive) {
    switch (buttonId) {
      case "second-f": return { type: "TOGGLE_2NDF" }
      case "cal-zero": return { type: "SET_ACTIVE_FUNCTION", fn: "CAL_DO_ZERO" }  // DO ZERO
      case "cal-vel": return { type: "SET_ACTIVE_FUNCTION", fn: null }  // VEL - direct velocity entry
      case "xdcr-recall": return { type: "SET_ACTIVE_FUNCTION", fn: null }  // REF
      case "range": return { type: "SET_ACTIVE_FUNCTION", fn: "RANGE" }  // DELAY
      case "zoom": return { type: "SET_ACTIVE_FUNCTION", fn: "MEAS" }  // EtoE mode selection
      case "setup-menu": return { type: "SET_ACTIVE_FUNCTION", fn: "SETUP" }  // SP MENU
      default: return { type: "NONE" }
    }
  }

  // Primary functions
  switch (buttonId) {
    case "on-off": return { type: "POWER_TOGGLE" }
    case "meas": return { type: "MEAS_RETURN" }
    case "cal-zero": return { type: "SET_ACTIVE_FUNCTION", fn: "CAL_SELECT_BLOCK" }
    case "cal-vel": return { type: "SET_ACTIVE_FUNCTION", fn: "CAL_VEL" }
    case "gain": return { type: "SET_ACTIVE_FUNCTION", fn: "GAIN" }
    case "xdcr-recall": return { type: "SET_ACTIVE_FUNCTION", fn: "XDCR_RECALL" }
    case "arrow-up": return { type: "ARROW", direction: "up" }
    case "arrow-down": return { type: "ARROW", direction: "down" }
    case "arrow-left": return { type: "ARROW", direction: "left" }
    case "arrow-right": return { type: "ARROW", direction: "right" }
    case "enter": return { type: "ENTER" }
    case "freeze": return { type: "TOGGLE_FREEZE" }
    case "wave-adj": return { type: "SET_ACTIVE_FUNCTION", fn: "WAVE_ADJ" }
    case "alarm": return { type: "SET_ACTIVE_FUNCTION", fn: "ALARM" }
    case "display": return { type: "SET_ACTIVE_FUNCTION", fn: "DISPLAY" }
    case "range": return { type: "SET_ACTIVE_FUNCTION", fn: "RANGE" }
    case "zoom": return { type: "TOGGLE_ZOOM" }
    case "setup-menu": return { type: "SET_ACTIVE_FUNCTION", fn: "SETUP" }
    case "second-f": return { type: "TOGGLE_2NDF" }
    default: return { type: "NONE" }
  }
}
