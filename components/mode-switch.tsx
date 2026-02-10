"use client"

import type { InstrumentMode } from "./ut-instrument"

interface ModeSwitchProps {
  mode: InstrumentMode
  onModeChange: (mode: InstrumentMode) => void
}

export function ModeSwitch({ mode, onModeChange }: ModeSwitchProps) {
  return (
    <div className="flex items-center bg-secondary rounded-md p-1">
      <button
        onClick={() => onModeChange("thickness")}
        className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-all ${
          mode === "thickness"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        THICKNESS
      </button>
      <button
        onClick={() => onModeChange("flaw-detector")}
        className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-all ${
          mode === "flaw-detector"
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        FLAW DETECTOR
      </button>
    </div>
  )
}
