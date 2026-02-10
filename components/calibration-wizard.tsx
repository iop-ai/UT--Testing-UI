"use client"

import { useState, useCallback, useMemo, useEffect, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import {
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  SkipForward,
  HelpCircle,
  Clock,
  Save,
  Download,
  Printer,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Crosshair,
  Ruler,
  Volume2,
  Target,
  Settings2,
  ShieldCheck,
  FileText,
  Trash2,
  Plus,
  RotateCcw,
} from "lucide-react"
import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  type WaveformPoint,
  type GateMeasurement,
  generateAScan,
  applyRectification,
  measureGate,
  getEffectiveVelocity,
  calculateTOF,
  calculateThickness,
  dbToLinear,
  linearToDb,
  MATERIAL_DATABASE,
} from "@/lib/ut-signal"
import {
  type CalibrationSetup,
  type CalibrationStep,
  type CalibrationResult,
  type DACSetup,
  type DACPointRecord,
  type TCGPoint,
  type CalibrationEquipment,
  type ZeroOffsetResult,
  type VelocityCalResult,
  type SensitivitySetup,
  createCalibrationSetup,
  createWizardSteps,
  createDACSetup,
  calculateZeroOffsetTwoPoint,
  calculateZeroOffsetSinglePoint,
  calculateVelocitySinglePoint,
  calculateVelocityTwoPoint,
  calculateRangeSetup,
  recordDACPoint,
  removeDACPoint,
  calculateTCGFromDAC,
  setReferenceLevel,
  validateCalibration,
  isCalibrationExpired,
  formatCalibrationTimer,
  calculateTransferCorrection,
  isEchoCaptured,
  suggestGatePosition,
  saveCalibration,
  loadCalibration,
  listSavedCalibrations,
  deleteCalibration,
  exportCalibrationJSON,
  generateCalibrationReport,
} from "@/lib/ut-calibration"

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface CalibrationWizardProps {
  /** Current transducer configuration */
  transducer: TransducerConfig
  onTransducerChange: (t: TransducerConfig) => void
  /** Current material configuration */
  material: MaterialConfig
  onMaterialChange: (m: MaterialConfig) => void
  /** Current signal configuration */
  signal: SignalConfig
  onSignalChange: (s: SignalConfig) => void
  /** Current gate A */
  gateA: GateConfig
  onGateAChange: (g: GateConfig) => void
  /** Current waveform data for live A-scan */
  waveform: WaveformPoint[]
  /** Current gate A measurement */
  gateAMeasurement: GateMeasurement
  /** Effective velocity */
  effectiveVelocity: number
  /** Whether display is frozen */
  frozen: boolean
  /** Close wizard callback */
  onClose: () => void
  /** Callback when calibration is applied */
  onCalibrationApplied?: (cal: CalibrationSetup) => void
}

// ---------------------------------------------------------------------------
// Step icon mapping
// ---------------------------------------------------------------------------

const STEP_ICONS = [
  Settings2,     // Equipment
  CircleDot,     // Zero offset
  Ruler,         // Velocity
  Crosshair,     // Range
  Volume2,       // Sensitivity
  ShieldCheck,   // Verification
  Save,          // Save
]

const STEP_COLORS = [
  "text-blue-400",
  "text-yellow-400",
  "text-green-400",
  "text-cyan-400",
  "text-purple-400",
  "text-orange-400",
  "text-emerald-400",
]

// ---------------------------------------------------------------------------
// Mini A-scan component for embedding in wizard
// ---------------------------------------------------------------------------

function MiniAScan({
  waveform,
  signal,
  gateA,
  dacCurve,
  width = 400,
  height = 180,
}: {
  waveform: WaveformPoint[]
  signal: SignalConfig
  gateA: GateConfig
  dacCurve?: { distance: number; amplitudePercent: number }[]
  width?: number
  height?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    // Background
    ctx.fillStyle = "#060a09"
    ctx.fillRect(0, 0, width, height)

    // Graticule
    ctx.strokeStyle = "rgba(60, 140, 120, 0.2)"
    ctx.lineWidth = 0.5
    for (let i = 1; i < 10; i++) {
      const x = (i / 10) * width
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    for (let i = 1; i < 5; i++) {
      const y = (i / 5) * height
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    // Gate A
    if (gateA.enabled) {
      const maxTime = waveform.length > 0 ? waveform[waveform.length - 1].time : 50
      const gateStartX = (gateA.start / maxTime) * width
      const gateEndX = ((gateA.start + gateA.width) / maxTime) * width
      const gateY = height - (gateA.threshold / 100) * height

      ctx.strokeStyle = "rgba(200, 180, 60, 0.8)"
      ctx.lineWidth = 2
      ctx.setLineDash([4, 2])
      ctx.beginPath()
      ctx.moveTo(gateStartX, gateY)
      ctx.lineTo(gateEndX, gateY)
      ctx.stroke()
      ctx.setLineDash([])

      // Gate vertical markers
      ctx.strokeStyle = "rgba(200, 180, 60, 0.4)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(gateStartX, 0)
      ctx.lineTo(gateStartX, height)
      ctx.moveTo(gateEndX, 0)
      ctx.lineTo(gateEndX, height)
      ctx.stroke()
    }

    // DAC curve overlay
    if (dacCurve && dacCurve.length > 1) {
      const maxTime = waveform.length > 0 ? waveform[waveform.length - 1].time : 50
      ctx.strokeStyle = "rgba(255, 100, 100, 0.7)"
      ctx.lineWidth = 1.5
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      let first = true
      for (const pt of dacCurve) {
        // Convert distance to approximate screen x position
        const timeUs = (pt.distance * 2) / 5.9 // rough approximation
        const x = (timeUs / maxTime) * width
        const y = height - (pt.amplitudePercent / 100) * height
        if (x < 0 || x > width) continue
        if (first) {
          ctx.moveTo(x, y)
          first = false
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Waveform
    if (waveform.length > 0) {
      const maxTime = waveform[waveform.length - 1].time
      ctx.strokeStyle = "rgb(100, 220, 180)"
      ctx.lineWidth = 1.5
      ctx.shadowColor = "rgba(100, 220, 180, 0.4)"
      ctx.shadowBlur = 3
      ctx.beginPath()
      waveform.forEach((p, i) => {
        const x = (p.time / maxTime) * width
        const y = height - Math.max(0, Math.min(1, Math.abs(p.amplitude))) * height
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.stroke()
      ctx.shadowBlur = 0
    }
  }, [waveform, signal, gateA, dacCurve, width, height])

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className="rounded border border-border/50"
    />
  )
}

// ---------------------------------------------------------------------------
// SVG Illustration components for each step
// ---------------------------------------------------------------------------

function EquipmentIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Instrument body */}
      <rect x="10" y="10" width="80" height="60" rx="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="18" y="18" width="50" height="35" rx="2" fill="rgba(100,220,180,0.1)" stroke="rgba(100,220,180,0.4)" strokeWidth="1" />
      {/* Screen waveform */}
      <polyline
        points="22,45 28,45 32,25 36,45 40,30 44,45 50,20 54,45 60,35 64,45"
        fill="none"
        stroke="rgba(100,220,180,0.6)"
        strokeWidth="1"
      />
      {/* Buttons */}
      <circle cx="78" cy="25" r="3" fill="none" stroke="currentColor" strokeWidth="1" />
      <circle cx="78" cy="35" r="3" fill="none" stroke="currentColor" strokeWidth="1" />
      <circle cx="78" cy="45" r="3" fill="none" stroke="currentColor" strokeWidth="1" />
      {/* Cable */}
      <path d="M 90 40 Q 110 40, 110 55 Q 110 70, 120 75" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3,2" />
      {/* Probe */}
      <rect x="115" y="72" width="30" height="15" rx="3" fill="none" stroke="rgba(100,220,180,0.6)" strokeWidth="1.5" />
      <line x1="120" y1="87" x2="140" y2="87" stroke="rgba(200,180,60,0.6)" strokeWidth="2" />
      {/* Calibration block */}
      <rect x="110" y="90" width="80" height="20" rx="2" fill="none" stroke="currentColor" strokeWidth="1" />
      <text x="130" y="104" fontSize="7" fill="currentColor" textAnchor="middle">CAL BLOCK</text>
      {/* Couplant drop */}
      <ellipse cx="130" cy="88" rx="4" ry="2" fill="rgba(100,180,255,0.3)" stroke="rgba(100,180,255,0.5)" strokeWidth="0.5" />
    </svg>
  )
}

function ZeroOffsetIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Calibration block with two steps */}
      <rect x="20" y="60" width="70" height="50" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="90" y="40" width="70" height="70" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {/* Step labels */}
      <text x="55" y="90" fontSize="8" fill="rgba(200,180,60,0.8)" textAnchor="middle">T1</text>
      <text x="125" y="80" fontSize="8" fill="rgba(200,180,60,0.8)" textAnchor="middle">T2</text>
      {/* Dimension arrows */}
      <line x1="15" y1="60" x2="15" y2="110" stroke="rgba(100,220,180,0.5)" strokeWidth="0.8" />
      <line x1="12" y1="60" x2="18" y2="60" stroke="rgba(100,220,180,0.5)" strokeWidth="0.8" />
      <line x1="12" y1="110" x2="18" y2="110" stroke="rgba(100,220,180,0.5)" strokeWidth="0.8" />
      <line x1="165" y1="40" x2="165" y2="110" stroke="rgba(100,220,180,0.5)" strokeWidth="0.8" />
      <line x1="162" y1="40" x2="168" y2="40" stroke="rgba(100,220,180,0.5)" strokeWidth="0.8" />
      <line x1="162" y1="110" x2="168" y2="110" stroke="rgba(100,220,180,0.5)" strokeWidth="0.8" />
      {/* Probe on thin step */}
      <rect x="40" y="50" width="20" height="10" rx="2" fill="rgba(100,220,180,0.15)" stroke="rgba(100,220,180,0.5)" strokeWidth="1" />
      {/* Sound beam indicator */}
      <line x1="50" y1="60" x2="50" y2="110" stroke="rgba(100,220,180,0.3)" strokeWidth="1" strokeDasharray="2,2" />
      <line x1="50" y1="110" x2="50" y2="60" stroke="rgba(200,180,60,0.3)" strokeWidth="1" strokeDasharray="2,2" />
      {/* Arrow showing probe delay */}
      <path d="M 50,45 L 50,60" stroke="rgba(255,100,100,0.6)" strokeWidth="1.5" markerEnd="url(#arrowRed)" />
      <text x="62" y="54" fontSize="6" fill="rgba(255,100,100,0.8)">Probe Delay</text>
      <defs>
        <marker id="arrowRed" markerWidth="6" markerHeight="4" refX="5" refY="2" orient="auto">
          <path d="M0,0 L6,2 L0,4" fill="rgba(255,100,100,0.6)" />
        </marker>
      </defs>
    </svg>
  )
}

function VelocityIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Material block */}
      <rect x="40" y="30" width="120" height="70" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text x="100" y="70" fontSize="8" fill="currentColor" textAnchor="middle">Material</text>
      {/* Probe */}
      <rect x="85" y="18" width="30" height="12" rx="2" fill="rgba(100,220,180,0.15)" stroke="rgba(100,220,180,0.5)" strokeWidth="1" />
      {/* Sound waves */}
      <line x1="100" y1="30" x2="100" y2="100" stroke="rgba(100,220,180,0.4)" strokeWidth="1" strokeDasharray="3,2" />
      {/* Wave crests */}
      <path d="M 88,45 Q 100,40 112,45" fill="none" stroke="rgba(100,220,180,0.3)" strokeWidth="0.8" />
      <path d="M 86,60 Q 100,54 114,60" fill="none" stroke="rgba(100,220,180,0.25)" strokeWidth="0.8" />
      <path d="M 84,75 Q 100,68 116,75" fill="none" stroke="rgba(100,220,180,0.2)" strokeWidth="0.8" />
      {/* V = 2T / TOF */}
      <text x="100" y="115" fontSize="9" fill="rgba(200,180,60,0.8)" textAnchor="middle" fontFamily="monospace">V = 2T / TOF</text>
      {/* Thickness dimension */}
      <line x1="35" y1="30" x2="35" y2="100" stroke="rgba(200,180,60,0.5)" strokeWidth="0.8" />
      <line x1="32" y1="30" x2="38" y2="30" stroke="rgba(200,180,60,0.5)" strokeWidth="0.8" />
      <line x1="32" y1="100" x2="38" y2="100" stroke="rgba(200,180,60,0.5)" strokeWidth="0.8" />
      <text x="30" y="68" fontSize="7" fill="rgba(200,180,60,0.6)" textAnchor="middle" transform="rotate(-90, 30, 68)">T (known)</text>
    </svg>
  )
}

function RangeIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Screen */}
      <rect x="20" y="15" width="160" height="80" rx="3" fill="rgba(6,10,9,0.8)" stroke="currentColor" strokeWidth="1.5" />
      {/* Graticule lines */}
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <line key={i} x1={20 + i * 16} y1="15" x2={20 + i * 16} y2="95" stroke="rgba(60,140,120,0.15)" strokeWidth="0.5" />
      ))}
      {/* Division labels */}
      {[0, 25, 50, 75, 100].map((v, i) => (
        <text key={v} x={20 + i * 40} y="108" fontSize="7" fill="rgba(100,220,180,0.5)" textAnchor="middle">{v}</text>
      ))}
      <text x="100" y="118" fontSize="6" fill="currentColor" textAnchor="middle">Range (mm)</text>
      {/* Echoes at calibration points */}
      <line x1="60" y1="30" x2="60" y2="90" stroke="rgba(100,220,180,0.7)" strokeWidth="2" />
      <line x1="100" y1="45" x2="100" y2="90" stroke="rgba(100,220,180,0.5)" strokeWidth="2" />
      <line x1="140" y1="55" x2="140" y2="90" stroke="rgba(100,220,180,0.35)" strokeWidth="2" />
      {/* Check marks */}
      <text x="60" y="26" fontSize="8" fill="rgba(100,220,100,0.7)" textAnchor="middle">&#x2713;</text>
      <text x="100" y="41" fontSize="8" fill="rgba(100,220,100,0.7)" textAnchor="middle">&#x2713;</text>
      <text x="140" y="51" fontSize="8" fill="rgba(100,220,100,0.7)" textAnchor="middle">&#x2713;</text>
    </svg>
  )
}

function SensitivityIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Screen */}
      <rect x="20" y="10" width="160" height="85" rx="3" fill="rgba(6,10,9,0.8)" stroke="currentColor" strokeWidth="1.5" />
      {/* DAC curve */}
      <path
        d="M 35,25 Q 60,28 80,35 Q 110,47 140,58 Q 160,65 175,72"
        fill="none"
        stroke="rgba(255,100,100,0.7)"
        strokeWidth="1.5"
        strokeDasharray="4,2"
      />
      {/* +6dB curve */}
      <path
        d="M 35,18 Q 60,22 80,28 Q 110,40 140,50 Q 160,57 175,63"
        fill="none"
        stroke="rgba(255,100,100,0.3)"
        strokeWidth="0.8"
        strokeDasharray="2,2"
      />
      {/* -6dB curve */}
      <path
        d="M 35,35 Q 60,40 80,48 Q 110,60 140,70 Q 160,76 175,82"
        fill="none"
        stroke="rgba(255,100,100,0.3)"
        strokeWidth="0.8"
        strokeDasharray="2,2"
      />
      {/* DAC points */}
      <circle cx="50" cy="26" r="3" fill="rgba(200,180,60,0.8)" stroke="rgba(200,180,60,1)" strokeWidth="1" />
      <circle cx="90" cy="38" r="3" fill="rgba(200,180,60,0.8)" stroke="rgba(200,180,60,1)" strokeWidth="1" />
      <circle cx="130" cy="54" r="3" fill="rgba(200,180,60,0.8)" stroke="rgba(200,180,60,1)" strokeWidth="1" />
      {/* Echo peaks at DAC points */}
      <line x1="50" y1="28" x2="50" y2="90" stroke="rgba(100,220,180,0.5)" strokeWidth="1.5" />
      <line x1="90" y1="40" x2="90" y2="90" stroke="rgba(100,220,180,0.4)" strokeWidth="1.5" />
      <line x1="130" y1="56" x2="130" y2="90" stroke="rgba(100,220,180,0.3)" strokeWidth="1.5" />
      {/* Labels */}
      <text x="100" y="108" fontSize="7" fill="rgba(255,100,100,0.6)" textAnchor="middle">DAC Curve</text>
      <text x="30" y="108" fontSize="6" fill="rgba(200,180,60,0.5)">Near</text>
      <text x="168" y="108" fontSize="6" fill="rgba(200,180,60,0.5)">Far</text>
    </svg>
  )
}

function VerificationIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Calibration block */}
      <rect x="30" y="50" width="140" height="40" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text x="100" y="75" fontSize="7" fill="currentColor" textAnchor="middle">Known Thickness</text>
      {/* Probe */}
      <rect x="85" y="38" width="30" height="12" rx="2" fill="rgba(100,220,180,0.15)" stroke="rgba(100,220,180,0.5)" strokeWidth="1" />
      {/* Measurement display */}
      <rect x="60" y="5" width="80" height="25" rx="3" fill="rgba(6,10,9,0.8)" stroke="currentColor" strokeWidth="1" />
      <text x="100" y="22" fontSize="11" fill="rgba(100,220,180,0.9)" textAnchor="middle" fontFamily="monospace">25.02mm</text>
      {/* Connection line */}
      <line x1="100" y1="30" x2="100" y2="38" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2,2" />
      {/* Pass indicator */}
      <circle cx="155" cy="17" r="10" fill="none" stroke="rgba(100,220,100,0.6)" strokeWidth="1.5" />
      <polyline points="149,17 153,21 161,13" fill="none" stroke="rgba(100,220,100,0.8)" strokeWidth="2" />
      {/* Tolerance band */}
      <text x="100" y="105" fontSize="7" fill="rgba(100,220,180,0.5)" textAnchor="middle">Expected: 25.00mm +/- 0.10mm</text>
    </svg>
  )
}

function SaveIllustration() {
  return (
    <svg viewBox="0 0 200 120" className="w-full h-24 text-muted-foreground">
      {/* Document */}
      <rect x="55" y="10" width="90" height="100" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {/* Document lines */}
      <line x1="65" y1="25" x2="135" y2="25" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      <line x1="65" y1="35" x2="135" y2="35" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      <line x1="65" y1="45" x2="120" y2="45" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      <line x1="65" y1="60" x2="135" y2="60" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      <line x1="65" y1="70" x2="130" y2="70" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      <line x1="65" y1="80" x2="125" y2="80" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      {/* Title */}
      <text x="100" y="20" fontSize="7" fill="rgba(100,220,180,0.7)" textAnchor="middle" fontWeight="bold">CALIBRATION RECORD</text>
      {/* Save icon */}
      <rect x="85" y="88" width="30" height="18" rx="2" fill="rgba(100,220,180,0.15)" stroke="rgba(100,220,180,0.5)" strokeWidth="1" />
      <path d="M 95,92 L 95,100 M 105,92 L 105,100 M 92,96 L 100,102 L 108,96" fill="none" stroke="rgba(100,220,180,0.6)" strokeWidth="1" />
      {/* Approved stamp */}
      <circle cx="125" cy="55" r="12" fill="none" stroke="rgba(100,220,100,0.4)" strokeWidth="1.5" transform="rotate(-15, 125, 55)" />
      <text x="125" y="58" fontSize="6" fill="rgba(100,220,100,0.5)" textAnchor="middle" transform="rotate(-15, 125, 55)">VALID</text>
    </svg>
  )
}

const STEP_ILLUSTRATIONS = [
  EquipmentIllustration,
  ZeroOffsetIllustration,
  VelocityIllustration,
  RangeIllustration,
  SensitivityIllustration,
  VerificationIllustration,
  SaveIllustration,
]

// ---------------------------------------------------------------------------
// Main Calibration Wizard Component
// ---------------------------------------------------------------------------

