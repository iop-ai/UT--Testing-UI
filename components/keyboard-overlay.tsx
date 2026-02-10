"use client"

import { useEffect, useRef } from "react"
import {
  type ActiveControl,
  type GateSubMode,
  type ShortcutDef,
  SHORTCUT_DEFINITIONS,
} from "@/hooks/use-keyboard-controls"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface KeyboardOverlayProps {
  /** Whether the full overlay panel is visible */
  visible: boolean
  /** Dismiss the overlay */
  onDismiss: () => void
  /** Toggle the overlay open/closed (used by compact bar button) */
  onToggle: () => void
  /** Currently active control for highlighting */
  activeControl: ActiveControl
  /** Gate sub-mode for additional context */
  gateSubMode: GateSubMode
  /** Last action description for the compact bar */
  lastAction: string
  /** Timestamp of last action for fade timing */
  lastActionTime: number
}

// ---------------------------------------------------------------------------
// Group metadata
// ---------------------------------------------------------------------------

const GROUP_META: Record<
  ShortcutDef["group"],
  { label: string; color: string; activeControls: ActiveControl[] }
> = {
  gain: {
    label: "Gain",
    color: "text-emerald-400",
    activeControls: ["gain"],
  },
  range: {
    label: "Range",
    color: "text-sky-400",
    activeControls: ["range"],
  },
  delay: {
    label: "Delay",
    color: "text-violet-400",
    activeControls: ["delay"],
  },
  gate: {
    label: "Gates",
    color: "text-amber-400",
    activeControls: ["gate-a", "gate-b"],
  },
  display: {
    label: "Display",
    color: "text-rose-400",
    activeControls: [],
  },
  measurement: {
    label: "Measurement",
    color: "text-cyan-400",
    activeControls: [],
  },
  navigation: {
    label: "Navigation",
    color: "text-zinc-400",
    activeControls: [],
  },
}

const GROUP_ORDER: ShortcutDef["group"][] = [
  "gain",
  "range",
  "delay",
  "gate",
  "display",
  "measurement",
  "navigation",
]

// ---------------------------------------------------------------------------
// Key badge component
// ---------------------------------------------------------------------------

