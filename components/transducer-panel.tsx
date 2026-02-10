"use client"

import { useState, useMemo } from "react"
import type { TransducerConfig } from "@/lib/ut-signal"
import {
  type TransducerSpec,
  type ProbeType,
  TRANSDUCERS_DB,
  PROBE_TYPE_LABELS,
  getTransducerById,
  getTransducersByType,
  calculateNearField,
  calculateBeamSpread,
  calculateWavelength,
} from "@/lib/ut-materials"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CollapsiblePanel } from "./collapsible-panel"
import { Info, Radio, Target, Maximize2 } from "lucide-react"

interface TransducerPanelProps {
  transducer: TransducerConfig
  onTransducerChange: (config: TransducerConfig) => void
}

export function TransducerPanel({ transducer, onTransducerChange }: TransducerPanelProps) {
  const [selectedProbeId, setSelectedProbeId] = useState<string>("ct-5mhz-10mm")

  const updateTransducer = (updates: Partial<TransducerConfig>) => {
    onTransducerChange({ ...transducer, ...updates })
  }

  // Grouped transducers by probe type
  const groupedTransducers = useMemo(() => getTransducersByType(), [])

  // Current probe data
  const currentProbe = useMemo(() => getTransducerById(selectedProbeId), [selectedProbeId])

  // Calculated near-field distance in steel using current transducer settings
  const nearFieldSteel = useMemo(() => {
    return calculateNearField(transducer.elementSize, transducer.frequency, 5900)
  }, [transducer.elementSize, transducer.frequency])

  // Beam spread half-angle in steel
  const beamSpread = useMemo(() => {
    return calculateBeamSpread(transducer.elementSize, transducer.frequency, 5900)
  }, [transducer.elementSize, transducer.frequency])

  // Wavelength in steel
  const wavelengthSteel = useMemo(() => {
    return calculateWavelength(transducer.frequency, 5900)
  }, [transducer.frequency])

  // Bandwidth in MHz (derived from percentage and center frequency)
  const bandwidthMHz = useMemo(() => {
    if (!currentProbe) return 0
    return (currentProbe.bandwidthPercent / 100) * currentProbe.frequency
  }, [currentProbe])

  // Handle probe selection
  const handleProbeSelect = (probeId: string) => {
    setSelectedProbeId(probeId)
    const probe = getTransducerById(probeId)
    if (probe) {
      updateTransducer({
        frequency: probe.frequency,
        elementSize: probe.elementDiameter,
        waveMode: probe.waveMode,
        // Map bandwidth percentage to the existing narrow/medium/wide categories
        bandwidth:
          probe.bandwidthPercent <= 45
            ? "narrow"
            : probe.bandwidthPercent <= 60
              ? "medium"
              : "wide",
        // Map bandwidth to damping: wider bandwidth ~ higher damping
        damping: Math.min(1, Math.max(0.1, probe.bandwidthPercent / 100)),
      })
    }
  }

  // Probe type ordering for display
  const probeTypeOrder: ProbeType[] = ["contact", "delay-line", "dual-element", "angle-beam"]

  // Color coding for probe types
  const probeTypeBadgeVariant = (type: ProbeType) => {
    switch (type) {
      case "contact":
        return "secondary" as const
      case "delay-line":
        return "outline" as const
      case "dual-element":
        return "default" as const
      case "angle-beam":
        return "destructive" as const
    }
  }

  return (
    <div className="space-y-2">
      {/* Probe Selection */}
      <CollapsiblePanel title="Transducer Selection" defaultOpen>
        <div className="space-y-4">
          {/* Probe type filter / selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Radio className="h-3 w-3" />
                Probe
              </Label>
              {currentProbe && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button className="text-muted-foreground hover:text-foreground transition-colors">
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-[300px] p-3 space-y-1.5 text-left">
                    <p className="font-semibold text-xs">{currentProbe.name}</p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
                      <span className="text-muted-foreground">Type</span>
                      <span className="font-mono">{PROBE_TYPE_LABELS[currentProbe.probeType]}</span>
                      <span className="text-muted-foreground">Frequency</span>
                      <span className="font-mono">{currentProbe.frequency} MHz</span>
                      <span className="text-muted-foreground">Bandwidth</span>
                      <span className="font-mono">{currentProbe.bandwidthPercent}% (-6dB)</span>
                      <span className="text-muted-foreground">Element diam.</span>
                      <span className="font-mono">{currentProbe.elementDiameter} mm</span>
                      <span className="text-muted-foreground">Near field (steel)</span>
                      <span className="font-mono">{currentProbe.nearFieldSteel} mm</span>
                      <span className="text-muted-foreground">Near field (water)</span>
                      <span className="font-mono">{currentProbe.nearFieldWater} mm</span>
                      <span className="text-muted-foreground">Beam spread</span>
                      <span className="font-mono">{currentProbe.beamSpreadHalfAngle} deg half-angle</span>
                      <span className="text-muted-foreground">Wave mode</span>
                      <span className="font-mono capitalize">{currentProbe.waveMode}</span>
                      <span className="text-muted-foreground">Connector</span>
                      <span className="font-mono">{currentProbe.connector}</span>
                      {currentProbe.wedgeAngle > 0 && (
                        <>
                          <span className="text-muted-foreground">Wedge angle</span>
                          <span className="font-mono">{currentProbe.wedgeAngle} deg</span>
                          <span className="text-muted-foreground">Refracted angle</span>
                          <span className="font-mono">{currentProbe.refractedAngle} deg</span>
                        </>
                      )}
                      {currentProbe.delayLineMicroseconds > 0 && (
                        <>
                          <span className="text-muted-foreground">Delay line</span>
                          <span className="font-mono">{currentProbe.delayLineMicroseconds} us</span>
                        </>
                      )}
                      <span className="text-muted-foreground">Model hint</span>
                      <span className="font-mono">{currentProbe.modelHint}</span>
                    </div>
                    {currentProbe.applications.length > 0 && (
                      <div className="pt-1 border-t border-border/50">
                        <p className="text-[10px] text-muted-foreground font-medium mb-0.5">Applications:</p>
                        <ul className="text-[10px] text-muted-foreground space-y-0.5">
                          {currentProbe.applications.map((app, i) => (
                            <li key={i}>- {app}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <Select value={selectedProbeId} onValueChange={handleProbeSelect}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select probe..." />
              </SelectTrigger>
              <SelectContent>
                {probeTypeOrder.map((probeType) => {
                  const probes = groupedTransducers[probeType]
                  if (!probes || probes.length === 0) return null
                  return (
                    <SelectGroup key={probeType}>
                      <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {PROBE_TYPE_LABELS[probeType]}
                      </SelectLabel>
                      {probes.map((probe) => (
                        <SelectItem key={probe.id} value={probe.id} className="text-xs">
                          {probe.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Probe type badge */}
          {currentProbe && (
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={probeTypeBadgeVariant(currentProbe.probeType)} className="text-[10px] h-5">
                {PROBE_TYPE_LABELS[currentProbe.probeType]}
              </Badge>
              <Badge variant="outline" className="text-[10px] h-5 font-mono">
                {currentProbe.frequency} MHz
              </Badge>
              <Badge variant="outline" className="text-[10px] h-5 font-mono">
                {currentProbe.elementDiameter} mm
              </Badge>
              {currentProbe.refractedAngle > 0 && (
                <Badge variant="outline" className="text-[10px] h-5 font-mono">
                  {currentProbe.refractedAngle} deg
                </Badge>
              )}
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Manual Transducer Parameters */}
      <CollapsiblePanel title="Transducer Parameters" defaultOpen>
        <div className="space-y-4">
          {/* Frequency */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Frequency</Label>
              <span className="text-xs font-mono">{transducer.frequency.toFixed(1)} MHz</span>
            </div>
            <Slider
              value={[transducer.frequency]}
              onValueChange={([v]) => updateTransducer({ frequency: v })}
              min={0.5}
              max={20}
              step={0.25}
            />
          </div>

          {/* Element Size */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Element Size</Label>
              <span className="text-xs font-mono">{transducer.elementSize.toFixed(0)} mm</span>
            </div>
            <Slider
              value={[transducer.elementSize]}
              onValueChange={([v]) => updateTransducer({ elementSize: v })}
              min={3}
              max={30}
              step={1}
            />
          </div>

          {/* Damping */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Damping</Label>
              <span className="text-xs font-mono">{(transducer.damping * 100).toFixed(0)}%</span>
            </div>
            <Slider
              value={[transducer.damping]}
              onValueChange={([v]) => updateTransducer({ damping: v })}
              min={0.1}
              max={1}
              step={0.05}
            />
          </div>

          {/* Wave Mode & Bandwidth */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Wave Mode</Label>
              <Select
                value={transducer.waveMode}
                onValueChange={(v) => updateTransducer({ waveMode: v as "longitudinal" | "shear" })}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="longitudinal" className="text-xs">
                    Long.
                  </SelectItem>
                  <SelectItem value="shear" className="text-xs">
                    Shear
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Bandwidth</Label>
              <Select
                value={transducer.bandwidth}
                onValueChange={(v) => updateTransducer({ bandwidth: v as "narrow" | "medium" | "wide" })}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="narrow" className="text-xs">
                    Narrow
                  </SelectItem>
                  <SelectItem value="medium" className="text-xs">
                    Medium
                  </SelectItem>
                  <SelectItem value="wide" className="text-xs">
                    Wide
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </CollapsiblePanel>

      {/* Calculated Beam Characteristics */}
      <CollapsiblePanel title="Beam Characteristics">
        <div className="space-y-3">
          {/* Near-Field Distance */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              <Target className="h-3 w-3 text-muted-foreground" />
              <Label className="text-xs text-muted-foreground">Near Field (N)</Label>
            </div>
            <div className="bg-secondary/30 rounded-md p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">In steel (5900 m/s)</span>
                <span className="text-[10px] font-mono font-medium">{nearFieldSteel.toFixed(1)} mm</span>
              </div>
              {currentProbe && (
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Catalog value</span>
                  <span className="text-[10px] font-mono">{currentProbe.nearFieldSteel} mm</span>
                </div>
              )}
            </div>
          </div>

          {/* Beam Spread */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              <Maximize2 className="h-3 w-3 text-muted-foreground" />
              <Label className="text-xs text-muted-foreground">Beam Spread</Label>
            </div>
            <div className="bg-secondary/30 rounded-md p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Half-angle (steel)</span>
                <span className="text-[10px] font-mono font-medium">{beamSpread.toFixed(1)} deg</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Full cone angle</span>
                <span className="text-[10px] font-mono">{(beamSpread * 2).toFixed(1)} deg</span>
              </div>
            </div>
          </div>

          {/* Wavelength */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Wavelength</Label>
            <div className="bg-secondary/30 rounded-md p-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">In steel (long.)</span>
                <span className="text-[10px] font-mono font-medium">{wavelengthSteel.toFixed(2)} mm</span>
              </div>
            </div>
          </div>

          {/* Frequency Response Visualization Hint */}
          {currentProbe && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Frequency Response</Label>
              <div className="bg-secondary/30 rounded-md p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Center freq.</span>
                  <span className="text-[10px] font-mono">{currentProbe.frequency} MHz</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">-6dB bandwidth</span>
                  <span className="text-[10px] font-mono">{currentProbe.bandwidthPercent}%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">BW range</span>
                  <span className="text-[10px] font-mono">
                    {(currentProbe.frequency - bandwidthMHz / 2).toFixed(2)} - {(currentProbe.frequency + bandwidthMHz / 2).toFixed(2)} MHz
                  </span>
                </div>
                {/* Visual bandwidth bar */}
                <div className="pt-1">
                  <div className="relative h-3 bg-secondary rounded-full overflow-hidden">
                    {/* Full range bar (0 to 20 MHz scale) */}
                    <div
                      className="absolute h-full bg-primary/40 rounded-full"
                      style={{
                        left: `${((currentProbe.frequency - bandwidthMHz / 2) / 20) * 100}%`,
                        width: `${(bandwidthMHz / 20) * 100}%`,
                      }}
                    />
                    {/* Center frequency marker */}
                    <div
                      className="absolute h-full w-0.5 bg-primary"
                      style={{
                        left: `${(currentProbe.frequency / 20) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="flex justify-between mt-0.5">
                    <span className="text-[8px] text-muted-foreground">0</span>
                    <span className="text-[8px] text-muted-foreground">10</span>
                    <span className="text-[8px] text-muted-foreground">20 MHz</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Angle beam specific info */}
          {currentProbe && currentProbe.probeType === "angle-beam" && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Angle Beam Info</Label>
              <div className="bg-secondary/30 rounded-md p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Wedge angle</span>
                  <span className="text-[10px] font-mono">{currentProbe.wedgeAngle} deg</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Refracted angle (steel)</span>
                  <span className="text-[10px] font-mono">{currentProbe.refractedAngle} deg</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Wave mode</span>
                  <span className="text-[10px] font-mono capitalize">{currentProbe.waveMode}</span>
                </div>
              </div>
            </div>
          )}

          {/* Delay line specific info */}
          {currentProbe && (currentProbe.probeType === "delay-line" || currentProbe.probeType === "dual-element") && currentProbe.delayLineMicroseconds > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Delay Line</Label>
              <div className="bg-secondary/30 rounded-md p-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground">Built-in delay</span>
                  <span className="text-[10px] font-mono">{currentProbe.delayLineMicroseconds} us</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </CollapsiblePanel>
    </div>
  )
}
