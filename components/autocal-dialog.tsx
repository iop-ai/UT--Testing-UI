"use client"

import { useState, useCallback, useMemo } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Check,
  X,
  Zap,
  Gauge,
  Ruler,
  Volume2,
  Play,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
} from "lucide-react"
import {
  type WaveformPoint,
  type GateConfig,
  type GateMeasurement,
  type SignalConfig,
  type MaterialConfig,
} from "@/lib/ut-signal"
import {
  type AutoZeroResult,
  type AutoVelocityResult,
  type AutoVelocityTwoPointResult,
  type AutoRangeResult,
  type AutoGainResult,
  type AutoCalSequenceResult,
  type CalVerificationResult,
  autoZeroCal,
  autoVelocityCal,
  autoVelocityCalTwoPoint,
  autoRangeCal,
  autoGain,
  runAutoCalSequence,
  verifyCal,
} from "@/lib/ut-autocal"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CalMode = "zero" | "velocity" | "range" | "gain" | "full-auto"

interface CalResult {
  mode: CalMode
  success: boolean
  message: string
  values: Record<string, string>
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface AutoCalDialogProps {
  /** Whether the dialog is open */
  open: boolean
  /** Callback to close the dialog */
  onOpenChange: (open: boolean) => void
  /** Current waveform from the A-scan */
  waveform: WaveformPoint[]
  /** Gate A configuration */
  gateA: GateConfig
  /** Current gate A measurement */
  gateAMeasurement: GateMeasurement
  /** Current signal configuration */
  signal: SignalConfig
  /** Current material configuration */
  material: MaterialConfig
  /** Current effective velocity (m/s) */
  effectiveVelocity: number
  /** Callback to apply signal changes */
  onSignalChange: (s: SignalConfig) => void
  /** Callback to apply material changes */
  onMaterialChange: (m: MaterialConfig) => void
}

// ---------------------------------------------------------------------------
// Mode metadata
// ---------------------------------------------------------------------------

const CAL_MODES: { value: CalMode; label: string; description: string; icon: React.ElementType }[] = [
  {
    value: "zero",
    label: "Auto Zero",
    description: "Calibrate probe delay (zero offset)",
    icon: Zap,
  },
  {
    value: "velocity",
    label: "Auto Velocity",
    description: "Calibrate material velocity",
    icon: Gauge,
  },
  {
    value: "range",
    label: "Auto Range",
    description: "Set display range for N echoes",
    icon: Ruler,
  },
  {
    value: "gain",
    label: "Auto Gain",
    description: "Set gain to target % FSH",
    icon: Volume2,
  },
  {
    value: "full-auto",
    label: "Full Auto-Cal",
    description: "One-touch: Zero + Velocity + Range + Gain",
    icon: Play,
  },
]

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AutoCalDialog({
  open,
  onOpenChange,
  waveform,
  gateA,
  gateAMeasurement,
  signal,
  material,
  effectiveVelocity,
  onSignalChange,
  onMaterialChange,
}: AutoCalDialogProps) {
  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------

  const [mode, setMode] = useState<CalMode>("zero")

  // Input fields
  const [knownThickness, setKnownThickness] = useState(25)
  const [thinThickness, setThinThickness] = useState(10)
  const [thickThickness, setThickThickness] = useState(25)
  const [numEchoes, setNumEchoes] = useState(3)
  const [targetFSH, setTargetFSH] = useState(80)
  const [velocityMethod, setVelocityMethod] = useState<"single" | "two-point">("single")

  // Two-point capture state
  const [thinTOF, setThinTOF] = useState<number | null>(null)
  const [thickTOF, setThickTOF] = useState<number | null>(null)

  // Full auto captured waveforms
  const [thinWaveform, setThinWaveform] = useState<WaveformPoint[] | null>(null)
  const [thickWaveform, setThickWaveform] = useState<WaveformPoint[] | null>(null)

  // Result state
  const [result, setResult] = useState<CalResult | null>(null)
  const [pendingValues, setPendingValues] = useState<{
    zeroOffset?: number
    velocity?: number
    range?: number
    delay?: number
    gain?: number
  } | null>(null)

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const currentZeroOffset = signal.zeroOffset ?? 0

  const hasGateSignal = gateAMeasurement.triggered
  const gatePeakFSH = gateAMeasurement.peakAmplitude
  const gatePeakTime = gateAMeasurement.peakTime

  // -------------------------------------------------------------------------
  // Calibrate handlers
  // -------------------------------------------------------------------------

  const handleCalibrate = useCallback(() => {
    setResult(null)
    setPendingValues(null)

    switch (mode) {
      // --- Auto Zero ---
      case "zero": {
        const res = autoZeroCal(waveform, gateA, knownThickness, effectiveVelocity)
        const values: Record<string, string> = {}
        if (res.success) {
          values["Zero Offset"] = `${res.zeroOffset.toFixed(3)} us`
          if (res.measuredTOF !== undefined) values["Measured TOF"] = `${res.measuredTOF.toFixed(3)} us`
          if (res.expectedTOF !== undefined) values["Expected TOF"] = `${res.expectedTOF.toFixed(3)} us`
          setPendingValues({ zeroOffset: res.zeroOffset })
        }
        setResult({
          mode: "zero",
          success: res.success,
          message: res.success
            ? `Zero offset: ${res.zeroOffset.toFixed(3)} us`
            : res.error ?? "Calibration failed",
          values,
        })
        break
      }

      // --- Auto Velocity ---
      case "velocity": {
        if (velocityMethod === "two-point") {
          // Two-point uses captured TOFs
          if (thinTOF === null || thickTOF === null) {
            setResult({
              mode: "velocity",
              success: false,
              message: "Capture TOF on both thin and thick steps first",
              values: {},
            })
            return
          }
          const res = autoVelocityCalTwoPoint(thinTOF, thinThickness, thickTOF, thickThickness)
          const values: Record<string, string> = {}
          if (res.success) {
            values["Velocity"] = `${res.velocity.toFixed(0)} m/s`
            values["Zero Offset"] = `${res.zeroOffset.toFixed(3)} us`
            values["Thin TOF"] = `${thinTOF.toFixed(3)} us`
            values["Thick TOF"] = `${thickTOF.toFixed(3)} us`
            setPendingValues({ velocity: res.velocity, zeroOffset: res.zeroOffset })
          }
          setResult({
            mode: "velocity",
            success: res.success,
            message: res.success
              ? `Velocity: ${res.velocity.toFixed(0)} m/s`
              : res.error ?? "Calibration failed",
            values,
          })
        } else {
          // Single-point
          const res = autoVelocityCal(waveform, gateA, knownThickness, effectiveVelocity, currentZeroOffset)
          const values: Record<string, string> = {}
          if (res.success) {
            values["Velocity"] = `${res.velocity.toFixed(0)} m/s`
            if (res.measuredTOF !== undefined) values["Measured TOF"] = `${res.measuredTOF.toFixed(3)} us`
            values["Zero Offset Used"] = `${currentZeroOffset.toFixed(3)} us`
            setPendingValues({ velocity: res.velocity })
          }
          setResult({
            mode: "velocity",
            success: res.success,
            message: res.success
              ? `Velocity: ${res.velocity.toFixed(0)} m/s`
              : res.error ?? "Calibration failed",
            values,
          })
        }
        break
      }

      // --- Auto Range ---
      case "range": {
        const res = autoRangeCal(effectiveVelocity, knownThickness, numEchoes)
        setPendingValues({ range: res.range, delay: res.delay })
        setResult({
          mode: "range",
          success: true,
          message: `Range: ${res.range.toFixed(1)} mm (${numEchoes} echoes)`,
          values: {
            "Range": `${res.range.toFixed(1)} mm`,
            "Delay": `${res.delay.toFixed(1)} us`,
            "Thickness": `${knownThickness.toFixed(1)} mm`,
            "Echoes": `${numEchoes}`,
          },
        })
        break
      }

      // --- Auto Gain ---
      case "gain": {
        if (!hasGateSignal) {
          setResult({
            mode: "gain",
            success: false,
            message: "No signal detected in Gate A. Ensure the probe is coupled.",
            values: {},
          })
          return
        }
        const res = autoGain(gatePeakFSH, signal.gain, targetFSH)
        const gainChange = res.gain - signal.gain
        setPendingValues({ gain: res.gain })
        setResult({
          mode: "gain",
          success: true,
          message: `Gain: ${res.gain.toFixed(1)} dB (${gainChange >= 0 ? "+" : ""}${gainChange.toFixed(1)} dB)`,
          values: {
            "New Gain": `${res.gain.toFixed(1)} dB`,
            "Gain Change": `${gainChange >= 0 ? "+" : ""}${gainChange.toFixed(1)} dB`,
            "Current Peak": `${gatePeakFSH.toFixed(1)}% FSH`,
            "Target": `${targetFSH}% FSH`,
          },
        })
        break
      }

      // --- Full Auto ---
      case "full-auto": {
        const thinW = thinWaveform ?? waveform
        const thickW = thickWaveform ?? waveform

        const res = runAutoCalSequence(
          { thin: thinW, thick: thickW },
          gateA,
          thinThickness,
          thickThickness,
          signal.gain,
          effectiveVelocity,
        )

        const values: Record<string, string> = {
          "Zero Offset": `${res.zeroOffset.toFixed(3)} us`,
          "Velocity": `${res.velocity.toFixed(0)} m/s`,
          "Range": `${res.range.toFixed(1)} mm`,
          "Gain": `${res.gain.toFixed(1)} dB`,
        }

        if (res.success) {
          setPendingValues({
            zeroOffset: res.zeroOffset,
            velocity: res.velocity,
            range: res.range,
            delay: res.delay,
            gain: res.gain,
          })
        }

        setResult({
          mode: "full-auto",
          success: res.success,
          message: res.success
            ? "Full auto-cal completed successfully"
            : res.error ?? "Auto-cal sequence had errors",
          values,
        })
        break
      }
    }
  }, [
    mode, waveform, gateA, knownThickness, effectiveVelocity,
    velocityMethod, thinTOF, thickTOF, thinThickness, thickThickness,
    currentZeroOffset, numEchoes, targetFSH, hasGateSignal, gatePeakFSH,
    signal.gain, thinWaveform, thickWaveform,
  ])

  // -------------------------------------------------------------------------
  // Apply handler
  // -------------------------------------------------------------------------

  const handleApply = useCallback(() => {
    if (!pendingValues) return

    let updatedSignal = { ...signal }
    let updatedMaterial = { ...material }

    if (pendingValues.zeroOffset !== undefined) {
      updatedSignal = { ...updatedSignal, zeroOffset: pendingValues.zeroOffset }
    }
    if (pendingValues.velocity !== undefined) {
      updatedMaterial = { ...updatedMaterial, velocity: pendingValues.velocity }
    }
    if (pendingValues.range !== undefined) {
      updatedSignal = { ...updatedSignal, range: pendingValues.range }
    }
    if (pendingValues.delay !== undefined) {
      updatedSignal = { ...updatedSignal, delay: pendingValues.delay }
    }
    if (pendingValues.gain !== undefined) {
      updatedSignal = { ...updatedSignal, gain: pendingValues.gain }
    }

    onSignalChange(updatedSignal)
    onMaterialChange(updatedMaterial)

    setPendingValues(null)
    // Keep result visible so user can see what was applied
  }, [pendingValues, signal, material, onSignalChange, onMaterialChange])

  // -------------------------------------------------------------------------
  // Reset handler
  // -------------------------------------------------------------------------

  const handleReset = useCallback(() => {
    setResult(null)
    setPendingValues(null)
    setThinTOF(null)
    setThickTOF(null)
    setThinWaveform(null)
    setThickWaveform(null)
  }, [])

  // -------------------------------------------------------------------------
  // Capture handlers for two-point and full-auto
  // -------------------------------------------------------------------------

  const handleCaptureThin = useCallback(() => {
    if (hasGateSignal) {
      setThinTOF(gatePeakTime)
      if (mode === "full-auto") {
        setThinWaveform([...waveform])
      }
    }
  }, [hasGateSignal, gatePeakTime, mode, waveform])

  const handleCaptureThick = useCallback(() => {
    if (hasGateSignal) {
      setThickTOF(gatePeakTime)
      if (mode === "full-auto") {
        setThickWaveform([...waveform])
      }
    }
  }, [hasGateSignal, gatePeakTime, mode, waveform])

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" />
            Quick Auto-Cal
          </DialogTitle>
          <DialogDescription className="text-xs">
            Flaw Detector-style automatic calibration. Select a mode, enter values, and calibrate.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* ---- Mode selector ---- */}
          <div className="space-y-1.5">
            <Label className="text-xs">Calibration Type</Label>
            <div className="grid grid-cols-5 gap-1">
              {CAL_MODES.map((m) => {
                const Icon = m.icon
                const isActive = mode === m.value
                return (
                  <button
                    key={m.value}
                    onClick={() => { setMode(m.value); handleReset() }}
                    className={`
                      flex flex-col items-center gap-1 rounded-md border p-2 text-[10px] transition-colors
                      ${isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-secondary/20 text-muted-foreground hover:bg-secondary/40"
                      }
                    `}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="leading-tight text-center">{m.label.replace("Auto ", "")}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <Separator />

          {/* ---- Live reading bar ---- */}
          <div className="flex items-center gap-3 rounded-md bg-secondary/30 px-3 py-2 text-xs">
            <div className="flex-1">
              <span className="text-muted-foreground">Gate A: </span>
              <span className={`font-mono ${hasGateSignal ? "text-foreground" : "text-muted-foreground"}`}>
                {hasGateSignal
                  ? `${gatePeakFSH.toFixed(1)}% @ ${gatePeakTime.toFixed(3)} us`
                  : "No signal"}
              </span>
            </div>
            <div className={`h-2 w-2 rounded-full ${hasGateSignal ? "bg-green-400" : "bg-muted-foreground/30"}`} />
          </div>

          {/* ---- Mode-specific inputs ---- */}
          {mode === "zero" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Known Thickness (mm)</Label>
                <Input
                  type="number"
                  value={knownThickness}
                  onChange={(e) => setKnownThickness(parseFloat(e.target.value) || 0)}
                  className="h-8 text-xs"
                  step={0.1}
                  min={0.1}
                />
                <p className="text-[10px] text-muted-foreground">
                  Couple on a known-thickness step. Gate A must be over the first backwall echo.
                </p>
              </div>
              <div className="flex gap-2 text-xs">
                <div className="flex-1 rounded bg-secondary/20 p-2">
                  <span className="text-muted-foreground">Current Velocity</span>
                  <div className="font-mono">{effectiveVelocity.toFixed(0)} m/s</div>
                </div>
                <div className="flex-1 rounded bg-secondary/20 p-2">
                  <span className="text-muted-foreground">Current Zero</span>
                  <div className="font-mono">{currentZeroOffset.toFixed(3)} us</div>
                </div>
              </div>
            </div>
          )}

          {mode === "velocity" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Button
                  variant={velocityMethod === "single" ? "default" : "outline"}
                  size="sm"
                  className="flex-1 text-xs h-7"
                  onClick={() => setVelocityMethod("single")}
                >
                  Single Point
                </Button>
                <Button
                  variant={velocityMethod === "two-point" ? "default" : "outline"}
                  size="sm"
                  className="flex-1 text-xs h-7"
                  onClick={() => setVelocityMethod("two-point")}
                >
                  Two Point
                </Button>
              </div>

              {velocityMethod === "single" ? (
                <div className="space-y-1.5">
                  <Label className="text-xs">Known Thickness (mm)</Label>
                  <Input
                    type="number"
                    value={knownThickness}
                    onChange={(e) => setKnownThickness(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs"
                    step={0.1}
                    min={0.1}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Uses current zero offset ({currentZeroOffset.toFixed(3)} us). Calibrate zero first for best accuracy.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Thin step */}
                  <div className="rounded-md border border-border p-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs">Thin Step</Label>
                      {thinTOF !== null && (
                        <Badge variant="outline" className="text-[10px] bg-green-500/10 text-green-400 border-green-500/30">
                          {thinTOF.toFixed(3)} us
                        </Badge>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={thinThickness}
                        onChange={(e) => setThinThickness(parseFloat(e.target.value) || 0)}
                        className="h-7 text-xs flex-1"
                        placeholder="mm"
                        step={0.1}
                      />
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        onClick={handleCaptureThin}
                        disabled={!hasGateSignal}
                      >
                        Capture
                      </Button>
                    </div>
                  </div>

                  {/* Thick step */}
                  <div className="rounded-md border border-border p-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs">Thick Step</Label>
                      {thickTOF !== null && (
                        <Badge variant="outline" className="text-[10px] bg-green-500/10 text-green-400 border-green-500/30">
                          {thickTOF.toFixed(3)} us
                        </Badge>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={thickThickness}
                        onChange={(e) => setThickThickness(parseFloat(e.target.value) || 0)}
                        className="h-7 text-xs flex-1"
                        placeholder="mm"
                        step={0.1}
                      />
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        onClick={handleCaptureThick}
                        disabled={!hasGateSignal}
                      >
                        Capture
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {mode === "range" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Material Thickness (mm)</Label>
                <Input
                  type="number"
                  value={knownThickness}
                  onChange={(e) => setKnownThickness(parseFloat(e.target.value) || 0)}
                  className="h-8 text-xs"
                  step={1}
                  min={1}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Number of Echoes</Label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Button
                      key={n}
                      variant={numEchoes === n ? "default" : "outline"}
                      size="sm"
                      className="h-7 w-9 text-xs"
                      onClick={() => setNumEchoes(n)}
                    >
                      {n}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="text-xs text-muted-foreground bg-secondary/20 rounded p-2">
                Calculated range: <span className="font-mono text-foreground">{(knownThickness * numEchoes * 1.1).toFixed(1)} mm</span>
              </div>
            </div>
          )}

          {mode === "gain" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Target % FSH</Label>
                <div className="flex gap-1.5">
                  {[50, 60, 70, 80, 90].map((t) => (
                    <Button
                      key={t}
                      variant={targetFSH === t ? "default" : "outline"}
                      size="sm"
                      className="h-7 text-xs px-2"
                      onClick={() => setTargetFSH(t)}
                    >
                      {t}%
                    </Button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 text-xs">
                <div className="flex-1 rounded bg-secondary/20 p-2">
                  <span className="text-muted-foreground">Current Gain</span>
                  <div className="font-mono">{signal.gain.toFixed(1)} dB</div>
                </div>
                <div className="flex-1 rounded bg-secondary/20 p-2">
                  <span className="text-muted-foreground">Current Peak</span>
                  <div className="font-mono">
                    {hasGateSignal ? `${gatePeakFSH.toFixed(1)}%` : "--"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === "full-auto" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                One-touch calibration sequence: Zero + Velocity + Range + Gain.
                Capture waveforms on both thin and thick steps, then run.
              </p>

              {/* Thin step */}
              <div className="rounded-md border border-border p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Step 1: Thin Step</Label>
                  {thinWaveform !== null && (
                    <Badge variant="outline" className="text-[10px] bg-green-500/10 text-green-400 border-green-500/30">
                      Captured
                    </Badge>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={thinThickness}
                    onChange={(e) => setThinThickness(parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs flex-1"
                    placeholder="Thickness (mm)"
                    step={0.1}
                  />
                  <Button
                    size="sm"
                    className="h-7 text-xs"
                    onClick={handleCaptureThin}
                    disabled={!hasGateSignal}
                  >
                    Capture
                  </Button>
                </div>
              </div>

              {/* Thick step */}
              <div className="rounded-md border border-border p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Step 2: Thick Step</Label>
                  {thickWaveform !== null && (
                    <Badge variant="outline" className="text-[10px] bg-green-500/10 text-green-400 border-green-500/30">
                      Captured
                    </Badge>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={thickThickness}
                    onChange={(e) => setThickThickness(parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs flex-1"
                    placeholder="Thickness (mm)"
                    step={0.1}
                  />
                  <Button
                    size="sm"
                    className="h-7 text-xs"
                    onClick={handleCaptureThick}
                    disabled={!hasGateSignal}
                  >
                    Capture
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ---- Result display ---- */}
          {result && (
            <>
              <Separator />
              <div
                className={`rounded-md border p-3 space-y-2 ${
                  result.success
                    ? "border-green-500/30 bg-green-500/5"
                    : "border-red-500/30 bg-red-500/5"
                }`}
              >
                <div className="flex items-center gap-2">
                  {result.success ? (
                    <CheckCircle2 className="h-4 w-4 text-green-400 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-red-400 flex-shrink-0" />
                  )}
                  <span
                    className={`text-xs font-medium ${
                      result.success ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    {result.message}
                  </span>
                </div>

                {Object.keys(result.values).length > 0 && (
                  <div className="space-y-1">
                    {Object.entries(result.values).map(([key, value]) => (
                      <div key={key} className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{key}:</span>
                        <span className="font-mono text-foreground">{value}</span>
                      </div>
                    ))}
                  </div>
                )}

                {pendingValues && !result.success === false && (
                  <p className="text-[10px] text-muted-foreground italic">
                    Click "Apply" to commit these values to the instrument.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* ---- Footer buttons ---- */}
        <DialogFooter className="flex-row gap-2 sm:justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="text-xs gap-1"
            onClick={handleReset}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={handleCalibrate}
              disabled={
                (mode === "velocity" && velocityMethod === "two-point" && (thinTOF === null || thickTOF === null)) ||
                ((mode === "zero" || (mode === "velocity" && velocityMethod === "single") || mode === "gain") && !hasGateSignal && mode !== "range")
              }
            >
              <Zap className="h-3.5 w-3.5 mr-1" />
              Calibrate
            </Button>

            <Button
              size="sm"
              className="text-xs"
              onClick={handleApply}
              disabled={!pendingValues || !result?.success}
            >
              <Check className="h-3.5 w-3.5 mr-1" />
              Apply
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
