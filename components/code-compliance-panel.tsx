"use client"

import { useState, useMemo, useCallback } from "react"
import {
  Check,
  X,
  AlertTriangle,
  FileText,
  ChevronDown,
  Download,
  ClipboardCopy,
  Info,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from "lucide-react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  type CodeStandard,
  CODE_STANDARDS,
  // AWS D1.1
  type AWSD11Config,
  type AWSD11Result,
  type AWSD11JointType,
  type AWSD11ScanSurface,
  DEFAULT_AWSD11,
  calculateAWSIndication,
  generateAWSReport,
  // ASME V Art 4
  type ASMEVConfig,
  type ASMEVResult,
  type ASMEVReferenceReflector,
  DEFAULT_ASMEV,
  evaluateASMEV,
  generateASMEVReport,
  // ASME V Art 5
  type ASMEVArt5Config,
  type ASMEVArt5Result,
  DEFAULT_ASMEV_ART5,
  evaluateASMEVArt5,
  generateASMEVArt5Report,
  // EN 1712
  type EN1712Config,
  type EN1712Result,
  type EN1712AcceptanceLevel,
  type EN1712TechniqueClass,
  DEFAULT_EN1712,
  evaluateEN1712,
  generateEN1712Report,
  // API 5UE
  type API5UEConfig,
  type API5UEResult,
  DEFAULT_API5UE,
  evaluateAPI5UE,
  generateAPI5UEReport,
  // API 570
  type API570Config,
  type API570Result,
  DEFAULT_API570,
  evaluateAPI570,
  generateAPI570Report,
} from "@/lib/ut-codes"

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CodeCompliancePanelProps {
  /** Current gate amplitude in % FSH */
  gateAmplitudePercent?: number
  /** Current gate amplitude in dB (relative to full screen) */
  gateAmplitudeDb?: number
  /** Sound path to gate peak in mm */
  soundPathMm?: number
  /** Current measured thickness from gate in mm */
  measuredThickness?: number
  /** Backwall amplitude as % of reference */
  backwallAmplitudePercent?: number
  /** Current gain setting in dB */
  currentGain?: number
  /** Reference gain in dB */
  referenceGain?: number
  /** Units in use */
  units?: "mm" | "in"
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CodeCompliancePanel({
  gateAmplitudePercent = 0,
  gateAmplitudeDb,
  soundPathMm = 0,
  measuredThickness = 0,
  backwallAmplitudePercent = 100,
  currentGain = 0,
  referenceGain = 0,
  units = "mm",
}: CodeCompliancePanelProps) {
  // Selected standard
  const [selectedStandard, setSelectedStandard] = useState<CodeStandard>("AWS-D1.1")

  // Standard-specific configurations (state per standard)
  const [awsConfig, setAWSConfig] = useState<AWSD11Config>({ ...DEFAULT_AWSD11, units })
  const [asmeVConfig, setASMEVConfig] = useState<ASMEVConfig>({ ...DEFAULT_ASMEV })
  const [asmeVArt5Config, setASMEVArt5Config] = useState<ASMEVArt5Config>({ ...DEFAULT_ASMEV_ART5 })
  const [en1712Config, setEN1712Config] = useState<EN1712Config>({ ...DEFAULT_EN1712 })
  const [api5ueConfig, setAPI5UEConfig] = useState<API5UEConfig>({ ...DEFAULT_API5UE })
  const [api570Config, setAPI570Config] = useState<API570Config>({ ...DEFAULT_API570 })

  // AWS D1.1 extra inputs
  const [awsIndicationLength, setAWSIndicationLength] = useState(0)
  // ASME V Art 4 extra inputs
  const [asmeIsLinear, setAsmeIsLinear] = useState(false)
  const [asmeIsCrackLike, setAsmeIsCrackLike] = useState(false)
  const [asmeIndicationLength, setAsmeIndicationLength] = useState(0)
  // EN 1712 extra inputs
  const [enERS, setEnERS] = useState(1.5)
  const [enIndicationLength, setEnIndicationLength] = useState(10)
  // API 5UE extra inputs
  const [apiLaminationArea, setApiLaminationArea] = useState(0)

  // Collapsed sections
  const [showDetails, setShowDetails] = useState(false)
  const [copyFeedback, setCopyFeedback] = useState(false)

  // Derive dB amplitude from percent if not provided
  const effectiveAmplitudeDb = useMemo(() => {
    if (gateAmplitudeDb !== undefined) return gateAmplitudeDb
    if (gateAmplitudePercent <= 0) return -100
    return 20 * Math.log10(gateAmplitudePercent / 100)
  }, [gateAmplitudeDb, gateAmplitudePercent])

  // Compute evaluation result based on selected standard
  const evaluationResult = useMemo(() => {
    const standardInfo = CODE_STANDARDS.find((s) => s.id === selectedStandard)
    if (!standardInfo) return null

    switch (selectedStandard) {
      case "AWS-D1.1": {
        const soundPathIn = units === "mm" ? soundPathMm / 25.4 : soundPathMm
        const lengthIn = units === "mm" ? awsIndicationLength / 25.4 : awsIndicationLength
        const result = calculateAWSIndication(
          awsConfig,
          currentGain + effectiveAmplitudeDb,
          soundPathIn,
          referenceGain,
          lengthIn,
        )
        return {
          standard: selectedStandard,
          standardName: standardInfo.name,
          disposition: result.acceptReject,
          indicationClass: result.indicationClass,
          dValue: result.dValue,
          details: result.details,
          config: awsConfig,
          result,
          report: () => generateAWSReport(awsConfig, result),
        }
      }

      case "ASME-V-Art4": {
        const result = evaluateASMEV(
          asmeVConfig,
          currentGain + effectiveAmplitudeDb,
          referenceGain,
          asmeIndicationLength,
          measuredThickness || asmeVConfig.reflectorSize * 10,
          asmeIsLinear,
          asmeIsCrackLike,
        )
        return {
          standard: selectedStandard,
          standardName: standardInfo.name,
          disposition: result.disposition,
          amplitudeVsRef: result.amplitudeVsRef,
          details: result.details,
          config: asmeVConfig,
          result,
          report: () => generateASMEVReport(asmeVConfig, result),
        }
      }

      case "ASME-V-Art5": {
        const result = evaluateASMEVArt5(asmeVArt5Config, measuredThickness)
        return {
          standard: selectedStandard,
          standardName: standardInfo.name,
          disposition: result.disposition,
          remainingLife: result.remainingLife,
          mawp: result.mawp,
          details: result.details,
          config: asmeVArt5Config,
          result,
          report: () => generateASMEVArt5Report(asmeVArt5Config, result),
        }
      }

      case "EN-1712": {
        const result = evaluateEN1712(en1712Config, enERS, enIndicationLength)
        return {
          standard: selectedStandard,
          standardName: standardInfo.name,
          disposition: result.disposition,
          ersExceeded: result.ersExceeded,
          details: result.details,
          config: en1712Config,
          result,
          report: () => generateEN1712Report(en1712Config, result),
        }
      }

      case "API-5UE": {
        const result = evaluateAPI5UE(
          api5ueConfig,
          measuredThickness || api5ueConfig.nominalWall,
          backwallAmplitudePercent,
          apiLaminationArea,
        )
        return {
          standard: selectedStandard,
          standardName: standardInfo.name,
          disposition: result.disposition === "further-testing" ? "evaluate" : result.disposition,
          laminationDetected: result.laminationDetected,
          details: result.details,
          config: api5ueConfig,
          result,
          report: () => generateAPI5UEReport(api5ueConfig, result),
        }
      }

      case "API-570": {
        const result = evaluateAPI570(api570Config, measuredThickness || api570Config.nominalThickness)
        return {
          standard: selectedStandard,
          standardName: standardInfo.name,
          disposition: result.disposition === "continue-service" ? "accept"
            : result.disposition === "retire" ? "reject"
              : "evaluate",
          remainingLife: result.remainingLife,
          mawp: result.mawp,
          inspectionInterval: result.inspectionInterval,
          details: result.details,
          config: api570Config,
          result,
          report: () => generateAPI570Report(api570Config, result),
        }
      }

      default:
        return null
    }
  }, [
    selectedStandard, awsConfig, asmeVConfig, asmeVArt5Config, en1712Config,
    api5ueConfig, api570Config, effectiveAmplitudeDb, soundPathMm,
    measuredThickness, backwallAmplitudePercent, currentGain, referenceGain,
    units, awsIndicationLength, asmeIsLinear, asmeIsCrackLike,
    asmeIndicationLength, enERS, enIndicationLength, apiLaminationArea,
  ])

  // Export report
  const handleExportReport = useCallback(() => {
    if (!evaluationResult?.report) return
    const reportText = evaluationResult.report()
    const blob = new Blob([reportText], { type: "text/plain" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${selectedStandard}-evaluation-${new Date().toISOString().slice(0, 10)}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }, [evaluationResult, selectedStandard])

  // Copy report to clipboard
  const handleCopyReport = useCallback(() => {
    if (!evaluationResult?.report) return
    const reportText = evaluationResult.report()
    navigator.clipboard.writeText(reportText).then(() => {
      setCopyFeedback(true)
      setTimeout(() => setCopyFeedback(false), 2000)
    })
  }, [evaluationResult])

  // Get disposition display
  const dispositionDisplay = useMemo(() => {
    if (!evaluationResult) return null

    const d = evaluationResult.disposition
    switch (d) {
      case "accept":
      case "acceptable":
      case "continue-service":
        return {
          icon: ShieldCheck,
          label: "ACCEPT",
          color: "text-chart-3 bg-chart-3/15 border-chart-3/30",
          badgeVariant: "default" as const,
          bgClass: "bg-chart-3",
        }
      case "reject":
      case "replace":
      case "retire":
        return {
          icon: ShieldX,
          label: "REJECT",
          color: "text-destructive bg-destructive/15 border-destructive/30",
          badgeVariant: "destructive" as const,
          bgClass: "bg-destructive",
        }
      case "evaluate":
      case "monitor":
      case "reduced-interval":
      case "repair":
      case "further-testing":
        return {
          icon: ShieldAlert,
          label: "EVALUATE",
          color: "text-amber-500 bg-amber-500/15 border-amber-500/30",
          badgeVariant: "secondary" as const,
          bgClass: "bg-amber-500",
        }
      default:
        return {
          icon: Shield,
          label: d.toUpperCase(),
          color: "text-muted-foreground bg-secondary/50 border-border",
          badgeVariant: "outline" as const,
          bgClass: "bg-muted",
        }
    }
  }, [evaluationResult])

  return (
    <div className="bg-card rounded-lg border border-border p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
          Code Compliance
        </h3>
        <div className="flex items-center gap-1">
          {evaluationResult && (
            <>
              <button
                onClick={handleCopyReport}
                className="p-1.5 rounded hover:bg-secondary transition-colors"
                title="Copy report to clipboard"
              >
                {copyFeedback ? (
                  <Check className="h-3.5 w-3.5 text-chart-3" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5 text-muted-foreground" />
                )}
              </button>
              <button
                onClick={handleExportReport}
                className="p-1.5 rounded hover:bg-secondary transition-colors"
                title="Download evaluation report"
              >
                <Download className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Standard Selector */}
      <div className="space-y-1.5">
        <Label className="text-xs font-mono text-muted-foreground">Standard</Label>
        <Select
          value={selectedStandard}
          onValueChange={(v) => setSelectedStandard(v as CodeStandard)}
        >
          <SelectTrigger className="h-8 text-xs font-mono w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CODE_STANDARDS.map((std) => (
              <SelectItem key={std.id} value={std.id} className="text-xs font-mono">
                <div className="flex flex-col">
                  <span>{std.name}</span>
                  <span className="text-[10px] text-muted-foreground">{std.applicableTo}</span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Standard Description */}
      <div className="rounded-md bg-secondary/30 border border-border/50 p-2.5">
        <div className="flex items-start gap-2">
          <Info className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
          <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
            {CODE_STANDARDS.find((s) => s.id === selectedStandard)?.description}
          </p>
        </div>
      </div>

      {/* Configuration Form (per standard) */}
      <div className="space-y-3">
        {selectedStandard === "AWS-D1.1" && (
          <AWSConfigForm
            config={awsConfig}
            onChange={setAWSConfig}
            indicationLength={awsIndicationLength}
            onIndicationLengthChange={setAWSIndicationLength}
          />
        )}

        {selectedStandard === "ASME-V-Art4" && (
          <ASMEVConfigForm
            config={asmeVConfig}
            onChange={setASMEVConfig}
            indicationLength={asmeIndicationLength}
            onIndicationLengthChange={setAsmeIndicationLength}
            isLinear={asmeIsLinear}
            onIsLinearChange={setAsmeIsLinear}
            isCrackLike={asmeIsCrackLike}
            onIsCrackLikeChange={setAsmeIsCrackLike}
          />
        )}

        {selectedStandard === "ASME-V-Art5" && (
          <ASMEVArt5ConfigForm
            config={asmeVArt5Config}
            onChange={setASMEVArt5Config}
          />
        )}

        {selectedStandard === "EN-1712" && (
          <EN1712ConfigForm
            config={en1712Config}
            onChange={setEN1712Config}
            ersSize={enERS}
            onERSSizeChange={setEnERS}
            indicationLength={enIndicationLength}
            onIndicationLengthChange={setEnIndicationLength}
          />
        )}

        {selectedStandard === "API-5UE" && (
          <API5UEConfigForm
            config={api5ueConfig}
            onChange={setAPI5UEConfig}
            laminationArea={apiLaminationArea}
            onLaminationAreaChange={setApiLaminationArea}
          />
        )}

        {selectedStandard === "API-570" && (
          <API570ConfigForm
            config={api570Config}
            onChange={setAPI570Config}
          />
        )}
      </div>

      {/* Live Measurement Input */}
      <div className="rounded-lg border border-border bg-secondary/20 p-3">
        <span className="text-[10px] font-mono font-medium text-muted-foreground uppercase tracking-wider">
          Live Measurement
        </span>
        <div className="grid grid-cols-2 gap-2 mt-2 text-xs font-mono">
          <div>
            <span className="text-muted-foreground">Gate Amp:</span>
            <span className="ml-1 text-foreground font-medium">
              {gateAmplitudePercent.toFixed(1)}% ({effectiveAmplitudeDb.toFixed(1)} dB)
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Sound Path:</span>
            <span className="ml-1 text-foreground font-medium">
              {soundPathMm.toFixed(1)} mm
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Thickness:</span>
            <span className="ml-1 text-foreground font-medium">
              {measuredThickness.toFixed(2)} mm
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Gain:</span>
            <span className="ml-1 text-foreground font-medium">
              {currentGain.toFixed(1)} dB
            </span>
          </div>
        </div>
      </div>

      {/* Accept / Reject Indicator */}
      {dispositionDisplay && (
        <div
          className={`rounded-lg border p-4 flex items-center justify-center gap-3 transition-all ${dispositionDisplay.color}`}
        >
          <dispositionDisplay.icon className="h-7 w-7" />
          <span className="text-lg font-mono font-bold uppercase tracking-widest">
            {dispositionDisplay.label}
          </span>
        </div>
      )}

      {/* Key Results Summary */}
      {evaluationResult && (
        <div className="rounded-lg border border-border bg-secondary/20 p-3 space-y-2">
          <span className="text-[10px] font-mono font-medium text-muted-foreground uppercase tracking-wider">
            Key Results
          </span>

          {selectedStandard === "AWS-D1.1" && evaluationResult.result && (
            <AWSResultSummary result={evaluationResult.result as AWSD11Result} />
          )}

          {selectedStandard === "ASME-V-Art4" && evaluationResult.result && (
            <ASMEVResultSummary result={evaluationResult.result as ASMEVResult} />
          )}

          {selectedStandard === "ASME-V-Art5" && evaluationResult.result && (
            <ASMEVArt5ResultSummary result={evaluationResult.result as ASMEVArt5Result} />
          )}

          {selectedStandard === "EN-1712" && evaluationResult.result && (
            <EN1712ResultSummary result={evaluationResult.result as EN1712Result} />
          )}

          {selectedStandard === "API-5UE" && evaluationResult.result && (
            <API5UEResultSummary result={evaluationResult.result as API5UEResult} />
          )}

          {selectedStandard === "API-570" && evaluationResult.result && (
            <API570ResultSummary result={evaluationResult.result as API570Result} />
          )}
        </div>
      )}

      {/* Detailed Breakdown (Collapsible) */}
      {evaluationResult && (
        <div className="rounded-lg border border-border bg-secondary/20 overflow-hidden">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-mono font-medium text-foreground hover:bg-secondary/40 transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-muted-foreground" />
              Calculation Details
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${showDetails ? "rotate-180" : ""}`}
            />
          </button>
          <div
            className={`overflow-hidden transition-all duration-200 ${
              showDetails ? "max-h-[600px] opacity-100" : "max-h-0 opacity-0"
            }`}
          >
            <div className="px-3 pb-3 pt-1">
              <pre className="text-[10px] font-mono text-muted-foreground whitespace-pre-wrap leading-relaxed overflow-auto max-h-[500px]">
                {evaluationResult.details}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Configuration Forms (per standard)
// ---------------------------------------------------------------------------

function AWSConfigForm({
  config,
  onChange,
  indicationLength,
  onIndicationLengthChange,
}: {
  config: AWSD11Config
  onChange: (c: AWSD11Config) => void
  indicationLength: number
  onIndicationLengthChange: (v: number) => void
}) {
  const update = (updates: Partial<AWSD11Config>) => onChange({ ...config, ...updates })

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Joint Type</Label>
          <Select
            value={config.jointType}
            onValueChange={(v) => update({ jointType: v as AWSD11JointType })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="butt-tension" className="text-[10px] font-mono">Butt (Tension)</SelectItem>
              <SelectItem value="butt-compression" className="text-[10px] font-mono">Butt (Compression)</SelectItem>
              <SelectItem value="t-tension" className="text-[10px] font-mono">T-Joint (Tension)</SelectItem>
              <SelectItem value="t-compression" className="text-[10px] font-mono">T-Joint (Compression)</SelectItem>
              <SelectItem value="corner" className="text-[10px] font-mono">Corner</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Scan Surface</Label>
          <Select
            value={config.scanSurface}
            onValueChange={(v) => update({ scanSurface: v as AWSD11ScanSurface })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="A" className="text-[10px] font-mono">Surface A</SelectItem>
              <SelectItem value="B" className="text-[10px] font-mono">Surface B</SelectItem>
              <SelectItem value="C" className="text-[10px] font-mono">Surface C</SelectItem>
              <SelectItem value="D" className="text-[10px] font-mono">Surface D</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">
            Weld Thickness ({config.units})
          </Label>
          <Input
            type="number"
            value={config.weldThickness}
            onChange={(e) => update({ weldThickness: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.5}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Indication Length ({config.units})</Label>
          <Input
            type="number"
            value={indicationLength}
            onChange={(e) => onIndicationLengthChange(Number.parseFloat(e.target.value) || 0)}
            className="h-7 text-[10px] font-mono"
            step={0.5}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Atten. Factor (dB/in)</Label>
          <Input
            type="number"
            value={config.attenuationFactor}
            onChange={(e) => update({ attenuationFactor: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.5}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Ref. Distance (in)</Label>
          <Input
            type="number"
            value={config.referenceDistance}
            onChange={(e) => update({ referenceDistance: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.25}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-[10px] font-mono text-muted-foreground">Transfer Correction (dB)</Label>
        <Input
          type="number"
          value={config.transferCorrection}
          onChange={(e) => update({ transferCorrection: Number.parseFloat(e.target.value) || 0 })}
          className="h-7 text-[10px] font-mono"
          step={0.5}
        />
      </div>
    </div>
  )
}

function ASMEVConfigForm({
  config,
  onChange,
  indicationLength,
  onIndicationLengthChange,
  isLinear,
  onIsLinearChange,
  isCrackLike,
  onIsCrackLikeChange,
}: {
  config: ASMEVConfig
  onChange: (c: ASMEVConfig) => void
  indicationLength: number
  onIndicationLengthChange: (v: number) => void
  isLinear: boolean
  onIsLinearChange: (v: boolean) => void
  isCrackLike: boolean
  onIsCrackLikeChange: (v: boolean) => void
}) {
  const update = (updates: Partial<ASMEVConfig>) => onChange({ ...config, ...updates })

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Ref. Reflector</Label>
          <Select
            value={config.referenceReflector}
            onValueChange={(v) => update({ referenceReflector: v as ASMEVReferenceReflector })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SDH" className="text-[10px] font-mono">Side-Drilled Hole</SelectItem>
              <SelectItem value="notch" className="text-[10px] font-mono">Notch</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Reflector Size (mm)</Label>
          <Input
            type="number"
            value={config.reflectorSize}
            onChange={(e) => update({ reflectorSize: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.5}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Scan Type</Label>
          <Select
            value={config.scanType}
            onValueChange={(v) => update({ scanType: v as "straight" | "angle" })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="angle" className="text-[10px] font-mono">Angle Beam</SelectItem>
              <SelectItem value="straight" className="text-[10px] font-mono">Straight Beam</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Indication Length (mm)</Label>
          <Input
            type="number"
            value={indicationLength}
            onChange={(e) => onIndicationLengthChange(Number.parseFloat(e.target.value) || 0)}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Eval. Level (dB DAC)</Label>
          <Input
            type="number"
            value={config.evaluationLevel}
            onChange={(e) => update({ evaluationLevel: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Rec. Level (dB DAC)</Label>
          <Input
            type="number"
            value={config.recordingLevel}
            onChange={(e) => update({ recordingLevel: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={isLinear}
            onChange={(e) => onIsLinearChange(e.target.checked)}
            className="rounded border-border"
          />
          <span className="text-[10px] font-mono text-muted-foreground">Linear</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={isCrackLike}
            onChange={(e) => onIsCrackLikeChange(e.target.checked)}
            className="rounded border-border"
          />
          <span className="text-[10px] font-mono text-muted-foreground">Crack-like</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={config.sectionVIIIAcceptance}
            onChange={(e) => update({ sectionVIIIAcceptance: e.target.checked })}
            className="rounded border-border"
          />
          <span className="text-[10px] font-mono text-muted-foreground">Sec. VIII</span>
        </label>
      </div>
    </div>
  )
}

function ASMEVArt5ConfigForm({
  config,
  onChange,
}: {
  config: ASMEVArt5Config
  onChange: (c: ASMEVArt5Config) => void
}) {
  const update = (updates: Partial<ASMEVArt5Config>) => onChange({ ...config, ...updates })

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Nominal Thick. (mm)</Label>
          <Input
            type="number"
            value={config.nominalThickness}
            onChange={(e) => update({ nominalThickness: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.5}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Retirement (mm)</Label>
          <Input
            type="number"
            value={config.retirementThickness}
            onChange={(e) => update({ retirementThickness: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Design Pressure (MPa)</Label>
          <Input
            type="number"
            value={config.designPressure}
            onChange={(e) => update({ designPressure: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Outer Dia. (mm)</Label>
          <Input
            type="number"
            value={config.outerDiameter}
            onChange={(e) => update({ outerDiameter: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Allowable Stress (MPa)</Label>
          <Input
            type="number"
            value={config.allowableStress}
            onChange={(e) => update({ allowableStress: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Joint Eff. (E)</Label>
          <Input
            type="number"
            value={config.jointEfficiency}
            onChange={(e) => update({ jointEfficiency: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.05}
            min={0}
            max={1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Corrosion Allow. (mm)</Label>
          <Input
            type="number"
            value={config.corrosionAllowance}
            onChange={(e) => update({ corrosionAllowance: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Prev. Thick. (mm)</Label>
          <Input
            type="number"
            value={config.previousThickness ?? ""}
            onChange={(e) => {
              const val = e.target.value
              update({ previousThickness: val ? Number.parseFloat(val) : null })
            }}
            className="h-7 text-[10px] font-mono"
            step={0.1}
            placeholder="N/A"
          />
        </div>
      </div>

      {config.previousThickness !== null && (
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Time Since Previous (years)</Label>
          <Input
            type="number"
            value={config.timeSincePrevious ?? ""}
            onChange={(e) => {
              const val = e.target.value
              update({ timeSincePrevious: val ? Number.parseFloat(val) : null })
            }}
            className="h-7 text-[10px] font-mono"
            step={0.5}
            placeholder="years"
          />
        </div>
      )}
    </div>
  )
}

function EN1712ConfigForm({
  config,
  onChange,
  ersSize,
  onERSSizeChange,
  indicationLength,
  onIndicationLengthChange,
}: {
  config: EN1712Config
  onChange: (c: EN1712Config) => void
  ersSize: number
  onERSSizeChange: (v: number) => void
  indicationLength: number
  onIndicationLengthChange: (v: number) => void
}) {
  const update = (updates: Partial<EN1712Config>) => onChange({ ...config, ...updates })

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Acceptance Level</Label>
          <Select
            value={String(config.acceptanceLevel)}
            onValueChange={(v) => update({ acceptanceLevel: Number(v) as EN1712AcceptanceLevel })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1" className="text-[10px] font-mono">Level 1 (Stringent)</SelectItem>
              <SelectItem value="2" className="text-[10px] font-mono">Level 2 (Standard)</SelectItem>
              <SelectItem value="3" className="text-[10px] font-mono">Level 3 (Moderate)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Technique Class</Label>
          <Select
            value={config.techniqueClass}
            onValueChange={(v) => update({ techniqueClass: v as EN1712TechniqueClass })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="A" className="text-[10px] font-mono">Class A</SelectItem>
              <SelectItem value="B" className="text-[10px] font-mono">Class B</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Weld Thickness (mm)</Label>
          <Input
            type="number"
            value={config.weldThickness}
            onChange={(e) => update({ weldThickness: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">ERS (mm)</Label>
          <Input
            type="number"
            value={ersSize}
            onChange={(e) => onERSSizeChange(Number.parseFloat(e.target.value) || 0)}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-[10px] font-mono text-muted-foreground">Indication Length (mm)</Label>
        <Input
          type="number"
          value={indicationLength}
          onChange={(e) => onIndicationLengthChange(Number.parseFloat(e.target.value) || 0)}
          className="h-7 text-[10px] font-mono"
          step={1}
        />
      </div>

      <label className="flex items-center gap-1.5 cursor-pointer">
        <input
          type="checkbox"
          checked={config.extendedTesting}
          onChange={(e) => update({ extendedTesting: e.target.checked })}
          className="rounded border-border"
        />
        <span className="text-[10px] font-mono text-muted-foreground">Extended Testing</span>
      </label>
    </div>
  )
}

function API5UEConfigForm({
  config,
  onChange,
  laminationArea,
  onLaminationAreaChange,
}: {
  config: API5UEConfig
  onChange: (c: API5UEConfig) => void
  laminationArea: number
  onLaminationAreaChange: (v: number) => void
}) {
  const update = (updates: Partial<API5UEConfig>) => onChange({ ...config, ...updates })

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label className="text-[10px] font-mono text-muted-foreground">Pipe Specification</Label>
        <Input
          type="text"
          value={config.pipeSpecification}
          onChange={(e) => update({ pipeSpecification: e.target.value })}
          className="h-7 text-[10px] font-mono"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Nominal Wall (mm)</Label>
          <Input
            type="number"
            value={config.nominalWall}
            onChange={(e) => update({ nominalWall: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Min Wall (mm)</Label>
          <Input
            type="number"
            value={config.minimumWall}
            onChange={(e) => update({ minimumWall: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Outer Dia. (mm)</Label>
          <Input
            type="number"
            value={config.outerDiameter}
            onChange={(e) => update({ outerDiameter: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Insp. Level</Label>
          <Select
            value={config.inspectionLevel}
            onValueChange={(v) => update({ inspectionLevel: v as "L1" | "L2" | "L3" | "L4" })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="L1" className="text-[10px] font-mono">L1</SelectItem>
              <SelectItem value="L2" className="text-[10px] font-mono">L2</SelectItem>
              <SelectItem value="L3" className="text-[10px] font-mono">L3</SelectItem>
              <SelectItem value="L4" className="text-[10px] font-mono">L4</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Max Lam. Area (mm2)</Label>
          <Input
            type="number"
            value={config.maxLaminationArea}
            onChange={(e) => update({ maxLaminationArea: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={100}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Lam. Area Meas. (mm2)</Label>
          <Input
            type="number"
            value={laminationArea}
            onChange={(e) => onLaminationAreaChange(Number.parseFloat(e.target.value) || 0)}
            className="h-7 text-[10px] font-mono"
            step={100}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-[10px] font-mono text-muted-foreground">Lam. Detect Threshold (%)</Label>
        <Input
          type="number"
          value={config.laminationThreshold}
          onChange={(e) => update({ laminationThreshold: Number.parseFloat(e.target.value) || 0 })}
          className="h-7 text-[10px] font-mono"
          step={5}
          min={0}
          max={100}
        />
      </div>
    </div>
  )
}

function API570ConfigForm({
  config,
  onChange,
}: {
  config: API570Config
  onChange: (c: API570Config) => void
}) {
  const update = (updates: Partial<API570Config>) => onChange({ ...config, ...updates })

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Component</Label>
          <Select
            value={config.componentType}
            onValueChange={(v) => update({ componentType: v as "piping" | "pressure-vessel" })}
          >
            <SelectTrigger className="h-7 text-[10px] font-mono">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="piping" className="text-[10px] font-mono">Piping (API 570)</SelectItem>
              <SelectItem value="pressure-vessel" className="text-[10px] font-mono">Vessel (API 510)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Max Interval (yr)</Label>
          <Input
            type="number"
            value={config.maxInspectionInterval}
            onChange={(e) => update({ maxInspectionInterval: Number.parseFloat(e.target.value) || 5 })}
            className="h-7 text-[10px] font-mono"
            step={1}
            min={1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Nominal Thick. (mm)</Label>
          <Input
            type="number"
            value={config.nominalThickness}
            onChange={(e) => update({ nominalThickness: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.5}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">t_min (mm)</Label>
          <Input
            type="number"
            value={config.tMin}
            onChange={(e) => update({ tMin: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Design Pressure (MPa)</Label>
          <Input
            type="number"
            value={config.designPressure}
            onChange={(e) => update({ designPressure: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Design Temp (degC)</Label>
          <Input
            type="number"
            value={config.designTemperature}
            onChange={(e) => update({ designTemperature: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={10}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Outer Dia. (mm)</Label>
          <Input
            type="number"
            value={config.outerDiameter}
            onChange={(e) => update({ outerDiameter: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Allow. Stress (MPa)</Label>
          <Input
            type="number"
            value={config.allowableStress}
            onChange={(e) => update({ allowableStress: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={1}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Joint Eff. (E)</Label>
          <Input
            type="number"
            value={config.jointEfficiency}
            onChange={(e) => update({ jointEfficiency: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.05}
            min={0}
            max={1}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono text-muted-foreground">Corrosion Allow. (mm)</Label>
          <Input
            type="number"
            value={config.corrosionAllowance}
            onChange={(e) => update({ corrosionAllowance: Number.parseFloat(e.target.value) || 0 })}
            className="h-7 text-[10px] font-mono"
            step={0.1}
          />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Result Summary components (per standard)
// ---------------------------------------------------------------------------

function AWSResultSummary({ result }: { result: AWSD11Result }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono mt-1.5">
      <div className="flex justify-between">
        <span className="text-muted-foreground">a (Indication):</span>
        <span className="text-foreground font-medium">{result.indicationLevel.toFixed(1)} dB</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">b (Reference):</span>
        <span className="text-foreground font-medium">{result.referenceLevel.toFixed(1)} dB</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">c (Atten.):</span>
        <span className="text-foreground font-medium">{result.attenuationCorrection.toFixed(1)} dB</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">d (Rating):</span>
        <span className={`font-bold ${result.dValue >= 0 ? "text-destructive" : "text-chart-3"}`}>
          {result.dValue >= 0 ? "+" : ""}{result.dValue.toFixed(1)} dB
        </span>
      </div>
      <div className="col-span-2 flex justify-between pt-1 border-t border-border/50">
        <span className="text-muted-foreground">Indication Class:</span>
        <Badge
          variant={
            result.indicationClass === "A" ? "destructive"
              : result.indicationClass === "D" ? "default"
                : "secondary"
          }
          className="text-[10px] px-1.5 py-0"
        >
          Class {result.indicationClass}
        </Badge>
      </div>
    </div>
  )
}

function ASMEVResultSummary({ result }: { result: ASMEVResult }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono mt-1.5">
      <div className="flex justify-between">
        <span className="text-muted-foreground">vs. DAC:</span>
        <span className={`font-bold ${result.amplitudeVsRef >= 0 ? "text-destructive" : "text-chart-3"}`}>
          {result.amplitudeVsRef >= 0 ? "+" : ""}{result.amplitudeVsRef.toFixed(1)} dB
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Type:</span>
        <span className="text-foreground font-medium">{result.indicationType}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Above Eval:</span>
        <span className={result.aboveEvaluation ? "text-destructive" : "text-chart-3"}>
          {result.aboveEvaluation ? "YES" : "NO"}
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Length OK:</span>
        <span className={result.lengthExceeded ? "text-destructive" : "text-chart-3"}>
          {result.lengthExceeded ? "EXCEEDED" : "OK"}
        </span>
      </div>
    </div>
  )
}

function ASMEVArt5ResultSummary({ result }: { result: ASMEVArt5Result }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono mt-1.5">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Measured:</span>
        <span className="text-foreground font-medium">{result.measuredThickness.toFixed(2)} mm</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Wall Loss:</span>
        <span className={`font-bold ${result.wallLossPercent > 30 ? "text-destructive" : "text-chart-3"}`}>
          {result.wallLossPercent.toFixed(1)}%
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Corr. Rate:</span>
        <span className="text-foreground font-medium">
          {result.corrosionRate !== null ? `${result.corrosionRate.toFixed(3)} mm/yr` : "N/A"}
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Rem. Life:</span>
        <span className={`font-bold ${
          result.remainingLife !== null && result.remainingLife < 5 ? "text-destructive" : "text-chart-3"
        }`}>
          {result.remainingLife !== null ? `${result.remainingLife.toFixed(1)} yr` : "N/A"}
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">MAWP:</span>
        <span className="text-foreground font-medium">{result.mawp.toFixed(3)} MPa</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Fit for Svc:</span>
        <span className={result.fitForService ? "text-chart-3 font-bold" : "text-destructive font-bold"}>
          {result.fitForService ? "YES" : "NO"}
        </span>
      </div>
    </div>
  )
}

function EN1712ResultSummary({ result }: { result: EN1712Result }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono mt-1.5">
      <div className="flex justify-between">
        <span className="text-muted-foreground">ERS:</span>
        <span className={`font-bold ${result.ersExceeded ? "text-destructive" : "text-chart-3"}`}>
          {result.ersSize.toFixed(1)} mm
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Max ERS:</span>
        <span className="text-foreground font-medium">{result.maxAllowableERS.toFixed(1)} mm</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Length:</span>
        <span className={`font-bold ${result.lengthExceeded ? "text-destructive" : "text-chart-3"}`}>
          {result.indicationLength.toFixed(1)} mm
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Max Length:</span>
        <span className="text-foreground font-medium">{result.maxAllowableLength.toFixed(1)} mm</span>
      </div>
      <div className="col-span-2 flex justify-between pt-1 border-t border-border/50">
        <span className="text-muted-foreground">Level Applied:</span>
        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
          Level {result.levelApplied}
        </Badge>
      </div>
    </div>
  )
}

function API5UEResultSummary({ result }: { result: API5UEResult }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono mt-1.5">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Wall:</span>
        <span className={`font-bold ${result.wallAcceptable ? "text-chart-3" : "text-destructive"}`}>
          {result.measuredThickness.toFixed(2)} mm
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Wall %:</span>
        <span className="text-foreground font-medium">{result.wallPercent.toFixed(1)}%</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">BW Loss:</span>
        <span className="text-foreground font-medium">{result.backwallLossDb.toFixed(1)} dB</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Lamination:</span>
        <span className={result.laminationDetected ? "text-destructive font-bold" : "text-chart-3"}>
          {result.laminationDetected ? "DETECTED" : "NONE"}
        </span>
      </div>
      {result.laminationArea !== null && (
        <div className="col-span-2 flex justify-between pt-1 border-t border-border/50">
          <span className="text-muted-foreground">Lam. Area:</span>
          <span className={result.laminationAcceptable ? "text-chart-3" : "text-destructive"}>
            {result.laminationArea.toFixed(0)} mm2
          </span>
        </div>
      )}
    </div>
  )
}

function API570ResultSummary({ result }: { result: API570Result }) {
  const formatDate = (ts: number) => new Date(ts).toISOString().slice(0, 10)

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono mt-1.5">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Current:</span>
        <span className="text-foreground font-medium">{result.currentThickness.toFixed(2)} mm</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">t_min:</span>
        <span className="text-foreground font-medium">{result.tMin.toFixed(2)} mm</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Corr. Rate:</span>
        <span className="text-foreground font-medium">{result.maxRate.toFixed(3)} mm/yr</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Rem. Life:</span>
        <span className={`font-bold ${result.remainingLife < 5 ? "text-destructive" : "text-chart-3"}`}>
          {result.remainingLife.toFixed(1)} yr
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">MAWP:</span>
        <span className="text-foreground font-medium">{result.mawp.toFixed(3)} MPa</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Fit for Svc:</span>
        <span className={result.fitForService ? "text-chart-3 font-bold" : "text-destructive font-bold"}>
          {result.fitForService ? "YES" : "NO"}
        </span>
      </div>
      <div className="col-span-2 flex justify-between pt-1 border-t border-border/50">
        <span className="text-muted-foreground">Next Inspection:</span>
        <span className="text-foreground font-medium">{formatDate(result.nextInspectionDate)}</span>
      </div>
      <div className="col-span-2 flex justify-between">
        <span className="text-muted-foreground">Interval:</span>
        <span className="text-foreground font-medium">{result.inspectionInterval.toFixed(1)} yr</span>
      </div>
    </div>
  )
}
