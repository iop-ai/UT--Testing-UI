"use client"

import { type ReactNode } from "react"

interface InstrumentPanelProps {
  children: ReactNode
  brandName?: string
  brandSubtitle?: string
}

export function InstrumentPanel({
  children,
  brandName = "IOP - PULSE",
  brandSubtitle = "DIGITAL THICKNESS GAUGE",
}: InstrumentPanelProps) {
  return (
    <div className="w-[40%] max-w-[500px] flex-shrink-0 overflow-y-auto p-3 sm:p-5">
      {/* Device Body */}
      <div className="w-full bg-[#2a2a2a] rounded-3xl p-3 sm:p-5 shadow-[0_30px_60px_rgba(0,0,0,0.9),inset_0_2px_4px_rgba(255,255,255,0.05)] border border-[#3a3a3a] relative">

        {/* Rubber Bumpers — Left */}
        <div className="absolute -left-1 sm:-left-2 top-12 bottom-12 w-3 sm:w-4 bg-[#151515] rounded-r-lg border-y border-r border-black/80 shadow-[3px_0_8px_rgba(0,0,0,0.6)] flex flex-col justify-evenly items-end pr-1">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="w-1.5 h-4 bg-black/60 rounded-full" />
          ))}
        </div>

        {/* Rubber Bumpers — Right */}
        <div className="absolute -right-1 sm:-right-2 top-12 bottom-12 w-3 sm:w-4 bg-[#151515] rounded-l-lg border-y border-l border-black/80 shadow-[-3px_0_8px_rgba(0,0,0,0.6)] flex flex-col justify-evenly items-start pl-1">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="w-1.5 h-4 bg-black/60 rounded-full" />
          ))}
        </div>

        {/* Brand Bar */}
        <div className="flex justify-between items-center mb-4 px-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-blue-500 to-blue-800 shadow-[inset_0_1px_3px_rgba(255,255,255,0.4),0_2px_4px_rgba(0,0,0,0.5)] flex items-center justify-center">
              <div className="w-2 h-2 bg-white rounded-full" />
            </div>
            <span className="text-neutral-200 font-black tracking-[0.2em] text-lg drop-shadow-md">
              {brandName}
            </span>
          </div>
          <span className="text-neutral-500 text-[10px] font-bold tracking-[0.15em]">
            {brandSubtitle}
          </span>
        </div>

        {/* Children: InstrumentScreen + ButtonPanel */}
        {children}
      </div>
    </div>
  )
}
