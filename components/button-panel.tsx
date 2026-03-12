"use client"

import { InstrumentButton } from "@/components/instrument-button"
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"

interface ButtonPanelProps {
  onButtonPress: (id: string) => void
  secondFActive: boolean
  frozen: boolean
  gainActive: boolean
  rangeActive?: boolean
  disabledButtons?: Set<string>
}

export function ButtonPanel({ onButtonPress, secondFActive, frozen, gainActive, rangeActive, disabledButtons }: ButtonPanelProps) {
  const off = (id: string) => disabledButtons?.has(id) ?? false
  return (
    <div className="mt-1.5 pb-3">
      <div className="rounded-[24px] border border-white/10 bg-gradient-to-b from-[#424a55] via-[#2d343e] to-[#1b2028] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-14px_24px_rgba(0,0,0,0.28),0_14px_26px_rgba(0,0,0,0.18)]">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-4 gap-2">
            <InstrumentButton color="red" label="" onClick={() => onButtonPress("on-off")}>
              <span className="text-[10px]">ON/OFF</span>
            </InstrumentButton>
            <InstrumentButton color="blue" label="" onClick={() => onButtonPress("meas")}>
              <span className="text-[10px]">MEAS</span>
            </InstrumentButton>
            <InstrumentButton
              color="yellow"
              label=""
              active={frozen}
              onClick={() => onButtonPress("freeze")}
            >
              <span className="text-[9px]">FREEZE</span>
            </InstrumentButton>
            <InstrumentButton
              color={secondFActive ? "yellow" : "gray"}
              label=""
              disabled={off("second-f")}
              onClick={() => onButtonPress("second-f")}
            >
              <span className="text-[10px]">2nd F</span>
            </InstrumentButton>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 items-start">
            <div>
              <div className="rounded-[20px] border border-white/8 bg-gradient-to-b from-[#303743] to-[#242a33] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                <div className="grid grid-cols-2 gap-2">
                  <InstrumentButton
                    color="gray"
                    label=""
                    disabled={off("cal-zero")}
                    showSecondF={secondFActive}
                    secondFLabel="DO ZERO"
                    onClick={() => onButtonPress("cal-zero")}
                  >
                    <span className="text-[9px]">CAL ZERO</span>
                  </InstrumentButton>
                  <InstrumentButton
                    color="gray"
                    label=""
                    disabled={off("cal-vel")}
                    showSecondF={secondFActive}
                    secondFLabel="VEL"
                    onClick={() => onButtonPress("cal-vel")}
                  >
                    <span className="text-[9px]">CAL VEL</span>
                  </InstrumentButton>
                  <InstrumentButton
                    color="gray"
                    label=""
                    disabled={off("gain")}
                    active={gainActive}
                    onClick={() => onButtonPress("gain")}
                  >
                    <span className="text-[9px]">GAIN</span>
                  </InstrumentButton>
                  <InstrumentButton
                    color="gray"
                    label=""
                    disabled={off("xdcr-recall")}
                    showSecondF={secondFActive}
                    secondFLabel="REF"
                    onClick={() => onButtonPress("xdcr-recall")}
                  >
                    <span className="text-[8px]">XDCR RECALL</span>
                  </InstrumentButton>
                </div>
              </div>
            </div>

            <div>
              <div className="rounded-[22px] border border-cyan-300/12 bg-gradient-to-b from-[#222b36] to-[#171e27] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_6px_12px_rgba(0,0,0,0.18)]">
                <div className="grid grid-cols-3 gap-1.5 w-[132px] pt-0.5">
                  <div />
                  <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-up")}>
                    <ChevronUp size={18} />
                  </InstrumentButton>
                  <div />
                  <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-left")}>
                    <ChevronLeft size={18} />
                  </InstrumentButton>
                  <InstrumentButton color="blue" label="" onClick={() => onButtonPress("enter")}>
                    <span className="text-[9px]">ENTER</span>
                  </InstrumentButton>
                  <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-right")}>
                    <ChevronRight size={18} />
                  </InstrumentButton>
                  <div />
                  <InstrumentButton color="gray" label="" onClick={() => onButtonPress("arrow-down")}>
                    <ChevronDown size={18} />
                  </InstrumentButton>
                  <div />
                </div>
              </div>
            </div>

            <div>
              <div className="rounded-[20px] border border-white/8 bg-gradient-to-b from-[#303743] to-[#242a33] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                <div className="grid grid-cols-2 gap-2">
                  <InstrumentButton
                    color="gray"
                    label=""
                    disabled={off("range")}
                    active={rangeActive}
                    showSecondF={secondFActive}
                    secondFLabel="DELAY"
                    onClick={() => onButtonPress("range")}
                  >
                    <span className="text-[9px]">RANGE</span>
                  </InstrumentButton>
                  <InstrumentButton color="gray" label="" disabled={off("wave-adj")} onClick={() => onButtonPress("wave-adj")}>
                    <span className="text-[9px]">WAVE ADJ</span>
                  </InstrumentButton>
                  <InstrumentButton
                    color="gray"
                    label=""
                    disabled={off("zoom")}
                    showSecondF={secondFActive}
                    secondFLabel="EtoE"
                    onClick={() => onButtonPress("zoom")}
                  >
                    <span className="text-[9px]">ZOOM</span>
                  </InstrumentButton>
                  <InstrumentButton
                    color="blue"
                    label=""
                    disabled={off("setup-menu")}
                    showSecondF={secondFActive}
                    secondFLabel="SP MENU"
                    onClick={() => onButtonPress("setup-menu")}
                  >
                    <span className="text-[8px]">SETUP MENU</span>
                  </InstrumentButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