function KeyBadge({ label }: { label: string }) {
  // Split compound keys like "Shift+Up" into modifier + key
  const parts = label.split("+")
  return (
    <span className="inline-flex items-center gap-0.5">
      {parts.map((part, i) => (
        <kbd
          key={i}
          className="inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded border border-zinc-600 bg-zinc-800 text-zinc-200 text-[11px] font-mono font-medium shadow-[0_1px_0_1px_rgba(0,0,0,0.3)] leading-none"
        >
          {part}
        </kbd>
      ))}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Shortcut row
// ---------------------------------------------------------------------------

function ShortcutRow({
  shortcut,
  highlighted,
}: {
  shortcut: ShortcutDef
  highlighted: boolean
}) {
  return (
    <div
      className={`flex items-center gap-2 px-2 py-1 rounded transition-colors ${
        highlighted
          ? "bg-zinc-700/60 ring-1 ring-primary/40"
          : "hover:bg-zinc-800/40"
      }`}
    >
      <div className="flex items-center gap-1 min-w-[7rem] justify-end flex-shrink-0">
        {shortcut.keys.map((k, i) => (
          <span key={k} className="flex items-center gap-1">
            {i > 0 && <span className="text-zinc-600 text-[10px]">/</span>}
            <KeyBadge label={k} />
          </span>
        ))}
      </div>
      <span className="text-xs text-zinc-300 leading-tight">
        {shortcut.description}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Active control label for compact bar
// ---------------------------------------------------------------------------

function getActiveControlLabel(
  activeControl: ActiveControl,
  gateSubMode: GateSubMode,
): string {
  switch (activeControl) {
    case "gain":
      return "GAIN"
    case "range":
      return "RANGE"
    case "delay":
      return "DELAY"
    case "gate-a": {
      const sub =
        gateSubMode === "start"
          ? "START"
          : gateSubMode === "threshold"
            ? "LEVEL"
            : "WIDTH"
      return `GATE A : ${sub}`
    }
    case "gate-b": {
      const sub =
        gateSubMode === "start"
          ? "START"
          : gateSubMode === "threshold"
            ? "LEVEL"
            : "WIDTH"
      return `GATE B : ${sub}`
    }
    case "none":
      return "---"
  }
}

function getActiveControlColor(activeControl: ActiveControl): string {
  switch (activeControl) {
    case "gain":
      return "text-emerald-400"
    case "range":
      return "text-sky-400"
    case "delay":
      return "text-violet-400"
    case "gate-a":
      return "text-amber-400"
    case "gate-b":
      return "text-orange-400"
    case "none":
      return "text-zinc-500"
  }
}

// ---------------------------------------------------------------------------
// Full overlay panel
// ---------------------------------------------------------------------------

function OverlayPanel({
  activeControl,
  onDismiss,
}: {
  activeControl: ActiveControl
  onDismiss: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)

  // Click outside to dismiss
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onDismiss()
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [onDismiss])

  // Group shortcuts
  const groupedShortcuts: Record<string, ShortcutDef[]> = {}
  for (const group of GROUP_ORDER) {
    groupedShortcuts[group] = SHORTCUT_DEFINITIONS.filter(
      (s) => s.group === group,
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center pb-12 pointer-events-none">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm pointer-events-auto" onClick={onDismiss} />

      {/* Panel */}
      <div
        ref={panelRef}
        className="relative z-10 pointer-events-auto w-full max-w-4xl mx-4 rounded-xl border border-zinc-700 bg-zinc-900/95 backdrop-blur-md shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-700/60">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-zinc-100 tracking-wide font-mono">
              KEYBOARD SHORTCUTS
            </span>
            <span className="text-xs text-zinc-500">
              Professional instrument controls
            </span>
          </div>
          <button
            onClick={onDismiss}
            className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <KeyBadge label="Esc" />
            <span>close</span>
          </button>
        </div>

        {/* Shortcut grid */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 p-5">
          {GROUP_ORDER.map((group) => {
            const meta = GROUP_META[group]
            const shortcuts = groupedShortcuts[group]
            const isGroupActive = meta.activeControls.includes(activeControl)

            return (
              <div key={group} className="space-y-1">
                <div
                  className={`text-xs font-semibold font-mono tracking-wider uppercase px-2 py-1 rounded ${
                    isGroupActive
                      ? `${meta.color} bg-zinc-800`
                      : "text-zinc-500"
                  }`}
                >
                  {isGroupActive && (
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-current mr-1.5 animate-pulse" />
                  )}
                  {meta.label}
                </div>
                {shortcuts.map((sc) => (
                  <ShortcutRow
                    key={sc.description}
                    shortcut={sc}
                    highlighted={isGroupActive}
                  />
                ))}
              </div>
            )
          })}
        </div>

        {/* Footer hint */}
        <div className="px-5 py-2.5 border-t border-zinc-700/60 bg-zinc-800/40">
          <p className="text-[11px] text-zinc-500 text-center">
            Shortcuts are disabled when typing in input fields. Arrow key
            behavior changes based on the active control group.
          </p>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Compact status bar (always visible at bottom)
// ---------------------------------------------------------------------------

function CompactBar({
  activeControl,
  gateSubMode,
  lastAction,
  lastActionTime,
  onShowHelp,
}: {
  activeControl: ActiveControl
  gateSubMode: GateSubMode
  lastAction: string
  lastActionTime: number
  onShowHelp: () => void
}) {
  // Calculate fade for last action (visible for 3 seconds)
  const elapsed = Date.now() - lastActionTime
  const showAction = lastAction && elapsed < 3000

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 h-8 bg-zinc-900/90 backdrop-blur-sm border-t border-zinc-800 flex items-center justify-between px-4 font-mono text-xs select-none">
      {/* Left: active control indicator */}
      <div className="flex items-center gap-3">
        <span className="text-zinc-600 text-[10px] uppercase tracking-widest">
          Active:
        </span>
        <span
          className={`font-semibold tracking-wider ${getActiveControlColor(
            activeControl,
          )}`}
        >
          {getActiveControlLabel(activeControl, gateSubMode)}
        </span>

        {/* Last action flash */}
        {showAction && (
          <span className="text-zinc-400 ml-4 animate-in fade-in duration-150">
            {lastAction}
          </span>
        )}
      </div>

      {/* Right: help hint */}
      <button
        onClick={onShowHelp}
        className="flex items-center gap-1.5 text-zinc-600 hover:text-zinc-400 transition-colors"
      >
        <span className="text-[10px]">Press</span>
        <KeyBadge label="?" />
        <span className="text-[10px]">for shortcuts</span>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export function KeyboardOverlay({
  visible,
  onDismiss,
  onToggle,
  activeControl,
  gateSubMode,
  lastAction,
  lastActionTime,
}: KeyboardOverlayProps) {
  return (
    <>
      {/* Full overlay panel */}
      {visible && (
        <OverlayPanel activeControl={activeControl} onDismiss={onDismiss} />
      )}

      {/* Compact bar is always visible at the bottom of the screen */}
      <CompactBar
        activeControl={activeControl}
        gateSubMode={gateSubMode}
        lastAction={lastAction}
        lastActionTime={lastActionTime}
        onShowHelp={onToggle}
      />
    </>
  )
}
