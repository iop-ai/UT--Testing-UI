import type { NormalizedThicknessMap, ThicknessMap } from "@/lib/scan/types"

/**
 * Normalize an imported raw map into the simulator working map.
 *
 * Uses nearest-neighbor resampling.
 */
export function normalizeThicknessMap(args: {
  rawMap: ThicknessMap
  targetWidthMm: number
  targetHeightMm: number
  targetResolutionMm: number
}): NormalizedThicknessMap {
  const { rawMap, targetWidthMm, targetHeightMm, targetResolutionMm } = args

  const targetCols = Math.round(targetWidthMm / targetResolutionMm)
  const targetRows = Math.round(targetHeightMm / targetResolutionMm)

  const valuesMm: number[][] = Array.from({ length: targetRows }, (_, r) =>
    Array.from({ length: targetCols }, (_, c) => {
      const srcR = Math.min(
        rawMap.rows - 1,
        Math.round((r / Math.max(targetRows - 1, 1)) * (rawMap.rows - 1)),
      )
      const srcC = Math.min(
        rawMap.cols - 1,
        Math.round((c / Math.max(targetCols - 1, 1)) * (rawMap.cols - 1)),
      )
      return rawMap.valuesMm[srcR]![srcC]!
    }),
  )

  return {
    rows: targetRows,
    cols: targetCols,
    valuesMm,
    resolutionMm: targetResolutionMm,
    widthMm: targetWidthMm,
    heightMm: targetHeightMm,
  }
}
