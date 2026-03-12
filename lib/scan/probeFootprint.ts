import type {
  NormalizedThicknessMap,
  Probe,
  ProbeKey,
  FootprintSampleCell,
  ProbeFootprintDefinition,
  ProbeFootprintResult,
  ScanPosition,
} from "@/lib/scan/types"

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Simple circular footprint radius by probe.
 */
export function getProbeFootprintDefinition(probe: Probe): ProbeFootprintDefinition {
  const radiusByProbe: Record<ProbeKey, number> = {
    D790: 3.0,
    D7908: 2.5,
    D7906: 3.0,
    "C109-RM": 4.0,
  }

  return {
    probeKey: probe.key,
    radiusMm: radiusByProbe[probe.key],
  }
}

function getCellCenterMm(
  row: number,
  col: number,
  map: NormalizedThicknessMap,
): { xMm: number; yMm: number } {
  return {
    xMm: (col + 0.5) * map.resolutionMm,
    yMm: (row + 0.5) * map.resolutionMm,
  }
}

/**
 * Gaussian-like radial weighting: weight = exp(-4 * (dist/radius)^2)
 */
function computeRadialWeight(distanceMm: number, radiusMm: number): number {
  if (distanceMm > radiusMm) return 0
  const normalized = distanceMm / radiusMm
  return Math.exp(-4 * normalized * normalized)
}

export function getCellsUnderFootprint(args: {
  map: NormalizedThicknessMap
  center: ScanPosition
  radiusMm: number
}): FootprintSampleCell[] {
  const { map, center, radiusMm } = args
  const resolution = map.resolutionMm

  const minCol = clamp(Math.floor((center.xMm - radiusMm) / resolution), 0, map.cols - 1)
  const maxCol = clamp(Math.floor((center.xMm + radiusMm) / resolution), 0, map.cols - 1)
  const minRow = clamp(Math.floor((center.yMm - radiusMm) / resolution), 0, map.rows - 1)
  const maxRow = clamp(Math.floor((center.yMm + radiusMm) / resolution), 0, map.rows - 1)

  const cells: FootprintSampleCell[] = []

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const { xMm, yMm } = getCellCenterMm(row, col, map)
      const dx = xMm - center.xMm
      const dy = yMm - center.yMm
      const distanceMm = Math.sqrt(dx * dx + dy * dy)

      if (distanceMm > radiusMm) continue

      const weight = computeRadialWeight(distanceMm, radiusMm)
      const thicknessMm = map.valuesMm[row]![col]!

      cells.push({
        row,
        col,
        xMm,
        yMm,
        thicknessMm,
        distanceFromCenterMm: distanceMm,
        weight,
      })
    }
  }

  return cells
}

export function computeWeightedThickness(cells: FootprintSampleCell[]): {
  weightedThicknessMm: number
  minThicknessMm: number
  maxThicknessMm: number
} {
  if (cells.length === 0) {
    throw new Error("No cells were sampled under the probe footprint.")
  }

  let weightedSum = 0
  let totalWeight = 0
  let minThicknessMm = Number.POSITIVE_INFINITY
  let maxThicknessMm = Number.NEGATIVE_INFINITY

  for (const cell of cells) {
    weightedSum += cell.thicknessMm * cell.weight
    totalWeight += cell.weight
    minThicknessMm = Math.min(minThicknessMm, cell.thicknessMm)
    maxThicknessMm = Math.max(maxThicknessMm, cell.thicknessMm)
  }

  if (totalWeight <= 0) {
    throw new Error("Total probe footprint weight is zero.")
  }

  return {
    weightedThicknessMm: weightedSum / totalWeight,
    minThicknessMm,
    maxThicknessMm,
  }
}

export function sampleProbeFootprint(args: {
  map: NormalizedThicknessMap
  probe: Probe
  center: ScanPosition
}): ProbeFootprintResult {
  const { map, probe, center } = args

  const footprint = getProbeFootprintDefinition(probe)
  const cells = getCellsUnderFootprint({
    map,
    center,
    radiusMm: footprint.radiusMm,
  })

  const {
    weightedThicknessMm,
    minThicknessMm,
    maxThicknessMm,
  } = computeWeightedThickness(cells)

  return {
    probeKey: probe.key,
    center,
    radiusMm: footprint.radiusMm,
    sampledCellCount: cells.length,
    weightedThicknessMm,
    minThicknessMm,
    maxThicknessMm,
    cells,
  }
}
