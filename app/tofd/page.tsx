"use client"

import { Layers } from "lucide-react"
import { TOFDDisplay } from "@/components/tofd-display"
import { createDefaultTOFDConfig } from "@/lib/ut-tofd"

export default function TOFDPage() {
  // Create a default TOFD configuration for 25mm steel
  const config = createDefaultTOFDConfig(25, "steel")

  return (
    <div className="h-full flex flex-col overflow-hidden animate-fade-in-up">
      {/* Mode Header */}
      <div className="flex-shrink-0 border-b border-border bg-card/50 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <h1 className="text-sm font-semibold text-foreground">
              TOFD - Time of Flight Diffraction
            </h1>
          </div>
          <div className="w-px h-4 bg-border" />
          <span className="text-xs font-mono text-muted-foreground">
            Interactive B-scan Display with RF Waveform Analysis
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden p-3">
        <TOFDDisplay
          tofdConfig={config}
          frozen={false}
          units="mm"
          colorMode="grayscale"
        />
      </div>
    </div>
  )
}
