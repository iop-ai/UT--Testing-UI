"use client"

import { useState, useCallback, useMemo, useEffect } from "react"
import { AScanDisplay } from "./ascan-display"
import { PlanView } from "./plan-view"
import { InstrumentControls } from "./instrument-controls"
import { MaterialPanel } from "./material-panel"
import { TransducerPanel } from "./transducer-panel"
import { TrainingPanel } from "./training-panel"
import { MeasurementReadout } from "./measurement-readout"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { useIsMobile } from "@/components/ui/use-mobile"
import {
  Settings2,
  Scan,
  GraduationCap,
  Gauge,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Target,
  Crosshair,
  Grid3x3,
  Hand,
  Workflow,
  BookOpen,
  PanelRightOpen,
  PanelRightClose,
  Activity,
} from "lucide-react"
import {
  type TransducerConfig,
  type MaterialConfig,
  type SignalConfig,
  type GateConfig,
  generateAScan,
  applyRectification,
  measureGate,
  getVelocity,
  calculateThickness,
  dbToLinear,
} from "@/lib/ut-signal"

// ---------------------------------------------------------------------------
// Type definitions
// ---------------------------------------------------------------------------

export interface ScanPosition {
  x: number
  y: number
}

export interface TrailPoint extends ScanPosition {
  thickness: number
  timestamp: number
  couplingQuality: number // 0-1
}

/** Flaw type taxonomy for realistic UT training */
export type FlawType =
  | "corrosion-general"
  | "corrosion-pitting"
  | "crack-transverse"
  | "crack-longitudinal"
  | "porosity"
  | "slag-inclusion"
  | "lack-of-fusion"
  | "lamination"
  | "none"

/** Describes how a flaw responds to the UT beam */
export interface FlawCharacteristics {
  /** dB reflectivity relative to a flat-bottomed hole reference (0 = FBH, negative = weaker) */
  reflectivity: number
  /** Whether echo amplitude varies strongly with beam angle */
  orientationSensitive: boolean
  /** Produces scattered/diffuse echoes vs clean specular reflection */
  diffuseEcho: boolean
  /** Flaw is planar and parallel to surface (lamination-like) */
  planarParallel: boolean
  /** Depth within part (mm from OD surface) */
  depth: number
  /** Through-wall extent (mm) - for volumetric flaws */
  extent: number
}

/** A single defect zone placed on a specimen */
export interface IndicationZone {
  id: string
  x: number // % of surface width
  y: number // % of surface height
  width: number // % of surface width
  height: number // % of surface height
  nominalThickness: number // mm - what thickness should be
  actualThickness: number // mm - remaining wall / echo location
  flawType: FlawType
  flawCharacteristics: FlawCharacteristics
  description: string
  acceptanceCriteria: "accept" | "reject" | "evaluate"
}

/** Complete training specimen definition */
export interface TrainingSpecimen {
  id: string
  name: string
  description: string
  category: "calibration" | "plate" | "pipe" | "weld" | "corrosion" | "lamination"
  /** Physical dimensions */
  dimensions: {
    width: number // mm
    height: number // mm
    nominalThickness: number // mm
    /** For curved specimens */
    outerDiameter?: number // mm
    innerDiameter?: number // mm
  }
  material: MaterialConfig
  /** Surface condition affects coupling */
  surfaceCondition: "machined" | "ground" | "as-rolled" | "corroded" | "painted" | "rough"
  /** Temperature in celsius -- affects velocity */
  temperature: number
  indicationZones: IndicationZone[]
  /** Regions with poor coupling (edges, surface damage) */
  couplingMap?: CouplingRegion[]
  /** Recommended transducer config */
  recommendedTransducer: TransducerConfig
  /** Recommended signal settings */
  recommendedSignal: Partial<SignalConfig>
  /** Difficulty 1-5 */
  difficulty: number
  /** Learning objectives */
  objectives: string[]
}

/** Defines a region where coupling quality differs */
export interface CouplingRegion {
  x: number
  y: number
  width: number
  height: number
  /** 0 = no coupling, 1 = perfect coupling */
  quality: number
  reason: string
}

/** Calibration workflow step */
export interface CalibrationStep {
  id: string
  title: string
  instruction: string
  /** What parameter to adjust */
  parameter: "zero-offset" | "velocity" | "sensitivity" | "range" | "gate"
  /** Target value to achieve */
  targetDescription: string
  /** Validation function returns true when step is complete */
  completed: boolean
}

/** Scanning technique mode */
export type ScanTechnique = "freehand" | "raster" | "grid"

/** Logged indication from the trainee */
export interface LoggedIndication {
  id: string
  timestamp: number
  position: ScanPosition
  thickness: number
  amplitude: number
  flawType: FlawType
  notes: string
  depth: number
  surfaceDistance: number
  beamPath: number
  equivalentSize: number // dB relative to DAC
  accepted: boolean
}

/** Measurement log entry */
export interface MeasurementLogEntry {
  timestamp: number
  position: ScanPosition
  thickness: number
  amplitude: number
  couplingQuality: number
  gateATriggered: boolean
  gateBTriggered: boolean
}

/** Session grading metrics */
export interface SessionGrade {
  coveragePercent: number
  indicationsFound: number
  indicationsTotal: number
  falseCallCount: number
  accuracyScore: number // 0-100
  speedScore: number // 0-100
  techniqueScore: number // 0-100
  overallGrade: "A" | "B" | "C" | "D" | "F"
  elapsedTimeSeconds: number
}

/** Alarm threshold configuration */
export interface AlarmThresholds {
  hiEnabled: boolean
  loEnabled: boolean
  hiValue: number // mm
  loValue: number // mm
}

/** TCG (Time Corrected Gain) point */
export interface TCGPoint {
  time: number // us
  gain: number // dB
}

/** Extended gate config with tracking and alarm */
export interface ExtendedGateConfig extends GateConfig {
  alarmEnabled: boolean
  trackingMode: "fixed" | "interface" | "gate-to-gate"
  /** For gate-to-gate tracking, which gate to track from */
  trackFromGate?: "A" | "B"
  color: string
}

/** Gate logic mode for multi-gate triggering */
export type GateLogicMode = "independent" | "and" | "or"

// ---------------------------------------------------------------------------
// Specimen library
// ---------------------------------------------------------------------------

