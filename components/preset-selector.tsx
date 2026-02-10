"use client"

import { PRESETS } from "@/lib/ut-signal"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface PresetSelectorProps {
  onSelect: (key: string) => void
}

export function PresetSelector({ onSelect }: PresetSelectorProps) {
  return (
    <Select onValueChange={onSelect}>
      <SelectTrigger className="w-44 h-8 text-xs font-mono bg-secondary border-border">
        <SelectValue placeholder="Load Preset..." />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(PRESETS).map(([key, preset]) => (
          <SelectItem key={key} value={key} className="text-xs font-mono">
            {preset.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
