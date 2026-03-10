"use client"

// ---------------------------------------------------------------------------
// screen-overlay.tsx — LCD screen overlays for calibration, parameter menus,
// probe selection, and quick-status display. Renders INSIDE the instrument
// screen on top of the A-scan. Controlled by `activeFunction` state.
// ---------------------------------------------------------------------------

import {
  type ActiveFunction,
  type SetupSub,
  type CalState,
  type CalBlock,
  type Param,
  TRANSDUCER_PRESETS,
  clamp,
  fmt,
} from "@/lib/thickness-types"

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface ScreenOverlayProps {
  activeFunction: Exclude<ActiveFunction, null>
  setupSub: SetupSub

  // Calibration state
  calState: CalState
  calBlock: CalBlock
  calStepHighlight: number | null
  calInstruction: string

  // Calibration actions
  onGainDown: () => void
  onGainUp: () => void
  onExitCal: () => void

  // Current measurement state for status display
  gain: number
  range: number
  velocity: number
  prf: number
  modeLabel: string

  // Parameter panel
  params: Param[]
  paramIdx: number
  onParamClose: () => void

  // Echo state for calibration
  echoStable: boolean
  echoDetected: boolean
  currentAmpPct: number

  // Units
  units: "mm" | "in"

  // Display helpers
  toDisplay: (mm: number) => number
  fmt: (val: number, dec: number) => string
  decimals: number
}

// ---------------------------------------------------------------------------
// CalBlockSVG — proportional cross-section of the calibration block
// ---------------------------------------------------------------------------

