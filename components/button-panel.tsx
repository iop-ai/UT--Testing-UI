"use client"

import { InstrumentButton } from "@/components/instrument-button"
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"

interface ButtonPanelProps {
  onButtonPress: (id: string) => void
  secondFActive: boolean
  frozen: boolean
  gainActive: boolean
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[9px] text-neutral-500 font-bold uppercase tracking-[0.15em] px-1 mb-1">
      {children}
    </div>
  )
}

export function ButtonPanel({ onButtonPress, secondFActive, frozen, gainActive }: ButtonPanelProps) {
  return (
    <div className="px-2 sm:px-4 pb-3 flex flex-col gap-3">
      {/* Top Row: ON/OFF and MEAS */}
      <div className="flex justify-between gap-2">
        <div className="flex-1">
          <InstrumentButton color="red" label="" onClick={() => onButtonPress("on-off")}>
            <span className="text-[10px]">ON/OFF</span>
          </InstrumentButton>
        </div>
        <div className="flex-1">
          <InstrumentButton color="blue" label="" onClick={() => onButtonPress("meas")}>
            <span className="text-[10px]">MEAS</span>
          </InstrumentButton>
        </div>
      </div>

      {/* ── CALIBRATION ───────────── */}
      <div>
        <GroupLabel>CALIBRATION</GroupLabel>
        <div className="grid grid-cols-2 gap-2">
          <InstrumentButton
            color="gray"
            label=""
            showSecondF={secondFActive}
            secondFLabel="DO ZERO"
            onClick={() => onButtonPress("cal-zero")}
          >
            <span className="text-[9px]">CAL ZERO</span>
          </InstrumentButton>
          <InstrumentButton
            color="gray"
            label=""
            showSecondF={secondFActive}
            secondFLabel="VEL"
            onClick={() => onButtonPress("cal-vel")}
          >
            <span className="text-[9px]">CAL VEL</span>
          </InstrumentButton>
          <InstrumentButton
            color="gray"
            label=""
            active={gainActive}
            onClick={() => onButtonPress("gain")}
          >
            <span className="text-[9px]">GAIN</span>
          </InstrumentButton>
          <InstrumentButton
            color="gray"
            label=""
            showSecondF={secondFActive}
            secondFLabel="REF"
            onClick={() => onButtonPress("xdcr-recall")}
          >
            <span className="text-[8px]">XDCR RECALL</span>
          </InstrumentButton>
        </div>
      </div>

      {/* ── NAVIGATION ───────────── */}
      <div>
        <GroupLabel>NAVIGATION</GroupLabel>
        <div className="flex flex-col items-center">
          <div className="grid grid-cols-3 gap-1 sm:gap-2 w-full max-w-[160px]">
            {/* Row 1: Up arrow */}
            <div />
            <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-up")}>
              <ChevronUp size={20} />
            </InstrumentButton>
            <div />
            {/* Row 2: Left, Enter, Right */}
            <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-left")}>
              <ChevronLeft size={20} />
            </InstrumentButton>
            <InstrumentButton color="blue" label="" onClick={() => onButtonPress("enter")}>
              <span className="text-[9px]">ENTER</span>
            </InstrumentButton>
            <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-right")}>
              <ChevronRight size={20} />
            </InstrumentButton>
            {/* Row 3: Down arrow */}
            <div />
            <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-down")}>
              <ChevronDown size={20} />
            </InstrumentButton>
            <div />
          </div>
        </div>
      </div>

      {/* ── MEASUREMENT ──────────── */}
      <div>
        <GroupLabel>MEASUREMENT</GroupLabel>
        <div className="grid grid-cols-2 gap-2">
          <InstrumentButton
            color="yellow"
            label=""
            active={frozen}
            onClick={() => onButtonPress("freeze")}
          >
            <span className="text-[9px]">FREEZE</span>
          </InstrumentButton>
          <InstrumentButton color="gray" label="" onClick={() => onButtonPress("wave-adj")}>
            <span className="text-[9px]">WAVE ADJ</span>
          </InstrumentButton>
          <div />
          <InstrumentButton color="gray" label="" onClick={() => onButtonPress("alarm")}>
            <span className="text-[9px]">ALARM</span>
          </InstrumentButton>
        </div>
      </div>

      {/* ── DISPLAY ──────────────── */}
      <div>
        <GroupLabel>DISPLAY</GroupLabel>
        <div className="grid grid-cols-2 gap-2">
          <InstrumentButton color="gray" label="" onClick={() => onButtonPress("display")}>
            <span className="text-[9px]">DISPLAY</span>
          </InstrumentButton>
          <InstrumentButton
            color="gray"
            label=""
            showSecondF={secondFActive}
            secondFLabel="DELAY"
            onClick={() => onButtonPress("range")}
          >
            <span className="text-[9px]">RANGE</span>
          </InstrumentButton>
          <InstrumentButton
            color="gray"
            label=""
            showSecondF={secondFActive}
            secondFLabel="EtoE"
            onClick={() => onButtonPress("zoom")}
          >
            <span className="text-[9px]">ZOOM</span>
          </InstrumentButton>
          <InstrumentButton
            color="blue"
            label=""
            showSecondF={secondFActive}
            secondFLabel="SP MENU"
            onClick={() => onButtonPress("setup-menu")}
          >
            <span className="text-[8px]">SETUP MENU</span>
          </InstrumentButton>
        </div>
      </div>

      {/* ── MODIFIER ─────────────── */}
      <div>
        <GroupLabel>MODIFIER</GroupLabel>
        <div className="flex justify-center">
          <div className="w-1/2">
            <InstrumentButton
              color={secondFActive ? "yellow" : "gray"}
              label=""
              onClick={() => onButtonPress("second-f")}
            >
              <span className="text-[10px]">2nd F</span>
            </InstrumentButton>
          </div>
        </div>
      </div>
    </div>
  )
}
