"use client"

import React from "react"

export type ButtonColor = "gray" | "blue" | "red" | "yellow"

interface InstrumentButtonProps {
  label?: string
  secondFLabel?: string
  showSecondF?: boolean
  color?: ButtonColor
  led?: "off" | "green" | "amber" | "red"
  active?: boolean
  disabled?: boolean
  className?: string
  onClick: () => void
  children?: React.ReactNode
  title?: string
}

const colors: Record<ButtonColor, string> = {
  gray: "bg-gradient-to-b from-[#4a4a4a] to-[#2a2a2a] border-[#1a1a1a] text-white shadow-[0_4px_0_#111,0_5px_5px_rgba(0,0,0,0.6)] active:shadow-[0_0px_0_#111,0_1px_1px_rgba(0,0,0,0.6)]",
  blue: "bg-gradient-to-b from-sky-600 to-sky-700 border-sky-900 text-white shadow-[0_4px_0_#0c4a6e,0_5px_5px_rgba(0,0,0,0.6)] active:shadow-[0_0px_0_#0c4a6e,0_1px_1px_rgba(0,0,0,0.6)]",
  red: "bg-gradient-to-b from-red-600 to-red-700 border-red-900 text-white shadow-[0_4px_0_#7f1d1d,0_5px_5px_rgba(0,0,0,0.6)] active:shadow-[0_0px_0_#7f1d1d,0_1px_1px_rgba(0,0,0,0.6)]",
  yellow: "bg-gradient-to-b from-amber-500 to-amber-600 border-amber-800 text-white shadow-[0_4px_0_#78350f,0_5px_5px_rgba(0,0,0,0.6)] active:shadow-[0_0px_0_#78350f,0_1px_1px_rgba(0,0,0,0.6)]",
}

const ledStyles: Record<string, string> = {
  green: "bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.8)]",
  amber: "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]",
  red: "bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.8)]",
}

export function InstrumentButton({
  label,
  secondFLabel,
  showSecondF,
  color = "gray",
  led,
  active,
  disabled,
  className = "",
  onClick,
  children,
  title = "",
}: InstrumentButtonProps) {
  const content = children ?? label
  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`}>
      <button
        onClick={onClick}
        disabled={disabled}
        className={`relative w-full h-full min-h-[42px] flex items-center justify-center px-1 py-1 rounded-md active:translate-y-[4px] transition-all duration-75 disabled:opacity-50 disabled:cursor-not-allowed border-t border-white/10 ${colors[color]} ${active ? "ring-2 ring-white/30" : ""}`}
      >
        {led && led !== "off" && (
          <span
            className={`absolute top-1 right-1 w-2 h-2 rounded-full ${ledStyles[led]}`}
          />
        )}
        <span className="flex flex-col items-center justify-center gap-0.5 text-[11px] sm:text-xs font-bold tracking-wider drop-shadow-md">
          {showSecondF && secondFLabel && (
            <span className="text-[7px] text-amber-400">{secondFLabel}</span>
          )}
          {content}
        </span>
      </button>
      {title && (
        <span className="text-[9px] text-neutral-400 font-bold uppercase tracking-widest leading-none">
          {title}
        </span>
      )}
    </div>
  )
}
