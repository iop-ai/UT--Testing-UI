"use client"

import type { SignalConfig, GateConfig } from "@/lib/ut-signal"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { CollapsiblePanel } from "./collapsible-panel"

interface InstrumentControlsProps {
  signal: SignalConfig
  onSignalChange: (config: SignalConfig) => void
  gateA: GateConfig
  onGateAChange: (config: GateConfig) => void
}

export function InstrumentControls({ signal, onSignalChange, gateA, onGateAChange }: InstrumentControlsProps) {
  const updateSignal = (updates: Partial<SignalConfig>) => {
    onSignalChange({ ...signal, ...updates })
  }

  return (
    <div className="space-y-2">
      <CollapsiblePanel title="Gain & Sensitivity" defaultOpen>
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Gain</Label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  value={signal.gain}
                  onChange={(e) => updateSignal({ gain: Number.parseFloat(e.target.value) || 0 })}
                  className="w-14 h-7 text-xs font-mono text-center"
                  step={0.5}
                />
                <span className="text-xs text-muted-foreground">dB</span>
              </div>
            </div>
            <Slider
              value={[signal.gain]}
              onValueChange={([v]) => updateSignal({ gain: v })}
              min={0}
              max={100}
              step={0.5}
            />
          </div>
        </div>
      </CollapsiblePanel>

      <CollapsiblePanel title="Range & Delay" defaultOpen>
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Range</Label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  value={signal.range}
                  onChange={(e) => updateSignal({ range: Number.parseFloat(e.target.value) || 0 })}
                  className="w-14 h-7 text-xs font-mono text-center"
                  step={5}
                />
                <span className="text-xs text-muted-foreground">mm</span>
              </div>
            </div>
            <Slider
              value={[signal.range]}
              onValueChange={([v]) => updateSignal({ range: v })}
              min={5}
              max={500}
              step={5}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Delay</Label>
              <span className="text-xs font-mono">{signal.delay.toFixed(1)} µs</span>
            </div>
            <Slider
              value={[signal.delay]}
              onValueChange={([v]) => updateSignal({ delay: v })}
              min={0}
              max={50}
              step={0.5}
            />
          </div>
        </div>
      </CollapsiblePanel>

      <CollapsiblePanel title="Gate A">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">Enabled</Label>
            <Switch checked={gateA.enabled} onCheckedChange={(enabled) => onGateAChange({ ...gateA, enabled })} />
          </div>

          {gateA.enabled && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Start</Label>
                  <span className="text-xs font-mono">{gateA.start.toFixed(1)} µs</span>
                </div>
                <Slider
                  value={[gateA.start]}
                  onValueChange={([v]) => onGateAChange({ ...gateA, start: v })}
                  min={0}
                  max={50}
                  step={0.5}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Width</Label>
                  <span className="text-xs font-mono">{gateA.width.toFixed(1)} µs</span>
                </div>
                <Slider
                  value={[gateA.width]}
                  onValueChange={([v]) => onGateAChange({ ...gateA, width: v })}
                  min={1}
                  max={50}
                  step={0.5}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">Threshold</Label>
                  <span className="text-xs font-mono">{gateA.threshold}% FSH</span>
                </div>
                <Slider
                  value={[gateA.threshold]}
                  onValueChange={([v]) => onGateAChange({ ...gateA, threshold: v })}
                  min={5}
                  max={95}
                  step={1}
                />
              </div>
            </>
          )}
        </div>
      </CollapsiblePanel>

      <CollapsiblePanel title="Display">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Rectification</Label>
            <div className="flex gap-1 bg-secondary rounded-md p-1">
              {(["rf", "half-wave", "full-wave"] as const).map((rect) => (
                <button
                  key={rect}
                  onClick={() => updateSignal({ rectification: rect })}
                  className={`flex-1 px-2 py-1.5 text-xs font-mono rounded transition-colors ${
                    signal.rectification === rect
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {rect === "rf" ? "RF" : rect === "half-wave" ? "HALF" : "FULL"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </CollapsiblePanel>
    </div>
  )
}