function createSpecimenLibrary(): TrainingSpecimen[] {
  return [
    // 1. IIW / V1 Step Wedge Calibration Block
    {
      id: "iiw-v1-block",
      name: "IIW/V1 Calibration Block",
      description:
        "Standard IIW Type 1 (V1) calibration block for beam angle verification, " +
        "time base calibration, and sensitivity setting. Steel, 300 x 25mm steps.",
      category: "calibration",
      dimensions: { width: 300, height: 100, nominalThickness: 25 },
      material: { velocity: 5920, thickness: 25, attenuation: 0.02 },
      surfaceCondition: "machined",
      temperature: 20,
      indicationZones: [
        {
          id: "v1-25mm",
          x: 10, y: 20, width: 15, height: 60,
          nominalThickness: 25, actualThickness: 25,
          flawType: "none",
          flawCharacteristics: { reflectivity: 0, orientationSensitive: false, diffuseEcho: false, planarParallel: false, depth: 25, extent: 0 },
          description: "25mm reference thickness",
          acceptanceCriteria: "accept",
        },
        {
          id: "v1-50mm-radius",
          x: 40, y: 10, width: 20, height: 80,
          nominalThickness: 25, actualThickness: 25,
          flawType: "none",
          flawCharacteristics: { reflectivity: 0, orientationSensitive: false, diffuseEcho: false, planarParallel: false, depth: 25, extent: 0 },
          description: "50mm radius for angle beam verification",
          acceptanceCriteria: "accept",
        },
        {
          id: "v1-1.5mm-sdh",
          x: 70, y: 35, width: 8, height: 8,
          nominalThickness: 25, actualThickness: 19,
          flawType: "none",
          flawCharacteristics: { reflectivity: -6, orientationSensitive: false, diffuseEcho: false, planarParallel: false, depth: 19, extent: 1.5 },
          description: "1.5mm side-drilled hole at 19mm depth",
          acceptanceCriteria: "accept",
        },
      ],
      couplingMap: [
        { x: 0, y: 0, width: 100, height: 5, quality: 0.3, reason: "Edge - poor coupling area" },
        { x: 0, y: 95, width: 100, height: 5, quality: 0.3, reason: "Edge - poor coupling area" },
        { x: 0, y: 0, width: 3, height: 100, quality: 0.3, reason: "Edge - poor coupling area" },
        { x: 97, y: 0, width: 3, height: 100, quality: 0.3, reason: "Edge - poor coupling area" },
      ],
      recommendedTransducer: {
        frequency: 4,
        elementSize: 10,
        waveMode: "longitudinal",
        damping: 0.5,
        bandwidth: "medium",
      },
      recommendedSignal: { gain: 50, range: 100, delay: 0 },
      difficulty: 1,
      objectives: [
        "Calibrate time base using known thickness",
        "Set zero offset for probe delay",
        "Verify backwall echo at correct depth",
      ],
    },

    // 2. Pipe Section
    {
      id: "pipe-section",
      name: "Pipe Section (8\" Sch 40)",
      description:
        "8-inch Schedule 40 carbon steel pipe section. Curved OD surface with " +
        "internal corrosion in several areas. OD 219.1mm, nominal wall 8.18mm.",
      category: "pipe",
      dimensions: {
        width: 250,
        height: 200,
        nominalThickness: 8.18,
        outerDiameter: 219.1,
        innerDiameter: 202.74,
      },
      material: { velocity: 5900, thickness: 8.18, attenuation: 0.03 },
      surfaceCondition: "as-rolled",
      temperature: 20,
      indicationZones: [
        {
          id: "pipe-corr-1",
          x: 25, y: 30, width: 18, height: 14,
          nominalThickness: 8.18, actualThickness: 4.2,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -3, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 4.2, extent: 3.98 },
          description: "General wall thinning - 49% wall loss",
          acceptanceCriteria: "reject",
        },
        {
          id: "pipe-corr-2",
          x: 60, y: 55, width: 10, height: 10,
          nominalThickness: 8.18, actualThickness: 5.8,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -2, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 5.8, extent: 2.38 },
          description: "Moderate wall thinning - 29% wall loss",
          acceptanceCriteria: "evaluate",
        },
        {
          id: "pipe-pit-1",
          x: 45, y: 75, width: 6, height: 6,
          nominalThickness: 8.18, actualThickness: 2.1,
          flawType: "corrosion-pitting",
          flawCharacteristics: { reflectivity: -8, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 2.1, extent: 6.08 },
          description: "Severe pitting corrosion - 74% wall loss",
          acceptanceCriteria: "reject",
        },
      ],
      couplingMap: [
        // Curved surface - coupling varies along circumference
        { x: 0, y: 0, width: 100, height: 8, quality: 0.5, reason: "Crown of pipe - probe rocks on curvature" },
        { x: 0, y: 92, width: 100, height: 8, quality: 0.5, reason: "Crown of pipe - probe rocks on curvature" },
        { x: 0, y: 0, width: 5, height: 100, quality: 0.4, reason: "Pipe end - coupling runs off edge" },
        { x: 95, y: 0, width: 5, height: 100, quality: 0.4, reason: "Pipe end - coupling runs off edge" },
        // Corroded area has rough surface
        { x: 22, y: 27, width: 24, height: 20, quality: 0.7, reason: "External surface roughness near corrosion" },
      ],
      recommendedTransducer: {
        frequency: 5,
        elementSize: 10,
        waveMode: "longitudinal",
        damping: 0.6,
        bandwidth: "medium",
      },
      recommendedSignal: { gain: 55, range: 25, delay: 0 },
      difficulty: 3,
      objectives: [
        "Map wall thickness around pipe circumference",
        "Identify areas of wall loss exceeding 20%",
        "Distinguish general corrosion from pitting",
        "Account for coupling variations on curved surface",
      ],
    },

    // 3. Weld Joint with HAZ
    {
      id: "weld-joint",
      name: "Butt Weld Joint (V-Groove)",
      description:
        "25mm carbon steel plate with single-V butt weld. Contains intentional " +
        "weld flaws including lack of fusion, slag inclusions, and porosity in HAZ region.",
      category: "weld",
      dimensions: { width: 300, height: 150, nominalThickness: 25 },
      material: { velocity: 5900, thickness: 25, attenuation: 0.035 },
      surfaceCondition: "ground",
      temperature: 20,
      indicationZones: [
        {
          id: "weld-lof-1",
          x: 35, y: 42, width: 12, height: 16,
          nominalThickness: 25, actualThickness: 25,
          flawType: "lack-of-fusion",
          flawCharacteristics: { reflectivity: -2, orientationSensitive: true, diffuseEcho: false, planarParallel: false, depth: 15, extent: 3 },
          description: "Lack of sidewall fusion at 15mm depth - planar, orientation-dependent",
          acceptanceCriteria: "reject",
        },
        {
          id: "weld-slag-1",
          x: 55, y: 44, width: 8, height: 12,
          nominalThickness: 25, actualThickness: 25,
          flawType: "slag-inclusion",
          flawCharacteristics: { reflectivity: -10, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 12, extent: 4 },
          description: "Slag inclusion at 12mm depth - irregular reflector",
          acceptanceCriteria: "reject",
        },
        {
          id: "weld-porosity-1",
          x: 70, y: 40, width: 15, height: 20,
          nominalThickness: 25, actualThickness: 25,
          flawType: "porosity",
          flawCharacteristics: { reflectivity: -14, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 10, extent: 8 },
          description: "Scattered porosity cluster at 10-18mm depth in HAZ",
          acceptanceCriteria: "evaluate",
        },
        {
          id: "weld-crack-1",
          x: 20, y: 46, width: 5, height: 8,
          nominalThickness: 25, actualThickness: 25,
          flawType: "crack-transverse",
          flawCharacteristics: { reflectivity: 2, orientationSensitive: true, diffuseEcho: false, planarParallel: false, depth: 20, extent: 5 },
          description: "Transverse crack at weld toe - 20mm depth, strong specular reflection",
          acceptanceCriteria: "reject",
        },
      ],
      couplingMap: [
        // Weld crown area
        { x: 30, y: 38, width: 55, height: 24, quality: 0.6, reason: "Weld crown - uneven surface" },
        { x: 0, y: 0, width: 100, height: 3, quality: 0.3, reason: "Plate edge" },
        { x: 0, y: 97, width: 100, height: 3, quality: 0.3, reason: "Plate edge" },
      ],
      recommendedTransducer: {
        frequency: 4,
        elementSize: 10,
        waveMode: "shear",
        damping: 0.5,
        bandwidth: "medium",
      },
      recommendedSignal: { gain: 60, range: 125, delay: 0 },
      difficulty: 4,
      objectives: [
        "Scan weld volume with angle beam technique",
        "Identify and size weld discontinuities",
        "Distinguish between flaw types (crack vs porosity vs slag)",
        "Apply acceptance criteria per code",
        "Log all reportable indications",
      ],
    },

    // 4. Corroded Plate with Varying Wall Loss
    {
      id: "corroded-plate",
      name: "Corroded Storage Tank Floor",
      description:
        "10mm carbon steel floor plate from a storage tank. Multiple areas of " +
        "corrosion with varying severity from minor surface pitting to through-wall penetration.",
      category: "corrosion",
      dimensions: { width: 300, height: 300, nominalThickness: 10 },
      material: { velocity: 5900, thickness: 10, attenuation: 0.04 },
      surfaceCondition: "corroded",
      temperature: 25,
      indicationZones: [
        {
          id: "floor-corr-1",
          x: 10, y: 15, width: 25, height: 20,
          nominalThickness: 10, actualThickness: 7.2,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -2, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 7.2, extent: 2.8 },
          description: "General thinning - 28% wall loss",
          acceptanceCriteria: "evaluate",
        },
        {
          id: "floor-corr-2",
          x: 50, y: 35, width: 30, height: 25,
          nominalThickness: 10, actualThickness: 4.5,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -3, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 4.5, extent: 5.5 },
          description: "Severe thinning - 55% wall loss",
          acceptanceCriteria: "reject",
        },
        {
          id: "floor-pit-1",
          x: 30, y: 65, width: 8, height: 8,
          nominalThickness: 10, actualThickness: 1.8,
          flawType: "corrosion-pitting",
          flawCharacteristics: { reflectivity: -6, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 1.8, extent: 8.2 },
          description: "Deep pit - 82% wall loss, near through-wall",
          acceptanceCriteria: "reject",
        },
        {
          id: "floor-pit-2",
          x: 75, y: 20, width: 5, height: 5,
          nominalThickness: 10, actualThickness: 3.2,
          flawType: "corrosion-pitting",
          flawCharacteristics: { reflectivity: -5, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 3.2, extent: 6.8 },
          description: "Isolated pit - 68% wall loss",
          acceptanceCriteria: "reject",
        },
        {
          id: "floor-corr-3",
          x: 70, y: 70, width: 20, height: 18,
          nominalThickness: 10, actualThickness: 6.8,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -1, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 6.8, extent: 3.2 },
          description: "Mild thinning - 32% wall loss",
          acceptanceCriteria: "evaluate",
        },
      ],
      couplingMap: [
        // Corroded surface has variable coupling
        { x: 0, y: 0, width: 100, height: 100, quality: 0.8, reason: "General surface corrosion reduces coupling" },
        { x: 48, y: 33, width: 34, height: 29, quality: 0.6, reason: "Heavy scale and pitting on surface" },
        { x: 28, y: 63, width: 12, height: 12, quality: 0.5, reason: "Surface pitting disrupts couplant film" },
        { x: 0, y: 0, width: 100, height: 3, quality: 0.2, reason: "Plate edge" },
        { x: 0, y: 97, width: 100, height: 3, quality: 0.2, reason: "Plate edge" },
        { x: 0, y: 0, width: 3, height: 100, quality: 0.2, reason: "Plate edge" },
        { x: 97, y: 0, width: 3, height: 100, quality: 0.2, reason: "Plate edge" },
      ],
      recommendedTransducer: {
        frequency: 5,
        elementSize: 10,
        waveMode: "longitudinal",
        damping: 0.6,
        bandwidth: "wide",
      },
      recommendedSignal: { gain: 50, range: 30, delay: 0 },
      difficulty: 2,
      objectives: [
        "Map remaining wall thickness across plate",
        "Identify minimum wall thickness location",
        "Classify corrosion type (general vs pitting)",
        "Determine areas requiring repair or replacement",
      ],
    },

    // 5. Lamination Defect Specimen
    {
      id: "lamination-specimen",
      name: "Rolled Plate with Laminations",
      description:
        "50mm hot-rolled carbon steel plate with mid-wall laminations from " +
        "rolling process. Laminations are planar, parallel to surface, and cause " +
        "loss of backwall echo with intermediate reflections.",
      category: "lamination",
      dimensions: { width: 250, height: 200, nominalThickness: 50 },
      material: { velocity: 5900, thickness: 50, attenuation: 0.025 },
      surfaceCondition: "as-rolled",
      temperature: 20,
      indicationZones: [
        {
          id: "lam-1",
          x: 20, y: 25, width: 30, height: 25,
          nominalThickness: 50, actualThickness: 22,
          flawType: "lamination",
          flawCharacteristics: { reflectivity: 0, orientationSensitive: false, diffuseEcho: false, planarParallel: true, depth: 22, extent: 28 },
          description: "Large lamination at 22mm depth - backwall lost, intermediate echo",
          acceptanceCriteria: "reject",
        },
        {
          id: "lam-2",
          x: 60, y: 55, width: 15, height: 15,
          nominalThickness: 50, actualThickness: 35,
          flawType: "lamination",
          flawCharacteristics: { reflectivity: -4, orientationSensitive: false, diffuseEcho: false, planarParallel: true, depth: 35, extent: 15 },
          description: "Partial lamination at 35mm depth - reduced backwall with intermediate echo",
          acceptanceCriteria: "evaluate",
        },
        {
          id: "lam-3",
          x: 40, y: 70, width: 10, height: 12,
          nominalThickness: 50, actualThickness: 15,
          flawType: "lamination",
          flawCharacteristics: { reflectivity: 2, orientationSensitive: false, diffuseEcho: false, planarParallel: true, depth: 15, extent: 35 },
          description: "Near-surface lamination at 15mm - strong reflection, multiple reverberations",
          acceptanceCriteria: "reject",
        },
      ],
      couplingMap: [
        { x: 0, y: 0, width: 100, height: 4, quality: 0.4, reason: "Mill scale at plate edge" },
        { x: 0, y: 96, width: 100, height: 4, quality: 0.4, reason: "Mill scale at plate edge" },
      ],
      recommendedTransducer: {
        frequency: 2,
        elementSize: 20,
        waveMode: "longitudinal",
        damping: 0.4,
        bandwidth: "medium",
      },
      recommendedSignal: { gain: 45, range: 150, delay: 0 },
      difficulty: 3,
      objectives: [
        "Detect laminations by loss of backwall echo",
        "Map extent of laminated areas",
        "Measure lamination depth from surface",
        "Identify multiple lamination layers",
      ],
    },

    // 6. Simple flat plate (original basic specimen)
    {
      id: "flat-plate",
      name: "Flat Plate (4\" x 4\")",
      description:
        "Simple 25mm carbon steel flat plate with three wall-thinning areas. " +
        "Good starting specimen for basic thickness gauging practice.",
      category: "plate",
      dimensions: { width: 101.6, height: 101.6, nominalThickness: 25 },
      material: { velocity: 5900, thickness: 25, attenuation: 0.03 },
      surfaceCondition: "ground",
      temperature: 20,
      indicationZones: [
        {
          id: "plate-1",
          x: 20, y: 30, width: 15, height: 12,
          nominalThickness: 25, actualThickness: 18,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -1, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 18, extent: 7 },
          description: "Wall thinning - 28% loss",
          acceptanceCriteria: "evaluate",
        },
        {
          id: "plate-2",
          x: 65, y: 55, width: 10, height: 10,
          nominalThickness: 25, actualThickness: 12,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -2, orientationSensitive: false, diffuseEcho: true, planarParallel: false, depth: 12, extent: 13 },
          description: "Wall thinning - 52% loss",
          acceptanceCriteria: "reject",
        },
        {
          id: "plate-3",
          x: 40, y: 75, width: 20, height: 8,
          nominalThickness: 25, actualThickness: 20,
          flawType: "corrosion-general",
          flawCharacteristics: { reflectivity: -1, orientationSensitive: false, diffuseEcho: false, planarParallel: false, depth: 20, extent: 5 },
          description: "Wall thinning - 20% loss",
          acceptanceCriteria: "accept",
        },
      ],
      couplingMap: [
        { x: 0, y: 0, width: 100, height: 4, quality: 0.3, reason: "Plate edge" },
        { x: 0, y: 96, width: 100, height: 4, quality: 0.3, reason: "Plate edge" },
        { x: 0, y: 0, width: 4, height: 100, quality: 0.3, reason: "Plate edge" },
        { x: 96, y: 0, width: 4, height: 100, quality: 0.3, reason: "Plate edge" },
      ],
      recommendedTransducer: {
        frequency: 5,
        elementSize: 10,
        waveMode: "longitudinal",
        damping: 0.5,
        bandwidth: "medium",
      },
      recommendedSignal: { gain: 50, range: 100, delay: 0 },
      difficulty: 1,
      objectives: [
        "Practice basic thickness measurement",
        "Detect areas of wall thinning",
        "Maintain consistent probe coupling",
      ],
    },
  ]
}

