import { readFileSync } from "fs"
import path from "path"

import type {
  CoatingMaterial,
  Material,
  Probe,
  Specimen,
  SpecimenMetadata,
  SpecimenMetadataFile,
  ThicknessMap,
} from "@/lib/scan/types"
import { parseCsvGrid } from "./parseCsvGrid"
import { normalizeThicknessMap } from "./normalize"

/** Convert authored value to runtime mm. */
function toRuntimeMm(value: number, units: "in" | "mm"): number {
  return value * (units === "in" ? 25.4 : 1)
}

/**
 * Load a specimen package from the scan-data directory.
 *
 * Adapted from the reference importer.ts for Next.js:
 * - Uses fs.readFileSync from project root (process.cwd())
 * - Simplified validation (single known specimen)
 */
export function loadSpecimen(args: {
  specimenId: string
  specimenDir: string
  materials: Material[]
  coatings: CoatingMaterial[]
  probes: Probe[]
  sourceResolutionMm?: number
  targetResolutionMm?: number
  targetWidthMm?: number
  targetHeightMm?: number
}): Specimen {
  const {
    specimenId,
    specimenDir,
    materials,
    coatings,
    probes,
    sourceResolutionMm = 1,
    targetResolutionMm = 0.5,
    targetWidthMm = 101.6,
    targetHeightMm = 101.6,
  } = args

  const metadataPath = path.join(specimenDir, "metadata.json")
  const csvPath = path.join(specimenDir, "truth.csv")

  const metadataFile = JSON.parse(
    readFileSync(metadataPath, "utf-8"),
  ) as SpecimenMetadataFile
  const valuesMm = parseCsvGrid(readFileSync(csvPath, "utf-8"))

  const rows = valuesMm.length
  const cols = valuesMm[0]!.length

  const rawMap: ThicknessMap = {
    rows,
    cols,
    valuesMm,
    sourceResolutionMm,
    sourceWidthMm: cols * sourceResolutionMm,
    sourceHeightMm: rows * sourceResolutionMm,
  }

  const runtimeMetadata: SpecimenMetadata = {
    title: metadataFile.title,
    inputUnits: metadataFile.units,
    nominalThicknessMm: toRuntimeMm(metadataFile.nominalThickness, metadataFile.units),
    flawClass: metadataFile.flawClass,
    materialKey: metadataFile.materialKey,
    coated: metadataFile.coated,
    coating: metadataFile.coating
      ? {
          materialKey: metadataFile.coating.materialKey,
          thicknessMm: toRuntimeMm(metadataFile.coating.thickness, metadataFile.units),
        }
      : undefined,
    geometry: {
      type: metadataFile.geometry.type,
      outsideDiameterMm:
        metadataFile.geometry.outsideDiameter != null
          ? toRuntimeMm(metadataFile.geometry.outsideDiameter, metadataFile.units)
          : undefined,
      scheduleLabel: metadataFile.geometry.scheduleLabel,
    },
  }

  const normalizedMap = normalizeThicknessMap({
    rawMap,
    targetWidthMm,
    targetHeightMm,
    targetResolutionMm,
  })

  return {
    id: specimenId,
    sourceCsvPath: csvPath,
    metadata: runtimeMetadata,
    rawMap,
    normalizedMap,
  }
}
