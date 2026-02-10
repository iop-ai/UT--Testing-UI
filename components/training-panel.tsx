"use client"

import { useState, useMemo, useCallback } from "react"
import type {
  ScanPosition,
  TrailPoint,
  IndicationZone,
  TrainingSpecimen,
  LoggedIndication,
  SessionGrade,
  FlawType,
  MeasurementLogEntry,
  AlarmThresholds,
  TCGPoint,
  GateLogicMode,
} from "./training-platform"
import type { GateConfig, GateMeasurement } from "@/lib/ut-signal"
import {
  AlertTriangle,
  CheckCircle,
  Target,
  MapPin,
  ClipboardList,
  Award,
  Lightbulb,
  Plus,
  Download,
  RotateCcw,
  TrendingUp,
  Eye,
  EyeOff,
  Info,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CollapsiblePanel } from "./collapsible-panel"

interface TrainingPanelProps {
  currentThickness: number
  nominalThickness: number
  scanPosition: ScanPosition
  trail: TrailPoint[]
  indicationZones: IndicationZone[]
  units: "mm" | "in"
  convertToDisplay: (value: number) => number
  getUnitsLabel: () => string
  // Extended props
  specimen: TrainingSpecimen
  loggedIndications: LoggedIndication[]
  onLogIndication: (flawType: FlawType, notes: string, accepted: boolean) => void
  sessionGrade: SessionGrade | null
  onCalculateGrade: () => void
  onResetSession: () => void
  coveragePercent: number
  hintsEnabled: boolean
  couplingQuality: "excellent" | "good" | "fair" | "poor"
  currentZone: IndicationZone | null
  equivalentReflectorSize: number | null
  flawLocation: { depth: number; surfaceDistance: number; beamPath: number } | null
  acceptRejectStatus: "accept" | "reject" | "evaluate" | null
  measurementLog: MeasurementLogEntry[]
  gateAMeasurement: GateMeasurement
  gateBMeasurement: GateMeasurement
  // Gate panel props
  gateA: GateConfig
  gateB: GateConfig
  onGateAChange: (config: GateConfig) => void
  onGateBChange: (config: GateConfig) => void
  gateAAlarmEnabled: boolean
  gateBAlarmEnabled: boolean
  onGateAAlarmChange: (enabled: boolean) => void
  onGateBAlarmChange: (enabled: boolean) => void
  gateATracking: "fixed" | "interface" | "gate-to-gate"
  gateBTracking: "fixed" | "interface" | "gate-to-gate"
  onGateATrackingChange: (mode: "fixed" | "interface" | "gate-to-gate") => void
  onGateBTrackingChange: (mode: "fixed" | "interface" | "gate-to-gate") => void
  gateLogic: GateLogicMode
  onGateLogicChange: (mode: GateLogicMode) => void
  tcgEnabled: boolean
  onTcgEnabledChange: (enabled: boolean) => void
  tcgPoints: TCGPoint[]
  onTcgPointsChange: (points: TCGPoint[]) => void
  alarmThresholds: AlarmThresholds
  onAlarmThresholdsChange: (thresholds: AlarmThresholds) => void
  alarmState: {
    hiAlarm: boolean
    loAlarm: boolean
    gateAAlarm: boolean
    gateBAlarm: boolean
    combinedGateAlarm: boolean
  }
}

const FLAW_TYPE_LABELS: Record<FlawType, string> = {
  "corrosion-general": "General Corrosion",
  "corrosion-pitting": "Pitting Corrosion",
  "crack-transverse": "Transverse Crack",
  "crack-longitudinal": "Longitudinal Crack",
  "porosity": "Porosity",
  "slag-inclusion": "Slag Inclusion",
  "lack-of-fusion": "Lack of Fusion",
  "lamination": "Lamination",
  "none": "No Flaw",
}