// ---------------------------------------------------------------------------
// Calibration workflow definitions
// ---------------------------------------------------------------------------

function createCalibrationWorkflow(specimen: TrainingSpecimen): CalibrationStep[] {
  return [
    {
      id: "cal-range",
      title: "Set Display Range",
      instruction: `Set the display range to at least 2x the nominal thickness (${specimen.dimensions.nominalThickness}mm). ` +
        `Recommended range: ${Math.ceil(specimen.dimensions.nominalThickness * 2.5)}mm.`,
      parameter: "range",
      targetDescription: `Range >= ${Math.ceil(specimen.dimensions.nominalThickness * 2)}mm`,
      completed: false,
    },
    {
      id: "cal-zero",
      title: "Zero Offset Calibration",
      instruction:
        "Place probe on a known-thickness area of the calibration block. " +
        "Adjust the delay (zero offset) until the backwall echo appears at the correct distance. " +
        "This compensates for the probe delay.",
      parameter: "zero-offset",
      targetDescription: "Backwall echo at correct position on screen",
      completed: false,
    },
    {
      id: "cal-velocity",
      title: "Velocity Calibration",
      instruction:
        `Material velocity should be set to ${specimen.material.velocity} m/s for this specimen. ` +
        "Verify by measuring a known thickness -- the reading should match within +/- 0.1mm.",
      parameter: "velocity",
      targetDescription: `Velocity = ${specimen.material.velocity} m/s`,
      completed: false,
    },
    {
      id: "cal-sensitivity",
      title: "Sensitivity Calibration",
      instruction:
        "Adjust gain so the backwall echo from nominal thickness area reaches 80% FSH. " +
        "This is your reference level. Note the gain value as your reference gain.",
      parameter: "sensitivity",
      targetDescription: "Backwall at 80% FSH on nominal area",
      completed: false,
    },
    {
      id: "cal-gate",
      title: "Gate Setup",
      instruction:
        "Set Gate A to bracket the expected echo range. Start just after the initial pulse, " +
        "width to cover just past the backwall position. Set threshold to 20% FSH for detection.",
      parameter: "gate",
      targetDescription: "Gate A covering backwall echo region",
      completed: false,
    },
  ]
}

