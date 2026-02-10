"use client"

import { useRef, useEffect, useState, useCallback, useMemo } from "react"
import {
  type WeldProfile,
  type WeldFlaw,
  type AngleBeamConfig,
  type WeldScanPosition,
  type SkipGeometry,
  type HAZProperties,
  type GeometricEcho,
  type ScanPattern,
  type AcceptanceStandard,
  type FlawLocationResult,
  calculateSkipGeometry,
  calculateBeamPathPoints,
  calculateBeamSpreadCone,
  calculateFlawLocation,
  calculateGeometricEchoes,
  getWeldProfileOutline,
  getWeldBevelLines,
  getHAZBoundary,
  generateScanPatterns,
  evaluateAcceptanceCriteria,
  calculateFlawEchoAmplitude,
  getFlawTypeName,
  getGrooveTypeName,
  createAngleBeamConfig,
  createVGrooveProfile,
  calculateHAZProperties,
  WELD_INSPECTION_PRESETS,
} from "@/lib/ut-weld"

// ---------------------------------------------------------------------------
// Color Palette -- dark theme matching existing UT instrument display
// ---------------------------------------------------------------------------

const COLORS = {
  background: "#0a0e0d",
  panelBg: "#0f1413",
  gridLine: "rgba(60, 140, 120, 0.15)",
  gridLineMajor: "rgba(60, 140, 120, 0.3)",
  text: "rgba(140, 200, 170, 0.9)",
  textDim: "rgba(120, 160, 140, 0.5)",
  textBright: "rgba(200, 240, 220, 1)",
  plate: "rgba(50, 70, 90, 0.6)",
  plateBorder: "rgba(80, 120, 140, 0.6)",
  weldFill: "rgba(90, 80, 60, 0.4)",
  weldBorder: "rgba(160, 140, 100, 0.8)",
  bevelLine: "rgba(200, 180, 80, 0.6)",
  hazFill: "rgba(180, 100, 60, 0.15)",
  hazBorder: "rgba(180, 100, 60, 0.4)",
  beamCenter: "rgba(100, 220, 180, 0.9)",
  beamCenterGlow: "rgba(100, 220, 180, 0.3)",
  beamSpread: "rgba(100, 220, 180, 0.12)",
  beamSpreadBorder: "rgba(100, 220, 180, 0.25)",
  probe: "rgba(200, 200, 220, 0.9)",
  probeWedge: "rgba(160, 140, 100, 0.7)",
  skipMarker: "rgba(200, 180, 60, 0.6)",
  skipText: "rgba(200, 180, 60, 0.8)",
  flawDetected: "rgba(255, 80, 80, 0.9)",
  flawUndetected: "rgba(255, 80, 80, 0.3)",
  flawMarker: "rgba(255, 100, 100, 0.8)",
  dacCurve: "rgba(100, 200, 255, 0.5)",
  dacReference: "rgba(100, 200, 255, 0.8)",
  coverageFull: "rgba(60, 200, 120, 0.15)",
  coveragePartial: "rgba(60, 200, 120, 0.07)",
  scanGuide: "rgba(255, 200, 60, 0.3)",
  scanGuideArrow: "rgba(255, 200, 60, 0.7)",
  geometricEcho: "rgba(180, 140, 255, 0.7)",
  accept: "rgba(60, 200, 120, 0.8)",
  reject: "rgba(255, 80, 80, 0.8)",
  evaluate: "rgba(255, 200, 60, 0.8)",
  surfaceLine: "rgba(160, 200, 180, 0.5)",
  dimensionLine: "rgba(120, 160, 140, 0.4)",
} as const

// ---------------------------------------------------------------------------
// Component Props
// ---------------------------------------------------------------------------

export interface WeldOverlayProps {
  /** Width of the canvas in pixels */
  width?: number
  /** Height of the canvas in pixels */
  height?: number
  /** Weld profile geometry */
  profile?: WeldProfile
  /** Angle beam probe configuration */
  angleBeam?: AngleBeamConfig
  /** List of flaws in the weld */
  flaws?: WeldFlaw[]
  /** HAZ properties */
  haz?: HAZProperties
  /** Current probe offset from weld centerline (mm) */
  probeOffset?: number
  /** Probe side */
  probeSide?: "near" | "far"
  /** Whether the probe can be dragged */
  interactive?: boolean
  /** Callback when probe position changes */
  onProbeOffsetChange?: (offset: number) => void
  /** Show beam spread cone */
  showBeamSpread?: boolean
  /** Show skip distance markers */
  showSkipMarkers?: boolean
  /** Show flaw positions */
  showFlaws?: boolean
  /** Show HAZ region */
  showHAZ?: boolean
  /** Show geometric echoes */
  showGeometricEchoes?: boolean
  /** Show DAC reference overlay */
  showDAC?: boolean
  /** Show scanning guide */
  showScanGuide?: boolean
  /** Show coverage visualization */
  showCoverage?: boolean
  /** Number of beam legs to display (1, 2, or 3) */
  maxLegs?: number
  /** Scan positions for coverage visualization */
  scanHistory?: WeldScanPosition[]
  /** Active acceptance standard */
  acceptanceStandard?: AcceptanceStandard
  /** Currently detected echo beam path (mm), if any */
  detectedEchoPath?: number
  /** Preset configuration key */
  preset?: keyof typeof WELD_INSPECTION_PRESETS
}

// ---------------------------------------------------------------------------
// Coordinate Transform Helper
// ---------------------------------------------------------------------------

/** Maps weld cross-section mm coordinates to canvas pixel coordinates */
interface ViewTransform {
  /** Scale factor (pixels per mm) */
  scale: number
  /** Offset X: canvas pixel corresponding to weld centerline (x=0) */
  originX: number
  /** Offset Y: canvas pixel corresponding to scanning surface (y=0) */
  originY: number
  /** Convert mm to canvas X */
  toCanvasX: (mm: number) => number
  /** Convert mm to canvas Y */
  toCanvasY: (mm: number) => number
  /** Convert canvas X to mm */
  toMmX: (px: number) => number
  /** Convert canvas Y to mm */
  toMmY: (px: number) => number
}

