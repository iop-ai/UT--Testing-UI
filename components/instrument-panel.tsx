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
    <div className="w-full md:basis-[50vw] md:w-[50vw] md:min-w-[560px] md:max-w-[900px] flex-shrink-0 overflow-y-auto p-3 sm:p-5">
      {/* Device Body */}
      <div className="w-full rounded-3xl border border-[#3e4651] bg-gradient-to-b from-[#39414b] via-[#252b34] to-[#171c23] p-3 sm:p-5 shadow-[0_30px_60px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-20px_30px_rgba(0,0,0,0.28)] relative">

        {/* Rubber Bumpers — Left */}
        <div className="absolute -left-1 sm:-left-2 top-12 bottom-12 w-3 sm:w-4 bg-gradient-to-b from-[#171c22] to-[#0c1015] rounded-r-lg border-y border-r border-black/70 shadow-[3px_0_8px_rgba(0,0,0,0.35)] flex flex-col justify-evenly items-end pr-1">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="w-1.5 h-4 bg-black/60 rounded-full" />
          ))}
        </div>

        {/* Rubber Bumpers — Right */}
        <div className="absolute -right-1 sm:-right-2 top-12 bottom-12 w-3 sm:w-4 bg-gradient-to-b from-[#171c22] to-[#0c1015] rounded-l-lg border-y border-l border-black/70 shadow-[-3px_0_8px_rgba(0,0,0,0.35)] flex flex-col justify-evenly items-start pl-1">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="w-1.5 h-4 bg-black/60 rounded-full" />
          ))}
        </div>

        {/* Brand Bar */}
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-white/5 bg-gradient-to-r from-[#2a3039] to-[#20252d] px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex items-center gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 to-sky-700 shadow-[inset_0_1px_3px_rgba(255,255,255,0.35),0_2px_4px_rgba(0,0,0,0.35)]">
              <div className="w-2 h-2 bg-white rounded-full" />
            </div>
            <span className="text-slate-100 font-black tracking-[0.18em] text-lg drop-shadow-md">
              {brandName}
            </span>
          </div>
          <span className="text-slate-400 text-[10px] font-semibold tracking-[0.18em]">
            {brandSubtitle}
          </span>
        </div>

        {/* Children: InstrumentScreen + ButtonPanel */}
        {children}
      </div>
    </div>
  )
}