export function TrainingPanel({
  currentThickness,
  nominalThickness,
  scanPosition,
  trail,
  indicationZones,
  units,
  convertToDisplay,
  getUnitsLabel,
  specimen,
  loggedIndications,
  onLogIndication,
  sessionGrade,
  onCalculateGrade,
  onResetSession,
  coveragePercent,
  hintsEnabled,
  couplingQuality,
  currentZone,
  equivalentReflectorSize,
  flawLocation,
  acceptRejectStatus,
  measurementLog,
  gateAMeasurement,
  gateBMeasurement,
  gateA,
  gateB,
  onGateAChange,
  onGateBChange,
  gateAAlarmEnabled,
  gateBAlarmEnabled,
  onGateAAlarmChange,
  onGateBAlarmChange,
  gateATracking,
  gateBTracking,
  onGateATrackingChange,
  onGateBTrackingChange,
  gateLogic,
  onGateLogicChange,
  tcgEnabled,
  onTcgEnabledChange,
  tcgPoints,
  onTcgPointsChange,
  alarmThresholds,
  onAlarmThresholdsChange,
  alarmState,
}: TrainingPanelProps) {
  const decimals = units === "in" ? 4 : 2

  // Indication logging form state
  const [logFlawType, setLogFlawType] = useState<FlawType>("corrosion-general")
  const [logNotes, setLogNotes] = useState("")
  const [logAccepted, setLogAccepted] = useState(false)
  const [showAnswerKey, setShowAnswerKey] = useState(false)

  // Scan statistics
  const scanStats = useMemo(() => {
    if (trail.length === 0) return null

    const thicknesses = trail.filter((p) => p.couplingQuality > 0.3).map((p) => p.thickness)
    if (thicknesses.length === 0) return null

    const min = Math.min(...thicknesses)
    const max = Math.max(...thicknesses)
    const avg = thicknesses.reduce((a, b) => a + b, 0) / thicknesses.length

    // Find detected indication zones
    const detectedIndications = new Set<string>()
    trail.forEach((point) => {
      indicationZones.forEach((zone) => {
        if (
          zone.flawType !== "none" &&
          point.x >= zone.x &&
          point.x <= zone.x + zone.width &&
          point.y >= zone.y &&
          point.y <= zone.y + zone.height
        ) {
          detectedIndications.add(zone.id)
        }
      })
    })

    return {
      min,
      max,
      avg,
      coverage: coveragePercent,
      detectedCount: detectedIndications.size,
      totalIndications: indicationZones.filter((z) => z.flawType !== "none").length,
      measurementCount: thicknesses.length,
    }
  }, [trail, indicationZones, coveragePercent])

  // Current thickness deviation
  const deviation = currentThickness - nominalThickness
  const deviationPercent = (deviation / nominalThickness) * 100
  const isWithinTolerance = Math.abs(deviationPercent) < 10

  // Handle logging an indication
  const handleLogIndication = useCallback(() => {
    onLogIndication(logFlawType, logNotes, logAccepted)
    setLogNotes("")
  }, [onLogIndication, logFlawType, logNotes, logAccepted])

  // Generate NDT report text
  const generateReport = useCallback((): string => {
    const now = new Date()
    const lines: string[] = []

    lines.push("=" .repeat(60))
    lines.push("ULTRASONIC TESTING REPORT")
    lines.push("=" .repeat(60))
    lines.push("")
    lines.push(`Date: ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`)
    lines.push(`Specimen: ${specimen.name}`)
    lines.push(`Description: ${specimen.description}`)
    lines.push(`Material: Steel, Velocity: ${specimen.material.velocity} m/s`)
    lines.push(`Nominal Thickness: ${specimen.dimensions.nominalThickness} mm`)
    lines.push(`Surface Condition: ${specimen.surfaceCondition}`)
    lines.push("")
    lines.push("-".repeat(60))
    lines.push("SCAN SUMMARY")
    lines.push("-".repeat(60))

    if (scanStats) {
      lines.push(`Measurements Taken: ${scanStats.measurementCount}`)
      lines.push(`Coverage: ${scanStats.coverage.toFixed(1)}%`)
      lines.push(`Min Thickness: ${convertToDisplay(scanStats.min).toFixed(decimals)} ${getUnitsLabel()}`)
      lines.push(`Max Thickness: ${convertToDisplay(scanStats.max).toFixed(decimals)} ${getUnitsLabel()}`)
      lines.push(`Avg Thickness: ${convertToDisplay(scanStats.avg).toFixed(decimals)} ${getUnitsLabel()}`)
    }

    lines.push("")
    lines.push("-".repeat(60))
    lines.push("LOGGED INDICATIONS")
    lines.push("-".repeat(60))

    if (loggedIndications.length === 0) {
      lines.push("No indications logged.")
    } else {
      loggedIndications.forEach((ind, i) => {
        lines.push("")
        lines.push(`Indication #${i + 1}:`)
        lines.push(`  Type: ${FLAW_TYPE_LABELS[ind.flawType]}`)
        lines.push(`  Position: X=${ind.position.x.toFixed(1)}%, Y=${ind.position.y.toFixed(1)}%`)
        lines.push(`  Thickness: ${convertToDisplay(ind.thickness).toFixed(decimals)} ${getUnitsLabel()}`)
        lines.push(`  Amplitude: ${ind.amplitude.toFixed(1)}% FSH`)
        lines.push(`  Depth: ${convertToDisplay(ind.depth).toFixed(decimals)} ${getUnitsLabel()}`)
        lines.push(`  Beam Path: ${convertToDisplay(ind.beamPath).toFixed(decimals)} ${getUnitsLabel()}`)
        if (ind.surfaceDistance > 0) {
          lines.push(`  Surface Distance: ${convertToDisplay(ind.surfaceDistance).toFixed(decimals)} ${getUnitsLabel()}`)
        }
        if (ind.equivalentSize !== 0) {
          lines.push(`  ERS (dB vs DAC): ${ind.equivalentSize.toFixed(1)} dB`)
        }
        lines.push(`  Disposition: ${ind.accepted ? "ACCEPT" : "REJECT"}`)
        if (ind.notes) {
          lines.push(`  Notes: ${ind.notes}`)
        }
      })
    }

    if (sessionGrade) {
      lines.push("")
      lines.push("-".repeat(60))
      lines.push("SESSION GRADE")
      lines.push("-".repeat(60))
      lines.push(`Overall Grade: ${sessionGrade.overallGrade}`)
      lines.push(`Accuracy Score: ${sessionGrade.accuracyScore.toFixed(0)}/100`)
      lines.push(`Speed Score: ${sessionGrade.speedScore.toFixed(0)}/100`)
      lines.push(`Technique Score: ${sessionGrade.techniqueScore.toFixed(0)}/100`)
      lines.push(`Indications Found: ${sessionGrade.indicationsFound}/${sessionGrade.indicationsTotal}`)
      lines.push(`False Calls: ${sessionGrade.falseCallCount}`)
      lines.push(`Time: ${Math.floor(sessionGrade.elapsedTimeSeconds / 60)}m ${Math.floor(sessionGrade.elapsedTimeSeconds % 60)}s`)
    }

    lines.push("")
    lines.push("=" .repeat(60))
    lines.push("END OF REPORT")
    lines.push("=" .repeat(60))

    return lines.join("\n")
  }, [specimen, scanStats, loggedIndications, sessionGrade, convertToDisplay, decimals, getUnitsLabel])

  // Download report
  const handleDownloadReport = useCallback(() => {
    const text = generateReport()
    const blob = new Blob([text], { type: "text/plain" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `ut-report-${specimen.id}-${Date.now()}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }, [generateReport, specimen.id])

  // Grade color helper
  const gradeColor = (grade: string) => {
    switch (grade) {
      case "A": return "text-chart-3"
      case "B": return "text-chart-1"
      case "C": return "text-accent"
      case "D": return "text-orange-400"
      case "F": return "text-destructive"
      default: return "text-muted-foreground"
    }
  }

  return (
    <div className="space-y-3">
      {/* Specimen Info */}
      <CollapsiblePanel title="Specimen Info" defaultOpen>
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground leading-relaxed">
            {specimen.description}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="text-[10px]">
              {specimen.category}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              Difficulty: {specimen.difficulty}/5
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {specimen.surfaceCondition}
            </Badge>
          </div>

          {/* Learning objectives */}
          {hintsEnabled && (
            <div className="mt-2 space-y-1">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Lightbulb className="h-3 w-3" /> Objectives:
              </span>
              <ul className="text-xs text-muted-foreground space-y-0.5 ml-4">
                {specimen.objectives.map((obj, i) => (
                  <li key={i} className="list-disc">{obj}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Current Reading */}
      <CollapsiblePanel title="Current Reading" defaultOpen>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Measured</span>
            <span className="text-sm font-mono font-medium">
              {convertToDisplay(currentThickness).toFixed(decimals)} {getUnitsLabel()}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Nominal</span>
            <span className="text-sm font-mono">
              {convertToDisplay(nominalThickness).toFixed(decimals)} {getUnitsLabel()}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Deviation</span>
            <span className={`text-sm font-mono ${isWithinTolerance ? "text-chart-3" : "text-destructive"}`}>
              {deviation > 0 ? "+" : ""}
              {convertToDisplay(deviation).toFixed(decimals)} {getUnitsLabel()} ({deviationPercent.toFixed(1)}%)
            </span>
          </div>

          {/* Flaw location data */}
          {flawLocation && (
            <>
              <div className="h-px bg-border" />
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Depth</span>
                <span className="text-xs font-mono">
                  {convertToDisplay(flawLocation.depth).toFixed(decimals)} {getUnitsLabel()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Beam Path</span>
                <span className="text-xs font-mono">
                  {convertToDisplay(flawLocation.beamPath).toFixed(decimals)} {getUnitsLabel()}
                </span>
              </div>
              {flawLocation.surfaceDistance > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Surface Dist</span>
                  <span className="text-xs font-mono">
                    {convertToDisplay(flawLocation.surfaceDistance).toFixed(decimals)} {getUnitsLabel()}
                  </span>
                </div>
              )}
            </>
          )}

          {/* Equivalent reflector size */}
          {equivalentReflectorSize !== null && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">ERS (vs DAC)</span>
              <span className={`text-xs font-mono font-medium ${
                equivalentReflectorSize > 0 ? "text-destructive" : "text-chart-3"
              }`}>
                {equivalentReflectorSize > 0 ? "+" : ""}
                {equivalentReflectorSize.toFixed(1)} dB
              </span>
            </div>
          )}

          {/* Accept/Reject status */}
          {acceptRejectStatus && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Criteria</span>
              <Badge
                variant={
                  acceptRejectStatus === "accept"
                    ? "default"
                    : acceptRejectStatus === "reject"
                      ? "destructive"
                      : "secondary"
                }
                className="text-[10px]"
              >
                {acceptRejectStatus.toUpperCase()}
              </Badge>
            </div>
          )}

          {/* Visual deviation indicator */}
          <div className="h-2 bg-secondary rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${isWithinTolerance ? "bg-chart-3" : "bg-destructive"}`}
              style={{
                width: `${Math.min(100, Math.abs(deviationPercent) * 2)}%`,
                marginLeft: deviationPercent < 0 ? "auto" : 0,
              }}
            />
          </div>

          {/* Hint about current zone */}
          {hintsEnabled && currentZone && (
            <div className="rounded-md bg-primary/10 border border-primary/20 p-2">
              <div className="flex items-start gap-1.5">
                <Lightbulb className="h-3 w-3 text-primary mt-0.5 flex-shrink-0" />
                <span className="text-xs text-primary">
                  Indication detected: {FLAW_TYPE_LABELS[currentZone.flawType]}
                </span>
              </div>
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Indication Logging */}
      <CollapsiblePanel title="Log Indication" defaultOpen>
        <div className="space-y-2">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Flaw Type</Label>
            <Select value={logFlawType} onValueChange={(v) => setLogFlawType(v as FlawType)}>
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(FLAW_TYPE_LABELS).map(([key, label]) => (
                  <SelectItem key={key} value={key} className="text-xs">
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Notes</Label>
            <Input
              value={logNotes}
              onChange={(e) => setLogNotes(e.target.value)}
              placeholder="Observation notes..."
              className="h-7 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex gap-1 bg-secondary rounded p-0.5 flex-1">
              <button
                onClick={() => setLogAccepted(true)}
                className={`flex-1 px-2 py-1 text-xs rounded transition-colors ${
                  logAccepted
                    ? "bg-chart-3 text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Accept
              </button>
              <button
                onClick={() => setLogAccepted(false)}
                className={`flex-1 px-2 py-1 text-xs rounded transition-colors ${
                  !logAccepted
                    ? "bg-destructive text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Reject
              </button>
            </div>
            <Button size="sm" className="h-7 text-xs gap-1" onClick={handleLogIndication}>
              <Plus className="h-3 w-3" />
              Log
            </Button>
          </div>

          {/* Logged indications list */}
          {loggedIndications.length > 0 && (
            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  <ClipboardList className="h-3 w-3 inline mr-1" />
                  Logged ({loggedIndications.length})
                </span>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {loggedIndications.map((ind, i) => (
                  <div
                    key={ind.id}
                    className="flex items-center justify-between rounded border border-border bg-secondary/20 px-2 py-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-muted-foreground">#{i + 1}</span>
                      <span className="text-[10px]">{FLAW_TYPE_LABELS[ind.flawType]}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-mono">
                        {convertToDisplay(ind.thickness).toFixed(decimals)}
                      </span>
                      <Badge
                        variant={ind.accepted ? "default" : "destructive"}
                        className="h-4 text-[9px] px-1"
                      >
                        {ind.accepted ? "ACC" : "REJ"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Scan Statistics */}
      {scanStats && (
        <CollapsiblePanel title="Scan Statistics" defaultOpen>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-secondary/50 rounded-md p-2">
                <span className="text-xs text-muted-foreground block">Min</span>
                <span className="text-sm font-mono font-medium">
                  {convertToDisplay(scanStats.min).toFixed(decimals)}
                </span>
              </div>
              <div className="bg-secondary/50 rounded-md p-2">
                <span className="text-xs text-muted-foreground block">Max</span>
                <span className="text-sm font-mono font-medium">
                  {convertToDisplay(scanStats.max).toFixed(decimals)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Average</span>
              <span className="font-mono">
                {convertToDisplay(scanStats.avg).toFixed(decimals)} {getUnitsLabel()}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Readings</span>
              <span className="font-mono">{scanStats.measurementCount}</span>
            </div>

            {/* Coverage bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Coverage</span>
                <span className="font-mono">{scanStats.coverage.toFixed(0)}%</span>
              </div>
              <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, scanStats.coverage)}%` }} />
              </div>
            </div>
          </div>
        </CollapsiblePanel>
      )}

      {/* Indication Detection */}
      <CollapsiblePanel title="Indication Detection" defaultOpen>
        <div className="space-y-3">
          {scanStats ? (
            <>
              <div className="flex items-center gap-2">
                {scanStats.detectedCount === scanStats.totalIndications ? (
                  <CheckCircle className="h-4 w-4 text-chart-3" />
                ) : scanStats.detectedCount > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-accent" />
                ) : (
                  <Target className="h-4 w-4 text-muted-foreground" />
                )}
                <span className="text-sm">
                  {scanStats.detectedCount} of {scanStats.totalIndications} indications scanned
                </span>
              </div>

              {/* Progress */}
              <div className="space-y-1">
                <div className="h-2 bg-secondary rounded-full overflow-hidden flex">
                  {scanStats.totalIndications > 0 &&
                    Array.from({ length: scanStats.totalIndications }).map((_, i) => (
                      <div
                        key={i}
                        className={`flex-1 ${
                          i < scanStats.detectedCount ? "bg-chart-3" : "bg-muted"
                        } ${i > 0 ? "ml-0.5" : ""}`}
                      />
                    ))}
                </div>
              </div>

              {/* Show/hide answer key */}
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-xs w-full gap-1"
                onClick={() => setShowAnswerKey(!showAnswerKey)}
              >
                {showAnswerKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                {showAnswerKey ? "Hide Answer Key" : "Show Answer Key"}
              </Button>

              {showAnswerKey && (
                <div className="space-y-1 border border-border rounded-md p-2">
                  {indicationZones
                    .filter((z) => z.flawType !== "none")
                    .map((zone) => (
                      <div key={zone.id} className="text-[10px] flex items-start gap-1.5 text-muted-foreground">
                        <Info className="h-3 w-3 flex-shrink-0 mt-0.5" />
                        <span>{zone.description}</span>
                      </div>
                    ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-4 w-4" />
              <span className="text-sm">Move transducer to scan</span>
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Hints for beginners */}
      {hintsEnabled && (
        <CollapsiblePanel title="Hints &amp; Guidance">
          <div className="space-y-2">
            {couplingQuality === "poor" && (
              <div className="rounded-md bg-destructive/10 border border-destructive/20 p-2">
                <span className="text-xs text-destructive flex items-start gap-1">
                  <Lightbulb className="h-3 w-3 mt-0.5 flex-shrink-0" />
                  Poor coupling. Try moving to a smoother area or applying more couplant.
                  Avoid edges and rough surfaces.
                </span>
              </div>
            )}

            {coveragePercent < 50 && trail.length > 50 && (
              <div className="rounded-md bg-accent/10 border border-accent/20 p-2">
                <span className="text-xs text-accent flex items-start gap-1">
                  <Lightbulb className="h-3 w-3 mt-0.5 flex-shrink-0" />
                  Low coverage ({coveragePercent.toFixed(0)}%). Try using a systematic raster
                  pattern to ensure full surface coverage.
                </span>
              </div>
            )}

            {scanStats && scanStats.detectedCount < scanStats.totalIndications && coveragePercent > 60 && (
              <div className="rounded-md bg-primary/10 border border-primary/20 p-2">
                <span className="text-xs text-primary flex items-start gap-1">
                  <Lightbulb className="h-3 w-3 mt-0.5 flex-shrink-0" />
                  Some indications not yet scanned. Look for areas where thickness drops
                  significantly or backwall echo changes character.
                </span>
              </div>
            )}

            {!scanStats && (
              <div className="rounded-md bg-secondary/50 border border-border p-2">
                <span className="text-xs text-muted-foreground flex items-start gap-1">
                  <Lightbulb className="h-3 w-3 mt-0.5 flex-shrink-0" />
                  Start by calibrating the instrument using the Cal tab, then systematically
                  scan the specimen surface. Log any indications you find.
                </span>
              </div>
            )}
          </div>
        </CollapsiblePanel>
      )}

      {/* Session Grading */}
      <CollapsiblePanel title="Session Grade">
        <div className="space-y-3">
          {sessionGrade ? (
            <>
              {/* Overall grade */}
              <div className="text-center">
                <span className={`text-4xl font-bold font-mono ${gradeColor(sessionGrade.overallGrade)}`}>
                  {sessionGrade.overallGrade}
                </span>
              </div>

              {/* Breakdown */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Accuracy</span>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-chart-3"
                        style={{ width: `${sessionGrade.accuracyScore}%` }}
                      />
                    </div>
                    <span className="font-mono w-8 text-right">{sessionGrade.accuracyScore.toFixed(0)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Speed</span>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-chart-1"
                        style={{ width: `${sessionGrade.speedScore}%` }}
                      />
                    </div>
                    <span className="font-mono w-8 text-right">{sessionGrade.speedScore.toFixed(0)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Technique</span>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary"
                        style={{ width: `${sessionGrade.techniqueScore}%` }}
                      />
                    </div>
                    <span className="font-mono w-8 text-right">{sessionGrade.techniqueScore.toFixed(0)}</span>
                  </div>
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-secondary/50 rounded-md p-2">
                  <span className="text-muted-foreground block">Found</span>
                  <span className="font-mono">
                    {sessionGrade.indicationsFound}/{sessionGrade.indicationsTotal}
                  </span>
                </div>
                <div className="bg-secondary/50 rounded-md p-2">
                  <span className="text-muted-foreground block">False Calls</span>
                  <span className="font-mono">{sessionGrade.falseCallCount}</span>
                </div>
                <div className="bg-secondary/50 rounded-md p-2">
                  <span className="text-muted-foreground block">Coverage</span>
                  <span className="font-mono">{sessionGrade.coveragePercent.toFixed(0)}%</span>
                </div>
                <div className="bg-secondary/50 rounded-md p-2">
                  <span className="text-muted-foreground block">Time</span>
                  <span className="font-mono">
                    {Math.floor(sessionGrade.elapsedTimeSeconds / 60)}:{String(Math.floor(sessionGrade.elapsedTimeSeconds % 60)).padStart(2, "0")}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="text-center text-xs text-muted-foreground">
              <Award className="h-6 w-6 mx-auto mb-2 opacity-30" />
              <p>Complete your scan and log indications, then calculate your grade.</p>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              size="sm"
              className="h-7 text-xs flex-1 gap-1"
              onClick={onCalculateGrade}
            >
              <TrendingUp className="h-3 w-3" />
              {sessionGrade ? "Recalculate" : "Calculate Grade"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={onResetSession}
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          </div>
        </div>
      </CollapsiblePanel>

      {/* Report Generation */}
      <CollapsiblePanel title="Report">
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Generate an NDT report summarizing your findings, logged indications, and session grade.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs w-full gap-1"
            onClick={handleDownloadReport}
          >
            <Download className="h-3 w-3" />
            Download Report
          </Button>
        </div>
      </CollapsiblePanel>

      {/* Position Info */}
      <CollapsiblePanel title="Position">
        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
          <div className="bg-secondary/50 rounded-md p-2">
            <span className="text-muted-foreground block">X</span>
            <span>{scanPosition.x.toFixed(1)}%</span>
          </div>
          <div className="bg-secondary/50 rounded-md p-2">
            <span className="text-muted-foreground block">Y</span>
            <span>{scanPosition.y.toFixed(1)}%</span>
          </div>
        </div>
      </CollapsiblePanel>
    </div>
  )
}
