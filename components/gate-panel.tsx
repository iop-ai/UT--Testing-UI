"use client"

import { useState, useCallback } from "react"
import type { GateConfig } from "@/lib/ut-signal"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Bell, BellOff, Plus, Trash2, Link, Unlink } from "lucide-react"
import { CollapsiblePanel } from "./collapsible-panel"

/** TCG point for Time Corrected Gain */
interface TCGPoint {
  time: number // us
  gain: number // dB
}

/** Gate tracking mode */
type GateTrackingMode = "fixed" | "interface" | "gate-to-gate"

/** Gate logic for multi-gate triggering */
type GateLogicMode = "independent" | "and" | "or"

interface GatePanelProps {
  gateA: GateConfig
  onGateAChange: (config: GateConfig) => void
  gateB: GateConfig
  onGateBChange: (config: GateConfig) => void
  maxTime: number
  // Enhanced props
  gateAAlarmEnabled?: boolean
  gateBAlarmEnabled?: boolean
  onGateAAlarmChange?: (enabled: boolean) => void
  onGateBAlarmChange?: (enabled: boolean) => void
  gateATracking?: GateTrackingMode
  gateBTracking?: GateTrackingMode
  onGateATrackingChange?: (mode: GateTrackingMode) => void
  onGateBTrackingChange?: (mode: GateTrackingMode) => void
  gateLogic?: GateLogicMode
  onGateLogicChange?: (mode: GateLogicMode) => void
  tcgEnabled?: boolean
  onTcgEnabledChange?: (enabled: boolean) => void
  tcgPoints?: TCGPoint[]
  onTcgPointsChange?: (points: TCGPoint[]) => void
}