export function CalibrationWizard({
  transducer,
  onTransducerChange,
  material,
  onMaterialChange,
  signal,
  onSignalChange,
  gateA,
  onGateAChange,
  waveform,
  gateAMeasurement,
  effectiveVelocity,
  frozen,
  onClose,
  onCalibrationApplied,
}: CalibrationWizardProps) {
  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------

  const [currentStep, setCurrentStep] = useState(0)
  const [steps, setSteps] = useState<CalibrationStep[]>(createWizardSteps)
  const [calibration, setCalibration] = useState<CalibrationSetup>(() => createCalibrationSetup())
  const [calibrationStartTime] = useState(Date.now())

  // Equipment step state
  const [probeType, setProbeType] = useState<CalibrationEquipment["probeType"]>("straight")
  const [couplant, setCouplant] = useState("glycerin")
  const [cableLength, setCableLength] = useState(1.5)
  const [calBlock, setCalBlock] = useState("IIW V1")

  // Zero offset state
  const [zeroMethod, setZeroMethod] = useState<"single-point" | "two-point">("two-point")
  const [thinThickness, setThinThickness] = useState(10)
  const [thickThickness, setThickThickness] = useState(25)
  const [thinTOF, setThinTOF] = useState<number | null>(null)
  const [thickTOF, setThickTOF] = useState<number | null>(null)
  const [calculatedProbeDelay, setCalculatedProbeDelay] = useState(0)

  // Velocity state
  const [velocityMethod, setVelocityMethod] = useState<"single-point" | "two-point" | "known-material">("known-material")
  const [velocityKnownThickness, setVelocityKnownThickness] = useState(25)
  const [velocityMeasuredTOF, setVelocityMeasuredTOF] = useState<number | null>(null)
  const [calculatedVelocity, setCalculatedVelocity] = useState(material.velocity)

  // Range state
  const [desiredRange, setDesiredRange] = useState(signal.range)

  // Sensitivity / DAC state
  const [sensitivityMode, setSensitivityMode] = useState<"dac" | "tcg" | "reference">("dac")
  const [dacSetup, setDacSetup] = useState<DACSetup>(() => createDACSetup("SDH", 1.5, 80))
  const [tcgPoints, setTcgPoints] = useState<TCGPoint[]>([])
  const [referenceGainValue, setReferenceGainValue] = useState(signal.gain)
  const [transferCorrectionDb, setTransferCorrectionDb] = useState(0)

  // Verification state
  const [verificationThickness, setVerificationThickness] = useState(25)
  const [verificationResult, setVerificationResult] = useState<CalibrationResult | null>(null)

  // Save state
  const [calName, setCalName] = useState("")
  const [operatorName, setOperatorName] = useState("")
  const [standardRef, setStandardRef] = useState("")
  const [calNotes, setCalNotes] = useState("")
  const [savedCalibrations, setSavedCalibrations] = useState<{ id: string; name: string; updatedAt: number }[]>([])

  // Echo capture tracking (for auto-detect)
  const [recentAmplitudes, setRecentAmplitudes] = useState<number[]>([])

  // Timer
  const [timerStr, setTimerStr] = useState("--")

  // -------------------------------------------------------------------------
  // Effects
  // -------------------------------------------------------------------------

  // Track recent gate amplitudes for echo auto-detection
  useEffect(() => {
    if (gateAMeasurement.triggered) {
      setRecentAmplitudes((prev) => [...prev.slice(-20), gateAMeasurement.peakAmplitude])
    }
  }, [gateAMeasurement])

  // Update calibration timer
  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Date.now() - calibrationStartTime
      const mins = Math.floor(elapsed / 60000)
      const secs = Math.floor((elapsed % 60000) / 1000)
      setTimerStr(`${mins}:${secs.toString().padStart(2, "0")}`)
    }, 1000)
    return () => clearInterval(interval)
  }, [calibrationStartTime])

  // Load saved calibrations list
  useEffect(() => {
    setSavedCalibrations(listSavedCalibrations())
  }, [])

  // Smart gate suggestion when entering zero offset step
  useEffect(() => {
    if (currentStep === 1 && !gateA.enabled) {
      const suggested = suggestGatePosition(thinThickness, effectiveVelocity, 0)
      onGateAChange({
        ...gateA,
        enabled: true,
        start: suggested.start,
        width: suggested.width,
        threshold: 20,
        mode: "peak",
      })
    }
  }, [currentStep])

  // -------------------------------------------------------------------------
  // Auto-detect echo capture
  // -------------------------------------------------------------------------

  const echoCaptureStatus = useMemo(() => {
    return isEchoCaptured(recentAmplitudes, 20, 5, 15)
  }, [recentAmplitudes])

  // -------------------------------------------------------------------------
  // Progress calculation
  // -------------------------------------------------------------------------

  const completedSteps = useMemo(() => steps.filter((s) => s.status === "completed").length, [steps])
  const progressPercent = useMemo(() => (completedSteps / steps.length) * 100, [completedSteps, steps.length])

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------

  const canGoBack = currentStep > 0
  const canGoNext = currentStep < steps.length - 1
  const isLastStep = currentStep === steps.length - 1

  const goNext = useCallback(() => {
    if (canGoNext) setCurrentStep((s) => s + 1)
  }, [canGoNext])

  const goBack = useCallback(() => {
    if (canGoBack) setCurrentStep((s) => s - 1)
  }, [canGoBack])

  const skipStep = useCallback(() => {
    setSteps((prev) => prev.map((s, i) =>
      i === currentStep ? { ...s, status: "skipped" as const } : s
    ))
    if (canGoNext) goNext()
  }, [currentStep, canGoNext, goNext])

  const completeCurrentStep = useCallback(() => {
    setSteps((prev) => prev.map((s, i) =>
      i === currentStep
        ? { ...s, status: "completed" as const, validationPassed: true, completedAt: Date.now() }
        : s
    ))
  }, [currentStep])

  // -------------------------------------------------------------------------
  // Step action handlers
  // -------------------------------------------------------------------------

  // Step 1: Equipment - just validate all fields are filled
  const handleEquipmentComplete = useCallback(() => {
    setCalibration((prev) => ({
      ...prev,
      equipment: {
        ...prev.equipment,
        probeType,
        probeFrequency: transducer.frequency,
        probeSize: transducer.elementSize,
        wedgeAngle: probeType === "angle" ? 45 : 0,
        cableLength,
        couplant,
        calibrationBlock: calBlock,
      },
    }))
    completeCurrentStep()
    goNext()
  }, [probeType, transducer, cableLength, couplant, calBlock, completeCurrentStep, goNext])

  // Step 2: Zero offset - capture TOF readings
  const handleCaptureThinStep = useCallback(() => {
    if (gateAMeasurement.triggered) {
      setThinTOF(gateAMeasurement.peakTime)
    }
  }, [gateAMeasurement])

  const handleCaptureThickStep = useCallback(() => {
    if (gateAMeasurement.triggered) {
      setThickTOF(gateAMeasurement.peakTime)
    }
  }, [gateAMeasurement])

  const handleCalculateZeroOffset = useCallback(() => {
    if (zeroMethod === "two-point" && thinTOF !== null && thickTOF !== null) {
      const result = calculateZeroOffsetTwoPoint(thinThickness, thinTOF, thickThickness, thickTOF)
      setCalculatedProbeDelay(result.probeDelay)
      setCalculatedVelocity(result.velocity)

      // Apply to signal
      onSignalChange({ ...signal, delay: result.probeDelay })
      onMaterialChange({ ...material, velocity: result.velocity })

      setCalibration((prev) => ({
        ...prev,
        zeroOffset: {
          method: "two-point",
          probeDelay: result.probeDelay,
          thickness1: thinThickness,
          tof1: thinTOF,
          thickness2: thickThickness,
          tof2: thickTOF,
          calculatedAt: Date.now(),
        },
      }))

      completeCurrentStep()
      goNext()
    } else if (zeroMethod === "single-point" && thinTOF !== null) {
      const result = calculateZeroOffsetSinglePoint(thinThickness, thinTOF, effectiveVelocity)
      setCalculatedProbeDelay(result.probeDelay)

      onSignalChange({ ...signal, delay: result.probeDelay })

      setCalibration((prev) => ({
        ...prev,
        zeroOffset: {
          method: "single-point",
          probeDelay: result.probeDelay,
          knownThickness: thinThickness,
          measuredTOF: thinTOF,
          velocity: effectiveVelocity,
          calculatedAt: Date.now(),
        },
      }))

      completeCurrentStep()
      goNext()
    }
  }, [
    zeroMethod, thinTOF, thickTOF, thinThickness, thickThickness,
    signal, material, effectiveVelocity,
    onSignalChange, onMaterialChange, completeCurrentStep, goNext,
  ])

  // Step 3: Velocity
  const handleVelocityApply = useCallback(() => {
    if (velocityMethod === "known-material") {
      // Just use the current material velocity
      setCalibration((prev) => ({
        ...prev,
        velocity: {
          method: "known-material",
          velocity: material.velocity,
          materialKey: "steel",
          calculatedAt: Date.now(),
        },
      }))
      completeCurrentStep()
      goNext()
    } else if (velocityMethod === "single-point" && velocityMeasuredTOF !== null) {
      const result = calculateVelocitySinglePoint(velocityKnownThickness, velocityMeasuredTOF, calculatedProbeDelay)
      setCalculatedVelocity(result.velocity)
      onMaterialChange({ ...material, velocity: result.velocity })

      setCalibration((prev) => ({
        ...prev,
        velocity: {
          method: "single-point",
          velocity: result.velocity,
          knownThickness: velocityKnownThickness,
          measuredTOF: velocityMeasuredTOF,
          probeDelay: calculatedProbeDelay,
          calculatedAt: Date.now(),
        },
      }))
      completeCurrentStep()
      goNext()
    }
  }, [
    velocityMethod, material, velocityKnownThickness, velocityMeasuredTOF,
    calculatedProbeDelay, onMaterialChange, completeCurrentStep, goNext,
  ])

  const handleCaptureVelocityTOF = useCallback(() => {
    if (gateAMeasurement.triggered) {
      setVelocityMeasuredTOF(gateAMeasurement.peakTime)
    }
  }, [gateAMeasurement])

  // Step 4: Range
  const handleRangeApply = useCallback(() => {
    onSignalChange({ ...signal, range: desiredRange })
    const rangeResult = calculateRangeSetup(desiredRange, calculatedVelocity || effectiveVelocity, calculatedProbeDelay)

    setCalibration((prev) => ({
      ...prev,
      range: rangeResult,
    }))
    completeCurrentStep()
    goNext()
  }, [desiredRange, signal, calculatedVelocity, effectiveVelocity, calculatedProbeDelay, onSignalChange, completeCurrentStep, goNext])

  // Step 5: Sensitivity
  const handleRecordDACPoint = useCallback(() => {
    if (!gateAMeasurement.triggered) return

    const distance = gateAMeasurement.soundPath
    const amplitude = gateAMeasurement.peakAmplitude
    const gain = signal.gain
    const tof = gateAMeasurement.peakTime

    const updated = recordDACPoint(dacSetup, distance, amplitude, gain, tof, tof)
    setDacSetup(updated)
  }, [gateAMeasurement, signal.gain, dacSetup])

  const handleRemoveDACPoint = useCallback((pointId: string) => {
    const updated = removeDACPoint(dacSetup, pointId)
    setDacSetup(updated)
  }, [dacSetup])

  const handleSensitivityComplete = useCallback(() => {
    if (sensitivityMode === "dac") {
      // Convert DAC to TCG if desired
      const tcg = calculateTCGFromDAC(dacSetup, calculatedVelocity || effectiveVelocity, calculatedProbeDelay)
      setTcgPoints(tcg)

      setCalibration((prev) => ({
        ...prev,
        sensitivity: {
          mode: "dac",
          dac: dacSetup,
          tcgPoints: tcg,
          referenceGain: dacSetup.referenceLevel,
          referenceDescription: `${dacSetup.referenceReflector.description} at ${dacSetup.referenceHeight}% FSH`,
          scanningGain: 0,
          calculatedAt: Date.now(),
        },
        transferCorrection: transferCorrectionDb,
      }))
    } else if (sensitivityMode === "reference") {
      setCalibration((prev) => ({
        ...prev,
        sensitivity: {
          mode: "reference",
          dac: null,
          tcgPoints: [],
          referenceGain: referenceGainValue,
          referenceDescription: "Reference reflector at 80% FSH",
          scanningGain: 0,
          calculatedAt: Date.now(),
        },
        transferCorrection: transferCorrectionDb,
      }))
    }

    completeCurrentStep()
    goNext()
  }, [
    sensitivityMode, dacSetup, calculatedVelocity, effectiveVelocity,
    calculatedProbeDelay, transferCorrectionDb, referenceGainValue,
    completeCurrentStep, goNext,
  ])

  // Step 6: Verification
  const handleRunVerification = useCallback(() => {
    const measuredThickness = gateAMeasurement.thickness
    const expected = verificationThickness
    const error = Math.abs(measuredThickness - expected)
    const toleranceMm = 0.1
    const errorPercent = (error / expected) * 100

    const result: CalibrationResult = {
      success: error <= toleranceMm,
      parameter: "thickness-verification",
      measuredValue: measuredThickness,
      expectedValue: expected,
      error,
      errorPercent,
      tolerancePercent: (toleranceMm / expected) * 100,
      withinTolerance: error <= toleranceMm,
      message: error <= toleranceMm
        ? `PASS: ${measuredThickness.toFixed(2)}mm (error: ${error.toFixed(3)}mm)`
        : `FAIL: ${measuredThickness.toFixed(2)}mm (error: ${error.toFixed(3)}mm exceeds ${toleranceMm}mm)`,
      timestamp: Date.now(),
    }

    setVerificationResult(result)

    if (result.success) {
      setCalibration((prev) => ({
        ...prev,
        validation: validateCalibration(prev.validation, "thickness", expected, measuredThickness, "Initial verification"),
      }))
      completeCurrentStep()
    }
  }, [gateAMeasurement, verificationThickness, completeCurrentStep])

  // Step 7: Save
  const handleSaveCalibration = useCallback(() => {
    const finalCal: CalibrationSetup = {
      ...calibration,
      name: calName || "Unnamed Calibration",
      operator: operatorName,
      standard: standardRef,
      notes: calNotes,
      updatedAt: Date.now(),
      expiresAt: Date.now() + 8 * 60 * 60 * 1000,
    }

    saveCalibration(finalCal)
    setSavedCalibrations(listSavedCalibrations())
    setCalibration(finalCal)
    completeCurrentStep()

    if (onCalibrationApplied) {
      onCalibrationApplied(finalCal)
    }
  }, [calibration, calName, operatorName, standardRef, calNotes, completeCurrentStep, onCalibrationApplied])

  const handlePrintReport = useCallback(() => {
    const report = generateCalibrationReport(calibration)
    const blob = new Blob([report], { type: "text/plain" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `calibration-${calibration.id}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }, [calibration])

  const handleExportJSON = useCallback(() => {
    const json = exportCalibrationJSON(calibration)
    const blob = new Blob([json], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `calibration-${calibration.id}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [calibration])

  const handleLoadCalibration = useCallback((id: string) => {
    const loaded = loadCalibration(id)
    if (loaded) {
      setCalibration(loaded)
      setCalName(loaded.name)
      setOperatorName(loaded.operator)
      setStandardRef(loaded.standard)
      setCalNotes(loaded.notes)

      // Apply to instrument
      onSignalChange({ ...signal, delay: loaded.zeroOffset.probeDelay, range: loaded.range.displayRange })
      onMaterialChange({ ...material, velocity: loaded.velocity.velocity })
    }
  }, [signal, material, onSignalChange, onMaterialChange])

  const handleDeleteCalibration = useCallback((id: string) => {
    deleteCalibration(id)
    setSavedCalibrations(listSavedCalibrations())
  }, [])

  // -------------------------------------------------------------------------
  // Render helper: step content
  // -------------------------------------------------------------------------

  const StepIllustration = STEP_ILLUSTRATIONS[currentStep]

  function renderStepContent() {
    switch (currentStep) {
      // === Step 1: Equipment Setup ===
      case 0:
        return (
          <div className="space-y-4">
            <StepIllustration />

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Probe Type</Label>
                <Select value={probeType} onValueChange={(v) => setProbeType(v as CalibrationEquipment["probeType"])}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="straight">Straight Beam</SelectItem>
                    <SelectItem value="angle">Angle Beam</SelectItem>
                    <SelectItem value="dual">Dual Element</SelectItem>
                    <SelectItem value="delay-line">Delay Line</SelectItem>
                    <SelectItem value="immersion">Immersion</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Couplant</Label>
                <Select value={couplant} onValueChange={setCouplant}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="glycerin">Glycerin</SelectItem>
                    <SelectItem value="water">Water</SelectItem>
                    <SelectItem value="gel">Ultrasonic Gel</SelectItem>
                    <SelectItem value="oil">Machine Oil</SelectItem>
                    <SelectItem value="grease">Grease</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Cable Length (m)</Label>
                <Input
                  type="number"
                  value={cableLength}
                  onChange={(e) => setCableLength(parseFloat(e.target.value) || 0)}
                  className="h-8 text-xs"
                  step={0.5}
                  min={0.5}
                  max={10}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Calibration Block</Label>
                <Select value={calBlock} onValueChange={setCalBlock}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="IIW V1">IIW V1 (Type 1)</SelectItem>
                    <SelectItem value="IIW V2">IIW V2 (Type 2)</SelectItem>
                    <SelectItem value="DSC">DSC Block</SelectItem>
                    <SelectItem value="AWS">AWS Resolution Block</SelectItem>
                    <SelectItem value="Step Wedge">Step Wedge</SelectItem>
                    <SelectItem value="Custom">Custom Block</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">Current Probe Settings</span>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Frequency</span>
                  <div className="font-mono text-foreground">{transducer.frequency} MHz</div>
                </div>
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Element</span>
                  <div className="font-mono text-foreground">{transducer.elementSize} mm</div>
                </div>
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Mode</span>
                  <div className="font-mono text-foreground capitalize">{transducer.waveMode}</div>
                </div>
              </div>
            </div>

            <Button className="w-full" onClick={handleEquipmentComplete}>
              <Check className="h-4 w-4 mr-2" />
              Confirm Equipment
            </Button>
          </div>
        )

      // === Step 2: Zero Offset ===
      case 1:
        return (
          <div className="space-y-4">
            <StepIllustration />

            {/* Method selection */}
            <div className="flex gap-2">
              <Button
                variant={zeroMethod === "two-point" ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setZeroMethod("two-point")}
              >
                Two-Point Method
              </Button>
              <Button
                variant={zeroMethod === "single-point" ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setZeroMethod("single-point")}
              >
                Single-Point Method
              </Button>
            </div>

            {/* Live A-scan */}
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Live A-Scan</span>
              <MiniAScan waveform={waveform} signal={signal} gateA={gateA} />
            </div>

            {/* Echo capture indicator */}
            {echoCaptureStatus.captured && (
              <div className={`flex items-center gap-2 text-xs rounded p-2 ${
                echoCaptureStatus.stable
                  ? "bg-green-500/10 text-green-400 border border-green-500/30"
                  : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/30"
              }`}>
                <div className={`w-2 h-2 rounded-full ${echoCaptureStatus.stable ? "bg-green-400" : "bg-yellow-400 animate-pulse"}`} />
                {echoCaptureStatus.stable
                  ? `Echo captured: ${echoCaptureStatus.averageAmplitude.toFixed(1)}% FSH`
                  : "Echo detected - stabilizing..."}
              </div>
            )}

            {/* Thin step */}
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium">
                  {zeroMethod === "two-point" ? "Step 1: Thin Step" : "Known Thickness"}
                </Label>
                {thinTOF !== null && (
                  <Badge variant="outline" className="text-xs bg-green-500/10 text-green-400 border-green-500/30">
                    Captured
                  </Badge>
                )}
              </div>
              <div className="flex gap-2 items-end">
                <div className="flex-1 space-y-1">
                  <span className="text-[10px] text-muted-foreground">Thickness (mm)</span>
                  <Input
                    type="number"
                    value={thinThickness}
                    onChange={(e) => setThinThickness(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs"
                    step={0.1}
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <span className="text-[10px] text-muted-foreground">Measured TOF (us)</span>
                  <Input
                    type="text"
                    value={thinTOF !== null ? thinTOF.toFixed(3) : "--"}
                    readOnly
                    className="h-8 text-xs font-mono bg-secondary/30"
                  />
                </div>
                <Button size="sm" className="h-8 text-xs" onClick={handleCaptureThinStep} disabled={!gateAMeasurement.triggered}>
                  Capture
                </Button>
              </div>
            </div>

            {/* Thick step (two-point only) */}
            {zeroMethod === "two-point" && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium">Step 2: Thick Step</Label>
                  {thickTOF !== null && (
                    <Badge variant="outline" className="text-xs bg-green-500/10 text-green-400 border-green-500/30">
                      Captured
                    </Badge>
                  )}
                </div>
                <div className="flex gap-2 items-end">
                  <div className="flex-1 space-y-1">
                    <span className="text-[10px] text-muted-foreground">Thickness (mm)</span>
                    <Input
                      type="number"
                      value={thickThickness}
                      onChange={(e) => setThickThickness(parseFloat(e.target.value) || 0)}
                      className="h-8 text-xs"
                      step={0.1}
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <span className="text-[10px] text-muted-foreground">Measured TOF (us)</span>
                    <Input
                      type="text"
                      value={thickTOF !== null ? thickTOF.toFixed(3) : "--"}
                      readOnly
                      className="h-8 text-xs font-mono bg-secondary/30"
                    />
                  </div>
                  <Button size="sm" className="h-8 text-xs" onClick={handleCaptureThickStep} disabled={!gateAMeasurement.triggered}>
                    Capture
                  </Button>
                </div>
              </div>
            )}

            {/* Calculate result */}
            {calculatedProbeDelay > 0 && (
              <div className="bg-primary/10 border border-primary/30 rounded-lg p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Probe Delay:</span>
                  <span className="font-mono text-primary">{calculatedProbeDelay.toFixed(3)} us</span>
                </div>
                {zeroMethod === "two-point" && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Calculated Velocity:</span>
                    <span className="font-mono text-primary">{calculatedVelocity.toFixed(0)} m/s</span>
                  </div>
                )}
              </div>
            )}

            <Button
              className="w-full"
              onClick={handleCalculateZeroOffset}
              disabled={
                zeroMethod === "two-point"
                  ? thinTOF === null || thickTOF === null
                  : thinTOF === null
              }
            >
              <Check className="h-4 w-4 mr-2" />
              Calculate &amp; Apply Zero Offset
            </Button>
          </div>
        )

      // === Step 3: Velocity ===
      case 2:
        return (
          <div className="space-y-4">
            <StepIllustration />

            {/* Method tabs */}
            <Tabs value={velocityMethod} onValueChange={(v) => setVelocityMethod(v as typeof velocityMethod)}>
              <TabsList className="grid grid-cols-3 h-8">
                <TabsTrigger value="known-material" className="text-xs">From Material</TabsTrigger>
                <TabsTrigger value="single-point" className="text-xs">Measured</TabsTrigger>
                <TabsTrigger value="two-point" className="text-xs">Two-Point</TabsTrigger>
              </TabsList>

              <TabsContent value="known-material" className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Material</Label>
                  <Select
                    value={Object.entries(MATERIAL_DATABASE).find(([, m]) => m.longitudinalVelocity === material.velocity)?.[0] ?? "steel"}
                    onValueChange={(key) => {
                      const mat = MATERIAL_DATABASE[key]
                      if (mat) {
                        const v = transducer.waveMode === "shear" ? mat.shearVelocity : mat.longitudinalVelocity
                        onMaterialChange({ ...material, velocity: v })
                        setCalculatedVelocity(v)
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(MATERIAL_DATABASE).map(([key, mat]) => (
                        <SelectItem key={key} value={key} className="text-xs">
                          {mat.name} ({transducer.waveMode === "shear" ? mat.shearVelocity : mat.longitudinalVelocity} m/s)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="bg-secondary/30 rounded-lg p-3">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Current Velocity:</span>
                    <span className="font-mono text-foreground">{material.velocity} m/s</span>
                  </div>
                  <div className="flex justify-between text-xs mt-1">
                    <span className="text-muted-foreground">Wave Mode:</span>
                    <span className="font-mono text-foreground capitalize">{transducer.waveMode}</span>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="single-point" className="mt-3 space-y-3">
                <div className="space-y-1">
                  <span className="text-xs text-muted-foreground">Live A-Scan</span>
                  <MiniAScan waveform={waveform} signal={signal} gateA={gateA} />
                </div>

                <div className="flex gap-2 items-end">
                  <div className="flex-1 space-y-1">
                    <Label className="text-xs">Known Thickness (mm)</Label>
                    <Input
                      type="number"
                      value={velocityKnownThickness}
                      onChange={(e) => setVelocityKnownThickness(parseFloat(e.target.value) || 0)}
                      className="h-8 text-xs"
                      step={0.1}
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <Label className="text-xs">Measured TOF (us)</Label>
                    <Input
                      type="text"
                      value={velocityMeasuredTOF !== null ? velocityMeasuredTOF.toFixed(3) : "--"}
                      readOnly
                      className="h-8 text-xs font-mono bg-secondary/30"
                    />
                  </div>
                  <Button size="sm" className="h-8 text-xs" onClick={handleCaptureVelocityTOF} disabled={!gateAMeasurement.triggered}>
                    Capture
                  </Button>
                </div>

                {velocityMeasuredTOF !== null && (
                  <div className="bg-primary/10 border border-primary/30 rounded-lg p-2 text-xs">
                    <span className="text-muted-foreground">Calculated Velocity: </span>
                    <span className="font-mono text-primary">
                      {calculateVelocitySinglePoint(velocityKnownThickness, velocityMeasuredTOF, calculatedProbeDelay).velocity.toFixed(0)} m/s
                    </span>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="two-point" className="mt-3 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Two-point velocity was already calculated during zero offset calibration
                  if the two-point method was used.
                </p>
                {calculatedVelocity > 0 && (
                  <div className="bg-primary/10 border border-primary/30 rounded-lg p-2 text-xs">
                    <span className="text-muted-foreground">Velocity from two-point: </span>
                    <span className="font-mono text-primary">{calculatedVelocity.toFixed(0)} m/s</span>
                  </div>
                )}
              </TabsContent>
            </Tabs>

            <Button className="w-full" onClick={handleVelocityApply}>
              <Check className="h-4 w-4 mr-2" />
              Apply Velocity
            </Button>
          </div>
        )

      // === Step 4: Range ===
      case 3:
        return (
          <div className="space-y-4">
            <StepIllustration />

            <div className="space-y-1.5">
              <Label className="text-xs">Display Range (mm)</Label>
              <Input
                type="number"
                value={desiredRange}
                onChange={(e) => setDesiredRange(parseFloat(e.target.value) || 0)}
                className="h-8 text-xs"
                step={10}
                min={5}
                max={1000}
              />
              <p className="text-[10px] text-muted-foreground">
                Recommended: {Math.ceil(material.thickness * 2.5)}mm (2.5x nominal thickness)
              </p>
            </div>

            {/* Quick presets */}
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Quick Presets</span>
              <div className="flex flex-wrap gap-1.5">
                {[25, 50, 100, 150, 200, 250, 500].map((r) => (
                  <Button
                    key={r}
                    variant={desiredRange === r ? "default" : "outline"}
                    size="sm"
                    className="h-7 text-xs px-2"
                    onClick={() => setDesiredRange(r)}
                  >
                    {r}mm
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Live A-Scan Preview</span>
              <MiniAScan waveform={waveform} signal={signal} gateA={gateA} />
            </div>

            <div className="bg-secondary/30 rounded-lg p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Screen Resolution:</span>
                <span className="font-mono">{(desiredRange / 10).toFixed(1)} mm/div</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Max TOF:</span>
                <span className="font-mono">{calculateTOF(desiredRange, calculatedVelocity || effectiveVelocity).toFixed(1)} us</span>
              </div>
            </div>

            <Button className="w-full" onClick={handleRangeApply}>
              <Check className="h-4 w-4 mr-2" />
              Apply Range
            </Button>
          </div>
        )

      // === Step 5: Sensitivity (DAC/TCG) ===
      case 4:
        return (
          <div className="space-y-4">
            <StepIllustration />

            {/* Mode selection */}
            <div className="flex gap-2">
              <Button
                variant={sensitivityMode === "dac" ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setSensitivityMode("dac")}
              >
                DAC Curve
              </Button>
              <Button
                variant={sensitivityMode === "tcg" ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setSensitivityMode("tcg")}
              >
                TCG
              </Button>
              <Button
                variant={sensitivityMode === "reference" ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setSensitivityMode("reference")}
              >
                Reference
              </Button>
            </div>

            {/* A-scan with DAC overlay */}
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Live A-Scan with DAC</span>
              <MiniAScan
                waveform={waveform}
                signal={signal}
                gateA={gateA}
                dacCurve={dacSetup.curve.length > 1 ? dacSetup.curve : undefined}
              />
            </div>

            {sensitivityMode === "dac" && (
              <>
                {/* Reflector type */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Reflector Type</Label>
                    <Select
                      value={dacSetup.referenceReflector.type}
                      onValueChange={(v) => {
                        setDacSetup((prev) => ({
                          ...prev,
                          referenceReflector: { ...prev.referenceReflector, type: v as "SDH" | "FBH" | "notch" },
                        }))
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SDH">Side-Drilled Hole</SelectItem>
                        <SelectItem value="FBH">Flat-Bottom Hole</SelectItem>
                        <SelectItem value="notch">Notch</SelectItem>
                        <SelectItem value="backwall">Backwall</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Size (mm)</Label>
                    <Input
                      type="number"
                      value={dacSetup.referenceReflector.size}
                      onChange={(e) => {
                        setDacSetup((prev) => ({
                          ...prev,
                          referenceReflector: { ...prev.referenceReflector, size: parseFloat(e.target.value) || 0 },
                        }))
                      }}
                      className="h-8 text-xs"
                      step={0.5}
                    />
                  </div>
                </div>

                {/* DAC points list */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">DAC Points ({dacSetup.points.length})</span>
                    <Button
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={handleRecordDACPoint}
                      disabled={!gateAMeasurement.triggered}
                    >
                      <Plus className="h-3 w-3" />
                      Record Point
                    </Button>
                  </div>

                  {dacSetup.points.length === 0 && (
                    <div className="text-xs text-muted-foreground italic p-3 text-center border border-dashed border-border rounded-lg">
                      No DAC points recorded yet. Maximize the echo from a reference reflector and click Record.
                    </div>
                  )}

                  {dacSetup.points.map((pt, i) => (
                    <div key={pt.id} className="flex items-center gap-2 bg-secondary/20 rounded p-2 text-xs">
                      <span className="font-mono text-muted-foreground w-4">{i + 1}.</span>
                      <span className="font-mono flex-1">{pt.distance.toFixed(1)}mm</span>
                      <span className="font-mono flex-1">{pt.amplitude.toFixed(1)}%</span>
                      <span className="font-mono text-muted-foreground">{pt.gain.toFixed(1)}dB</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={() => handleRemoveDACPoint(pt.id)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>

                {/* Transfer correction */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Transfer Correction (dB)</Label>
                  <Input
                    type="number"
                    value={transferCorrectionDb}
                    onChange={(e) => setTransferCorrectionDb(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs"
                    step={1}
                    min={0}
                    max={20}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Added gain to compensate for rougher surface on test piece vs calibration block
                  </p>
                </div>
              </>
            )}

            {sensitivityMode === "reference" && (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Adjust gain until the reference reflector echo reaches 80% FSH, then record the gain value.
                </p>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <Label className="text-xs">Current Gain</Label>
                    <div className="font-mono text-lg text-foreground">{signal.gain.toFixed(1)} dB</div>
                  </div>
                  <div className="flex-1">
                    <Label className="text-xs">Echo Amplitude</Label>
                    <div className="font-mono text-lg text-foreground">
                      {gateAMeasurement.triggered ? `${gateAMeasurement.peakAmplitude.toFixed(1)}%` : "--"}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => {
                      if (gateAMeasurement.triggered) {
                        const ref = setReferenceLevel(gateAMeasurement.peakAmplitude, signal.gain, 80)
                        setReferenceGainValue(ref.referenceGain)
                        onSignalChange({ ...signal, gain: ref.referenceGain })
                      }
                    }}
                    disabled={!gateAMeasurement.triggered}
                  >
                    Set to 80%
                  </Button>
                </div>
              </div>
            )}

            {sensitivityMode === "tcg" && (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  TCG will be computed automatically from DAC points. Record DAC points first, then apply as TCG.
                </p>
                {tcgPoints.length > 0 && (
                  <div className="space-y-1">
                    {tcgPoints.slice(0, 10).map((pt, i) => (
                      <div key={i} className="flex justify-between text-xs bg-secondary/20 rounded p-1.5">
                        <span className="font-mono">{pt.time.toFixed(1)} us</span>
                        <span className="font-mono">{pt.distance.toFixed(1)} mm</span>
                        <span className="font-mono text-primary">+{pt.gain.toFixed(1)} dB</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <Button className="w-full" onClick={handleSensitivityComplete}>
              <Check className="h-4 w-4 mr-2" />
              {sensitivityMode === "dac" && dacSetup.points.length === 0
                ? "Skip Sensitivity"
                : "Apply Sensitivity"}
            </Button>
          </div>
        )

      // === Step 6: Verification ===
      case 5:
        return (
          <div className="space-y-4">
            <StepIllustration />

            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Live A-Scan</span>
              <MiniAScan waveform={waveform} signal={signal} gateA={gateA} />
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Expected Thickness (mm)</Label>
              <Input
                type="number"
                value={verificationThickness}
                onChange={(e) => setVerificationThickness(parseFloat(e.target.value) || 0)}
                className="h-8 text-xs"
                step={0.1}
              />
              <p className="text-[10px] text-muted-foreground">
                Couple on a known-thickness area of the calibration block and run verification.
              </p>
            </div>

            {/* Current measurement display */}
            <div className="bg-secondary/30 rounded-lg p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Measured Thickness:</span>
                <span className="font-mono text-lg text-foreground">
                  {gateAMeasurement.triggered ? `${gateAMeasurement.thickness.toFixed(2)} mm` : "-- mm"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Peak Amplitude:</span>
                <span className="font-mono">
                  {gateAMeasurement.triggered ? `${gateAMeasurement.peakAmplitude.toFixed(1)}% FSH` : "-- %"}
                </span>
              </div>
            </div>

            {/* Verification result */}
            {verificationResult && (
              <div className={`rounded-lg border p-3 ${
                verificationResult.success
                  ? "border-green-500/30 bg-green-500/10"
                  : "border-red-500/30 bg-red-500/10"
              }`}>
                <div className="flex items-center gap-2 mb-2">
                  {verificationResult.success ? (
                    <CheckCircle2 className="h-5 w-5 text-green-400" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-red-400" />
                  )}
                  <span className={`text-sm font-medium ${verificationResult.success ? "text-green-400" : "text-red-400"}`}>
                    {verificationResult.success ? "CALIBRATION VERIFIED" : "VERIFICATION FAILED"}
                  </span>
                </div>
                <div className="text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Expected:</span>
                    <span className="font-mono">{verificationResult.expectedValue.toFixed(2)} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Measured:</span>
                    <span className="font-mono">{verificationResult.measuredValue.toFixed(2)} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Error:</span>
                    <span className={`font-mono ${verificationResult.success ? "text-green-400" : "text-red-400"}`}>
                      {verificationResult.error.toFixed(3)} mm ({verificationResult.errorPercent.toFixed(2)}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tolerance:</span>
                    <span className="font-mono">+/- 0.10 mm ({verificationResult.tolerancePercent.toFixed(2)}%)</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={handleRunVerification}
                disabled={!gateAMeasurement.triggered}
              >
                <Target className="h-4 w-4 mr-2" />
                Run Verification
              </Button>
              {verificationResult?.success && (
                <Button variant="outline" onClick={goNext}>
                  Next <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              )}
            </div>

            {verificationResult && !verificationResult.success && (
              <p className="text-xs text-yellow-400">
                Verification failed. Go back to adjust zero offset or velocity, then re-verify.
              </p>
            )}
          </div>
        )

      // === Step 7: Save ===
      case 6:
        return (
          <div className="space-y-4">
            <StepIllustration />

            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Calibration Name *</Label>
                <Input
                  value={calName}
                  onChange={(e) => setCalName(e.target.value)}
                  placeholder="e.g. Steel Plate 25mm - 5MHz"
                  className="h-8 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Operator</Label>
                  <Input
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Name"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Standard</Label>
                  <Input
                    value={standardRef}
                    onChange={(e) => setStandardRef(e.target.value)}
                    placeholder="e.g. ASME V"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Notes</Label>
                <Input
                  value={calNotes}
                  onChange={(e) => setCalNotes(e.target.value)}
                  placeholder="Additional notes..."
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <Separator />

            {/* Calibration summary */}
            <div className="space-y-2">
              <span className="text-xs font-medium">Calibration Summary</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Probe Delay</span>
                  <div className="font-mono">{calibration.zeroOffset.probeDelay.toFixed(3)} us</div>
                </div>
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Velocity</span>
                  <div className="font-mono">{calibration.velocity.velocity.toFixed(0)} m/s</div>
                </div>
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Range</span>
                  <div className="font-mono">{calibration.range.displayRange.toFixed(0)} mm</div>
                </div>
                <div className="bg-secondary/30 rounded p-2">
                  <span className="text-muted-foreground">Sensitivity</span>
                  <div className="font-mono capitalize">{calibration.sensitivity.mode}</div>
                </div>
              </div>

              {/* Completed steps summary */}
              <div className="space-y-1">
                {steps.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 text-xs">
                    {s.status === "completed" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
                    ) : s.status === "skipped" ? (
                      <SkipForward className="h-3.5 w-3.5 text-yellow-400" />
                    ) : (
                      <CircleDot className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                    <span className={s.status === "completed" ? "text-foreground" : "text-muted-foreground"}>
                      {s.title}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <Button className="flex-1" onClick={handleSaveCalibration} disabled={!calName.trim()}>
                <Save className="h-4 w-4 mr-2" />
                Save Calibration
              </Button>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={handlePrintReport}>
                <Printer className="h-3.5 w-3.5 mr-1" />
                Print Report
              </Button>
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={handleExportJSON}>
                <Download className="h-3.5 w-3.5 mr-1" />
                Export JSON
              </Button>
            </div>

            {/* Saved calibrations list */}
            {savedCalibrations.length > 0 && (
              <>
                <Separator />
                <div className="space-y-2">
                  <span className="text-xs font-medium text-muted-foreground">Saved Calibrations</span>
                  {savedCalibrations.map((sc) => (
                    <div key={sc.id} className="flex items-center gap-2 bg-secondary/20 rounded p-2 text-xs">
                      <FileText className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                      <span className="flex-1 truncate">{sc.name}</span>
                      <span className="text-muted-foreground text-[10px]">
                        {new Date(sc.updatedAt).toLocaleDateString()}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={() => handleLoadCalibration(sc.id)}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 text-destructive"
                        onClick={() => handleDeleteCalibration(sc.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )

      default:
        return null
    }
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <TooltipProvider>
      <Card className="w-full max-w-xl border-border bg-card shadow-xl">
        {/* Header */}
        <CardHeader className="pb-3 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Calibration Wizard</CardTitle>
              <CardDescription className="text-xs">
                Step {currentStep + 1} of {steps.length}: {steps[currentStep].title}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="text-[10px] gap-1 font-mono">
                    <Clock className="h-3 w-3" />
                    {timerStr}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  Time since calibration started
                </TooltipContent>
              </Tooltip>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="space-y-1.5">
            <Progress value={progressPercent} className="h-2" />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>{completedSteps} of {steps.length} steps completed</span>
              <span>{progressPercent.toFixed(0)}%</span>
            </div>
          </div>

          {/* Step indicators */}
          <div className="flex items-center gap-1">
            {steps.map((step, i) => {
              const Icon = STEP_ICONS[i]
              const isActive = i === currentStep
              const isCompleted = step.status === "completed"
              const isSkipped = step.status === "skipped"

              return (
                <Tooltip key={step.id}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => setCurrentStep(i)}
                      className={`
                        flex items-center justify-center w-8 h-8 rounded-full border transition-all
                        ${isActive
                          ? "border-primary bg-primary/20 text-primary scale-110"
                          : isCompleted
                            ? "border-green-500/50 bg-green-500/10 text-green-400"
                            : isSkipped
                              ? "border-yellow-500/50 bg-yellow-500/10 text-yellow-400"
                              : "border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/50"
                        }
                      `}
                    >
                      {isCompleted ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : isSkipped ? (
                        <SkipForward className="h-3 w-3" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs">
                    <div className="font-medium">{step.title}</div>
                    <div className="text-muted-foreground capitalize">{step.status}</div>
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        </CardHeader>

        {/* Content */}
        <CardContent className="pt-0 pb-4">
          {/* Step instruction */}
          <div className="mb-4 flex items-start gap-2 bg-secondary/20 rounded-lg p-2.5 border border-border/50">
            <HelpCircle className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              {steps[currentStep].instruction}
            </p>
          </div>

          {/* Step content */}
          <div className="max-h-[55vh] overflow-y-auto pr-1">
            {renderStepContent()}
          </div>
        </CardContent>

        {/* Footer navigation */}
        <div className="px-6 pb-4 pt-2 border-t border-border flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={goBack}
            disabled={!canGoBack}
            className="text-xs gap-1"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back
          </Button>

          <div className="flex items-center gap-2">
            {!steps[currentStep].required && steps[currentStep].status !== "completed" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={skipStep}
                className="text-xs gap-1 text-muted-foreground"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Skip
              </Button>
            )}

            {canGoNext && steps[currentStep].status === "completed" && (
              <Button
                size="sm"
                onClick={goNext}
                className="text-xs gap-1"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            )}

            {isLastStep && steps[currentStep].status === "completed" && (
              <Button
                size="sm"
                onClick={onClose}
                className="text-xs gap-1 bg-green-600 hover:bg-green-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Done
              </Button>
            )}
          </div>
        </div>
      </Card>
    </TooltipProvider>
  )
}
