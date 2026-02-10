"use client"

import { useState, useCallback, useMemo, useEffect } from "react"
import { AScanDisplay } from "@/components/ascan-display"
import { ControlPanel } from "@/components/control-panel"
import { FlawDetectorReadout } from "@/components/flaw-detector-readout"
import { TransducerPanel } from "@/components/transducer-panel"
import { GatePanel } from "@/components/gate-panel"
import { PresetSelector } from "@/components/preset-selector"
import { DisplayControls } from "@/components/display-controls"
import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  generateAScan,
  applyRectification,
  measureGate,
  getVelocity,
  PRESETS,
} from "@/lib/ut-signal"
import { Blend, Calculator } from "lucide-react"
import { Slider } from "@/components/ui/slider"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// Weld geometry types
type WeldType = "single-v" | "double-v" | "single-u" | "fillet"

interface WeldGeometry {
  type: WeldType
  thickness: number // mm
  rootGap: number // mm
  bevelAngle: number // degrees
  rootFace: number // mm
  capWidth: number // mm
  capReinforcement: number // mm
}

const WELD_PRESETS: Record<string, WeldGeometry> = {
  "single-v-25": {
    type: "single-v",
    thickness: 25,
    rootGap: 2.5,
    bevelAngle: 30,
    rootFace: 2,
    capWidth: 20,
    capReinforcement: 3,
  },
  "double-v-50": {
    type: "double-v",
    thickness: 50,
    rootGap: 3,
    bevelAngle: 30,
    rootFace: 3,
    capWidth: 28,
    capReinforcement: 3,
  },
  "single-v-12": {
    type: "single-v",
    thickness: 12,
    rootGap: 2,
    bevelAngle: 35,
    rootFace: 1.5,
    capWidth: 14,
    capReinforcement: 2,
  },
}