function createViewTransform(
  canvasWidth: number,
  canvasHeight: number,
  thickness: number,
  viewWidthMm: number,
): ViewTransform {
  // Leave margins for labels and probe
  const marginTop = 50
  const marginBottom = 30
  const marginLeft = 40
  const marginRight = 40

  const drawWidth = canvasWidth - marginLeft - marginRight
  const drawHeight = canvasHeight - marginTop - marginBottom

  // Calculate scale to fit the view
  const scaleX = drawWidth / viewWidthMm
  const scaleY = drawHeight / (thickness * 1.3) // 1.3x for root penetration room
  const scale = Math.min(scaleX, scaleY)

  const originX = canvasWidth / 2 // centerline at canvas center
  const originY = marginTop

  return {
    scale,
    originX,
    originY,
    toCanvasX: (mm: number) => originX + mm * scale,
    toCanvasY: (mm: number) => originY + mm * scale,
    toMmX: (px: number) => (px - originX) / scale,
    toMmY: (px: number) => (px - originY) / scale,
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function WeldOverlay({
  width = 700,
  height = 500,
  profile: externalProfile,
  angleBeam: externalAngleBeam,
  flaws: externalFlaws,
  haz: externalHaz,
  probeOffset: externalProbeOffset,
  probeSide = "near",
  interactive = true,
  onProbeOffsetChange,
  showBeamSpread = true,
  showSkipMarkers = true,
  showFlaws = true,
  showHAZ = true,
  showGeometricEchoes = false,
  showDAC = false,
  showScanGuide = false,
  showCoverage = false,
  maxLegs = 2,
  scanHistory = [],
  acceptanceStandard = "ASME-V-Art4",
  detectedEchoPath,
  preset,
}: WeldOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [internalProbeOffset, setInternalProbeOffset] = useState(30)
  const [hoveredFlaw, setHoveredFlaw] = useState<string | null>(null)
  const [tooltipInfo, setTooltipInfo] = useState<{
    x: number
    y: number
    text: string[]
  } | null>(null)

  // Resolve preset or use provided config
  const resolvedConfig = useMemo(() => {
    if (preset && WELD_INSPECTION_PRESETS[preset]) {
      const p = WELD_INSPECTION_PRESETS[preset]
      return {
        profile: externalProfile ?? p.profile,
        angleBeam: externalAngleBeam ?? p.angleBeam,
        flaws: externalFlaws ?? p.flaws,
        haz: externalHaz ?? p.haz,
      }
    }
    return {
      profile: externalProfile ?? createVGrooveProfile(25, 30, 2, 2),
      angleBeam: externalAngleBeam ?? createAngleBeamConfig(37.4, 4, 10),
      flaws: externalFlaws ?? [],
      haz: externalHaz ?? calculateHAZProperties("steel"),
    }
  }, [preset, externalProfile, externalAngleBeam, externalFlaws, externalHaz])

  const { profile, angleBeam, flaws, haz } = resolvedConfig
  const probeOffset = externalProbeOffset ?? internalProbeOffset

  // Derived calculations
  const skipGeometry = useMemo(
    () => calculateSkipGeometry(profile.thickness, angleBeam.refractedAngle, angleBeam.probeIndexOffset),
    [profile.thickness, angleBeam.refractedAngle, angleBeam.probeIndexOffset],
  )

  const beamPath = useMemo(
    () => calculateBeamPathPoints(
      probeOffset * (probeSide === "far" ? -1 : 1),
      angleBeam.refractedAngle,
      profile.thickness,
      maxLegs,
    ),
    [probeOffset, probeSide, angleBeam.refractedAngle, profile.thickness, maxLegs],
  )

  const beamCone = useMemo(
    () => calculateBeamSpreadCone(
      probeOffset * (probeSide === "far" ? -1 : 1),
      angleBeam.refractedAngle,
      angleBeam.beamSpreadHalfAngle,
      profile.thickness,
      maxLegs,
    ),
    [probeOffset, probeSide, angleBeam.refractedAngle, angleBeam.beamSpreadHalfAngle, profile.thickness, maxLegs],
  )

  const geometricEchoes = useMemo(
    () => calculateGeometricEchoes(profile, angleBeam, {
      probeOffset,
      side: probeSide,
      scanDirection: "transverse",
      axialPosition: 0,
      currentLeg: 1,
    }),
    [profile, angleBeam, probeOffset, probeSide],
  )

  const scanPatterns = useMemo(
    () => generateScanPatterns(profile, angleBeam),
    [profile, angleBeam],
  )

  const viewTransform = useMemo(
    () => {
      const viewWidth = Math.max(
        profile.capWidth + 80,
        skipGeometry.fullSkip * 2 + 40,
      )
      return createViewTransform(width, height, profile.thickness, viewWidth)
    },
    [width, height, profile.thickness, profile.capWidth, skipGeometry.fullSkip],
  )

  // Flaw echo calculations
  const flawEchoes = useMemo(() => {
    return flaws.map((flaw) => {
      const echo = calculateFlawEchoAmplitude(
        flaw,
        angleBeam,
        {
          probeOffset,
          side: probeSide,
          scanDirection: "transverse",
          axialPosition: 0,
          currentLeg: 1,
        },
        profile.thickness,
        haz,
      )
      const criteria = evaluateAcceptanceCriteria(flaw, acceptanceStandard, profile.thickness, echo.amplitudeDb)
      return { flaw, echo, criteria }
    })
  }, [flaws, angleBeam, probeOffset, probeSide, profile.thickness, haz, acceptanceStandard])

  // Detected echo location
  const detectedFlawLocation = useMemo(() => {
    if (detectedEchoPath === undefined) return null
    return calculateFlawLocation(
      detectedEchoPath,
      angleBeam.refractedAngle,
      profile.thickness,
      probeOffset,
      probeSide,
    )
  }, [detectedEchoPath, angleBeam.refractedAngle, profile.thickness, probeOffset, probeSide])

  // -----------------------------------------------------------------------
  // Mouse interaction for probe dragging
  // -----------------------------------------------------------------------

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!interactive) return
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1
      const mouseX = (e.clientX - rect.left) * pixelRatio
      const mouseY = (e.clientY - rect.top) * pixelRatio

      // Check if click is near the probe position
      const probeCanvasX = viewTransform.toCanvasX(probeOffset * (probeSide === "far" ? -1 : 1))
      const probeCanvasY = viewTransform.toCanvasY(-5) // probe sits above surface

      if (
        Math.abs(mouseX - probeCanvasX) < 25 * viewTransform.scale &&
        Math.abs(mouseY - probeCanvasY) < 30
      ) {
        setIsDragging(true)
      }
    },
    [interactive, viewTransform, probeOffset, probeSide],
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1
      const mouseX = (e.clientX - rect.left) * pixelRatio
      const mouseY = (e.clientY - rect.top) * pixelRatio

      if (isDragging) {
        const mmX = viewTransform.toMmX(mouseX)
        const newOffset = probeSide === "far" ? -mmX : mmX
        const clampedOffset = Math.max(5, Math.min(skipGeometry.fullSkip * 1.5, newOffset))

        setInternalProbeOffset(clampedOffset)
        onProbeOffsetChange?.(clampedOffset)
        return
      }

      // Check if hovering over a flaw
      let foundFlaw: string | null = null
      let tip: { x: number; y: number; text: string[] } | null = null

      for (const { flaw, echo, criteria } of flawEchoes) {
        const flawCanvasX = viewTransform.toCanvasX(flaw.offsetFromCenterline)
        const flawCanvasY = viewTransform.toCanvasY(flaw.depth)
        const dist = Math.sqrt((mouseX - flawCanvasX) ** 2 + (mouseY - flawCanvasY) ** 2)

        if (dist < 15) {
          foundFlaw = flaw.id
          tip = {
            x: e.clientX - rect.left + 15,
            y: e.clientY - rect.top - 10,
            text: [
              getFlawTypeName(flaw.type),
              `Depth: ${flaw.depth.toFixed(1)} mm`,
              `Height: ${flaw.heightMm.toFixed(1)} mm`,
              `Length: ${flaw.lengthMm.toFixed(1)} mm`,
              `Echo: ${echo.amplitudeDb.toFixed(1)} dB`,
              `${echo.detectable ? "Detectable" : "Not detectable"} (${echo.echoCharacter})`,
              `${criteria.disposition.toUpperCase()} - ${criteria.standard}`,
            ],
          }
          break
        }
      }

      setHoveredFlaw(foundFlaw)
      setTooltipInfo(tip)
    },
    [isDragging, viewTransform, probeSide, skipGeometry, onProbeOffsetChange, flawEchoes],
  )

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  const handleMouseLeave = useCallback(() => {
    setIsDragging(false)
    setTooltipInfo(null)
    setHoveredFlaw(null)
  }, [])

  // -----------------------------------------------------------------------
  // Canvas rendering
  // -----------------------------------------------------------------------

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const pixelRatio = window.devicePixelRatio || 1
    canvas.width = width * pixelRatio
    canvas.height = height * pixelRatio
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`

    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.scale(pixelRatio, pixelRatio)

    // Alias for readability
    const tx = viewTransform.toCanvasX
    const ty = viewTransform.toCanvasY
    const scale = viewTransform.scale
    const T = profile.thickness

    // -- Clear background --
    ctx.fillStyle = COLORS.background
    ctx.fillRect(0, 0, width, height)

    // -- Title --
    ctx.fillStyle = COLORS.textBright
    ctx.font = "bold 12px monospace"
    ctx.textAlign = "left"
    ctx.fillText(`Weld Cross-Section: ${getGrooveTypeName(profile.type)}`, 10, 16)
    ctx.fillStyle = COLORS.textDim
    ctx.font = "10px monospace"
    ctx.fillText(
      `T=${T}mm  Angle=${angleBeam.refractedAngle.toFixed(1)}deg  f=${angleBeam.frequency}MHz`,
      10,
      30,
    )

    // -- Grid --
    drawGrid(ctx, viewTransform, T, width, height)

    // -- Coverage visualization --
    if (showCoverage && scanHistory.length > 0) {
      drawCoverage(ctx, viewTransform, scanHistory, angleBeam, profile)
    }

    // -- Scanning guide --
    if (showScanGuide) {
      drawScanGuide(ctx, viewTransform, scanPatterns, skipGeometry, T)
    }

    // -- HAZ region --
    if (showHAZ && haz) {
      drawHAZ(ctx, viewTransform, profile, haz)
    }

    // -- Plate cross-section --
    drawPlate(ctx, viewTransform, profile, width)

    // -- Weld profile --
    drawWeldProfile(ctx, viewTransform, profile)

    // -- Bevel lines (fusion lines) --
    drawBevelLines(ctx, viewTransform, profile)

    // -- Beam spread cone --
    if (showBeamSpread) {
      drawBeamSpreadCone(ctx, viewTransform, beamCone)
    }

    // -- Beam center path --
    drawBeamPath(ctx, viewTransform, beamPath)

    // -- Skip distance markers --
    if (showSkipMarkers) {
      drawSkipMarkers(ctx, viewTransform, skipGeometry, probeOffset, probeSide, T)
    }

    // -- Flaw positions --
    if (showFlaws) {
      drawFlaws(ctx, viewTransform, flawEchoes, hoveredFlaw)
    }

    // -- Geometric echoes --
    if (showGeometricEchoes) {
      drawGeometricEchoes(ctx, viewTransform, geometricEchoes)
    }

    // -- DAC reference overlay --
    if (showDAC) {
      drawDACOverlay(ctx, viewTransform, angleBeam, T, probeOffset, probeSide)
    }

    // -- Detected echo position --
    if (detectedFlawLocation) {
      drawDetectedEcho(ctx, viewTransform, detectedFlawLocation)
    }

    // -- Probe indicator --
    drawProbe(ctx, viewTransform, probeOffset, probeSide, angleBeam, isDragging)

    // -- Depth scale --
    drawDepthScale(ctx, viewTransform, T)

    // -- Surface distance scale --
    drawSurfaceScale(ctx, viewTransform, T, width, height)

    // -- Legend --
    drawLegend(ctx, width, height, showFlaws, showHAZ, showBeamSpread)
  }, [
    width,
    height,
    viewTransform,
    profile,
    angleBeam,
    beamPath,
    beamCone,
    skipGeometry,
    probeOffset,
    probeSide,
    flawEchoes,
    geometricEchoes,
    scanPatterns,
    haz,
    hoveredFlaw,
    isDragging,
    detectedFlawLocation,
    showBeamSpread,
    showSkipMarkers,
    showFlaws,
    showHAZ,
    showGeometricEchoes,
    showDAC,
    showScanGuide,
    showCoverage,
    scanHistory,
    maxLegs,
  ])

  return (
    <div className="relative inline-block" style={{ width, height }}>
      <canvas
        ref={canvasRef}
        style={{
          width,
          height,
          cursor: isDragging ? "grabbing" : interactive ? "grab" : "default",
          borderRadius: "8px",
          border: "1px solid rgba(60, 140, 120, 0.2)",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      />
      {/* Tooltip overlay */}
      {tooltipInfo && (
        <div
          className="absolute pointer-events-none z-10"
          style={{
            left: tooltipInfo.x,
            top: tooltipInfo.y,
          }}
        >
          <div
            className="rounded-md px-3 py-2 shadow-lg border"
            style={{
              backgroundColor: "rgba(15, 20, 19, 0.95)",
              borderColor: "rgba(60, 140, 120, 0.4)",
              maxWidth: 260,
            }}
          >
            {tooltipInfo.text.map((line, i) => (
              <div
                key={i}
                className="text-xs font-mono"
                style={{
                  color: i === 0 ? COLORS.textBright : COLORS.text,
                  fontWeight: i === 0 ? 600 : 400,
                  marginTop: i === 0 ? 0 : 2,
                }}
              >
                {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drawing Functions
// ---------------------------------------------------------------------------

function drawGrid(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  thickness: number,
  canvasWidth: number,
  canvasHeight: number,
) {
  // Horizontal lines every 5mm
  for (let y = 0; y <= thickness * 1.2; y += 5) {
    const cy = vt.toCanvasY(y)
    if (cy < 0 || cy > canvasHeight) continue
    ctx.strokeStyle = y % 10 === 0 ? COLORS.gridLineMajor : COLORS.gridLine
    ctx.lineWidth = y % 10 === 0 ? 0.8 : 0.4
    ctx.beginPath()
    ctx.moveTo(0, cy)
    ctx.lineTo(canvasWidth, cy)
    ctx.stroke()
  }

  // Vertical lines every 10mm
  const halfView = canvasWidth / (2 * vt.scale) + 10
  for (let x = -Math.ceil(halfView / 10) * 10; x <= Math.ceil(halfView / 10) * 10; x += 10) {
    const cx = vt.toCanvasX(x)
    if (cx < 0 || cx > canvasWidth) continue
    ctx.strokeStyle = x === 0 ? COLORS.gridLineMajor : COLORS.gridLine
    ctx.lineWidth = x === 0 ? 1.0 : 0.4
    ctx.beginPath()
    ctx.moveTo(cx, 0)
    ctx.lineTo(cx, canvasHeight)
    ctx.stroke()
  }

  // Centerline label
  ctx.fillStyle = COLORS.textDim
  ctx.font = "9px monospace"
  ctx.textAlign = "center"
  ctx.fillText("CL", vt.toCanvasX(0), vt.toCanvasY(-2))
}

function drawPlate(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  profile: WeldProfile,
  canvasWidth: number,
) {
  const T = profile.thickness
  const halfPlate = canvasWidth / (2 * vt.scale) + 5

  // Plate fill
  ctx.fillStyle = COLORS.plate
  ctx.fillRect(
    vt.toCanvasX(-halfPlate),
    vt.toCanvasY(0),
    halfPlate * 2 * vt.scale,
    T * vt.scale,
  )

  // Top surface line (scanning surface)
  ctx.strokeStyle = COLORS.surfaceLine
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(-halfPlate), vt.toCanvasY(0))
  ctx.lineTo(vt.toCanvasX(halfPlate), vt.toCanvasY(0))
  ctx.stroke()

  // Bottom surface line
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(-halfPlate), vt.toCanvasY(T))
  ctx.lineTo(vt.toCanvasX(halfPlate), vt.toCanvasY(T))
  ctx.stroke()

  // Surface labels
  ctx.fillStyle = COLORS.textDim
  ctx.font = "9px monospace"
  ctx.textAlign = "right"
  ctx.fillText("Scan Surface", vt.toCanvasX(-halfPlate + 5) + 60, vt.toCanvasY(0) - 4)
  ctx.fillText("Back Wall", vt.toCanvasX(-halfPlate + 5) + 45, vt.toCanvasY(T) + 12)
}

function drawWeldProfile(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  profile: WeldProfile,
) {
  const outline = getWeldProfileOutline(profile)
  if (outline.length === 0) return

  // Weld fill region -- approximate as the area between bevel lines
  const bevels = getWeldBevelLines(profile)
  const T = profile.thickness

  // Draw filled weld body
  ctx.fillStyle = COLORS.weldFill
  ctx.beginPath()

  // Top: from left bevel top to right bevel top
  if (bevels.left.length >= 2 && bevels.right.length >= 2) {
    const leftTop = bevels.left[bevels.left.length - 1]
    const rightTop = bevels.right[bevels.right.length - 1]
    const leftBot = bevels.left[0]
    const rightBot = bevels.right[0]

    ctx.moveTo(vt.toCanvasX(leftTop.x), vt.toCanvasY(leftTop.y))

    // Cap arc
    ctx.lineTo(vt.toCanvasX(-profile.capWidth / 2), vt.toCanvasY(0))
    ctx.lineTo(vt.toCanvasX(-profile.capWidth / 2 + 3), vt.toCanvasY(-profile.capHeight))
    ctx.lineTo(vt.toCanvasX(0), vt.toCanvasY(-profile.capHeight * 0.8))
    ctx.lineTo(vt.toCanvasX(profile.capWidth / 2 - 3), vt.toCanvasY(-profile.capHeight))
    ctx.lineTo(vt.toCanvasX(profile.capWidth / 2), vt.toCanvasY(0))

    ctx.lineTo(vt.toCanvasX(rightTop.x), vt.toCanvasY(rightTop.y))

    // Right bevel down
    for (let i = bevels.right.length - 1; i >= 0; i--) {
      ctx.lineTo(vt.toCanvasX(bevels.right[i].x), vt.toCanvasY(bevels.right[i].y))
    }

    // Root
    ctx.lineTo(vt.toCanvasX(profile.rootGap / 2), vt.toCanvasY(T))
    if (profile.rootPenetration > 0) {
      ctx.lineTo(vt.toCanvasX(profile.rootGap / 4), vt.toCanvasY(T + profile.rootPenetration))
      ctx.lineTo(vt.toCanvasX(-profile.rootGap / 4), vt.toCanvasY(T + profile.rootPenetration))
    }
    ctx.lineTo(vt.toCanvasX(-profile.rootGap / 2), vt.toCanvasY(T))

    // Left bevel up
    for (const pt of bevels.left) {
      ctx.lineTo(vt.toCanvasX(pt.x), vt.toCanvasY(pt.y))
    }

    ctx.closePath()
    ctx.fill()
  }

  // Draw weld cap outline
  ctx.strokeStyle = COLORS.weldBorder
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(-profile.capWidth / 2), vt.toCanvasY(0))
  ctx.lineTo(vt.toCanvasX(-profile.capWidth / 2 + 3), vt.toCanvasY(-profile.capHeight))
  ctx.quadraticCurveTo(
    vt.toCanvasX(0),
    vt.toCanvasY(-profile.capHeight * 1.1),
    vt.toCanvasX(profile.capWidth / 2 - 3),
    vt.toCanvasY(-profile.capHeight),
  )
  ctx.lineTo(vt.toCanvasX(profile.capWidth / 2), vt.toCanvasY(0))
  ctx.stroke()

  // Root penetration
  if (profile.rootPenetration > 0.3) {
    ctx.strokeStyle = COLORS.weldBorder
    ctx.lineWidth = 1.0
    ctx.beginPath()
    ctx.moveTo(vt.toCanvasX(-profile.rootGap / 2 - 1), vt.toCanvasY(T))
    ctx.lineTo(vt.toCanvasX(-profile.rootGap / 4), vt.toCanvasY(T + profile.rootPenetration))
    ctx.quadraticCurveTo(
      vt.toCanvasX(0),
      vt.toCanvasY(T + profile.rootPenetration * 1.15),
      vt.toCanvasX(profile.rootGap / 4),
      vt.toCanvasY(T + profile.rootPenetration),
    )
    ctx.lineTo(vt.toCanvasX(profile.rootGap / 2 + 1), vt.toCanvasY(T))
    ctx.stroke()
  }
}

function drawBevelLines(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  profile: WeldProfile,
) {
  const bevels = getWeldBevelLines(profile)

  ctx.strokeStyle = COLORS.bevelLine
  ctx.lineWidth = 1.2
  ctx.setLineDash([4, 3])

  for (const side of [bevels.left, bevels.right]) {
    if (side.length < 2) continue
    ctx.beginPath()
    ctx.moveTo(vt.toCanvasX(side[0].x), vt.toCanvasY(side[0].y))
    for (let i = 1; i < side.length; i++) {
      ctx.lineTo(vt.toCanvasX(side[i].x), vt.toCanvasY(side[i].y))
    }
    ctx.stroke()
  }

  ctx.setLineDash([])
}

function drawHAZ(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  profile: WeldProfile,
  haz: HAZProperties,
) {
  const hazBoundary = getHAZBoundary(profile, haz)
  const bevels = getWeldBevelLines(profile)

  // Draw HAZ region on each side
  for (const [bevelSide, hazSide] of [
    [bevels.left, hazBoundary.left],
    [bevels.right, hazBoundary.right],
  ] as [{ x: number; y: number }[], { x: number; y: number }[]][]) {
    if (bevelSide.length < 2 || hazSide.length < 2) continue

    ctx.fillStyle = COLORS.hazFill
    ctx.beginPath()
    // Walk along bevel, then back along HAZ boundary
    ctx.moveTo(vt.toCanvasX(bevelSide[0].x), vt.toCanvasY(bevelSide[0].y))
    for (let i = 1; i < bevelSide.length; i++) {
      ctx.lineTo(vt.toCanvasX(bevelSide[i].x), vt.toCanvasY(bevelSide[i].y))
    }
    for (let i = hazSide.length - 1; i >= 0; i--) {
      ctx.lineTo(vt.toCanvasX(hazSide[i].x), vt.toCanvasY(hazSide[i].y))
    }
    ctx.closePath()
    ctx.fill()

    // HAZ boundary line
    ctx.strokeStyle = COLORS.hazBorder
    ctx.lineWidth = 0.8
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(vt.toCanvasX(hazSide[0].x), vt.toCanvasY(hazSide[0].y))
    for (let i = 1; i < hazSide.length; i++) {
      ctx.lineTo(vt.toCanvasX(hazSide[i].x), vt.toCanvasY(hazSide[i].y))
    }
    ctx.stroke()
    ctx.setLineDash([])
  }

  // HAZ label
  if (hazBoundary.right.length > 0) {
    const labelPt = hazBoundary.right[Math.floor(hazBoundary.right.length / 2)]
    ctx.fillStyle = COLORS.hazBorder
    ctx.font = "8px monospace"
    ctx.textAlign = "left"
    ctx.fillText("HAZ", vt.toCanvasX(labelPt.x) + 4, vt.toCanvasY(labelPt.y))
  }
}

function drawBeamPath(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  beamPath: { x: number; y: number }[],
) {
  if (beamPath.length < 2) return

  // Glow effect
  ctx.strokeStyle = COLORS.beamCenterGlow
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(beamPath[0].x), vt.toCanvasY(beamPath[0].y))
  for (let i = 1; i < beamPath.length; i++) {
    ctx.lineTo(vt.toCanvasX(beamPath[i].x), vt.toCanvasY(beamPath[i].y))
  }
  ctx.stroke()

  // Main beam line
  ctx.strokeStyle = COLORS.beamCenter
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(beamPath[0].x), vt.toCanvasY(beamPath[0].y))
  for (let i = 1; i < beamPath.length; i++) {
    ctx.lineTo(vt.toCanvasX(beamPath[i].x), vt.toCanvasY(beamPath[i].y))
  }
  ctx.stroke()

  // Arrowheads at each leg endpoint (skip the start point)
  for (let i = 1; i < beamPath.length; i++) {
    const from = beamPath[i - 1]
    const to = beamPath[i]
    const midX = (from.x + to.x) / 2
    const midY = (from.y + to.y) / 2
    const dx = to.x - from.x
    const dy = to.y - from.y
    const len = Math.sqrt(dx * dx + dy * dy)
    if (len < 1) continue

    const ux = dx / len
    const uy = dy / len
    const arrowSize = 4

    ctx.fillStyle = COLORS.beamCenter
    ctx.beginPath()
    ctx.moveTo(
      vt.toCanvasX(midX + ux * arrowSize),
      vt.toCanvasY(midY + uy * arrowSize),
    )
    ctx.lineTo(
      vt.toCanvasX(midX - ux * arrowSize - uy * arrowSize * 0.5),
      vt.toCanvasY(midY - uy * arrowSize + ux * arrowSize * 0.5),
    )
    ctx.lineTo(
      vt.toCanvasX(midX - ux * arrowSize + uy * arrowSize * 0.5),
      vt.toCanvasY(midY - uy * arrowSize - ux * arrowSize * 0.5),
    )
    ctx.closePath()
    ctx.fill()
  }

  // Leg labels
  ctx.fillStyle = COLORS.textDim
  ctx.font = "9px monospace"
  ctx.textAlign = "center"
  for (let i = 1; i < beamPath.length; i++) {
    const from = beamPath[i - 1]
    const to = beamPath[i]
    const midX = (from.x + to.x) / 2
    const midY = (from.y + to.y) / 2
    ctx.fillText(`Leg ${i}`, vt.toCanvasX(midX) - 15, vt.toCanvasY(midY))
  }
}

function drawBeamSpreadCone(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  cone: { left: { x: number; y: number }[]; right: { x: number; y: number }[] },
) {
  // Fill the beam cone area
  if (cone.left.length >= 2 && cone.right.length >= 2) {
    ctx.fillStyle = COLORS.beamSpread
    ctx.beginPath()

    // Forward along left edge
    ctx.moveTo(vt.toCanvasX(cone.left[0].x), vt.toCanvasY(cone.left[0].y))
    for (let i = 1; i < cone.left.length; i++) {
      ctx.lineTo(vt.toCanvasX(cone.left[i].x), vt.toCanvasY(cone.left[i].y))
    }

    // Back along right edge (reversed)
    for (let i = cone.right.length - 1; i >= 0; i--) {
      ctx.lineTo(vt.toCanvasX(cone.right[i].x), vt.toCanvasY(cone.right[i].y))
    }

    ctx.closePath()
    ctx.fill()

    // Cone border lines
    ctx.strokeStyle = COLORS.beamSpreadBorder
    ctx.lineWidth = 0.6
    ctx.setLineDash([3, 4])

    ctx.beginPath()
    ctx.moveTo(vt.toCanvasX(cone.left[0].x), vt.toCanvasY(cone.left[0].y))
    for (let i = 1; i < cone.left.length; i++) {
      ctx.lineTo(vt.toCanvasX(cone.left[i].x), vt.toCanvasY(cone.left[i].y))
    }
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(vt.toCanvasX(cone.right[0].x), vt.toCanvasY(cone.right[0].y))
    for (let i = 1; i < cone.right.length; i++) {
      ctx.lineTo(vt.toCanvasX(cone.right[i].x), vt.toCanvasY(cone.right[i].y))
    }
    ctx.stroke()

    ctx.setLineDash([])
  }
}

function drawSkipMarkers(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  skip: SkipGeometry,
  probeOffset: number,
  probeSide: "near" | "far",
  thickness: number,
) {
  const sign = probeSide === "far" ? -1 : 1
  const probeX = probeOffset * sign

  // Half-skip marker
  const halfSkipX = probeX - skip.halfSkip * sign
  ctx.strokeStyle = COLORS.skipMarker
  ctx.lineWidth = 1
  ctx.setLineDash([4, 3])
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(halfSkipX), vt.toCanvasY(-3))
  ctx.lineTo(vt.toCanvasX(halfSkipX), vt.toCanvasY(thickness + 5))
  ctx.stroke()

  // Half-skip label
  ctx.fillStyle = COLORS.skipText
  ctx.font = "8px monospace"
  ctx.textAlign = "center"
  ctx.fillText("\u00BD skip", vt.toCanvasX(halfSkipX), vt.toCanvasY(thickness + 8))

  // Full-skip marker
  const fullSkipX = probeX - skip.fullSkip * sign
  ctx.beginPath()
  ctx.moveTo(vt.toCanvasX(fullSkipX), vt.toCanvasY(-3))
  ctx.lineTo(vt.toCanvasX(fullSkipX), vt.toCanvasY(thickness + 5))
  ctx.stroke()
  ctx.fillText("Full skip", vt.toCanvasX(fullSkipX), vt.toCanvasY(thickness + 8))

  ctx.setLineDash([])

  // Dimensional arrow between probe and half-skip
  drawDimensionArrow(
    ctx,
    vt.toCanvasX(probeX),
    vt.toCanvasY(-6),
    vt.toCanvasX(halfSkipX),
    vt.toCanvasY(-6),
    `${skip.halfSkip.toFixed(1)}`,
    COLORS.dimensionLine,
  )
}

function drawDimensionArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  label: string,
  color: string,
) {
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 0.7
  ctx.font = "8px monospace"
  ctx.textAlign = "center"

  // Line
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()

  // Arrowheads
  const dx = x2 - x1
  const arrowLen = 4
  if (Math.abs(dx) > 20) {
    const dir = dx > 0 ? 1 : -1
    // Left arrowhead
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x1 + dir * arrowLen, y1 - 3)
    ctx.lineTo(x1 + dir * arrowLen, y1 + 3)
    ctx.closePath()
    ctx.fill()
    // Right arrowhead
    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(x2 - dir * arrowLen, y2 - 3)
    ctx.lineTo(x2 - dir * arrowLen, y2 + 3)
    ctx.closePath()
    ctx.fill()
  }

  // Label
  ctx.fillText(label, (x1 + x2) / 2, y1 - 4)
}

function drawFlaws(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  flawEchoes: { flaw: WeldFlaw; echo: ReturnType<typeof calculateFlawEchoAmplitude>; criteria: ReturnType<typeof evaluateAcceptanceCriteria> }[],
  hoveredFlawId: string | null,
) {
  for (const { flaw, echo, criteria } of flawEchoes) {
    const cx = vt.toCanvasX(flaw.offsetFromCenterline)
    const cy = vt.toCanvasY(flaw.depth)
    const hw = Math.max(3, (flaw.widthMm || flaw.heightMm) * vt.scale * 0.5)
    const hh = Math.max(3, flaw.heightMm * vt.scale * 0.5)

    const isHovered = flaw.id === hoveredFlawId

    // Determine flaw display color by acceptance result
    let flawColor = COLORS.evaluate
    if (criteria.disposition === "reject") flawColor = COLORS.reject
    else if (criteria.disposition === "accept") flawColor = COLORS.accept

    // Glow for hovered flaw
    if (isHovered) {
      ctx.shadowColor = flawColor
      ctx.shadowBlur = 12
    }

    // Draw flaw shape based on type
    switch (flaw.type) {
      case "porosity": {
        // Multiple small circles for porosity
        const numDots = Math.max(3, Math.min(8, Math.round(flaw.heightMm)))
        for (let i = 0; i < numDots; i++) {
          const angle = (2 * Math.PI * i) / numDots
          const r = hw * 0.6
          const dotX = cx + r * Math.cos(angle)
          const dotY = cy + r * Math.sin(angle) * (hh / hw)
          const dotR = Math.max(2, vt.scale * 0.8)

          ctx.fillStyle = echo.detectable
            ? flawColor
            : COLORS.flawUndetected
          ctx.beginPath()
          ctx.arc(dotX, dotY, dotR, 0, 2 * Math.PI)
          ctx.fill()
        }
        break
      }
      case "slag-inclusion": {
        // Irregular blob shape
        ctx.fillStyle = echo.detectable ? flawColor : COLORS.flawUndetected
        ctx.beginPath()
        ctx.ellipse(cx, cy, hw, hh, 0.3, 0, 2 * Math.PI)
        ctx.fill()
        ctx.strokeStyle = flawColor
        ctx.lineWidth = 0.8
        ctx.stroke()
        break
      }
      case "lack-of-fusion":
      case "lack-of-penetration":
      case "longitudinal-crack":
      case "transverse-crack":
      case "hot-crack":
      case "hydrogen-crack": {
        // Planar flaws: draw as lines/thin rectangles
        const tiltRad = flaw.tiltAngle * Math.PI / 180
        const halfLen = hh

        ctx.strokeStyle = echo.detectable ? flawColor : COLORS.flawUndetected
        ctx.lineWidth = isHovered ? 3 : 2
        ctx.beginPath()
        ctx.moveTo(
          cx - halfLen * Math.sin(tiltRad),
          cy - halfLen * Math.cos(tiltRad),
        )
        ctx.lineTo(
          cx + halfLen * Math.sin(tiltRad),
          cy + halfLen * Math.cos(tiltRad),
        )
        ctx.stroke()

        // Tip markers for cracks
        if (flaw.type.includes("crack")) {
          const tipR = 2
          ctx.fillStyle = flawColor
          ctx.beginPath()
          ctx.arc(
            cx - halfLen * Math.sin(tiltRad),
            cy - halfLen * Math.cos(tiltRad),
            tipR,
            0,
            2 * Math.PI,
          )
          ctx.fill()
          ctx.beginPath()
          ctx.arc(
            cx + halfLen * Math.sin(tiltRad),
            cy + halfLen * Math.cos(tiltRad),
            tipR,
            0,
            2 * Math.PI,
          )
          ctx.fill()
        }
        break
      }
      case "root-undercut":
      case "cap-undercut": {
        // Small notch shape
        ctx.strokeStyle = echo.detectable ? flawColor : COLORS.flawUndetected
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(cx - hw, cy)
        ctx.lineTo(cx, cy + hh)
        ctx.lineTo(cx + hw, cy)
        ctx.stroke()
        break
      }
      default: {
        // Generic marker
        ctx.fillStyle = echo.detectable ? flawColor : COLORS.flawUndetected
        ctx.beginPath()
        ctx.arc(cx, cy, Math.max(3, hw), 0, 2 * Math.PI)
        ctx.fill()
      }
    }

    // Clear shadow
    ctx.shadowBlur = 0

    // Flaw label
    if (isHovered || flaw.heightMm > 2) {
      ctx.fillStyle = COLORS.textDim
      ctx.font = "8px monospace"
      ctx.textAlign = "left"
      const shortName = flaw.type.split("-").map((s) => s[0].toUpperCase()).join("")
      ctx.fillText(shortName, cx + hw + 4, cy + 3)
    }

    // Detection indicator
    if (echo.detectable) {
      ctx.strokeStyle = flawColor
      ctx.lineWidth = 0.6
      ctx.setLineDash([2, 2])
      ctx.beginPath()
      ctx.arc(cx, cy, hw + 5, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }
}

function drawGeometricEchoes(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  echoes: GeometricEcho[],
) {
  for (const echo of echoes) {
    const cx = vt.toCanvasX(echo.surfaceOffset)
    const cy = vt.toCanvasY(echo.depth)

    ctx.strokeStyle = COLORS.geometricEcho
    ctx.lineWidth = 1
    ctx.setLineDash([2, 3])

    // Diamond marker
    const s = 5
    ctx.beginPath()
    ctx.moveTo(cx, cy - s)
    ctx.lineTo(cx + s, cy)
    ctx.lineTo(cx, cy + s)
    ctx.lineTo(cx - s, cy)
    ctx.closePath()
    ctx.stroke()

    // Label
    ctx.fillStyle = COLORS.geometricEcho
    ctx.font = "7px monospace"
    ctx.textAlign = "left"
    ctx.fillText(echo.source, cx + s + 3, cy + 3)

    ctx.setLineDash([])
  }
}

function drawDACOverlay(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  angleBeam: AngleBeamConfig,
  thickness: number,
  probeOffset: number,
  probeSide: "near" | "far",
) {
  // Draw DAC reference curve as distance-amplitude circles at key beam paths
  const sign = probeSide === "far" ? -1 : 1
  const cosAngle = Math.cos(angleBeam.refractedAngle * Math.PI / 180)
  const sinAngle = Math.sin(angleBeam.refractedAngle * Math.PI / 180)

  // Reference beam paths: 0.5 skip, 1 skip, 1.5 skip, 2 skip
  const refPaths = [
    thickness / cosAngle * 0.5,
    thickness / cosAngle,
    thickness / cosAngle * 1.5,
    thickness / cosAngle * 2,
  ]

  ctx.strokeStyle = COLORS.dacCurve
  ctx.lineWidth = 0.8
  ctx.setLineDash([6, 3])

  for (const path of refPaths) {
    // Calculate position of this reference point along the beam
    const surfDist = path * sinAngle
    const depth = path * cosAngle
    const adjustedDepth = depth > thickness ? 2 * thickness - depth : depth

    const x = vt.toCanvasX(probeOffset * sign - surfDist * sign)
    const y = vt.toCanvasY(adjustedDepth)

    // Draw reference level circle
    const refSize = 6
    ctx.beginPath()
    ctx.arc(x, y, refSize, 0, 2 * Math.PI)
    ctx.stroke()

    // Label
    ctx.fillStyle = COLORS.dacReference
    ctx.font = "7px monospace"
    ctx.textAlign = "center"
    ctx.fillText(`${path.toFixed(0)}`, x, y - refSize - 3)
  }

  // Connect the DAC reference points with a curve
  ctx.strokeStyle = COLORS.dacCurve
  ctx.lineWidth = 0.6
  ctx.beginPath()
  let first = true
  for (let bp = 5; bp <= thickness / cosAngle * 2.2; bp += 2) {
    const surfDist = bp * sinAngle
    const rawDepth = bp * cosAngle
    const adjustedDepth = rawDepth > thickness ? 2 * thickness - rawDepth : rawDepth
    if (adjustedDepth < 0) continue

    const x = vt.toCanvasX(probeOffset * sign - surfDist * sign)
    const y = vt.toCanvasY(adjustedDepth)

    if (first) {
      ctx.moveTo(x, y)
      first = false
    } else {
      ctx.lineTo(x, y)
    }
  }
  ctx.stroke()
  ctx.setLineDash([])

  // DAC label
  ctx.fillStyle = COLORS.dacReference
  ctx.font = "8px monospace"
  ctx.textAlign = "left"
  ctx.fillText("DAC", vt.toCanvasX(probeOffset * sign) + 10, vt.toCanvasY(-1))
}

function drawDetectedEcho(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  location: FlawLocationResult,
) {
  const cx = vt.toCanvasX(-location.offsetFromCenterline)
  const cy = vt.toCanvasY(location.depth)

  // Pulsing ring
  const time = Date.now() / 500
  const pulse = 0.5 + 0.5 * Math.sin(time)
  const radius = 8 + pulse * 5

  ctx.strokeStyle = `rgba(255, 100, 100, ${0.5 + pulse * 0.3})`
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI)
  ctx.stroke()

  // Crosshair
  const ch = 10
  ctx.strokeStyle = COLORS.flawDetected
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(cx - ch, cy)
  ctx.lineTo(cx + ch, cy)
  ctx.moveTo(cx, cy - ch)
  ctx.lineTo(cx, cy + ch)
  ctx.stroke()

  // Label
  ctx.fillStyle = COLORS.flawDetected
  ctx.font = "bold 9px monospace"
  ctx.textAlign = "left"
  ctx.fillText(
    `D=${location.depth.toFixed(1)} S=${location.surfaceDistance.toFixed(1)} BP=${location.soundPath.toFixed(1)}`,
    cx + ch + 4,
    cy - 2,
  )
  ctx.font = "8px monospace"
  ctx.fillText(
    `Leg ${location.leg}`,
    cx + ch + 4,
    cy + 10,
  )
}

function drawProbe(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  probeOffset: number,
  probeSide: "near" | "far",
  angleBeam: AngleBeamConfig,
  isDragging: boolean,
) {
  const sign = probeSide === "far" ? -1 : 1
  const probeX = vt.toCanvasX(probeOffset * sign)
  const surfaceY = vt.toCanvasY(0)
  const probeHeight = 20
  const probeWidth = 24

  // Wedge body
  ctx.fillStyle = isDragging ? "rgba(200, 180, 100, 0.8)" : COLORS.probeWedge
  ctx.strokeStyle = COLORS.probe
  ctx.lineWidth = 1.2

  // Angled wedge shape
  const wedgeAngleRad = angleBeam.wedgeAngle * Math.PI / 180
  const wedgeShift = probeHeight * Math.tan(wedgeAngleRad) * 0.5

  ctx.beginPath()
  ctx.moveTo(probeX - probeWidth / 2 * sign, surfaceY)
  ctx.lineTo(probeX - probeWidth / 2 * sign - wedgeShift * sign, surfaceY - probeHeight)
  ctx.lineTo(probeX + probeWidth / 2 * sign - wedgeShift * sign, surfaceY - probeHeight)
  ctx.lineTo(probeX + probeWidth / 2 * sign, surfaceY)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // Index point marker (where beam exits into material)
  ctx.fillStyle = COLORS.beamCenter
  ctx.beginPath()
  ctx.arc(probeX, surfaceY, 3, 0, 2 * Math.PI)
  ctx.fill()

  // Label
  ctx.fillStyle = isDragging ? COLORS.textBright : COLORS.text
  ctx.font = "bold 9px monospace"
  ctx.textAlign = "center"
  ctx.fillText(`${angleBeam.refractedAngle.toFixed(0)}\u00B0`, probeX, surfaceY - probeHeight - 6)

  // Offset label
  ctx.font = "8px monospace"
  ctx.fillStyle = COLORS.textDim
  ctx.fillText(`${probeOffset.toFixed(1)}mm`, probeX, surfaceY - probeHeight - 16)

  // Drag hint
  if (isDragging) {
    ctx.fillStyle = COLORS.textBright
    ctx.font = "8px monospace"
    ctx.fillText("Drag to move", probeX, surfaceY - probeHeight - 26)
  }
}

function drawDepthScale(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  thickness: number,
) {
  ctx.fillStyle = COLORS.textDim
  ctx.font = "8px monospace"
  ctx.textAlign = "right"

  for (let y = 0; y <= thickness; y += 5) {
    const cy = vt.toCanvasY(y)
    ctx.fillText(`${y}`, vt.toCanvasX(0) - (vt.scale * thickness / 2 + 30), cy + 3)

    // Small tick
    ctx.strokeStyle = COLORS.dimensionLine
    ctx.lineWidth = 0.5
    ctx.beginPath()
    ctx.moveTo(vt.toCanvasX(0) - (vt.scale * thickness / 2 + 25), cy)
    ctx.lineTo(vt.toCanvasX(0) - (vt.scale * thickness / 2 + 20), cy)
    ctx.stroke()
  }

  // Depth label
  ctx.save()
  ctx.translate(vt.toCanvasX(0) - (vt.scale * thickness / 2 + 42), vt.toCanvasY(thickness / 2))
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = "center"
  ctx.fillStyle = COLORS.textDim
  ctx.font = "9px monospace"
  ctx.fillText("Depth (mm)", 0, 0)
  ctx.restore()
}

function drawSurfaceScale(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  thickness: number,
  canvasWidth: number,
  canvasHeight: number,
) {
  const scaleY = canvasHeight - 12
  const halfViewMm = canvasWidth / (2 * vt.scale)

  ctx.fillStyle = COLORS.textDim
  ctx.font = "8px monospace"
  ctx.textAlign = "center"

  for (let x = -Math.floor(halfViewMm / 10) * 10; x <= Math.floor(halfViewMm / 10) * 10; x += 10) {
    const cx = vt.toCanvasX(x)
    if (cx < 30 || cx > canvasWidth - 30) continue

    ctx.fillText(`${x}`, cx, scaleY)

    ctx.strokeStyle = COLORS.dimensionLine
    ctx.lineWidth = 0.5
    ctx.beginPath()
    ctx.moveTo(cx, scaleY - 12)
    ctx.lineTo(cx, scaleY - 8)
    ctx.stroke()
  }

  // Label
  ctx.fillText("Surface Distance (mm)", canvasWidth / 2, scaleY + 10)
}

function drawScanGuide(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  patterns: ScanPattern[],
  skip: SkipGeometry,
  thickness: number,
) {
  // Draw recommended scan range on the surface
  if (patterns.length === 0) return
  const primary = patterns[0]

  const surfaceY = vt.toCanvasY(-1)

  // Scan range highlight
  ctx.fillStyle = COLORS.scanGuide
  const x1 = vt.toCanvasX(primary.minOffset)
  const x2 = vt.toCanvasX(primary.maxOffset)
  ctx.fillRect(x1, surfaceY - 8, x2 - x1, 6)

  // Also show far side
  const x3 = vt.toCanvasX(-primary.maxOffset)
  const x4 = vt.toCanvasX(-primary.minOffset)
  ctx.fillRect(x3, surfaceY - 8, x4 - x3, 6)

  // Arrow showing scan direction
  ctx.strokeStyle = COLORS.scanGuideArrow
  ctx.lineWidth = 1
  ctx.setLineDash([3, 2])

  // Near side arrow
  const midX = (x1 + x2) / 2
  ctx.beginPath()
  ctx.moveTo(x1 + 5, surfaceY - 5)
  ctx.lineTo(x2 - 5, surfaceY - 5)
  ctx.stroke()
  // Arrowhead
  ctx.beginPath()
  ctx.moveTo(x2 - 5, surfaceY - 5)
  ctx.lineTo(x2 - 10, surfaceY - 8)
  ctx.moveTo(x2 - 5, surfaceY - 5)
  ctx.lineTo(x2 - 10, surfaceY - 2)
  ctx.stroke()

  // Far side arrow
  ctx.beginPath()
  ctx.moveTo(x4 - 5, surfaceY - 5)
  ctx.lineTo(x3 + 5, surfaceY - 5)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x3 + 5, surfaceY - 5)
  ctx.lineTo(x3 + 10, surfaceY - 8)
  ctx.moveTo(x3 + 5, surfaceY - 5)
  ctx.lineTo(x3 + 10, surfaceY - 2)
  ctx.stroke()

  ctx.setLineDash([])

  // Labels
  ctx.fillStyle = COLORS.scanGuideArrow
  ctx.font = "7px monospace"
  ctx.textAlign = "center"
  ctx.fillText("Scan Range (Near)", midX, surfaceY - 12)
  ctx.fillText("Scan Range (Far)", (x3 + x4) / 2, surfaceY - 12)
}

function drawCoverage(
  ctx: CanvasRenderingContext2D,
  vt: ViewTransform,
  scanHistory: WeldScanPosition[],
  angleBeam: AngleBeamConfig,
  profile: WeldProfile,
) {
  // Simple coverage: for each historical scan position, draw a semi-transparent
  // band showing the beam path coverage
  const angleRad = angleBeam.refractedAngle * Math.PI / 180
  const beamSpreadRad = angleBeam.beamSpreadHalfAngle * Math.PI / 180
  const T = profile.thickness

  ctx.globalAlpha = 0.08
  ctx.fillStyle = COLORS.coverageFull

  for (const pos of scanHistory) {
    const sign = pos.side === "far" ? -1 : 1
    const probeX = pos.probeOffset * sign

    // Draw beam coverage area for each scan position
    const beamPoints = calculateBeamPathPoints(probeX, angleBeam.refractedAngle, T, 2)
    const cone = calculateBeamSpreadCone(probeX, angleBeam.refractedAngle, angleBeam.beamSpreadHalfAngle, T, 2)

    if (cone.left.length >= 2 && cone.right.length >= 2) {
      ctx.beginPath()
      ctx.moveTo(vt.toCanvasX(cone.left[0].x), vt.toCanvasY(cone.left[0].y))
      for (let i = 1; i < cone.left.length; i++) {
        ctx.lineTo(vt.toCanvasX(cone.left[i].x), vt.toCanvasY(cone.left[i].y))
      }
      for (let i = cone.right.length - 1; i >= 0; i--) {
        ctx.lineTo(vt.toCanvasX(cone.right[i].x), vt.toCanvasY(cone.right[i].y))
      }
      ctx.closePath()
      ctx.fill()
    }
  }

  ctx.globalAlpha = 1.0
}

function drawLegend(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  showFlaws: boolean,
  showHAZ: boolean,
  showBeamSpread: boolean,
) {
  const legendX = canvasWidth - 130
  let legendY = 12
  const lineHeight = 13

  ctx.font = "8px monospace"
  ctx.textAlign = "left"

  const items: { color: string; label: string }[] = [
    { color: COLORS.beamCenter, label: "Beam Path" },
  ]

  if (showBeamSpread) {
    items.push({ color: COLORS.beamSpreadBorder, label: "Beam Spread" })
  }
  if (showHAZ) {
    items.push({ color: COLORS.hazBorder, label: "HAZ" })
  }
  if (showFlaws) {
    items.push({ color: COLORS.reject, label: "Reject" })
    items.push({ color: COLORS.evaluate, label: "Evaluate" })
    items.push({ color: COLORS.accept, label: "Accept" })
  }
  items.push({ color: COLORS.bevelLine, label: "Fusion Line" })
  items.push({ color: COLORS.skipMarker, label: "Skip Distance" })

  // Background
  ctx.fillStyle = "rgba(10, 14, 13, 0.85)"
  ctx.fillRect(legendX - 6, legendY - 8, 130, items.length * lineHeight + 10)
  ctx.strokeStyle = "rgba(60, 140, 120, 0.2)"
  ctx.lineWidth = 0.5
  ctx.strokeRect(legendX - 6, legendY - 8, 130, items.length * lineHeight + 10)

  for (const item of items) {
    // Color swatch
    ctx.fillStyle = item.color
    ctx.fillRect(legendX, legendY, 10, 3)

    // Label
    ctx.fillStyle = COLORS.textDim
    ctx.fillText(item.label, legendX + 15, legendY + 4)
    legendY += lineHeight
  }
}

// ---------------------------------------------------------------------------
// Default Export for Convenience
// ---------------------------------------------------------------------------

export default WeldOverlay
