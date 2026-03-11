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
  gray: "bg-gradient-to-b from-[#525964] via-[#3a404a] to-[#242933] border-[#161a21] text-[#eef3fa] shadow-[0_3px_0_#151922,0_8px_14px_rgba(0,0,0,0.35)] active:shadow-[0_0px_0_#151922,0_2px_5px_rgba(0,0,0,0.3)]",
  blue: "bg-gradient-to-b from-[#4bb7d8] via-[#2490bb] to-[#176885] border-[#10495c] text-white shadow-[0_3px_0_#10495c,0_8px_14px_rgba(4,32,43,0.3)] active:shadow-[0_0px_0_#10495c,0_2px_5px_rgba(4,32,43,0.25)]",
  red: "bg-gradient-to-b from-[#e26b66] via-[#c24c47] to-[#8f2f2d] border-[#5d2221] text-white shadow-[0_3px_0_#5d2221,0_8px_14px_rgba(61,20,20,0.32)] active:shadow-[0_0px_0_#5d2221,0_2px_5px_rgba(61,20,20,0.24)]",
  yellow: "bg-gradient-to-b from-[#e3be59] via-[#c99931] to-[#936f1f] border-[#654a14] text-[#1f1a0d] shadow-[0_3px_0_#654a14,0_8px_14px_rgba(58,42,10,0.28)] active:shadow-[0_0px_0_#654a14,0_2px_5px_rgba(58,42,10,0.22)]",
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
        className={`relative w-full h-full min-h-[38px] flex items-center justify-center px-1.5 py-1 rounded-xl active:translate-y-[3px] transition-all duration-75 disabled:opacity-50 disabled:cursor-not-allowed border border-white/10 ${colors[color]} ${active ? "ring-2 ring-cyan-200/40" : ""}`}
      >
        {led && led !== "off" && (
          <span
            className={`absolute top-1 right-1 w-2 h-2 rounded-full ${ledStyles[led]}`}
          />
        )}
        <span className="flex flex-col items-center justify-center gap-0.5 text-[13px] sm:text-[14px] font-semibold tracking-[0.08em] drop-shadow-md">
          {showSecondF && secondFLabel && (
            <span className="text-[8px] sm:text-[9px] text-cyan-200/85">{secondFLabel}</span>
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