export default function WeldInspectionPage() {
  const [frozen, setFrozen] = useState(false)
  const [peakHold, setPeakHold] = useState(false)
  const [updateKey, setUpdateKey] = useState(0)

  // Angle beam settings
  const [beamAngle, setBeamAngle] = useState(45)

  // Weld geometry
  const [weld, setWeld] = useState<WeldGeometry>(WELD_PRESETS["single-v-25"])
  const [selectedWeldPreset, setSelectedWeldPreset] = useState("single-v-25")

  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 4,
    elementSize: 10,
    waveMode: "shear",
    damping: 0.5,
    bandwidth: "medium",
  })

  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,
    thickness: 25,
    attenuation: 0.035,
  })

  const [signal, setSignal] = useState<SignalConfig>({
    gain: 55,
    range: 125,
    delay: 0,
    noiseFloor: 0.02,
    rectification: "full-wave",
    prf: 1000,
    pulserEnergy: "medium",
  })

  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true,
    start: 5,
    width: 20,
    threshold: 20,
    mode: "peak",
  })

  const [gateB, setGateB] = useState<GateConfig>({
    enabled: false,
    start: 30,
    width: 20,
    threshold: 20,
    mode: "peak",
  })

  // Simulated weld flaws
  const [flaws] = useState([
    { depth: 12, reflectivity: 0.35 },
    { depth: 20, reflectivity: 0.2 },
  ])

  const [units, setUnits] = useState<"mm" | "in">("mm")

  const effectiveVelocity = useMemo(() => {
    return getVelocity(transducer, material)
  }, [transducer, material])

  // Skip distance calculation
  const skipDistance = useMemo(() => {
    const angleRad = (beamAngle * Math.PI) / 180
    const halfSkip = weld.thickness * Math.tan(angleRad)
    const fullSkip = 2 * halfSkip
    return { halfSkip, fullSkip }
  }, [beamAngle, weld.thickness])

  const rawWaveform = useMemo(() => {
    return generateAScan(transducer, material, signal, flaws)
  }, [transducer, material, signal, flaws, updateKey])

  const waveform = useMemo(() => {
    return applyRectification(rawWaveform, signal.rectification)
  }, [rawWaveform, signal.rectification])

  const gateAMeasurement = useMemo(() => {
    return measureGate(waveform, gateA, material, effectiveVelocity)
  }, [waveform, gateA, material, effectiveVelocity])

  const gateBMeasurement = useMemo(() => {
    return measureGate(waveform, gateB, material, effectiveVelocity)
  }, [waveform, gateB, material, effectiveVelocity])

  // Auto-refresh
  useEffect(() => {
    if (frozen) return
    const interval = setInterval(() => {
      setUpdateKey((k) => k + 1)
    }, (1000 / signal.prf) * 50)
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  const applyPreset = useCallback((presetKey: string) => {
    const preset = PRESETS[presetKey as keyof typeof PRESETS]
    if (preset) {
      setTransducer((prev) => ({ ...prev, ...preset.transducer }))
      setMaterial((prev) => ({ ...prev, ...preset.material }))
      setSignal((prev) => ({
        ...prev,
        ...preset.signal,
        rectification: prev.rectification,
      }))
    }
  }, [])

  const handleWeldPresetChange = useCallback((preset: string) => {
    setSelectedWeldPreset(preset)
    const geom = WELD_PRESETS[preset]
    if (geom) {
      setWeld(geom)
      setMaterial((prev) => ({ ...prev, thickness: geom.thickness }))
    }
  }, [])

  const convertToDisplay = useCallback(
    (value: number) => (units === "in" ? value / 25.4 : value),
    [units],
  )

  const getUnitsLabel = useCallback(() => (units === "in" ? "in" : "mm"), [units])

  const maxTime = (signal.range * 2000) / effectiveVelocity

  return (
    <div className="h-full flex flex-col overflow-hidden animate-fade-in-up">
      {/* Mode Header */}
      <div className="flex-shrink-0 border-b border-border bg-card/50 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Blend className="h-4 w-4 text-primary" />
            <h1 className="text-sm font-semibold text-foreground">
              Weld Inspection
            </h1>
          </div>
          <div className="w-px h-4 bg-border" />
          <span className="text-xs font-mono text-muted-foreground">
            Angle: {beamAngle} deg | Skip: {skipDistance.halfSkip.toFixed(1)}/
            {skipDistance.fullSkip.toFixed(1)} mm
          </span>
          <div className="w-px h-4 bg-border" />
          <PresetSelector onSelect={applyPreset} />
        </div>

        <DisplayControls
          frozen={frozen}
          onFreezeToggle={() => setFrozen(!frozen)}
          peakHold={peakHold}
          onPeakHoldToggle={() => setPeakHold(!peakHold)}
          onClear={() => setUpdateKey((k) => k + 1)}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden p-3">
        <div className="h-full grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-3">
          {/* Left: A-Scan + Readout */}
          <div className="flex flex-col gap-3 min-h-0">
            <div className="flex-1 min-h-0">
              <AScanDisplay
                waveform={waveform}
                signal={signal}
                gateA={gateA}
                gateB={gateB.enabled ? gateB : undefined}
                frozen={frozen}
                peakHold={peakHold}
                rectification={signal.rectification}
                effectiveVelocity={effectiveVelocity}
                units={units}
              />
            </div>

            {/* Weld cross-section visualization */}
            <div className="flex-shrink-0 instrument-display p-3 h-36">
              <WeldCrossSection
                weld={weld}
                beamAngle={beamAngle}
                skipDistance={skipDistance}
              />
            </div>

            <div className="flex-shrink-0 grid grid-cols-1 md:grid-cols-2 gap-3">
              <FlawDetectorReadout
                gateA={gateAMeasurement}
                gateB={gateBMeasurement}
                gateAEnabled={gateA.enabled}
                gateBEnabled={gateB.enabled}
                units={units}
                onUnitsChange={setUnits}
                convertToDisplay={convertToDisplay}
                getUnitsLabel={getUnitsLabel}
              />
              <TransducerPanel
                transducer={transducer}
                onTransducerChange={setTransducer}
              />
            </div>
          </div>

          {/* Right: Controls */}
          <div className="overflow-y-auto space-y-3">
            {/* Weld Setup */}
            <div className="rounded-lg border border-border bg-card p-3 space-y-3">
              <h2 className="panel-title text-foreground flex items-center gap-2">
                <Blend className="h-3.5 w-3.5 text-primary" />
                Weld Configuration
              </h2>

              <div className="space-y-2">
                <label className="instrument-label">Weld Joint</label>
                <Select
                  value={selectedWeldPreset}
                  onValueChange={handleWeldPresetChange}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single-v-25">
                      Single-V, 25mm plate
                    </SelectItem>
                    <SelectItem value="double-v-50">
                      Double-V, 50mm plate
                    </SelectItem>
                    <SelectItem value="single-v-12">
                      Single-V, 12mm plate
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="instrument-label">
                  Beam Angle (degrees)
                </label>
                <Slider
                  value={[beamAngle]}
                  min={35}
                  max={70}
                  step={5}
                  onValueChange={([v]) => setBeamAngle(v)}
                />
                <span className="text-xs font-mono text-muted-foreground">
                  {beamAngle} degrees
                </span>
              </div>
            </div>

            {/* Skip Distance Calculator */}
            <div className="rounded-lg border border-border bg-card p-3 space-y-2">
              <h2 className="panel-title text-foreground flex items-center gap-2">
                <Calculator className="h-3.5 w-3.5 text-primary" />
                Skip Distance
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-secondary/50 rounded p-2">
                  <span className="instrument-label">1/2 Skip</span>
                  <div className="font-mono text-foreground text-sm mt-1">
                    {convertToDisplay(skipDistance.halfSkip).toFixed(1)}{" "}
                    {getUnitsLabel()}
                  </div>
                </div>
                <div className="bg-secondary/50 rounded p-2">
                  <span className="instrument-label">Full Skip</span>
                  <div className="font-mono text-foreground text-sm mt-1">
                    {convertToDisplay(skipDistance.fullSkip).toFixed(1)}{" "}
                    {getUnitsLabel()}
                  </div>
                </div>
                <div className="bg-secondary/50 rounded p-2">
                  <span className="instrument-label">Beam Path (1st leg)</span>
                  <div className="font-mono text-foreground text-sm mt-1">
                    {convertToDisplay(
                      weld.thickness / Math.cos((beamAngle * Math.PI) / 180)
                    ).toFixed(1)}{" "}
                    {getUnitsLabel()}
                  </div>
                </div>
                <div className="bg-secondary/50 rounded p-2">
                  <span className="instrument-label">Plate Thickness</span>
                  <div className="font-mono text-foreground text-sm mt-1">
                    {convertToDisplay(weld.thickness).toFixed(1)}{" "}
                    {getUnitsLabel()}
                  </div>
                </div>
              </div>
            </div>

            {/* Signal Controls */}
            <ControlPanel
              mode="flaw-detector"
              signal={signal}
              onSignalChange={setSignal}
              material={material}
              onMaterialChange={setMaterial}
            />

            {/* Gate Controls */}
            <GatePanel
              gateA={gateA}
              onGateAChange={setGateA}
              gateB={gateB}
              onGateBChange={setGateB}
              maxTime={maxTime}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Weld cross-section SVG visualization
// ---------------------------------------------------------------------------

function WeldCrossSection({
  weld,
  beamAngle,
  skipDistance,
}: {
  weld: WeldGeometry
  beamAngle: number
  skipDistance: { halfSkip: number; fullSkip: number }
}) {
  const width = 400
  const height = 120
  const padding = 20

  const scaleX = (width - 2 * padding) / (skipDistance.fullSkip * 2 + 40)
  const scaleY = (height - 2 * padding) / weld.thickness

  const cx = width / 2 // weld centerline
  const topY = padding
  const botY = padding + weld.thickness * scaleY

  // Bevel geometry
  const bevelWidth = (weld.thickness - weld.rootFace) * Math.tan((weld.bevelAngle * Math.PI) / 180)
  const rootFaceTopY = botY - weld.rootFace * scaleY
  const halfRootGap = (weld.rootGap / 2) * scaleX
  const halfBevel = bevelWidth * scaleX
  const halfCap = (weld.capWidth / 2) * scaleX
  const capTopY = topY - weld.capReinforcement * scaleY

  // Beam path
  const angleRad = (beamAngle * Math.PI) / 180
  const probeX = cx - skipDistance.halfSkip * scaleX - 15 * scaleX
  const beamEndX = probeX + weld.thickness * Math.tan(angleRad) * scaleX
  const bounceX = beamEndX
  const beamEnd2X = bounceX - weld.thickness * Math.tan(angleRad) * scaleX

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Plate - left */}
      <rect
        x={padding}
        y={topY}
        width={cx - halfRootGap - padding}
        height={weld.thickness * scaleY}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={0.5}
      />
      {/* Plate - right */}
      <rect
        x={cx + halfRootGap}
        y={topY}
        width={width - padding - cx - halfRootGap}
        height={weld.thickness * scaleY}
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth={0.5}
      />

      {/* Weld bevel outline */}
      <path
        d={`
          M ${cx - halfCap} ${capTopY}
          L ${cx - halfBevel - halfRootGap} ${topY}
          L ${cx - halfRootGap} ${rootFaceTopY}
          L ${cx - halfRootGap} ${botY}
          L ${cx + halfRootGap} ${botY}
          L ${cx + halfRootGap} ${rootFaceTopY}
          L ${cx + halfBevel + halfRootGap} ${topY}
          L ${cx + halfCap} ${capTopY}
          Z
        `}
        fill="oklch(0.3 0.02 195 / 0.4)"
        stroke="var(--primary)"
        strokeWidth={1}
        strokeDasharray="3 2"
      />

      {/* Weld centerline */}
      <line
        x1={cx}
        y1={capTopY - 5}
        x2={cx}
        y2={botY + 5}
        stroke="var(--primary)"
        strokeWidth={0.5}
        strokeDasharray="2 3"
        opacity={0.5}
      />
      <text
        x={cx}
        y={botY + 14}
        textAnchor="middle"
        fill="var(--primary)"
        fontSize={7}
        fontFamily="var(--font-mono)"
      >
        CL
      </text>

      {/* Beam path - first leg */}
      <line
        x1={probeX}
        y1={topY}
        x2={beamEndX}
        y2={botY}
        stroke="oklch(0.65 0.15 85)"
        strokeWidth={1.5}
        opacity={0.7}
      />

      {/* Beam path - bounce (second leg) */}
      <line
        x1={bounceX}
        y1={botY}
        x2={beamEnd2X}
        y2={topY}
        stroke="oklch(0.65 0.15 85)"
        strokeWidth={1}
        opacity={0.4}
        strokeDasharray="3 2"
      />

      {/* Probe indicator */}
      <rect
        x={probeX - 6}
        y={topY - 5}
        width={12}
        height={5}
        fill="var(--primary)"
        rx={1}
      />
      <text
        x={probeX}
        y={topY - 8}
        textAnchor="middle"
        fill="var(--muted-foreground)"
        fontSize={6}
        fontFamily="var(--font-mono)"
      >
        {beamAngle} deg
      </text>

      {/* Skip distance annotation */}
      <line
        x1={probeX}
        y1={botY + 4}
        x2={beamEndX}
        y2={botY + 4}
        stroke="var(--muted-foreground)"
        strokeWidth={0.5}
      />
      <text
        x={(probeX + beamEndX) / 2}
        y={botY + 12}
        textAnchor="middle"
        fill="var(--muted-foreground)"
        fontSize={6}
        fontFamily="var(--font-mono)"
      >
        1/2 skip
      </text>
    </svg>
  )
}
