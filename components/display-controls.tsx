"use client"

import { Pause, Play, Mountain, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"

interface DisplayControlsProps {
  frozen: boolean
  onFreezeToggle: () => void
  peakHold: boolean
  onPeakHoldToggle: () => void
  onClear: () => void
}

export function DisplayControls({ frozen, onFreezeToggle, peakHold, onPeakHoldToggle, onClear }: DisplayControlsProps) {
  return (
    <div className="flex items-center gap-1">
      <Button
        size="sm"
        variant={frozen ? "default" : "secondary"}
        onClick={onFreezeToggle}
        className="h-8 px-3 font-mono text-xs"
      >
        {frozen ? <Play className="w-3 h-3 mr-1" /> : <Pause className="w-3 h-3 mr-1" />}
        {frozen ? "RUN" : "FREEZE"}
      </Button>
      <Button
        size="sm"
        variant={peakHold ? "default" : "secondary"}
        onClick={onPeakHoldToggle}
        className="h-8 px-3 font-mono text-xs"
      >
        <Mountain className="w-3 h-3 mr-1" />
        PEAK
      </Button>
      <Button size="sm" variant="secondary" onClick={onClear} className="h-8 px-3 font-mono text-xs">
        <Trash2 className="w-3 h-3 mr-1" />
        CLR
      </Button>
    </div>
  )
}
