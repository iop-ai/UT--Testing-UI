"use client"

import type { InstrumentMode } from "./ut-instrument"
import type { SignalConfig, MaterialConfig } from "@/lib/ut-signal"
import { MATERIAL_VELOCITIES } from "@/lib/ut-signal"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface ControlPanelProps {
  mode: InstrumentMode
  signal: SignalConfig
  onSignalChange: (config: SignalConfig) => void
  material: MaterialConfig
  onMaterialChange: (config: MaterialConfig) => void
}

export function ControlPanel({ mode, signal, onSignalChange, material, onMaterialChange }: ControlPanelProps) {
  const updateSignal = (updates: Partial<SignalConfig>) => {
    onSignalChange({ ...signal, ...updates })
  }

  const updateMaterial = (updates: Partial<MaterialConfig>) => {
    onMaterialChange({ ...material, ...updates })
  }

  return (
    <div className="bg-card rounded-lg border border-border p-4 space-y-5">
      {/* Pulser/Receiver Section */}
      <div>
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
          Pulser / Receiver
        </h3>

        <div className="space-y-4">
          {/* Gain Control */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Gain</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  value={signal.gain}
                  onChange={(e) => updateSignal({ gain: Number.parseFloat(e.target.value) || 0 })}
                  className="w-16 h-7 text-xs font-mono text-center"
                  step={0.5}
                />
                <span className="text-xs font-mono text-muted-foreground">dB</span>
              </div>
            </div>
            <Slider
              value={[signal.gain]}
              onValueChange={([v]) => updateSignal({ gain: v })}
              min={0}
              max={100}
              step={0.5}
              className="w-full"
            />
          </div>

          {/* Pulser Energy (Flaw Detector) */}
          {mode === "flaw-detector" && (
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground">Pulser Energy</Label>
              <Select
                value={signal.pulserEnergy}
                onValueChange={(v) => updateSignal({ pulserEnergy: v as "low" | "medium" | "high" })}
              >
                <SelectTrigger className="h-8 text-xs font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low" className="text-xs font-mono">
                    Low
                  </SelectItem>
                  <SelectItem value="medium" className="text-xs font-mono">
                    Medium
                  </SelectItem>
                  <SelectItem value="high" className="text-xs font-mono">
                    High
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {/* PRF (Flaw Detector) */}
          {mode === "flaw-detector" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground">PRF</Label>
                <span className="text-xs font-mono text-foreground">{signal.prf} Hz</span>
              </div>
              <Slider
                value={[signal.prf]}
                onValueChange={([v]) => updateSignal({ prf: v })}
                min={100}
                max={5000}
                step={100}
                className="w-full"
              />
            </div>
          )}
        </div>
      </div>

      {/* Range/Delay Section */}
      <div>
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-accent" />
          Range / Delay
        </h3>

        <div className="space-y-4">
          {/* Range */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Range</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  value={signal.range}
                  onChange={(e) => updateSignal({ range: Number.parseFloat(e.target.value) || 0 })}
                  className="w-16 h-7 text-xs font-mono text-center"
                  step={5}
                />
                <span className="text-xs font-mono text-muted-foreground">mm</span>
              </div>
            </div>
            <Slider
              value={[signal.range]}
              onValueChange={([v]) => updateSignal({ range: v })}
              min={5}
              max={500}
              step={5}
              className="w-full"
            />
          </div>

          {/* Delay */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Delay</Label>
              <span className="text-xs font-mono text-foreground">{signal.delay.toFixed(1)} µs</span>
            </div>
            <Slider
              value={[signal.delay]}
              onValueChange={([v]) => updateSignal({ delay: v })}
              min={0}
              max={50}
              step={0.5}
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* Material Section */}
      <div>
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-chart-3" />
          Material
        </h3>

        <div className="space-y-4">
          {/* Material Preset */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono text-muted-foreground">Material Type</Label>
            <Select
              onValueChange={(v) => {
                const vel = MATERIAL_VELOCITIES[v as keyof typeof MATERIAL_VELOCITIES]
                if (vel) updateMaterial({ velocity: vel.longitudinal })
              }}
            >
              <SelectTrigger className="h-8 text-xs font-mono">
                <SelectValue placeholder="Select material..." />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MATERIAL_VELOCITIES).map(([key, vel]) => (
                  <SelectItem key={key} value={key} className="text-xs font-mono">
                    {key.charAt(0).toUpperCase() + key.slice(1).replace("-", " ")} ({vel.longitudinal} m/s)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Velocity */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Velocity</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  value={material.velocity}
                  onChange={(e) => updateMaterial({ velocity: Number.parseFloat(e.target.value) || 0 })}
                  className="w-20 h-7 text-xs font-mono text-center"
                  step={10}
                />
                <span className="text-xs font-mono text-muted-foreground">m/s</span>
              </div>
            </div>
          </div>

          {/* Thickness (Simulation) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Sim. Thickness</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  value={material.thickness}
                  onChange={(e) => updateMaterial({ thickness: Number.parseFloat(e.target.value) || 0 })}
                  className="w-16 h-7 text-xs font-mono text-center"
                  step={1}
                />
                <span className="text-xs font-mono text-muted-foreground">mm</span>
              </div>
            </div>
            <Slider
              value={[material.thickness]}
              onValueChange={([v]) => updateMaterial({ thickness: v })}
              min={1}
              max={200}
              step={0.5}
              className="w-full"
            />
          </div>

          {/* Attenuation */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Attenuation</Label>
              <span className="text-xs font-mono text-foreground">{material.attenuation.toFixed(3)} dB/mm</span>
            </div>
            <Slider
              value={[material.attenuation]}
              onValueChange={([v]) => updateMaterial({ attenuation: v })}
              min={0.001}
              max={0.2}
              step={0.001}
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* Display Section */}
      <div>
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-chart-5" />
          Display
        </h3>

        <div className="space-y-4">
          {/* Rectification */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono text-muted-foreground">Rectification</Label>
            <div className="flex items-center gap-1 bg-secondary rounded-md p-1">
              {(["rf", "half-wave", "full-wave"] as const).map((rect) => (
                <button
                  key={rect}
                  onClick={() => updateSignal({ rectification: rect })}
                  className={`flex-1 px-2 py-1.5 text-xs font-mono rounded transition-all ${
                    signal.rectification === rect
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {rect === "rf" ? "RF" : rect === "half-wave" ? "HALF+" : "FULL"}
                </button>
              ))}
            </div>
          </div>

          {/* Noise Floor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Noise Floor</Label>
              <span className="text-xs font-mono text-foreground">{(signal.noiseFloor * 100).toFixed(1)}%</span>
            </div>
            <Slider
              value={[signal.noiseFloor]}
              onValueChange={([v]) => updateSignal({ noiseFloor: v })}
              min={0}
              max={0.1}
              step={0.005}
              className="w-full"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