export function GatePanel({
  gateA,
  onGateAChange,
  gateB,
  onGateBChange,
  maxTime,
  gateAAlarmEnabled = true,
  gateBAlarmEnabled = true,
  onGateAAlarmChange,
  onGateBAlarmChange,
  gateATracking = "fixed",
  gateBTracking = "fixed",
  onGateATrackingChange,
  onGateBTrackingChange,
  gateLogic = "independent",
  onGateLogicChange,
  tcgEnabled = false,
  onTcgEnabledChange,
  tcgPoints = [],
  onTcgPointsChange,
}: GatePanelProps) {
  // TCG editing state
  const [editingTcgIndex, setEditingTcgIndex] = useState<number | null>(null)

  const handleAddTcgPoint = useCallback(() => {
    if (!onTcgPointsChange) return
    const lastPoint = tcgPoints.length > 0 ? tcgPoints[tcgPoints.length - 1] : { time: 0, gain: 0 }
    const newPoint: TCGPoint = {
      time: lastPoint.time + 10,
      gain: lastPoint.gain + 6,
    }
    onTcgPointsChange([...tcgPoints, newPoint].sort((a, b) => a.time - b.time))
  }, [tcgPoints, onTcgPointsChange])

  const handleRemoveTcgPoint = useCallback(
    (index: number) => {
      if (!onTcgPointsChange) return
      onTcgPointsChange(tcgPoints.filter((_, i) => i !== index))
    },
    [tcgPoints, onTcgPointsChange],
  )

  const handleUpdateTcgPoint = useCallback(
    (index: number, updates: Partial<TCGPoint>) => {
      if (!onTcgPointsChange) return
      const updated = tcgPoints.map((p, i) => (i === index ? { ...p, ...updates } : p))
      onTcgPointsChange(updated.sort((a, b) => a.time - b.time))
    },
    [tcgPoints, onTcgPointsChange],
  )

  // Gate control sub-component
  const GateControl = ({
    label,
    color,
    gate,
    onChange,
    alarmEnabled,
    onAlarmChange,
    tracking,
    onTrackingChange,
  }: {
    label: string
    color: string
    gate: GateConfig
    onChange: (config: GateConfig) => void
    alarmEnabled: boolean
    onAlarmChange?: (enabled: boolean) => void
    tracking: GateTrackingMode
    onTrackingChange?: (mode: GateTrackingMode) => void
  }) => (
    <div
      className={`rounded-lg border p-3 ${
        gate.enabled ? "border-border bg-secondary/30" : "border-border/50 bg-muted/10"
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded-sm ${color}`} />
          <span className="text-xs font-mono font-medium text-foreground">Gate {label}</span>
        </div>
        <div className="flex items-center gap-2">
          {/* Alarm toggle */}
          {gate.enabled && onAlarmChange && (
            <button
              onClick={() => onAlarmChange(!alarmEnabled)}
              className="p-1 rounded hover:bg-secondary transition-colors"
              title={alarmEnabled ? "Alarm enabled" : "Alarm disabled"}
            >
              {alarmEnabled ? (
                <Bell className="h-3.5 w-3.5 text-accent" />
              ) : (
                <BellOff className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </button>
          )}
          <Switch checked={gate.enabled} onCheckedChange={(enabled) => onChange({ ...gate, enabled })} />
        </div>
      </div>

      {gate.enabled && (
        <div className="space-y-3">
          {/* Tracking Mode */}
          {onTrackingChange && (
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground">Tracking</Label>
              <div className="flex gap-0.5 bg-secondary rounded p-0.5">
                {(["fixed", "interface", "gate-to-gate"] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onTrackingChange(mode)}
                    className={`flex-1 px-1.5 py-1 text-[10px] font-mono rounded transition-colors ${
                      tracking === mode
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode === "fixed" ? "FIXED" : mode === "interface" ? "IF TRK" : "G-G"}
                  </button>
                ))}
              </div>
              {tracking === "interface" && (
                <p className="text-[10px] text-muted-foreground italic">
                  Gate follows interface echo position
                </p>
              )}
              {tracking === "gate-to-gate" && (
                <p className="text-[10px] text-muted-foreground italic">
                  Gate start tracks from {label === "A" ? "B" : "A"} gate trigger point
                </p>
              )}
            </div>
          )}

          {/* Start Position */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Start</Label>
              <span className="text-xs font-mono text-foreground">{gate.start.toFixed(1)} \u00B5s</span>
            </div>
            <Slider
              value={[gate.start]}
              onValueChange={([v]) => onChange({ ...gate, start: v })}
              min={0}
              max={maxTime - gate.width}
              step={0.5}
              className="w-full"
            />
          </div>

          {/* Width */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Width</Label>
              <span className="text-xs font-mono text-foreground">{gate.width.toFixed(1)} \u00B5s</span>
            </div>
            <Slider
              value={[gate.width]}
              onValueChange={([v]) => onChange({ ...gate, width: v })}
              min={1}
              max={Math.min(50, maxTime - gate.start)}
              step={0.5}
              className="w-full"
            />
          </div>

          {/* Threshold */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-mono text-muted-foreground">Threshold</Label>
              <span className="text-xs font-mono text-foreground">{gate.threshold.toFixed(0)}% FSH</span>
            </div>
            <Slider
              value={[gate.threshold]}
              onValueChange={([v]) => onChange({ ...gate, threshold: v })}
              min={5}
              max={95}
              step={1}
              className="w-full"
            />
          </div>

          {/* Mode */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono text-muted-foreground">Mode</Label>
            <Select
              value={gate.mode}
              onValueChange={(v) => onChange({ ...gate, mode: v as "peak" | "first-crossing" | "max-peak" })}
            >
              <SelectTrigger className="h-8 text-xs font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="peak" className="text-xs font-mono">
                  Peak
                </SelectItem>
                <SelectItem value="first-crossing" className="text-xs font-mono">
                  First Crossing
                </SelectItem>
                <SelectItem value="max-peak" className="text-xs font-mono">
                  Max Peak
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="bg-card rounded-lg border border-border p-4">
      <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider mb-3">
        Gate Controls
      </h3>

      <div className="space-y-3">
        {/* Gate A */}
        <GateControl
          label="A"
          color="bg-ut-gate-a"
          gate={gateA}
          onChange={onGateAChange}
          alarmEnabled={gateAAlarmEnabled}
          onAlarmChange={onGateAAlarmChange}
          tracking={gateATracking}
          onTrackingChange={onGateATrackingChange}
        />

        {/* Gate B */}
        <GateControl
          label="B"
          color="bg-ut-gate-b"
          gate={gateB}
          onChange={onGateBChange}
          alarmEnabled={gateBAlarmEnabled}
          onAlarmChange={onGateBAlarmChange}
          tracking={gateBTracking}
          onTrackingChange={onGateBTrackingChange}
        />

        {/* Gate Logic */}
        {gateA.enabled && gateB.enabled && onGateLogicChange && (
          <div className="rounded-lg border border-border bg-secondary/20 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Link className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-xs font-mono font-medium text-foreground">Gate Logic</span>
            </div>

            <div className="flex gap-0.5 bg-secondary rounded p-0.5">
              {(["independent", "and", "or"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => onGateLogicChange(mode)}
                  className={`flex-1 px-2 py-1.5 text-xs font-mono rounded transition-colors ${
                    gateLogic === mode
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {mode.toUpperCase()}
                </button>
              ))}
            </div>

            <p className="text-[10px] text-muted-foreground mt-1.5 italic">
              {gateLogic === "independent"
                ? "Each gate triggers independently"
                : gateLogic === "and"
                  ? "Both gates must trigger for combined alarm"
                  : "Either gate triggers combined alarm"}
            </p>
          </div>
        )}
      </div>

      {/* TCG (Time Corrected Gain) */}
      {onTcgEnabledChange && (
        <div className="mt-4">
          <CollapsiblePanel title="TCG (Time Corrected Gain)">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Enable TCG</span>
                <Switch
                  checked={tcgEnabled}
                  onCheckedChange={onTcgEnabledChange}
                />
              </div>

              <p className="text-[10px] text-muted-foreground leading-relaxed">
                TCG compensates for material attenuation by increasing gain with distance.
                Add points to define the gain curve.
              </p>

              {tcgEnabled && (
                <>
                  {/* TCG points table */}
                  <div className="space-y-1">
                    {/* Header */}
                    <div className="grid grid-cols-[1fr_1fr_auto] gap-1 text-[10px] font-mono text-muted-foreground">
                      <span className="px-1">Time (\u00B5s)</span>
                      <span className="px-1">Gain (dB)</span>
                      <span className="w-6" />
                    </div>

                    {/* Points */}
                    {tcgPoints.map((point, i) => (
                      <div
                        key={i}
                        className="grid grid-cols-[1fr_1fr_auto] gap-1 items-center"
                      >
                        <Input
                          type="number"
                          value={point.time}
                          onChange={(e) =>
                            handleUpdateTcgPoint(i, { time: Number.parseFloat(e.target.value) || 0 })
                          }
                          className="h-6 text-xs font-mono text-center"
                          step={1}
                          min={0}
                          max={maxTime}
                        />
                        <Input
                          type="number"
                          value={point.gain}
                          onChange={(e) =>
                            handleUpdateTcgPoint(i, { gain: Number.parseFloat(e.target.value) || 0 })
                          }
                          className="h-6 text-xs font-mono text-center"
                          step={0.5}
                          min={-20}
                          max={40}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => handleRemoveTcgPoint(i)}
                        >
                          <Trash2 className="h-3 w-3 text-muted-foreground" />
                        </Button>
                      </div>
                    ))}
                  </div>

                  {/* Add point button */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs w-full gap-1"
                    onClick={handleAddTcgPoint}
                  >
                    <Plus className="h-3 w-3" />
                    Add Point
                  </Button>

                  {/* Visual TCG curve */}
                  {tcgPoints.length >= 2 && (
                    <div className="rounded border border-border bg-secondary/20 p-2">
                      <span className="text-[10px] font-mono text-muted-foreground block mb-1">TCG Curve</span>
                      <div className="h-12 relative">
                        <svg
                          viewBox={`0 0 ${maxTime} 40`}
                          className="w-full h-full"
                          preserveAspectRatio="none"
                        >
                          {/* Grid */}
                          <line
                            x1="0" y1="20" x2={maxTime} y2="20"
                            stroke="rgba(255,255,255,0.1)"
                            strokeWidth="0.5"
                          />
                          <line
                            x1="0" y1="0" x2={maxTime} y2="0"
                            stroke="rgba(255,255,255,0.05)"
                            strokeWidth="0.5"
                          />
                          <line
                            x1="0" y1="40" x2={maxTime} y2="40"
                            stroke="rgba(255,255,255,0.05)"
                            strokeWidth="0.5"
                          />

                          {/* TCG curve */}
                          <polyline
                            points={tcgPoints
                              .map((p) => `${p.time},${40 - ((p.gain + 20) / 60) * 40}`)
                              .join(" ")}
                            fill="none"
                            stroke="rgba(100,220,180,0.8)"
                            strokeWidth="1.5"
                          />

                          {/* TCG points */}
                          {tcgPoints.map((p, i) => (
                            <circle
                              key={i}
                              cx={p.time}
                              cy={40 - ((p.gain + 20) / 60) * 40}
                              r="2"
                              fill="rgba(100,220,180,1)"
                            />
                          ))}
                        </svg>

                        {/* Y-axis labels */}
                        <span className="absolute top-0 left-0 text-[8px] font-mono text-muted-foreground">
                          +40dB
                        </span>
                        <span className="absolute bottom-0 left-0 text-[8px] font-mono text-muted-foreground">
                          -20dB
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </CollapsiblePanel>
        </div>
      )}
    </div>
  )
}