// ---------------------------------------------------------------------------
// Coupling physics
// ---------------------------------------------------------------------------

function calculateCouplingQuality(
  pos: ScanPosition,
  specimen: TrainingSpecimen,
  pressure: number, // 0-1 simulated pressure
): number {
  let quality = 1.0

  // Surface condition base quality
  const surfaceFactors: Record<string, number> = {
    machined: 1.0,
    ground: 0.95,
    "as-rolled": 0.85,
    painted: 0.80,
    corroded: 0.70,
    rough: 0.60,
  }
  quality *= surfaceFactors[specimen.surfaceCondition] ?? 0.85

  // Apply coupling region modifiers
  if (specimen.couplingMap) {
    for (const region of specimen.couplingMap) {
      if (
        pos.x >= region.x &&
        pos.x <= region.x + region.width &&
        pos.y >= region.y &&
        pos.y <= region.y + region.height
      ) {
        quality = Math.min(quality, region.quality)
      }
    }
  }

  // Pressure effect (simulated -- in UI this relates to how steadily user holds position)
  quality *= 0.7 + 0.3 * pressure

  // Curvature effect for pipes
  if (specimen.dimensions.outerDiameter) {
    // Coupling degrades with curvature -- worse at edges of circumferential scan
    const edgeFactor = 1 - 0.3 * Math.pow(Math.abs(pos.y - 50) / 50, 2)
    quality *= edgeFactor
  }

  // Add small random jitter to simulate real-world coupling variation
  quality *= 0.95 + Math.random() * 0.1

  return Math.max(0, Math.min(1, quality))
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function TrainingPlatform() {
  // Sidebar visibility state
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activeSidebarTab, setActiveSidebarTab] = useState("instrument")
  const isMobile = useIsMobile()
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)

  // Instrument state
  const [frozen, setFrozen] = useState(false)
  const [updateKey, setUpdateKey] = useState(0)

  // Scan position state
  const [scanPosition, setScanPosition] = useState<ScanPosition>({ x: 50, y: 50 })
  const [isScanning, setIsScanning] = useState(false)
  const [scanTrail, setScanTrail] = useState<TrailPoint[]>([])

  // Specimen library & selection
  const [specimenLibrary] = useState<TrainingSpecimen[]>(createSpecimenLibrary)
  const [activeSpecimenId, setActiveSpecimenId] = useState("flat-plate")

  const activeSpecimen = useMemo(
    () => specimenLibrary.find((s) => s.id === activeSpecimenId) ?? specimenLibrary[5],
    [specimenLibrary, activeSpecimenId],
  )

  // Transducer configuration
  const [transducer, setTransducer] = useState<TransducerConfig>({
    frequency: 5,
    elementSize: 10,
    waveMode: "longitudinal",
    damping: 0.5,
    bandwidth: "medium",
  })

  // Material configuration
  const [material, setMaterial] = useState<MaterialConfig>({
    velocity: 5900,
    thickness: 25,
    attenuation: 0.03,
  })

  // Signal configuration
  const [signal, setSignal] = useState<SignalConfig>({
    gain: 50,
    range: 100,
    delay: 0,
    noiseFloor: 0.02,
    rectification: "full-wave",
    prf: 1000,
    pulserEnergy: "medium",
  })

  // Gate configuration with extended features
  const [gateA, setGateA] = useState<GateConfig>({
    enabled: true,
    start: 5,
    width: 15,
    threshold: 20,
    mode: "peak",
  })

  const [gateB, setGateB] = useState<GateConfig>({
    enabled: false,
    start: 20,
    width: 15,
    threshold: 20,
    mode: "peak",
  })

  // Gate alarm states
  const [gateAAlarmEnabled, setGateAAlarmEnabled] = useState(true)
  const [gateBAlarmEnabled, setGateBAlarmEnabled] = useState(true)
  const [gateATracking, setGateATracking] = useState<"fixed" | "interface" | "gate-to-gate">("fixed")
  const [gateBTracking, setGateBTracking] = useState<"fixed" | "interface" | "gate-to-gate">("fixed")
  const [gateLogic, setGateLogic] = useState<GateLogicMode>("independent")

  // TCG points
  const [tcgEnabled, setTcgEnabled] = useState(false)
  const [tcgPoints, setTcgPoints] = useState<TCGPoint[]>([
    { time: 5, gain: 0 },
    { time: 15, gain: 6 },
    { time: 30, gain: 12 },
  ])

  // Display units
  const [units, setUnits] = useState<"mm" | "in">("mm")

  // Alarm thresholds
  const [alarmThresholds, setAlarmThresholds] = useState<AlarmThresholds>({
    hiEnabled: false,
    loEnabled: true,
    hiValue: 30,
    loValue: 5,
  })

  // Coupling quality state
  const [currentCouplingQuality, setCurrentCouplingQuality] = useState(1.0)

  // Scanning technique
  const [scanTechnique, setScanTechnique] = useState<ScanTechnique>("freehand")

  // Calibration workflow
  const [showCalibration, setShowCalibration] = useState(false)
  const [calibrationSteps, setCalibrationSteps] = useState<CalibrationStep[]>([])
  const [activeCalibrationStep, setActiveCalibrationStep] = useState(0)
  const [guidedMode, setGuidedMode] = useState(false)

  // Measurement logging
  const [measurementLog, setMeasurementLog] = useState<MeasurementLogEntry[]>([])
  const [loggedIndications, setLoggedIndications] = useState<LoggedIndication[]>([])

  // Min/Max tracking
  const [minThickness, setMinThickness] = useState<number | null>(null)
  const [maxThickness, setMaxThickness] = useState<number | null>(null)

  // B-scan strip data
  const [bScanStrip, setBScanStrip] = useState<{ time: number; thickness: number; amplitude: number }[]>([])

  // Session timing
  const [sessionStartTime] = useState(Date.now())
  const [sessionGrade, setSessionGrade] = useState<SessionGrade | null>(null)

  // Grid coverage tracking for systematic scanning
  const [gridCoverage, setGridCoverage] = useState<Set<string>>(new Set())
  const gridResolution = 5 // 5% grid cells

  // Hints system
  const [hintsEnabled, setHintsEnabled] = useState(true)

  // DAC reference level
  const [dacReferenceGain, setDacReferenceGain] = useState<number | null>(null)

  // ---------------------------------------------------------------------------
  // Specimen change handler
  // ---------------------------------------------------------------------------

  const handleSpecimenChange = useCallback(
    (specimenId: string) => {
      const specimen = specimenLibrary.find((s) => s.id === specimenId)
      if (!specimen) return

      setActiveSpecimenId(specimenId)

      // Apply specimen's material config
      setMaterial(specimen.material)

      // Apply recommended transducer
      setTransducer(specimen.recommendedTransducer)

      // Apply recommended signal settings (merge with defaults)
      setSignal((prev) => ({
        ...prev,
        ...specimen.recommendedSignal,
      }))

      // Reset scan state
      setScanTrail([])
      setMeasurementLog([])
      setMinThickness(null)
      setMaxThickness(null)
      setBScanStrip([])
      setGridCoverage(new Set())
      setLoggedIndications([])
      setSessionGrade(null)
      setScanPosition({ x: 50, y: 50 })
      setFrozen(false)

      // Reset calibration
      setCalibrationSteps(createCalibrationWorkflow(specimen))
      setActiveCalibrationStep(0)
      setShowCalibration(false)
      setDacReferenceGain(null)
    },
    [specimenLibrary],
  )

  // ---------------------------------------------------------------------------
  // Position-based thickness calculation
  // ---------------------------------------------------------------------------

  const getThicknessAtPosition = useCallback(
    (pos: ScanPosition): { thickness: number; zone: IndicationZone | null } => {
      for (const zone of activeSpecimen.indicationZones) {
        if (
          pos.x >= zone.x &&
          pos.x <= zone.x + zone.width &&
          pos.y >= zone.y &&
          pos.y <= zone.y + zone.height
        ) {
          // For corrosion, add gradual transition at edges of zone
          if (zone.flawType === "corrosion-general" || zone.flawType === "corrosion-pitting") {
            const centerX = zone.x + zone.width / 2
            const centerY = zone.y + zone.height / 2
            const distX = Math.abs(pos.x - centerX) / (zone.width / 2)
            const distY = Math.abs(pos.y - centerY) / (zone.height / 2)
            const edgeDist = Math.max(distX, distY)

            // Gradual transition from actual thickness at center to nominal at edges
            if (edgeDist > 0.7) {
              const blend = (edgeDist - 0.7) / 0.3
              const blendedThickness =
                zone.actualThickness + (zone.nominalThickness - zone.actualThickness) * blend
              return { thickness: blendedThickness, zone }
            }
          }

          // For pitting, add some randomness to simulate irregular pit bottom
          if (zone.flawType === "corrosion-pitting") {
            const jitter = (Math.random() - 0.5) * 0.8
            return { thickness: zone.actualThickness + jitter, zone }
          }

          return { thickness: zone.actualThickness, zone }
        }
      }
      return { thickness: activeSpecimen.material.thickness, zone: null }
    },
    [activeSpecimen],
  )

  // Current thickness based on scan position
  const currentThicknessData = useMemo(() => {
    return getThicknessAtPosition(scanPosition)
  }, [scanPosition, getThicknessAtPosition])

  const currentThickness = currentThicknessData.thickness
  const currentZone = currentThicknessData.zone

  // Create material config with current thickness
  const effectiveMaterial = useMemo(() => {
    return { ...material, thickness: currentThickness }
  }, [material, currentThickness])

  // Calculate velocity based on wave mode
  const effectiveVelocity = useMemo(() => {
    return getVelocity(transducer, effectiveMaterial)
  }, [transducer, effectiveMaterial])

  // ---------------------------------------------------------------------------
  // Flaw-aware signal generation
  // ---------------------------------------------------------------------------

  const flawsForSignal = useMemo(() => {
    if (!currentZone) return []
    const chars = currentZone.flawCharacteristics

    // For thickness-type flaws (corrosion, lamination), the thickness change handles it
    if (
      currentZone.flawType === "corrosion-general" ||
      currentZone.flawType === "corrosion-pitting"
    ) {
      // Corrosion causes diffuse backwall -- add noise boost
      return []
    }

    // For volumetric flaws embedded in the part, generate flaw echoes
    if (
      currentZone.flawType === "crack-transverse" ||
      currentZone.flawType === "crack-longitudinal" ||
      currentZone.flawType === "lack-of-fusion" ||
      currentZone.flawType === "slag-inclusion" ||
      currentZone.flawType === "porosity"
    ) {
      const baseReflectivity = dbToLinear(chars.reflectivity)

      // Orientation sensitivity -- shear wave catches cracks better
      let orientationFactor = 1.0
      if (chars.orientationSensitive) {
        orientationFactor = transducer.waveMode === "shear" ? 1.2 : 0.5
      }

      // Porosity creates multiple small echoes
      if (chars.diffuseEcho && currentZone.flawType === "porosity") {
        const flaws = []
        for (let i = 0; i < 5; i++) {
          flaws.push({
            depth: chars.depth + (Math.random() - 0.5) * chars.extent,
            reflectivity: baseReflectivity * orientationFactor * (0.3 + Math.random() * 0.4),
          })
        }
        return flaws
      }

      return [
        {
          depth: chars.depth,
          reflectivity: baseReflectivity * orientationFactor,
        },
      ]
    }

    // Laminations -- handled by thickness reduction but may also produce intermediate echo
    if (currentZone.flawType === "lamination") {
      return [
        {
          depth: chars.depth,
          reflectivity: dbToLinear(chars.reflectivity),
        },
      ]
    }

    return []
  }, [currentZone, transducer.waveMode])

  // Generate waveform with coupling quality effect
  const rawWaveform = useMemo(() => {
    // Modify noise based on coupling quality
    const effectiveSignal: SignalConfig = {
      ...signal,
      noiseFloor: signal.noiseFloor + (1 - currentCouplingQuality) * 0.08,
    }

    const waveform = generateAScan(transducer, effectiveMaterial, effectiveSignal, flawsForSignal)

    // Apply coupling attenuation -- poor coupling reduces all echo amplitudes
    if (currentCouplingQuality < 0.9) {
      const couplingLoss = currentCouplingQuality
      return waveform.map((p) => ({
        time: p.time,
        amplitude: p.amplitude * couplingLoss,
      }))
    }

    return waveform
  }, [transducer, effectiveMaterial, signal, flawsForSignal, currentCouplingQuality, updateKey])

  // Apply rectification
  const waveform = useMemo(() => {
    return applyRectification(rawWaveform, signal.rectification)
  }, [rawWaveform, signal.rectification])

  // Gate measurements
  const gateAMeasurement = useMemo(() => {
    return measureGate(waveform, gateA, effectiveMaterial, effectiveVelocity)
  }, [waveform, gateA, effectiveMaterial, effectiveVelocity])

  const gateBMeasurement = useMemo(() => {
    return measureGate(waveform, gateB, effectiveMaterial, effectiveVelocity)
  }, [waveform, gateB, effectiveMaterial, effectiveVelocity])

  // Thickness measurement
  const thicknessMeasurement = useMemo(() => {
    const afterInitialPulse = waveform.filter((p) => p.time > 1)
    let maxAmp = 0
    let maxTime = 0
    afterInitialPulse.forEach((p) => {
      if (Math.abs(p.amplitude) > maxAmp) {
        maxAmp = Math.abs(p.amplitude)
        maxTime = p.time
      }
    })

    const measuredThickness = calculateThickness(maxTime, effectiveVelocity)
    const stable = maxAmp > 0.1 && currentCouplingQuality > 0.3

    return {
      thickness: measuredThickness,
      amplitude: maxAmp * 100,
      stable,
      confidence: Math.min(1, currentCouplingQuality * (maxAmp > 0.2 ? 1 : maxAmp / 0.2)),
    }
  }, [waveform, effectiveVelocity, currentCouplingQuality])

  // ---------------------------------------------------------------------------
  // DAC / Equivalent reflector size calculation
  // ---------------------------------------------------------------------------

  const equivalentReflectorSize = useMemo(() => {
    if (!dacReferenceGain || !gateAMeasurement.triggered) return null
    const currentAmplitudeDb = 20 * Math.log10(gateAMeasurement.peakAmplitude / 100 + 0.001)
    const referenceDb = 20 * Math.log10(0.8) // 80% FSH reference
    return currentAmplitudeDb - referenceDb + (signal.gain - dacReferenceGain)
  }, [dacReferenceGain, gateAMeasurement, signal.gain])

  // ---------------------------------------------------------------------------
  // Flaw location calculation
  // ---------------------------------------------------------------------------

  const flawLocation = useMemo(() => {
    if (!gateAMeasurement.triggered) return null

    const beamPath = gateAMeasurement.soundPath
    const depth = gateAMeasurement.thickness

    // Surface distance (for angle beam)
    let surfaceDistance = 0
    if (transducer.waveMode === "shear") {
      // Approximate 45-degree angle beam
      surfaceDistance = Math.sqrt(beamPath * beamPath - depth * depth)
    }

    return {
      depth,
      surfaceDistance,
      beamPath,
    }
  }, [gateAMeasurement, transducer.waveMode])

  // ---------------------------------------------------------------------------
  // Accept/reject determination
  // ---------------------------------------------------------------------------

  const acceptRejectStatus = useMemo(() => {
    if (!currentZone) return null
    return currentZone.acceptanceCriteria
  }, [currentZone])

  // ---------------------------------------------------------------------------
  // Scan position handler with coupling simulation
  // ---------------------------------------------------------------------------

  const handleScanMove = useCallback(
    (pos: ScanPosition) => {
      if (frozen) return
      setScanPosition(pos)
      setIsScanning(true)

      // Calculate coupling quality
      const pressure = 0.8 + Math.random() * 0.2 // Simulated pressure variation
      const coupling = calculateCouplingQuality(pos, activeSpecimen, pressure)
      setCurrentCouplingQuality(coupling)

      // Get thickness at this position
      const { thickness } = getThicknessAtPosition(pos)

      // Add to trail
      setScanTrail((prev) => {
        const newPoint: TrailPoint = {
          ...pos,
          thickness,
          timestamp: Date.now(),
          couplingQuality: coupling,
        }
        const filtered = prev.filter((p) => Date.now() - p.timestamp < 30000) // 30s trail
        return [...filtered, newPoint].slice(-2000)
      })

      // Update min/max if we have a stable reading
      if (coupling > 0.3) {
        setMinThickness((prev) => (prev === null ? thickness : Math.min(prev, thickness)))
        setMaxThickness((prev) => (prev === null ? thickness : Math.max(prev, thickness)))
      }

      // Update B-scan strip
      setBScanStrip((prev) => {
        const entry = { time: Date.now(), thickness, amplitude: coupling > 0.3 ? coupling * 100 : 0 }
        return [...prev, entry].slice(-200)
      })

      // Update grid coverage
      if (scanTechnique === "grid" || scanTechnique === "raster") {
        const cellX = Math.floor(pos.x / gridResolution)
        const cellY = Math.floor(pos.y / gridResolution)
        const cellKey = `${cellX}-${cellY}`
        setGridCoverage((prev) => new Set(prev).add(cellKey))
      }

      // Log measurement
      setMeasurementLog((prev) => {
        const entry: MeasurementLogEntry = {
          timestamp: Date.now(),
          position: pos,
          thickness,
          amplitude: coupling > 0.3 ? coupling * 100 : 0,
          couplingQuality: coupling,
          gateATriggered: false, // Updated after gate measurement
          gateBTriggered: false,
        }
        return [...prev, entry].slice(-5000)
      })
    },
    [frozen, activeSpecimen, getThicknessAtPosition, scanTechnique, gridResolution],
  )

  const handleScanEnd = useCallback(() => {
    setIsScanning(false)
  }, [])

  // ---------------------------------------------------------------------------
  // Log an indication (trainee marks a finding)
  // ---------------------------------------------------------------------------

  const handleLogIndication = useCallback(
    (flawType: FlawType, notes: string, accepted: boolean) => {
      const indication: LoggedIndication = {
        id: `ind-${Date.now()}`,
        timestamp: Date.now(),
        position: { ...scanPosition },
        thickness: thicknessMeasurement.thickness,
        amplitude: thicknessMeasurement.amplitude,
        flawType,
        notes,
        depth: flawLocation?.depth ?? thicknessMeasurement.thickness,
        surfaceDistance: flawLocation?.surfaceDistance ?? 0,
        beamPath: flawLocation?.beamPath ?? thicknessMeasurement.thickness,
        equivalentSize: equivalentReflectorSize ?? 0,
        accepted,
      }
      setLoggedIndications((prev) => [...prev, indication])
    },
    [scanPosition, thicknessMeasurement, flawLocation, equivalentReflectorSize],
  )

  // ---------------------------------------------------------------------------
  // Calibration step validation
  // ---------------------------------------------------------------------------

  const validateCalibrationStep = useCallback(
    (stepIndex: number): boolean => {
      const step = calibrationSteps[stepIndex]
      if (!step) return false

      switch (step.parameter) {
        case "range":
          return signal.range >= activeSpecimen.dimensions.nominalThickness * 2
        case "zero-offset":
          // Check if delay is roughly correct for probe delay compensation
          return signal.delay >= 0 && signal.delay <= 5
        case "velocity":
          return material.velocity === activeSpecimen.material.velocity
        case "sensitivity": {
          // Check if backwall echo is near 80% FSH
          const bwAmp = thicknessMeasurement.amplitude
          return bwAmp >= 70 && bwAmp <= 90
        }
        case "gate":
          return gateA.enabled && gateA.start > 0 && gateA.width > 0
        default:
          return false
      }
    },
    [calibrationSteps, signal, material, activeSpecimen, thicknessMeasurement, gateA],
  )

  // Update calibration step completion
  useEffect(() => {
    if (!showCalibration || calibrationSteps.length === 0) return

    const updatedSteps = calibrationSteps.map((step, i) => ({
      ...step,
      completed: validateCalibrationStep(i),
    }))

    // Only update if something changed
    const changed = updatedSteps.some((s, i) => s.completed !== calibrationSteps[i].completed)
    if (changed) {
      setCalibrationSteps(updatedSteps)
    }
  }, [showCalibration, calibrationSteps, validateCalibrationStep])

  // Set DAC reference when sensitivity calibration completes
  useEffect(() => {
    const sensitivityStep = calibrationSteps.find((s) => s.parameter === "sensitivity")
    if (sensitivityStep?.completed && dacReferenceGain === null) {
      setDacReferenceGain(signal.gain)
    }
  }, [calibrationSteps, signal.gain, dacReferenceGain])

  // ---------------------------------------------------------------------------
  // Session grading
  // ---------------------------------------------------------------------------

  const calculateGrade = useCallback((): SessionGrade => {
    const elapsed = (Date.now() - sessionStartTime) / 1000
    const totalCells = Math.pow(100 / gridResolution, 2)
    const coveragePercent = (gridCoverage.size / totalCells) * 100

    // Check which real indications were found
    const foundZoneIds = new Set<string>()
    loggedIndications.forEach((ind) => {
      activeSpecimen.indicationZones.forEach((zone) => {
        if (
          ind.position.x >= zone.x - 5 &&
          ind.position.x <= zone.x + zone.width + 5 &&
          ind.position.y >= zone.y - 5 &&
          ind.position.y <= zone.y + zone.height + 5
        ) {
          foundZoneIds.add(zone.id)
        }
      })
    })

    const indicationsFound = foundZoneIds.size
    const indicationsTotal = activeSpecimen.indicationZones.filter((z) => z.flawType !== "none").length

    // False calls: logged indications not near any real zone
    let falseCallCount = 0
    loggedIndications.forEach((ind) => {
      let nearZone = false
      activeSpecimen.indicationZones.forEach((zone) => {
        if (
          ind.position.x >= zone.x - 5 &&
          ind.position.x <= zone.x + zone.width + 5 &&
          ind.position.y >= zone.y - 5 &&
          ind.position.y <= zone.y + zone.height + 5
        ) {
          nearZone = true
        }
      })
      if (!nearZone) falseCallCount++
    })

    const accuracyScore = indicationsTotal > 0
      ? Math.max(0, ((indicationsFound / indicationsTotal) * 100) - (falseCallCount * 10))
      : 100

    // Speed score: faster is better, up to a point
    const targetTime = activeSpecimen.difficulty * 120 // 2 min per difficulty level
    const speedScore = Math.min(100, (targetTime / Math.max(elapsed, 1)) * 100)

    // Technique score based on coverage pattern
    const techniqueScore = Math.min(100, coveragePercent * 1.2)

    const overall = (accuracyScore * 0.5 + speedScore * 0.2 + techniqueScore * 0.3)
    let overallGrade: SessionGrade["overallGrade"] = "F"
    if (overall >= 90) overallGrade = "A"
    else if (overall >= 80) overallGrade = "B"
    else if (overall >= 70) overallGrade = "C"
    else if (overall >= 60) overallGrade = "D"

    return {
      coveragePercent,
      indicationsFound,
      indicationsTotal,
      falseCallCount,
      accuracyScore,
      speedScore,
      techniqueScore,
      overallGrade,
      elapsedTimeSeconds: elapsed,
    }
  }, [
    sessionStartTime,
    gridCoverage,
    gridResolution,
    loggedIndications,
    activeSpecimen,
  ])

  // ---------------------------------------------------------------------------
  // Auto-refresh simulation
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (frozen) return
    const interval = setInterval(
      () => {
        setUpdateKey((k) => k + 1)
      },
      (1000 / signal.prf) * 50,
    )
    return () => clearInterval(interval)
  }, [frozen, signal.prf])

  // ---------------------------------------------------------------------------
  // Clear / reset handlers
  // ---------------------------------------------------------------------------

  const clearTrail = useCallback(() => {
    setScanTrail([])
    setMeasurementLog([])
    setMinThickness(null)
    setMaxThickness(null)
    setBScanStrip([])
    setGridCoverage(new Set())
  }, [])

  const resetSession = useCallback(() => {
    clearTrail()
    setLoggedIndications([])
    setSessionGrade(null)
    setFrozen(false)
  }, [clearTrail])

  // ---------------------------------------------------------------------------
  // Unit conversion
  // ---------------------------------------------------------------------------

  const convertToDisplay = useCallback(
    (value: number) => {
      if (units === "in") return value / 25.4
      return value
    },
    [units],
  )

  const getUnitsLabel = useCallback(() => {
    return units === "in" ? "in" : "mm"
  }, [units])

  // ---------------------------------------------------------------------------
  // Alarm check
  // ---------------------------------------------------------------------------

  const alarmState = useMemo(() => {
    const thickness = thicknessMeasurement.thickness
    const stable = thicknessMeasurement.stable

    let hiAlarm = false
    let loAlarm = false

    if (stable && alarmThresholds.hiEnabled && thickness > alarmThresholds.hiValue) {
      hiAlarm = true
    }
    if (stable && alarmThresholds.loEnabled && thickness < alarmThresholds.loValue) {
      loAlarm = true
    }

    // Gate alarms
    const gateAAlarm = gateAAlarmEnabled && gateA.enabled && gateAMeasurement.triggered
    const gateBAlarm = gateBAlarmEnabled && gateB.enabled && gateBMeasurement.triggered

    // Gate logic
    let combinedGateAlarm = false
    if (gateLogic === "and") {
      combinedGateAlarm = gateAAlarm && gateBAlarm
    } else if (gateLogic === "or") {
      combinedGateAlarm = gateAAlarm || gateBAlarm
    } else {
      combinedGateAlarm = gateAAlarm || gateBAlarm
    }

    return { hiAlarm, loAlarm, gateAAlarm, gateBAlarm, combinedGateAlarm }
  }, [
    thicknessMeasurement,
    alarmThresholds,
    gateAAlarmEnabled,
    gateBAlarmEnabled,
    gateA,
    gateB,
    gateAMeasurement,
    gateBMeasurement,
    gateLogic,
  ])

  // ---------------------------------------------------------------------------
  // Coupling quality label
  // ---------------------------------------------------------------------------

  const couplingLabel = useMemo((): "excellent" | "good" | "fair" | "poor" => {
    if (currentCouplingQuality > 0.9) return "excellent"
    if (currentCouplingQuality > 0.7) return "good"
    if (currentCouplingQuality > 0.4) return "fair"
    return "poor"
  }, [currentCouplingQuality])

  // ---------------------------------------------------------------------------
  // Scan coverage percentage (always tracked)
  // ---------------------------------------------------------------------------

  const scanCoveragePercent = useMemo(() => {
    const totalCells = Math.pow(100 / gridResolution, 2)
    // Even in freehand mode, track coverage based on trail points
    if (scanTechnique === "freehand") {
      const coveredCells = new Set<string>()
      scanTrail.forEach((p) => {
        const cellX = Math.floor(p.x / gridResolution)
        const cellY = Math.floor(p.y / gridResolution)
        coveredCells.add(`${cellX}-${cellY}`)
      })
      return (coveredCells.size / totalCells) * 100
    }
    return (gridCoverage.size / totalCells) * 100
  }, [scanTrail, gridCoverage, gridResolution, scanTechnique])

  // ---------------------------------------------------------------------------
  // Sidebar content (shared between desktop sidebar and mobile sheet)
  // ---------------------------------------------------------------------------

  const sidebarContent = (
    <>
      {/* Measurement Readout - compact, at top of sidebar */}
      <div className="flex-shrink-0 border-b border-border p-2.5 bg-secondary/20">
        <MeasurementReadout
          thickness={thicknessMeasurement.thickness}
          stable={thicknessMeasurement.stable}
          units={units}
          onUnitsChange={setUnits}
          convertToDisplay={convertToDisplay}
          getUnitsLabel={getUnitsLabel}
          amplitude={thicknessMeasurement.amplitude}
          minThickness={minThickness}
          maxThickness={maxThickness}
          confidence={thicknessMeasurement.confidence}
          couplingQuality={couplingLabel}
          alarmState={alarmState}
          alarmThresholds={alarmThresholds}
          onAlarmThresholdsChange={setAlarmThresholds}
          bScanStrip={bScanStrip}
        />
      </div>

      {/* Tabbed controls */}
      <Tabs value={activeSidebarTab} onValueChange={setActiveSidebarTab} className="flex-1 flex flex-col min-h-0">
        <TabsList className="mx-2 mt-2 grid grid-cols-4 flex-shrink-0">
          <TabsTrigger value="instrument" className="text-xs gap-1 px-1">
            <Gauge className="h-3 w-3" />
            <span className="hidden xl:inline">Instr.</span>
          </TabsTrigger>
          <TabsTrigger value="material" className="text-xs gap-1 px-1">
            <Scan className="h-3 w-3" />
            <span className="hidden xl:inline">Mat.</span>
          </TabsTrigger>
          <TabsTrigger value="transducer" className="text-xs gap-1 px-1">
            <Settings2 className="h-3 w-3" />
            <span className="hidden xl:inline">Probe</span>
          </TabsTrigger>
          <TabsTrigger value="training" className="text-xs gap-1 px-1">
            <GraduationCap className="h-3 w-3" />
            <span className="hidden xl:inline">Train</span>
          </TabsTrigger>
        </TabsList>

        <div className="flex-1 overflow-y-auto p-2.5 min-h-0">
          <TabsContent value="instrument" className="mt-0 space-y-3">
            <InstrumentControls signal={signal} onSignalChange={setSignal} gateA={gateA} onGateAChange={setGateA} />

            {/* Calibration Workflow (compact) */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Target className="h-3 w-3 text-primary" />
                  Calibration
                </span>
                <Button
                  variant={showCalibration ? "default" : "outline"}
                  size="sm"
                  className="h-6 text-[10px] px-2"
                  onClick={() => {
                    if (!showCalibration) {
                      setCalibrationSteps(createCalibrationWorkflow(activeSpecimen))
                      setActiveCalibrationStep(0)
                    }
                    setShowCalibration(!showCalibration)
                  }}
                >
                  {showCalibration ? "Hide" : "Start"}
                </Button>
              </div>

              {showCalibration && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 mb-1">
                    <BookOpen className="h-3 w-3 text-primary" />
                    <span className="text-[10px] text-muted-foreground">
                      {guidedMode ? "Guided" : "Self-paced"}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 text-[10px] ml-auto px-1.5"
                      onClick={() => setGuidedMode(!guidedMode)}
                    >
                      {guidedMode ? "Unguide" : "Guide"}
                    </Button>
                  </div>

                  {calibrationSteps.map((step, i) => (
                    <div
                      key={step.id}
                      className={`rounded border p-2 cursor-pointer transition-colors ${
                        i === activeCalibrationStep
                          ? "border-primary bg-primary/10"
                          : step.completed
                            ? "border-chart-3/50 bg-chart-3/5"
                            : "border-border bg-secondary/20"
                      }`}
                      onClick={() => setActiveCalibrationStep(i)}
                    >
                      <div className="flex items-center gap-1.5">
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono ${
                            step.completed
                              ? "bg-chart-3 text-white"
                              : i === activeCalibrationStep
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {step.completed ? "\u2713" : i + 1}
                        </div>
                        <span className="text-[11px] font-medium">{step.title}</span>
                      </div>

                      {(i === activeCalibrationStep || guidedMode) && (
                        <p className="text-[10px] text-muted-foreground mt-1 ml-5.5 leading-relaxed">
                          {step.instruction}
                        </p>
                      )}

                      {i === activeCalibrationStep && !step.completed && (
                        <p className="text-[10px] text-accent mt-0.5 ml-5.5 font-mono">
                          Target: {step.targetDescription}
                        </p>
                      )}
                    </div>
                  ))}

                  {calibrationSteps.every((s) => s.completed) && (
                    <div className="rounded border border-chart-3 bg-chart-3/10 p-2 text-center">
                      <span className="text-[10px] font-medium text-chart-3">
                        Calibration Complete
                      </span>
                    </div>
                  )}

                  {dacReferenceGain !== null && (
                    <div className="rounded border border-border bg-secondary/30 p-1.5">
                      <span className="text-[10px] text-muted-foreground">
                        DAC Ref: {dacReferenceGain.toFixed(1)} dB
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="material" className="mt-0 space-y-3">
            <MaterialPanel material={material} onMaterialChange={setMaterial} />
          </TabsContent>

          <TabsContent value="transducer" className="mt-0 space-y-3">
            <TransducerPanel transducer={transducer} onTransducerChange={setTransducer} />
          </TabsContent>

          <TabsContent value="training" className="mt-0 space-y-3">
            <TrainingPanel
              currentThickness={thicknessMeasurement.thickness}
              nominalThickness={activeSpecimen.material.thickness}
              scanPosition={scanPosition}
              trail={scanTrail}
              indicationZones={activeSpecimen.indicationZones}
              units={units}
              convertToDisplay={convertToDisplay}
              getUnitsLabel={getUnitsLabel}
              specimen={activeSpecimen}
              loggedIndications={loggedIndications}
              onLogIndication={handleLogIndication}
              sessionGrade={sessionGrade}
              onCalculateGrade={() => setSessionGrade(calculateGrade())}
              onResetSession={resetSession}
              coveragePercent={scanCoveragePercent}
              hintsEnabled={hintsEnabled}
              couplingQuality={couplingLabel}
              currentZone={currentZone}
              equivalentReflectorSize={equivalentReflectorSize}
              flawLocation={flawLocation}
              acceptRejectStatus={acceptRejectStatus}
              measurementLog={measurementLog}
              gateAMeasurement={gateAMeasurement}
              gateBMeasurement={gateBMeasurement}
              // Extended gate props
              gateA={gateA}
              gateB={gateB}
              onGateAChange={setGateA}
              onGateBChange={setGateB}
              gateAAlarmEnabled={gateAAlarmEnabled}
              gateBAlarmEnabled={gateBAlarmEnabled}
              onGateAAlarmChange={setGateAAlarmEnabled}
              onGateBAlarmChange={setGateBAlarmEnabled}
              gateATracking={gateATracking}
              gateBTracking={gateBTracking}
              onGateATrackingChange={setGateATracking}
              onGateBTrackingChange={setGateBTracking}
              gateLogic={gateLogic}
              onGateLogicChange={setGateLogic}
              tcgEnabled={tcgEnabled}
              onTcgEnabledChange={setTcgEnabled}
              tcgPoints={tcgPoints}
              onTcgPointsChange={setTcgPoints}
              alarmThresholds={alarmThresholds}
              onAlarmThresholdsChange={setAlarmThresholds}
              alarmState={alarmState}
            />
          </TabsContent>
        </div>
      </Tabs>

      {/* Plan View - compact, at bottom of sidebar */}
      <div className="flex-shrink-0 border-t border-border p-2">
        <div className="w-full max-w-[200px] mx-auto aspect-square">
          <PlanView
            position={scanPosition}
            onPositionChange={handleScanMove}
            onScanEnd={handleScanEnd}
            trail={scanTrail}
            indicationZones={activeSpecimen.indicationZones}
            nominalThickness={activeSpecimen.material.thickness}
            isScanning={isScanning}
            frozen={frozen}
          />
        </div>
      </div>
    </>
  )

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ═══════════════════ THIN HEADER BAR ═══════════════════ */}
      <div className="flex-shrink-0 h-10 border-b border-border bg-card/80 backdrop-blur-sm flex items-center justify-between px-3 gap-2">
        {/* Left: Instrument name + specimen */}
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="h-4 w-4 text-primary flex-shrink-0" />
          <span className="text-sm font-semibold text-foreground truncate">UT Trainer</span>
          <div className="h-4 w-px bg-border flex-shrink-0" />
          <Select value={activeSpecimenId} onValueChange={handleSpecimenChange}>
            <SelectTrigger className="h-7 w-44 text-xs border-none bg-secondary/50">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {specimenLibrary.map((specimen) => (
                <SelectItem key={specimen.id} value={specimen.id} className="text-xs">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="h-4 text-[10px] px-1">
                      {specimen.difficulty}/5
                    </Badge>
                    {specimen.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Center: Scan technique */}
        <div className="hidden sm:flex items-center gap-1">
          <div className="flex gap-0.5 bg-secondary/60 rounded p-0.5">
            <button
              onClick={() => setScanTechnique("freehand")}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                scanTechnique === "freehand"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Freehand scanning"
            >
              <Hand className="h-3 w-3 inline mr-0.5" />
              Free
            </button>
            <button
              onClick={() => setScanTechnique("raster")}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                scanTechnique === "raster"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Raster scan pattern"
            >
              <Workflow className="h-3 w-3 inline mr-0.5" />
              Raster
            </button>
            <button
              onClick={() => setScanTechnique("grid")}
              className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                scanTechnique === "grid"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Grid-based systematic scanning"
            >
              <Grid3x3 className="h-3 w-3 inline mr-0.5" />
              Grid
            </button>
          </div>
        </div>

        {/* Right: Freeze + alarms + sidebar toggle */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {/* Alarm indicators */}
          {alarmState.loAlarm && (
            <Badge variant="destructive" className="h-5 text-[10px] px-1.5 animate-pulse">
              LO
            </Badge>
          )}
          {alarmState.hiAlarm && (
            <Badge variant="destructive" className="h-5 text-[10px] px-1.5 animate-pulse">
              HI
            </Badge>
          )}
          {alarmState.combinedGateAlarm && (
            <Badge variant="default" className="h-5 text-[10px] px-1.5 bg-amber-600 animate-pulse">
              GATE
            </Badge>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={frozen ? "default" : "ghost"}
                size="icon"
                className="h-7 w-7"
                onClick={() => setFrozen(!frozen)}
              >
                {frozen ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{frozen ? "Resume" : "Freeze"}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={clearTrail}>
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Clear scan data</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setHintsEnabled(!hintsEnabled)}
              >
                <BookOpen className={`h-3.5 w-3.5 ${hintsEnabled ? "text-primary" : "text-muted-foreground"}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{hintsEnabled ? "Hints ON" : "Hints OFF"}</TooltipContent>
          </Tooltip>

          <div className="h-4 w-px bg-border" />

          {/* Sidebar toggle - desktop only */}
          {!isMobile && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                >
                  {sidebarOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{sidebarOpen ? "Collapse sidebar" : "Show sidebar"}</TooltipContent>
            </Tooltip>
          )}

          {/* Mobile: open bottom sheet */}
          {isMobile && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setMobileSheetOpen(true)}
                >
                  <PanelRightOpen className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open controls</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {/* ═══════════════════ MAIN BODY: A-SCAN + SIDEBAR ═══════════════════ */}
      <div className="flex-1 flex min-h-0 overflow-hidden">

        {/* ---- A-SCAN DISPLAY (HERO / DOMINANT) ---- */}
        <div className="flex-1 min-w-0 min-h-0 p-1">
          <AScanDisplay
            waveform={waveform}
            signal={signal}
            gateA={gateA}
            frozen={frozen}
            peakHold={false}
            rectification={signal.rectification}
            effectiveVelocity={effectiveVelocity}
            units={units}
          />
        </div>

        {/* ---- SIDEBAR (desktop: right side, collapsible) ---- */}
        {!isMobile && (
          <div
            className={`flex-shrink-0 border-l border-border bg-card flex flex-col transition-all duration-300 ease-in-out overflow-hidden ${
              sidebarOpen ? "w-[300px]" : "w-0"
            }`}
          >
            <div className="w-[300px] h-full flex flex-col min-h-0">
              {sidebarContent}
            </div>
          </div>
        )}

        {/* ---- MOBILE BOTTOM SHEET ---- */}
        {isMobile && (
          <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
            <SheetContent side="bottom" className="h-[85vh] flex flex-col p-0">
              <SheetHeader className="px-4 pt-4 pb-2 flex-shrink-0">
                <SheetTitle className="text-sm">Controls & Measurements</SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  {activeSpecimen.name}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {sidebarContent}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </div>

      {/* ═══════════════════ THIN STATUS BAR ═══════════════════ */}
      <div className="flex-shrink-0 h-7 border-t border-border bg-card/60 backdrop-blur-sm flex items-center justify-between px-3 text-[10px] font-mono text-muted-foreground">
        {/* Left: key signal parameters */}
        <div className="flex items-center gap-3">
          <span>
            Gain: <span className="text-foreground">{signal.gain.toFixed(1)} dB</span>
          </span>
          <span>
            Range: <span className="text-foreground">{signal.range.toFixed(0)} {units}</span>
          </span>
          <span>
            Vel: <span className="text-foreground">{effectiveVelocity.toFixed(0)} m/s</span>
          </span>
          <span>
            Delay: <span className="text-foreground">{signal.delay.toFixed(1)} us</span>
          </span>
        </div>

        {/* Center: coupling + coverage */}
        <div className="hidden sm:flex items-center gap-3">
          <span className="flex items-center gap-1">
            Coupling:
            <span
              className={`inline-block w-1.5 h-1.5 rounded-full ${
                couplingLabel === "excellent"
                  ? "bg-chart-3"
                  : couplingLabel === "good"
                    ? "bg-chart-1"
                    : couplingLabel === "fair"
                      ? "bg-accent"
                      : "bg-destructive"
              }`}
            />
            <span className="uppercase text-foreground">{couplingLabel}</span>
            <span>({(currentCouplingQuality * 100).toFixed(0)}%)</span>
          </span>
          <span>
            <Crosshair className="h-2.5 w-2.5 inline mr-0.5" />
            Coverage: <span className="text-foreground">{scanCoveragePercent.toFixed(0)}%</span>
          </span>
        </div>

        {/* Right: rect mode + wave mode + units */}
        <div className="flex items-center gap-2">
          <span
            className={`px-1 py-0 rounded text-[9px] ${
              signal.rectification === "rf"
                ? "bg-primary/20 text-primary"
                : signal.rectification === "half-wave"
                  ? "bg-accent/20 text-accent"
                  : "bg-chart-3/20 text-chart-3"
            }`}
          >
            {signal.rectification === "rf" ? "RF" : signal.rectification === "half-wave" ? "HALF+" : "FULL"}
          </span>
          <span className="text-foreground uppercase">{transducer.waveMode === "longitudinal" ? "L" : "S"}-wave</span>
          <span className="text-foreground uppercase">{units}</span>
          {frozen && (
            <span className="px-1 py-0 rounded bg-destructive/20 text-destructive font-bold animate-pulse">
              FROZEN
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
