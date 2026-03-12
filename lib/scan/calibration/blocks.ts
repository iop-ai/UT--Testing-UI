import type { CalibrationBlock } from "@/lib/scan/types"

export const CALIBRATION_BLOCKS: CalibrationBlock[] = [
  {
    id: "five-step-wedge",
    name: "5-Step Wedge",
    type: "step-wedge",
    units: "in",
    materialKey: "carbon-steel",
    steps: [
      { label: '0.100"', thicknessMm: 2.54 },
      { label: '0.200"', thicknessMm: 5.08 },
      { label: '0.300"', thicknessMm: 7.62 },
      { label: '0.400"', thicknessMm: 10.16 },
      { label: '0.500"', thicknessMm: 12.70 },
    ],
    notes: ["Standard 5-step wedge", "Common UT calibration block"],
  },
  {
    id: "four-step-block",
    name: "4-Step Calibration Block",
    type: "flat-block",
    units: "in",
    materialKey: "carbon-steel",
    steps: [
      { label: '0.250"', thicknessMm: 6.35 },
      { label: '0.500"', thicknessMm: 12.70 },
      { label: '0.750"', thicknessMm: 19.05 },
      { label: '1.000"', thicknessMm: 25.40 },
    ],
    notes: ["Standard 4-step UT reference block"],
  },
  {
    id: "tipsey-block",
    name: "Tipsey Block",
    type: "custom",
    units: "in",
    materialKey: "carbon-steel",
    steps: [
      { label: '1.000"', thicknessMm: 25.4, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '2.000"', thicknessMm: 50.8, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '3.000"', thicknessMm: 76.2, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '4.000"', thicknessMm: 101.6, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '1.500"', thicknessMm: 38.1, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '2.500"', thicknessMm: 63.5, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '3.500"', thicknessMm: 88.9, faceWidthMm: 25.4, faceHeightMm: 25.4 },
      { label: '4.500"', thicknessMm: 114.3, faceWidthMm: 25.4, faceHeightMm: 25.4 },
    ],
    notes: [
      "Tipsey calibration block",
      "Set flat for 1.0, 2.0, 3.0, and 4.0 inch steps",
      "Tip on side for 1.5, 2.5, 3.5, and 4.5 inch steps",
    ],
  },
]