function CalBlockSVG({
  block,
  activeStep,
  units,
}: {
  block: CalBlock
  activeStep: number | null
  units: "mm" | "in"
}) {
  const maxThk = Math.max(...block.steps.map((s) => s.thicknessMm))
  const isTipsey = block.id === "tipsey"
  const svgW = isTipsey ? 320 : 260
  const svgH = isTipsey ? 90 : 80
  const gap = isTipsey ? 12 : 4
  const stepW = Math.min(40, (svgW - 20) / block.steps.length - gap)
  const baseY = svgH - 18

  const halfCount = isTipsey ? block.steps.length / 2 : block.steps.length
  const groupGap = isTipsey ? 16 : 0
  const totalW = block.steps.length * (stepW + 4) - 4 + groupGap
  const offsetX = (svgW - totalW) / 2

  return (
    <svg width={svgW} height={svgH} className="mx-auto">
      {block.steps.map((step, i) => {
        const groupOffset = isTipsey && i >= halfCount ? groupGap : 0
        const x = offsetX + i * (stepW + 4) + groupOffset
        const h = Math.max(6, (step.thicknessMm / maxThk) * (baseY - 8))
        const y = baseY - h
        const isActive = i === activeStep

        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={stepW}
              height={h}
              rx={2}
              fill={isActive ? "var(--inst-accent-15)" : "var(--inst-bg-alt)"}
              stroke={isActive ? "var(--inst-accent)" : "var(--inst-border)"}
              strokeWidth={isActive ? 2 : 1}
            />
            {isActive && (
              <circle
                cx={x + stepW / 2}
                cy={y + h / 2}
                r={3}
                fill="var(--inst-accent)"
              >
                <animate
                  attributeName="opacity"
                  values="1;0.3;1"
                  dur="1.2s"
                  repeatCount="indefinite"
                />
              </circle>
            )}
            <text
              x={x + stepW / 2}
              y={baseY + 12}
              textAnchor="middle"
              className="text-[7px]"
              fill={isActive ? "var(--inst-accent)" : "var(--inst-text-muted)"}
              fontFamily="monospace"
            >
              {step.label}
            </text>
          </g>
        )
      })}
      {/* Tipsey divider line + side labels */}
      {isTipsey &&
        (() => {
          const dividerX =
            offsetX + halfCount * (stepW + 4) - 2 + groupGap / 2
          const inchCenter =
            offsetX + (halfCount * (stepW + 4) - 4) / 2
          const mmCenter =
            offsetX +
            halfCount * (stepW + 4) +
            groupGap +
            (halfCount * (stepW + 4) - 4) / 2
          return (
            <>
              <line
                x1={dividerX}
                y1={4}
                x2={dividerX}
                y2={baseY}
                stroke="var(--inst-border)"
                strokeWidth={1}
                strokeDasharray="3,2"
              />
              <text
                x={inchCenter}
                y={10}
                textAnchor="middle"
                fill="var(--inst-text-muted)"
                fontFamily="monospace"
                className="text-[7px]"
              >
                REGULAR (in)
              </text>
              <text
                x={mmCenter}
                y={10}
                textAnchor="middle"
                fill="var(--inst-text-muted)"
                fontFamily="monospace"
                className="text-[7px]"
              >
                FLIPPED (mm)
              </text>
            </>
          )
        })()}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// CalValue — calibration result cell (label + value or "---")
// ---------------------------------------------------------------------------

function CalValue({
  label,
  value,
  unit,
  dec,
}: {
  label: string
  value: number | null
  unit: string
  dec: number
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--inst-text-muted)]">{label}:</span>
      <span className="text-[var(--inst-text-secondary)] font-bold tabular-nums">
        {value != null ? value.toFixed(dec) : "---"}
        <span className="text-[var(--inst-text-muted)] ml-0.5">{unit}</span>
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// QuickParam — small status cell (label on top, value below)
// ---------------------------------------------------------------------------

function QuickParam({
  label,
  value,
  unit,
}: {
  label: string
  value: string
  unit?: string
}) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[10px] text-[var(--inst-text-muted)] uppercase tracking-wider">
        {label}
      </span>
      <span className="text-sm text-[var(--inst-text)] font-bold tabular-nums">
        {value}
        {unit && (
          <span className="text-[10px] text-[var(--inst-text-muted)] ml-0.5">
            {unit}
          </span>
        )}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mapping from ActiveFunction cal modes to breadcrumb labels
// ---------------------------------------------------------------------------

const CAL_MODE_LABELS: Record<string, string> = {
  CAL_SELECT_BLOCK: "SELECT BLOCK",
  CAL_DO_ZERO: "DO ZERO",
  CAL_VEL: "CAL VEL",
  CAL_ZERO: "CAL ZERO",
  CAL_DONE: "COMPLETE",
}

// ---------------------------------------------------------------------------
// CalibrationOverlay — multi-step calibration workflow
// ---------------------------------------------------------------------------

function CalibrationOverlay(props: ScreenOverlayProps) {
  const {
    activeFunction,
    calState,
    calBlock,
    calStepHighlight,
    calInstruction,
    onGainDown,
    onGainUp,
    onExitCal,
    gain,
    echoStable,
    echoDetected,
    currentAmpPct,
    units,
    toDisplay,
    decimals,
  } = props

  const fmtFn = props.fmt
  const unitLabel = units === "in" ? "in" : "mm"
  const velUnit = units === "in" ? "in/\u00B5s" : "m/s"
  const velDec = units === "in" ? 4 : 0

  const isActiveStep =
    activeFunction !== "CAL_SELECT_BLOCK" && activeFunction !== "CAL_DONE"

  // Derive thickness display values for the active step
  const getThkLabel = (): string => {
    if (activeFunction === "CAL_DO_ZERO") {
      return calState.captureTarget === "thin" ? "THIN THK" : "THICK THK"
    }
    if (activeFunction === "CAL_VEL") return "VEL THK"
    return "ZERO THK"
  }

  const getEditableThk = (): number => {
    switch (activeFunction) {
      case "CAL_DO_ZERO":
        return calState.captureTarget === "thin"
          ? calState.zeroThinThk
          : calState.zeroThickThk
      case "CAL_VEL":
        return calState.velThk
      case "CAL_ZERO":
        return calState.calZeroThk
      default:
        return 0
    }
  }

  const thkMm = getEditableThk()
  const thkDisplay = units === "in" ? thkMm / 25.4 : thkMm
  const thkDec = units === "in" ? 4 : 2

  // Active step label from block steps
  const stepLabel =
    calStepHighlight != null && calBlock.steps[calStepHighlight]
      ? `Step ${calStepHighlight + 1}: ${calBlock.steps[calStepHighlight]!.label}`
      : ""

  return (
    <div className="absolute inset-0 flex flex-col bg-[var(--ut-display-bg)]/95 rounded-lg border border-[var(--inst-border)] overflow-hidden z-20">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]">
        <span className="text-xs text-[var(--inst-accent)] font-bold tracking-wider">
          CALIBRATION
          {activeFunction !== "CAL_SELECT_BLOCK"
            ? ` > ${CAL_MODE_LABELS[activeFunction] ?? ""}`
            : ""}
        </span>
        <button
          onClick={onExitCal}
          className="text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold"
        >
          {"\u2715"} EXIT
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        {/* Gain control row */}
        <div className="flex items-center justify-between bg-[var(--inst-bg-alt)] rounded px-3 py-1.5">
          <span className="text-[11px] text-[var(--inst-text-muted)] font-bold">
            GAIN
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onGainDown}
              className="w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold"
            >
              {"\u2212"}
            </button>
            <span className="text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums w-14 text-center">
              {fmtFn(gain, 1)}{" "}
              <span className="text-[10px] text-[var(--inst-text-muted)]">
                dB
              </span>
            </span>
            <button
              onClick={onGainUp}
              className="w-6 h-6 flex items-center justify-center rounded bg-[var(--inst-bg-panel)] border border-[var(--inst-border)] text-[var(--inst-text)] hover:bg-[var(--inst-hover)] hover:text-[var(--inst-accent)] text-xs font-bold"
            >
              +
            </button>
          </div>
        </div>

        {/* Block name */}
        <div className="text-xs text-[var(--inst-text-muted)]">
          Block:{" "}
          <span className="text-[var(--inst-text-secondary)] font-bold">
            {calBlock.name}
          </span>
        </div>

        {/* SVG Block Visualization */}
        <CalBlockSVG
          block={calBlock}
          activeStep={calStepHighlight}
          units={units}
        />

        {/* Active step indicator + editable thickness */}
        {isActiveStep && (
          <div className="space-y-1">
            {stepLabel && (
              <div className="text-[10px] text-[var(--inst-text-muted)] px-1">
                {"\u25B6"} {stepLabel}{" "}
                <span className="text-[var(--inst-text-secondary)]">
                  ({"\u2191\u2193"} to change)
                </span>
              </div>
            )}
            <div className="flex items-center justify-between bg-[var(--inst-accent-10)] rounded px-3 py-1.5 border border-[var(--inst-accent-border)]">
              <span className="text-[11px] text-[var(--inst-accent)] font-bold">
                {getThkLabel()}
              </span>
              <div className="flex items-center gap-1">
                <span className="text-sm text-[var(--inst-accent-bright)] font-bold tabular-nums">
                  {fmtFn(thkDisplay, thkDec)}
                </span>
                <span className="text-[10px] text-[var(--inst-text-muted)]">
                  {unitLabel}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Instruction text */}
        <div className="text-xs text-[var(--inst-text)] leading-relaxed">
          {calInstruction}
        </div>

        {/* Echo stability status */}
        {isActiveStep && (
          <div className="flex items-center gap-4 text-[11px]">
            <span className="text-[var(--inst-text-muted)]">
              Echo:
              <span
                className={`ml-1 font-bold ${
                  echoStable && echoDetected
                    ? "text-[var(--inst-accent)]"
                    : echoDetected
                      ? "text-[var(--inst-warning)]"
                      : "text-[var(--inst-readout-los)]"
                }`}
              >
                {echoStable && echoDetected
                  ? "STABLE"
                  : echoDetected
                    ? "UNSTABLE"
                    : "NO ECHO"}
              </span>
              {echoStable && echoDetected && (
                <span className="ml-1 text-[var(--inst-accent)]">
                  {"\u25CF"}
                </span>
              )}
            </span>
            <span className="text-[var(--inst-text-muted)]">
              Amp:{" "}
              {currentAmpPct > 110 ? (
                <span className="text-[var(--inst-error)] font-bold">OL</span>
              ) : (
                <span className="text-[var(--inst-text-secondary)]">
                  {fmtFn(clamp(currentAmpPct, 0, 110), 0)}%
                </span>
              )}
            </span>
          </div>
        )}

        {/* Captured values grid */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
          {activeFunction === "CAL_DO_ZERO" && (
            <>
              <CalValue
                label="Thin Thk"
                value={
                  units === "in"
                    ? calState.zeroThinThk / 25.4
                    : calState.zeroThinThk
                }
                unit={unitLabel}
                dec={units === "in" ? 4 : 2}
              />
              <CalValue
                label="Thick Thk"
                value={
                  units === "in"
                    ? calState.zeroThickThk / 25.4
                    : calState.zeroThickThk
                }
                unit={unitLabel}
                dec={units === "in" ? 4 : 2}
              />
              <CalValue
                label="Thin TOF"
                value={calState.zeroThinTOF}
                unit={"\u00B5s"}
                dec={3}
              />
              <CalValue
                label="Thick TOF"
                value={calState.zeroThickTOF}
                unit={"\u00B5s"}
                dec={3}
              />
            </>
          )}
          {activeFunction === "CAL_DONE" && (
            <>
              <CalValue
                label="Thin Step"
                value={
                  units === "in"
                    ? calState.zeroThinThk / 25.4
                    : calState.zeroThinThk
                }
                unit={unitLabel}
                dec={units === "in" ? 4 : 2}
              />
              <CalValue
                label="Thick Step"
                value={
                  units === "in"
                    ? calState.zeroThickThk / 25.4
                    : calState.zeroThickThk
                }
                unit={unitLabel}
                dec={units === "in" ? 4 : 2}
              />
            </>
          )}
          <CalValue
            label="Probe Delay"
            value={calState.computedProbeDelay}
            unit={"\u00B5s"}
            dec={3}
          />
          <CalValue
            label="Velocity"
            value={
              calState.computedVelocity != null
                ? units === "in"
                  ? calState.computedVelocity / 25400
                  : calState.computedVelocity
                : null
            }
            unit={velUnit}
            dec={velDec}
          />
          {(activeFunction === "CAL_ZERO" || activeFunction === "CAL_DONE") && (
            <CalValue
              label="Zero Offset"
              value={
                calState.computedZeroOffset != null
                  ? toDisplay(calState.computedZeroOffset)
                  : null
              }
              unit={unitLabel}
              dec={decimals}
            />
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ParameterOverlay — menu-driven parameter list with selection highlight
// ---------------------------------------------------------------------------

function ParameterOverlay(props: ScreenOverlayProps) {
  const { activeFunction, setupSub, params, paramIdx, onParamClose } = props

  const breadcrumb = setupSub
    ? `SETUP > ${setupSub.toUpperCase()}`
    : activeFunction

  return (
    <div className="absolute inset-0 flex flex-col bg-[var(--ut-display-bg)]/95 rounded-lg border border-[var(--inst-border)] overflow-hidden z-20">
      {/* Breadcrumb header */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]">
        <span className="text-xs text-[var(--inst-accent)] font-bold tracking-wider">
          {breadcrumb}
        </span>
        <button
          onClick={onParamClose}
          className="text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold"
        >
          {setupSub ? "\u2190 BACK" : "\u2715 CLOSE"}
        </button>
      </div>

      {/* Parameter rows */}
      <div className="flex-1 overflow-y-auto">
        {params.map((p, i) => (
          <div
            key={p.label}
            className={`flex items-center justify-between px-4 py-2 cursor-pointer transition-colors border-l-3 ${
              i === paramIdx
                ? "bg-[var(--inst-accent-10)] border-l-[var(--inst-accent)] text-[var(--inst-accent-bright)]"
                : "border-l-transparent text-[var(--inst-text-secondary)] hover:bg-[var(--inst-hover)]"
            }`}
          >
            <span className="text-sm font-medium">{p.label}</span>
            <div className="flex items-center gap-2">
              {i === paramIdx && (
                <span className="text-xs text-[var(--inst-text-muted)]">
                  {"\u25C0"} {"\u25B6"}
                </span>
              )}
              <span className="text-sm font-bold tabular-nums">{p.value}</span>
              {p.unit && (
                <span className="text-xs text-[var(--inst-text-muted)]">
                  {p.unit}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ProbeListOverlay — transducer recall / probe selection list
// ---------------------------------------------------------------------------

function ProbeListOverlay(props: ScreenOverlayProps) {
  const { onParamClose, paramIdx } = props

  return (
    <div className="absolute inset-0 flex flex-col bg-[var(--ut-display-bg)]/95 rounded-lg border border-[var(--inst-border)] overflow-hidden z-20">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-[var(--inst-bg-header)] border-b border-[var(--inst-border)]">
        <span className="text-xs text-[var(--inst-accent)] font-bold tracking-wider">
          XDCR RECALL
        </span>
        <button
          onClick={onParamClose}
          className="text-xs text-[var(--inst-text-muted)] hover:text-[var(--inst-accent)] px-2 py-0.5 rounded hover:bg-[var(--inst-hover)] font-bold"
        >
          {"\u2715"} CLOSE
        </button>
      </div>

      {/* Probe list */}
      <div className="flex-1 overflow-y-auto">
        {TRANSDUCER_PRESETS.map((probe, i) => (
          <div
            key={probe.name}
            className={`flex items-center justify-between px-4 py-2 cursor-pointer transition-colors border-l-3 ${
              i === paramIdx
                ? "bg-[var(--inst-accent-10)] border-l-[var(--inst-accent)] text-[var(--inst-accent-bright)]"
                : "border-l-transparent text-[var(--inst-text-secondary)] hover:bg-[var(--inst-hover)]"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">{probe.name}</span>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                  probe.isDual
                    ? "bg-[var(--inst-accent-10)] text-[var(--inst-accent)]"
                    : "bg-[var(--inst-bg-alt)] text-[var(--inst-text-muted)]"
                }`}
              >
                {probe.isDual ? "DUAL" : "SE"}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="text-[var(--inst-text-muted)]">
                {probe.config.frequency} <span className="text-[9px]">MHz</span>
              </span>
              <span className="text-[var(--inst-text-muted)]">
                {"\u00D8"}{probe.config.elementSize}{" "}
                <span className="text-[9px]">mm</span>
              </span>
              {i === paramIdx && (
                <span className="text-xs text-[var(--inst-text-muted)]">
                  ENTER{"\u21B5"}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// QuickStatusOverlay — gain, range, velocity, PRF, mode (when idle)
// ---------------------------------------------------------------------------

export function QuickStatusOverlay(props: ScreenOverlayProps) {
  const { gain, range, velocity, prf, modeLabel, units, toDisplay } = props
  const fmtFn = props.fmt

  const unitLabel = units === "in" ? "in" : "mm"
  const rangeDec = units === "in" ? 2 : 0
  const velUnit = units === "in" ? "in/\u00B5s" : "m/s"
  const velDec = units === "in" ? 4 : 0
  const velDisplay = units === "in" ? velocity / 25400 : velocity

  return (
    <div className="absolute bottom-0 left-0 right-0 bg-[var(--inst-bg-panel)]/90 border-t border-[var(--inst-border)] px-4 py-2 z-10">
      <div className="grid grid-cols-5 gap-3 text-center">
        <QuickParam label="Gain" value={fmtFn(gain, 1)} unit="dB" />
        <QuickParam
          label="Range"
          value={fmtFn(toDisplay(range), rangeDec)}
          unit={unitLabel}
        />
        <QuickParam label="Vel" value={fmtFn(velDisplay, velDec)} unit={velUnit} />
        <QuickParam label="PRF" value={fmtFn(prf, 0)} unit="Hz" />
        <QuickParam label="Mode" value={modeLabel} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ScreenOverlay — top-level conditional router
// ---------------------------------------------------------------------------

export function ScreenOverlay(props: ScreenOverlayProps) {
  const { activeFunction } = props

  // Calibration modes
  if (activeFunction.startsWith("CAL_")) {
    return <CalibrationOverlay {...props} />
  }

  // Parameter menus (GAIN, RANGE, PULSER, RCVR, BEAM, SETUP, DISPLAY, WAVE_ADJ, ALARM)
  if (activeFunction && props.params.length > 0) {
    return <ParameterOverlay {...props} />
  }

  // XDCR RECALL — probe selection list
  if (activeFunction === "XDCR_RECALL") {
    return <ProbeListOverlay {...props} />
  }

  // No overlay needed
  return null
}
