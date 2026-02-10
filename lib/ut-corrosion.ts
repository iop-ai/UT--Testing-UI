// Corrosion mapping and analysis engine for ultrasonic thickness data
// Provides wall thickness mapping, corrosion rate estimation, remaining life
// prediction, MAWP calculation, FCA, CML tracking, statistical analysis,
// contour interpolation, area-based assessment, pit depth analysis, and
// severity classification per API 570 / API 510 criteria.

// ---------------------------------------------------------------------------
// Type definitions
// ---------------------------------------------------------------------------

/** A single cell in the thickness grid */
export interface CorrosionCell {
  row: number
  col: number
  /** Measured wall thickness in mm */
  thickness: number
  /** Number of readings accumulated in this cell */
  readingCount: number
  /** Minimum thickness reading in this cell */
  minThickness: number
  /** Maximum thickness reading in this cell */
  maxThickness: number
  /** ISO 8601 timestamp of last reading */
  lastReadingTime: number
  /** Whether this cell has valid data */
  hasData: boolean
}

/** Condition Monitoring Location */
export interface CMLPoint {
  id: string
  label: string
  /** Grid row */
  row: number
  /** Grid column */
  col: number
  /** Physical X coordinate in mm */
  physicalX: number
  /** Physical Y coordinate in mm */
  physicalY: number
  /** History of thickness readings at this CML */
  readings: CMLReading[]
  /** Computed corrosion rate at this point (mm/year) */
  corrosionRate: number | null
  /** Computed remaining life at this point (years) */
  remainingLife: number | null
  /** Severity classification */
  severity: SeverityZone
  /** Notes / comments */
  notes: string
}

/** A single reading at a CML */
export interface CMLReading {
  thickness: number
  timestamp: number
  inspectorId?: string
  instrumentId?: string
}

/** Corrosion rate data */
export interface CorrosionRate {
  /** Short-term rate from most recent two inspections (mm/year) */
  shortTermRate: number
  /** Long-term rate from first and last inspection (mm/year) */
  longTermRate: number
  /** Maximum rate seen between any two consecutive inspections (mm/year) */
  maxRate: number
  /** Time span covered by inspections (years) */
  timeSpanYears: number
  /** Number of inspection data points used */
  dataPoints: number
}

/** Remaining life prediction result */
export interface RemainingLife {
  /** Current measured thickness (mm) */
  currentThickness: number
  /** Retirement / minimum allowable thickness (mm) */
  retirementThickness: number
  /** Corrosion rate used for calculation (mm/year) */
  corrosionRate: number
  /** Remaining life in years */
  years: number
  /** Next recommended inspection date (timestamp) */
  nextInspectionDate: number
  /** Confidence level based on data quality */
  confidence: "high" | "medium" | "low"
}

/** Pit characterisation data */
export interface PitData {
  id: string
  /** Grid row of pit center */
  row: number
  /** Grid column of pit center */
  col: number
  /** Physical X in mm */
  physicalX: number
  /** Physical Y in mm */
  physicalY: number
  /** Maximum pit depth (nominal - measured) in mm */
  depth: number
  /** Estimated pit diameter in mm */
  diameter: number
  /** Pit factor: ratio of maximum pit depth to average wall loss */
  pitFactor: number
  /** Remaining wall at deepest point (mm) */
  remainingWall: number
}

/** Contour data for interpolated thickness maps */
export interface ContourData {
  /** Interpolated thickness grid (highRes rows x highRes cols) */
  grid: number[][]
  /** Number of rows in the interpolated grid */
  rows: number
  /** Number of columns in the interpolated grid */
  cols: number
  /** Minimum thickness in the interpolated data */
  minThickness: number
  /** Maximum thickness in the interpolated data */
  maxThickness: number
  /** Contour isolines at specified intervals */
  isolines: ContourIsoline[]
}

/** A single isoline at a given thickness value */
export interface ContourIsoline {
  /** Thickness value this isoline represents (mm) */
  value: number
  /** Segments of the isoline, each a series of [row, col] points */
  segments: [number, number][][]
}

/** Severity classification zones per API 570 / API 510 */
export type SeverityZone = "safe" | "monitor" | "alert" | "action" | "critical"

/** Color-coded severity with thresholds */
export interface SeverityThresholds {
  /** Fraction of nominal below which zone is critical (e.g., 0.5 = 50% wall loss) */
  criticalFraction: number
  /** Fraction for action zone */
  actionFraction: number
  /** Fraction for alert zone */
  alertFraction: number
  /** Fraction for monitor zone */
  monitorFraction: number
}

/** Area-based corrosion assessment result */
export interface AreaAssessment {
  /** Percentage of measured area below given depth thresholds */
  thresholdResults: { depthThresholdMm: number; areaPercent: number; cellCount: number }[]
  /** Total measured area in mm^2 */
  totalMeasuredArea: number
  /** Total corroded area (any wall loss) in mm^2 */
  corrodedArea: number
  /** Corroded area as percentage */
  corrodedPercent: number
}

/** Statistical summary of thickness distribution */
export interface ThicknessStatistics {
  count: number
  min: number
  max: number
  mean: number
  median: number
  stdDev: number
  variance: number
  /** Skewness of distribution */
  skewness: number
  /** 95% confidence interval for the mean */
  ci95: { lower: number; upper: number }
  /** Histogram bins */
  histogram: { binStart: number; binEnd: number; count: number; frequency: number }[]
  /** Percentiles */
  percentiles: { p5: number; p10: number; p25: number; p50: number; p75: number; p90: number; p95: number }
}

/** MAWP calculation result */
export interface MAWPResult {
  /** Maximum Allowable Working Pressure (MPa) */
  mawp: number
  /** Pressure in psi for reference */
  mawpPsi: number
  /** Minimum measured thickness used (mm) */
  tMin: number
  /** FCA-adjusted thickness (mm) */
  tMinFCA: number
  /** Whether the component is fit for service at the given design pressure */
  fitForService: boolean
  /** Calculation method used */
  method: "ASME-B31.3" | "API-579-Level-1"
  /** Margin of safety (MAWP / design_pressure) */
  safetyMargin: number
}

/** FCA (Future Corrosion Allowance) result */
export interface FCAResult {
  /** Current minimum thickness (mm) */
  currentMin: number
  /** Corrosion rate used (mm/year) */
  corrosionRate: number
  /** Inspection interval (years) */
  inspectionInterval: number
  /** Projected thickness at next inspection (mm) */
  projectedThickness: number
  /** Whether projected thickness exceeds retirement threshold */
  acceptable: boolean
  /** Retirement thickness (mm) */
  retirementThickness: number
}

/** The full corrosion map data structure */
export interface CorrosionMap {
  /** Unique map identifier */
  id: string
  /** Human-readable label */
  label: string
  /** Grid data: [row][col] */
  grid: CorrosionCell[][]
  /** Number of rows */
  rows: number
  /** Number of columns */
  cols: number
  /** Physical width of mapped area (mm) */
  physicalWidth: number
  /** Physical height of mapped area (mm) */
  physicalHeight: number
  /** Nominal wall thickness (mm) */
  nominalThickness: number
  /** Retirement / minimum allowable thickness (mm) */
  retirementThickness: number
  /** Design pressure (MPa) */
  designPressure: number
  /** Pipe/vessel outer diameter (mm), 0 for flat plate */
  outerDiameter: number
  /** Material allowable stress (MPa) */
  allowableStress: number
  /** Weld joint efficiency factor (0-1) */
  jointEfficiency: number
  /** CML points defined on this map */
  cmlPoints: CMLPoint[]
  /** Component type for geometry outline */
  componentType: "plate" | "pipe" | "vessel-shell" | "vessel-head" | "elbow"
  /** Inspection date (timestamp) */
  inspectionDate: number
  /** Previous inspection data for rate calculation */
  previousInspection: {
    date: number
    minThickness: number
    avgThickness: number
  } | null
  /** Severity thresholds */
  severityThresholds: SeverityThresholds
}

// ---------------------------------------------------------------------------
// Default severity thresholds (per API 570 / API 510 practice)
// ---------------------------------------------------------------------------

export const DEFAULT_SEVERITY_THRESHOLDS: SeverityThresholds = {
  criticalFraction: 0.50,  // < 50% of nominal remaining = critical
  actionFraction: 0.65,    // < 65% = action required
  alertFraction: 0.80,     // < 80% = alert
  monitorFraction: 0.90,   // < 90% = monitor
  // >= 90% = safe
}

// ---------------------------------------------------------------------------
// Factory: create an empty corrosion map
// ---------------------------------------------------------------------------

export function createCorrosionMap(config: {
  id?: string
  label?: string
  rows: number
  cols: number
  physicalWidth: number
  physicalHeight: number
  nominalThickness: number
  retirementThickness?: number
  designPressure?: number
  outerDiameter?: number
  allowableStress?: number
  jointEfficiency?: number
  componentType?: CorrosionMap["componentType"]
}): CorrosionMap {
  const grid: CorrosionCell[][] = []
  for (let r = 0; r < config.rows; r++) {
    grid[r] = []
    for (let c = 0; c < config.cols; c++) {
      grid[r][c] = {
        row: r,
        col: c,
        thickness: 0,
        readingCount: 0,
        minThickness: Infinity,
        maxThickness: 0,
        lastReadingTime: 0,
        hasData: false,
      }
    }
  }

  return {
    id: config.id ?? `cmap-${Date.now()}`,
    label: config.label ?? "Corrosion Map",
    grid,
    rows: config.rows,
    cols: config.cols,
    physicalWidth: config.physicalWidth,
    physicalHeight: config.physicalHeight,
    nominalThickness: config.nominalThickness,
    retirementThickness: config.retirementThickness ?? config.nominalThickness * 0.3,
    designPressure: config.designPressure ?? 1.0,
    outerDiameter: config.outerDiameter ?? 0,
    allowableStress: config.allowableStress ?? 138, // ~20 ksi typical carbon steel
    jointEfficiency: config.jointEfficiency ?? 1.0,
    cmlPoints: [],
    componentType: config.componentType ?? "plate",
    inspectionDate: Date.now(),
    previousInspection: null,
    severityThresholds: { ...DEFAULT_SEVERITY_THRESHOLDS },
  }
}

// ---------------------------------------------------------------------------
// 1. Wall thickness mapping: add a reading to the grid
// ---------------------------------------------------------------------------

export function addThicknessReading(
  map: CorrosionMap,
  row: number,
  col: number,
  thickness: number,
  timestamp?: number,
): CorrosionMap {
  if (row < 0 || row >= map.rows || col < 0 || col >= map.cols) return map

  const newGrid = map.grid.map((r) => r.map((c) => ({ ...c })))
  const cell = newGrid[row][col]
  const ts = timestamp ?? Date.now()

  cell.readingCount++
  cell.thickness = (cell.thickness * (cell.readingCount - 1) + thickness) / cell.readingCount
  cell.minThickness = Math.min(cell.minThickness === Infinity ? thickness : cell.minThickness, thickness)
  cell.maxThickness = Math.max(cell.maxThickness, thickness)
  cell.lastReadingTime = ts
  cell.hasData = true

  return { ...map, grid: newGrid }
}

/** Bulk-load thickness readings from a 2D array */
export function loadThicknessGrid(
  map: CorrosionMap,
  data: (number | null)[][],
  timestamp?: number,
): CorrosionMap {
  let result = { ...map, grid: map.grid.map((r) => r.map((c) => ({ ...c }))) }
  const ts = timestamp ?? Date.now()

  for (let r = 0; r < Math.min(data.length, map.rows); r++) {
    for (let c = 0; c < Math.min(data[r].length, map.cols); c++) {
      const val = data[r][c]
      if (val !== null && val !== undefined && val > 0) {
        result = addThicknessReading(result, r, c, val, ts)
      }
    }
  }
  return result
}

// ---------------------------------------------------------------------------
// 2. Minimum thickness calculation
// ---------------------------------------------------------------------------

export interface MinThicknessResult {
  thickness: number
  row: number
  col: number
  physicalX: number
  physicalY: number
  wallLossPercent: number
}

export function findMinimumThickness(map: CorrosionMap): MinThicknessResult | null {
  let minVal = Infinity
  let minRow = -1
  let minCol = -1

  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const cell = map.grid[r][c]
      if (cell.hasData && cell.thickness < minVal) {
        minVal = cell.thickness
        minRow = r
        minCol = c
      }
    }
  }

  if (minRow === -1) return null

  const cellW = map.physicalWidth / map.cols
  const cellH = map.physicalHeight / map.rows

  return {
    thickness: minVal,
    row: minRow,
    col: minCol,
    physicalX: (minCol + 0.5) * cellW,
    physicalY: (minRow + 0.5) * cellH,
    wallLossPercent: ((map.nominalThickness - minVal) / map.nominalThickness) * 100,
  }
}

// ---------------------------------------------------------------------------
// 3. Corrosion rate estimation
// ---------------------------------------------------------------------------

export function calculateCorrosionRate(
  currentThickness: number,
  previousThickness: number,
  timeBetweenYears: number,
): number {
  if (timeBetweenYears <= 0) return 0
  const loss = previousThickness - currentThickness
  return Math.max(0, loss / timeBetweenYears)
}

/** Calculate corrosion rate from a series of CML readings */
export function calculateCorrosionRateFromHistory(readings: CMLReading[]): CorrosionRate | null {
  if (readings.length < 2) return null

  const sorted = [...readings].sort((a, b) => a.timestamp - b.timestamp)
  const msPerYear = 365.25 * 24 * 3600 * 1000

  // Long-term rate: first to last
  const totalSpan = (sorted[sorted.length - 1].timestamp - sorted[0].timestamp) / msPerYear
  const totalLoss = sorted[0].thickness - sorted[sorted.length - 1].thickness
  const longTermRate = totalSpan > 0 ? Math.max(0, totalLoss / totalSpan) : 0

  // Short-term rate: last two
  const last = sorted[sorted.length - 1]
  const prev = sorted[sorted.length - 2]
  const shortSpan = (last.timestamp - prev.timestamp) / msPerYear
  const shortLoss = prev.thickness - last.thickness
  const shortTermRate = shortSpan > 0 ? Math.max(0, shortLoss / shortSpan) : 0

  // Max rate between consecutive inspections
  let maxRate = 0
  for (let i = 1; i < sorted.length; i++) {
    const span = (sorted[i].timestamp - sorted[i - 1].timestamp) / msPerYear
    const loss = sorted[i - 1].thickness - sorted[i].thickness
    if (span > 0) {
      const rate = Math.max(0, loss / span)
      maxRate = Math.max(maxRate, rate)
    }
  }

  return {
    shortTermRate,
    longTermRate,
    maxRate,
    timeSpanYears: totalSpan,
    dataPoints: sorted.length,
  }
}

/** Calculate corrosion rate for the entire map using previous inspection data */
export function calculateMapCorrosionRate(map: CorrosionMap): CorrosionRate | null {
  if (!map.previousInspection) return null

  const msPerYear = 365.25 * 24 * 3600 * 1000
  const timeSpan = (map.inspectionDate - map.previousInspection.date) / msPerYear
  if (timeSpan <= 0) return null

  const currentMin = findMinimumThickness(map)
  if (!currentMin) return null

  const stats = calculateThicknessStatistics(map)
  if (!stats) return null

  const shortTermRate = Math.max(0, (map.previousInspection.minThickness - currentMin.thickness) / timeSpan)
  const longTermRate = Math.max(0, (map.previousInspection.avgThickness - stats.mean) / timeSpan)

  return {
    shortTermRate,
    longTermRate,
    maxRate: Math.max(shortTermRate, longTermRate),
    timeSpanYears: timeSpan,
    dataPoints: 2,
  }
}

// ---------------------------------------------------------------------------
// 4. Remaining life prediction
// ---------------------------------------------------------------------------

export function calculateRemainingLife(
  currentThickness: number,
  retirementThickness: number,
  corrosionRate: number,
  inspectionDate?: number,
): RemainingLife {
  const rate = Math.max(0.001, corrosionRate) // Avoid division by zero
  const years = Math.max(0, (currentThickness - retirementThickness) / rate)

  // Confidence based on available info
  let confidence: RemainingLife["confidence"] = "low"
  if (corrosionRate > 0.01 && currentThickness > retirementThickness) {
    confidence = "medium"
    if (years > 2 && corrosionRate < 1.0) {
      confidence = "high"
    }
  }

  // Next inspection: typically at half the remaining life or max 5 years
  const inspectionIntervalYears = Math.min(years / 2, 5)
  const msPerYear = 365.25 * 24 * 3600 * 1000
  const baseDate = inspectionDate ?? Date.now()
  const nextInspectionDate = baseDate + inspectionIntervalYears * msPerYear

  return {
    currentThickness,
    retirementThickness,
    corrosionRate: rate,
    years,
    nextInspectionDate,
    confidence,
  }
}

// ---------------------------------------------------------------------------
// 5. MAWP calculation (simplified ASME B31.3 / API 579 Level 1)
// ---------------------------------------------------------------------------

/**
 * Calculate MAWP for a cylindrical shell (pipe/vessel) using Barlow's formula
 * as used in ASME B31.3:
 *   P = (2 * S * E * t) / D
 * where:
 *   S = allowable stress (MPa)
 *   E = weld joint efficiency
 *   t = wall thickness (mm)
 *   D = outer diameter (mm)
 *
 * For a flat plate, uses a simplified plate formula.
 */
export function calculateMAWP(
  map: CorrosionMap,
  fcaAdjustment?: number,
): MAWPResult {
  const minResult = findMinimumThickness(map)
  const tMin = minResult ? minResult.thickness : map.nominalThickness
  const tMinFCA = tMin - (fcaAdjustment ?? 0)
  const effectiveT = Math.max(0, tMinFCA)

  let mawp: number
  let method: MAWPResult["method"]

  if (map.outerDiameter > 0) {
    // Cylindrical shell: Barlow's formula (ASME B31.3)
    // P = (2 * S * E * t) / D
    mawp = (2 * map.allowableStress * map.jointEfficiency * effectiveT) / map.outerDiameter
    method = "ASME-B31.3"
  } else {
    // API 579 Level 1 for general metal loss on flat plate
    // Simplified: use remaining strength factor RSF = tMin / tNom
    // MAWP_r = MAWP_original * RSF (when RSF >= RSF_a = 0.9)
    // MAWP_original = (2 * S * E * tNom) / (assumed_D or use plate formula)
    // For a flat plate, use a representative formula
    const rsf = effectiveT / map.nominalThickness
    const mawpOriginal = map.designPressure // Use design pressure as the MAWP_original baseline
    mawp = mawpOriginal * Math.min(1, rsf / 0.9)
    method = "API-579-Level-1"
  }

  const mawpPsi = mawp * 145.038 // MPa to psi
  const safetyMargin = map.designPressure > 0 ? mawp / map.designPressure : Infinity
  const fitForService = mawp >= map.designPressure

  return {
    mawp: Math.max(0, mawp),
    mawpPsi: Math.max(0, mawpPsi),
    tMin,
    tMinFCA: effectiveT,
    fitForService,
    method,
    safetyMargin: Math.max(0, safetyMargin),
  }
}

// ---------------------------------------------------------------------------
// 6. FCA (Future Corrosion Allowance)
// ---------------------------------------------------------------------------

export function calculateFCA(
  map: CorrosionMap,
  corrosionRate: number,
  inspectionInterval: number,
): FCAResult {
  const minResult = findMinimumThickness(map)
  const currentMin = minResult ? minResult.thickness : map.nominalThickness
  const projectedThickness = currentMin - corrosionRate * inspectionInterval
  const acceptable = projectedThickness >= map.retirementThickness

  return {
    currentMin,
    corrosionRate,
    inspectionInterval,
    projectedThickness,
    acceptable,
    retirementThickness: map.retirementThickness,
  }
}

// ---------------------------------------------------------------------------
// 7. CML (Condition Monitoring Location) tracking
// ---------------------------------------------------------------------------

export function addCMLPoint(
  map: CorrosionMap,
  config: {
    id?: string
    label: string
    row: number
    col: number
    notes?: string
  },
): CorrosionMap {
  const cellW = map.physicalWidth / map.cols
  const cellH = map.physicalHeight / map.rows

  const cml: CMLPoint = {
    id: config.id ?? `cml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: config.label,
    row: config.row,
    col: config.col,
    physicalX: (config.col + 0.5) * cellW,
    physicalY: (config.row + 0.5) * cellH,
    readings: [],
    corrosionRate: null,
    remainingLife: null,
    severity: "safe",
    notes: config.notes ?? "",
  }

  // If the cell has data, add initial reading
  const cell = map.grid[config.row]?.[config.col]
  if (cell?.hasData) {
    cml.readings.push({
      thickness: cell.thickness,
      timestamp: cell.lastReadingTime || Date.now(),
    })
  }

  return { ...map, cmlPoints: [...map.cmlPoints, cml] }
}

export function removeCMLPoint(map: CorrosionMap, cmlId: string): CorrosionMap {
  return { ...map, cmlPoints: map.cmlPoints.filter((p) => p.id !== cmlId) }
}

export function addCMLReading(
  map: CorrosionMap,
  cmlId: string,
  reading: CMLReading,
): CorrosionMap {
  const newCMLPoints = map.cmlPoints.map((cml) => {
    if (cml.id !== cmlId) return cml

    const newReadings = [...cml.readings, reading]
    const rateData = calculateCorrosionRateFromHistory(newReadings)

    let severity: SeverityZone = "safe"
    const ratio = reading.thickness / map.nominalThickness
    if (ratio < map.severityThresholds.criticalFraction) severity = "critical"
    else if (ratio < map.severityThresholds.actionFraction) severity = "action"
    else if (ratio < map.severityThresholds.alertFraction) severity = "alert"
    else if (ratio < map.severityThresholds.monitorFraction) severity = "monitor"

    let remainingLife: number | null = null
    if (rateData && rateData.shortTermRate > 0) {
      remainingLife = Math.max(0, (reading.thickness - map.retirementThickness) / rateData.shortTermRate)
    }

    return {
      ...cml,
      readings: newReadings,
      corrosionRate: rateData?.shortTermRate ?? null,
      remainingLife,
      severity,
    }
  })

  return { ...map, cmlPoints: newCMLPoints }
}

/** Update all CML points from current grid data */
export function updateCMLsFromGrid(map: CorrosionMap): CorrosionMap {
  const newCMLPoints = map.cmlPoints.map((cml) => {
    const cell = map.grid[cml.row]?.[cml.col]
    if (!cell?.hasData) return cml

    const ratio = cell.thickness / map.nominalThickness
    let severity: SeverityZone = "safe"
    if (ratio < map.severityThresholds.criticalFraction) severity = "critical"
    else if (ratio < map.severityThresholds.actionFraction) severity = "action"
    else if (ratio < map.severityThresholds.alertFraction) severity = "alert"
    else if (ratio < map.severityThresholds.monitorFraction) severity = "monitor"

    return { ...cml, severity }
  })

  return { ...map, cmlPoints: newCMLPoints }
}

// ---------------------------------------------------------------------------
// 8. Statistical analysis
// ---------------------------------------------------------------------------

export function calculateThicknessStatistics(map: CorrosionMap): ThicknessStatistics | null {
  const values: number[] = []

  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (map.grid[r][c].hasData) {
        values.push(map.grid[r][c].thickness)
      }
    }
  }

  if (values.length === 0) return null

  // Sort for median and percentiles
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length

  const min = sorted[0]
  const max = sorted[n - 1]
  const sum = values.reduce((a, b) => a + b, 0)
  const mean = sum / n

  // Median
  const median = n % 2 === 0
    ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2
    : sorted[Math.floor(n / 2)]

  // Variance and standard deviation
  const sumSquaredDiff = values.reduce((acc, v) => acc + (v - mean) ** 2, 0)
  const variance = n > 1 ? sumSquaredDiff / (n - 1) : 0
  const stdDev = Math.sqrt(variance)

  // Skewness
  const sumCubedDiff = values.reduce((acc, v) => acc + ((v - mean) / (stdDev || 1)) ** 3, 0)
  const skewness = n > 2 ? (n / ((n - 1) * (n - 2))) * sumCubedDiff : 0

  // 95% confidence interval for the mean
  const tValue = n > 30 ? 1.96 : 2.045 // Approximate t-value
  const marginOfError = tValue * stdDev / Math.sqrt(n)
  const ci95 = { lower: mean - marginOfError, upper: mean + marginOfError }

  // Percentiles (linear interpolation)
  const percentile = (p: number): number => {
    const idx = (p / 100) * (n - 1)
    const lo = Math.floor(idx)
    const hi = Math.ceil(idx)
    if (lo === hi) return sorted[lo]
    return sorted[lo] + (idx - lo) * (sorted[hi] - sorted[lo])
  }

  const percentiles = {
    p5: percentile(5),
    p10: percentile(10),
    p25: percentile(25),
    p50: percentile(50),
    p75: percentile(75),
    p90: percentile(90),
    p95: percentile(95),
  }

  // Histogram
  const binCount = Math.max(5, Math.min(30, Math.ceil(Math.sqrt(n))))
  const binWidth = (max - min) / binCount || 1
  const histogram: ThicknessStatistics["histogram"] = []

  for (let i = 0; i < binCount; i++) {
    const binStart = min + i * binWidth
    const binEnd = min + (i + 1) * binWidth
    const count = values.filter((v) =>
      i === binCount - 1 ? v >= binStart && v <= binEnd : v >= binStart && v < binEnd,
    ).length

    histogram.push({
      binStart,
      binEnd,
      count,
      frequency: count / n,
    })
  }

  return {
    count: n,
    min,
    max,
    mean,
    median,
    stdDev,
    variance,
    skewness,
    ci95,
    histogram,
    percentiles,
  }
}

// ---------------------------------------------------------------------------
// 9. Contour interpolation (bilinear and bicubic)
// ---------------------------------------------------------------------------

/**
 * Bilinear interpolation of the thickness grid to produce a higher-resolution
 * smooth contour map. Cells without data are estimated from neighbors.
 */
export function interpolateContour(
  map: CorrosionMap,
  outputResolution: number,
  isolineIntervals?: number[],
): ContourData {
  // First fill gaps in the source grid using neighbor averaging
  const filled = fillGridGaps(map)

  const outRows = outputResolution
  const outCols = outputResolution
  const result: number[][] = []

  let minT = Infinity
  let maxT = 0

  for (let or = 0; or < outRows; or++) {
    result[or] = []
    for (let oc = 0; oc < outCols; oc++) {
      // Map output cell to source grid coordinates
      const srcR = (or / (outRows - 1)) * (map.rows - 1)
      const srcC = (oc / (outCols - 1)) * (map.cols - 1)

      const val = bilinearInterpolate(filled, srcR, srcC, map.rows, map.cols)
      result[or][oc] = val
      if (val < minT) minT = val
      if (val > maxT) maxT = val
    }
  }

  // Generate isolines
  const intervals = isolineIntervals ?? generateDefaultIntervals(minT, maxT, 10)
  const isolines = intervals.map((value) => ({
    value,
    segments: marchingSquares(result, outRows, outCols, value),
  }))

  return {
    grid: result,
    rows: outRows,
    cols: outCols,
    minThickness: minT,
    maxThickness: maxT,
    isolines,
  }
}

/** Fill gaps in the grid using iterative neighbor averaging */
function fillGridGaps(map: CorrosionMap): number[][] {
  const filled: number[][] = []

  // Initialize with actual data
  for (let r = 0; r < map.rows; r++) {
    filled[r] = []
    for (let c = 0; c < map.cols; c++) {
      filled[r][c] = map.grid[r][c].hasData ? map.grid[r][c].thickness : -1
    }
  }

  // Iteratively fill gaps from neighbors (up to 10 passes)
  for (let pass = 0; pass < 10; pass++) {
    let changed = false
    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        if (filled[r][c] >= 0) continue

        const neighbors: number[] = []
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue
            const nr = r + dr
            const nc = c + dc
            if (nr >= 0 && nr < map.rows && nc >= 0 && nc < map.cols && filled[nr][nc] >= 0) {
              neighbors.push(filled[nr][nc])
            }
          }
        }

        if (neighbors.length >= 2) {
          filled[r][c] = neighbors.reduce((a, b) => a + b, 0) / neighbors.length
          changed = true
        }
      }
    }
    if (!changed) break
  }

  // Any remaining gaps: fill with nominal
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (filled[r][c] < 0) filled[r][c] = map.nominalThickness
    }
  }

  return filled
}

/** Bilinear interpolation at fractional grid coordinates */
function bilinearInterpolate(
  grid: number[][],
  row: number,
  col: number,
  rows: number,
  cols: number,
): number {
  const r0 = Math.floor(row)
  const c0 = Math.floor(col)
  const r1 = Math.min(r0 + 1, rows - 1)
  const c1 = Math.min(c0 + 1, cols - 1)

  const fr = row - r0
  const fc = col - c0

  const v00 = grid[r0][c0]
  const v01 = grid[r0][c1]
  const v10 = grid[r1][c0]
  const v11 = grid[r1][c1]

  const top = v00 + fc * (v01 - v00)
  const bottom = v10 + fc * (v11 - v10)

  return top + fr * (bottom - top)
}

/** Generate default isoline intervals between min and max */
function generateDefaultIntervals(min: number, max: number, count: number): number[] {
  if (max <= min) return [min]
  const step = (max - min) / (count + 1)
  const intervals: number[] = []
  for (let i = 1; i <= count; i++) {
    intervals.push(min + i * step)
  }
  return intervals
}

/**
 * Marching squares algorithm to extract contour line segments at a given
 * threshold value from a 2D grid.
 */
function marchingSquares(
  grid: number[][],
  rows: number,
  cols: number,
  threshold: number,
): [number, number][][] {
  const segments: [number, number][][] = []

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const v00 = grid[r][c]
      const v01 = grid[r][c + 1]
      const v10 = grid[r + 1][c]
      const v11 = grid[r + 1][c + 1]

      // Classify each corner as above (1) or below (0) the threshold
      const idx =
        (v00 >= threshold ? 8 : 0) |
        (v01 >= threshold ? 4 : 0) |
        (v11 >= threshold ? 2 : 0) |
        (v10 >= threshold ? 1 : 0)

      if (idx === 0 || idx === 15) continue // All same side

      // Linear interpolation for edge crossing positions
      const lerp = (a: number, b: number): number => {
        const denom = b - a
        if (Math.abs(denom) < 1e-10) return 0.5
        return (threshold - a) / denom
      }

      // Edge midpoints (fractional position along edge)
      const top: [number, number] = [r, c + lerp(v00, v01)]
      const right: [number, number] = [r + lerp(v01, v11), c + 1]
      const bottom: [number, number] = [r + 1, c + lerp(v10, v11)]
      const left: [number, number] = [r + lerp(v00, v10), c]

      // Generate line segments based on case index
      const addSegment = (a: [number, number], b: [number, number]) => {
        segments.push([a, b])
      }

      switch (idx) {
        case 1: addSegment(left, bottom); break
        case 2: addSegment(bottom, right); break
        case 3: addSegment(left, right); break
        case 4: addSegment(top, right); break
        case 5: addSegment(top, left); addSegment(bottom, right); break
        case 6: addSegment(top, bottom); break
        case 7: addSegment(top, left); break
        case 8: addSegment(top, left); break
        case 9: addSegment(top, bottom); break
        case 10: addSegment(top, right); addSegment(left, bottom); break
        case 11: addSegment(top, right); break
        case 12: addSegment(left, right); break
        case 13: addSegment(bottom, right); break
        case 14: addSegment(left, bottom); break
      }
    }
  }

  return segments
}

// ---------------------------------------------------------------------------
// 10. Area-based assessment
// ---------------------------------------------------------------------------

export function calculateAreaAssessment(
  map: CorrosionMap,
  depthThresholds?: number[],
): AreaAssessment {
  const cellArea = (map.physicalWidth / map.cols) * (map.physicalHeight / map.rows) // mm^2

  let measuredCells = 0
  let corrodedCells = 0

  const thresholds = depthThresholds ?? [0.5, 1.0, 2.0, 3.0, 5.0]
  const thresholdCounts: number[] = thresholds.map(() => 0)

  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const cell = map.grid[r][c]
      if (!cell.hasData) continue

      measuredCells++
      const wallLoss = map.nominalThickness - cell.thickness

      if (wallLoss > 0.01) {
        corrodedCells++
      }

      for (let t = 0; t < thresholds.length; t++) {
        if (wallLoss >= thresholds[t]) {
          thresholdCounts[t]++
        }
      }
    }
  }

  const totalMeasuredArea = measuredCells * cellArea
  const corrodedArea = corrodedCells * cellArea
  const corrodedPercent = measuredCells > 0 ? (corrodedCells / measuredCells) * 100 : 0

  const thresholdResults = thresholds.map((threshold, i) => ({
    depthThresholdMm: threshold,
    areaPercent: measuredCells > 0 ? (thresholdCounts[i] / measuredCells) * 100 : 0,
    cellCount: thresholdCounts[i],
  }))

  return {
    thresholdResults,
    totalMeasuredArea,
    corrodedArea,
    corrodedPercent,
  }
}

// ---------------------------------------------------------------------------
// 11. Pit depth analysis
// ---------------------------------------------------------------------------

export function analyzePits(
  map: CorrosionMap,
  minPitDepth: number = 0.5,
): PitData[] {
  const pits: PitData[] = []
  const visited = new Set<string>()

  // Calculate average wall loss for pit factor
  let totalLoss = 0
  let lossCount = 0
  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      if (map.grid[r][c].hasData) {
        const loss = map.nominalThickness - map.grid[r][c].thickness
        if (loss > 0) {
          totalLoss += loss
          lossCount++
        }
      }
    }
  }
  const avgWallLoss = lossCount > 0 ? totalLoss / lossCount : 0.001

  const cellW = map.physicalWidth / map.cols
  const cellH = map.physicalHeight / map.rows

  for (let r = 0; r < map.rows; r++) {
    for (let c = 0; c < map.cols; c++) {
      const cell = map.grid[r][c]
      if (!cell.hasData || visited.has(`${r},${c}`)) continue

      const depth = map.nominalThickness - cell.thickness
      if (depth < minPitDepth) continue

      // Check if this is a local minimum (a pit) -- thinner than all neighbors
      let isPit = true
      let pitCells: { r: number; c: number }[] = [{ r, c }]

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue
          const nr = r + dr
          const nc = c + dc
          if (nr >= 0 && nr < map.rows && nc >= 0 && nc < map.cols) {
            const neighbor = map.grid[nr][nc]
            if (neighbor.hasData && neighbor.thickness <= cell.thickness) {
              // Neighbor is same or thinner -- part of same pit region
              if (map.nominalThickness - neighbor.thickness >= minPitDepth) {
                pitCells.push({ r: nr, c: nc })
              }
            }
          }
        }
      }

      if (!isPit && pitCells.length <= 1) continue

      // Mark visited
      pitCells.forEach((p) => visited.add(`${p.r},${p.c}`))

      // Find deepest point in pit region
      let maxDepth = depth
      let deepestR = r
      let deepestC = c
      for (const p of pitCells) {
        const d = map.nominalThickness - map.grid[p.r][p.c].thickness
        if (d > maxDepth) {
          maxDepth = d
          deepestR = p.r
          deepestC = p.c
        }
      }

      // Estimate diameter from number of cells
      const areaMm2 = pitCells.length * cellW * cellH
      const diameter = 2 * Math.sqrt(areaMm2 / Math.PI)

      const pitFactor = avgWallLoss > 0 ? maxDepth / avgWallLoss : 1

      pits.push({
        id: `pit-${pits.length + 1}`,
        row: deepestR,
        col: deepestC,
        physicalX: (deepestC + 0.5) * cellW,
        physicalY: (deepestR + 0.5) * cellH,
        depth: maxDepth,
        diameter,
        pitFactor,
        remainingWall: map.nominalThickness - maxDepth,
      })
    }
  }

  // Sort by depth, deepest first
  pits.sort((a, b) => b.depth - a.depth)
  return pits
}

// ---------------------------------------------------------------------------
// 12. Severity classification
// ---------------------------------------------------------------------------

export function classifySeverity(
  thickness: number,
  nominalThickness: number,
  thresholds: SeverityThresholds = DEFAULT_SEVERITY_THRESHOLDS,
): SeverityZone {
  const ratio = thickness / nominalThickness
  if (ratio < thresholds.criticalFraction) return "critical"
  if (ratio < thresholds.actionFraction) return "action"
  if (ratio < thresholds.alertFraction) return "alert"
  if (ratio < thresholds.monitorFraction) return "monitor"
  return "safe"
}

/** Classify every cell in the grid and return a severity grid */
export function classifyGridSeverity(
  map: CorrosionMap,
): SeverityZone[][] {
  const result: SeverityZone[][] = []
  for (let r = 0; r < map.rows; r++) {
    result[r] = []
    for (let c = 0; c < map.cols; c++) {
      const cell = map.grid[r][c]
      if (!cell.hasData) {
        result[r][c] = "safe"
      } else {
        result[r][c] = classifySeverity(cell.thickness, map.nominalThickness, map.severityThresholds)
      }
    }
  }
  return result
}

/** Get the color for a severity zone */
export function getSeverityColor(zone: SeverityZone): string {
  switch (zone) {
    case "safe": return "#22c55e"      // green
    case "monitor": return "#84cc16"   // lime
    case "alert": return "#eab308"     // yellow
    case "action": return "#f97316"    // orange
    case "critical": return "#ef4444"  // red
  }
}

/** Get the severity label */
export function getSeverityLabel(zone: SeverityZone): string {
  switch (zone) {
    case "safe": return "Safe"
    case "monitor": return "Monitor"
    case "alert": return "Alert"
    case "action": return "Action Required"
    case "critical": return "Critical"
  }
}

// ---------------------------------------------------------------------------
// Cross-section profile extraction
// ---------------------------------------------------------------------------

/** Extract a thickness profile along a line between two grid points */
export function extractCrossSectionProfile(
  map: CorrosionMap,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  sampleCount?: number,
): { distance: number; thickness: number; row: number; col: number }[] {
  const filled = fillGridGaps(map)
  const samples = sampleCount ?? Math.max(map.rows, map.cols) * 2

  const cellW = map.physicalWidth / map.cols
  const cellH = map.physicalHeight / map.rows

  const dr = endRow - startRow
  const dc = endCol - startCol
  const totalPixelDist = Math.sqrt((dr * cellH) ** 2 + (dc * cellW) ** 2)

  const profile: { distance: number; thickness: number; row: number; col: number }[] = []

  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const r = startRow + t * dr
    const c = startCol + t * dc

    const thickness = bilinearInterpolate(filled, r, c, map.rows, map.cols)
    const distance = t * totalPixelDist

    profile.push({
      distance,
      thickness,
      row: Math.round(r),
      col: Math.round(c),
    })
  }

  return profile
}

// ---------------------------------------------------------------------------
// Remaining life grid calculation
// ---------------------------------------------------------------------------

/** Calculate remaining life at every grid cell */
export function calculateRemainingLifeGrid(
  map: CorrosionMap,
  corrosionRate: number,
): (number | null)[][] {
  const result: (number | null)[][] = []
  const rate = Math.max(0.001, corrosionRate)

  for (let r = 0; r < map.rows; r++) {
    result[r] = []
    for (let c = 0; c < map.cols; c++) {
      const cell = map.grid[r][c]
      if (!cell.hasData) {
        result[r][c] = null
      } else {
        const life = Math.max(0, (cell.thickness - map.retirementThickness) / rate)
        result[r][c] = life
      }
    }
  }

  return result
}

// ---------------------------------------------------------------------------
// Grid report export (text format for clipboard/file)
// ---------------------------------------------------------------------------

export function exportThicknessReport(map: CorrosionMap): string {
  const lines: string[] = []
  const sep = "="

  lines.push(sep.repeat(70))
  lines.push("ULTRASONIC THICKNESS SURVEY REPORT")
  lines.push(sep.repeat(70))
  lines.push("")
  lines.push(`Map ID:              ${map.id}`)
  lines.push(`Label:               ${map.label}`)
  lines.push(`Date:                ${new Date(map.inspectionDate).toISOString().slice(0, 10)}`)
  lines.push(`Component Type:      ${map.componentType}`)
  lines.push(`Nominal Thickness:   ${map.nominalThickness.toFixed(2)} mm`)
  lines.push(`Retirement Thickness:${map.retirementThickness.toFixed(2)} mm`)
  lines.push(`Design Pressure:     ${map.designPressure.toFixed(2)} MPa`)
  if (map.outerDiameter > 0) {
    lines.push(`Outer Diameter:      ${map.outerDiameter.toFixed(1)} mm`)
  }
  lines.push(`Grid Size:           ${map.rows} x ${map.cols}`)
  lines.push(`Physical Size:       ${map.physicalWidth.toFixed(1)} x ${map.physicalHeight.toFixed(1)} mm`)
  lines.push("")

  // Statistics
  const stats = calculateThicknessStatistics(map)
  if (stats) {
    lines.push("-".repeat(40))
    lines.push("STATISTICAL SUMMARY")
    lines.push("-".repeat(40))
    lines.push(`Readings:       ${stats.count}`)
    lines.push(`Minimum:        ${stats.min.toFixed(2)} mm`)
    lines.push(`Maximum:        ${stats.max.toFixed(2)} mm`)
    lines.push(`Mean:           ${stats.mean.toFixed(2)} mm`)
    lines.push(`Median:         ${stats.median.toFixed(2)} mm`)
    lines.push(`Std Dev:        ${stats.stdDev.toFixed(3)} mm`)
    lines.push(`95% CI:         [${stats.ci95.lower.toFixed(2)}, ${stats.ci95.upper.toFixed(2)}] mm`)
    lines.push("")
  }

  // Min location
  const minResult = findMinimumThickness(map)
  if (minResult) {
    lines.push("-".repeat(40))
    lines.push("MINIMUM THICKNESS LOCATION")
    lines.push("-".repeat(40))
    lines.push(`Thickness:   ${minResult.thickness.toFixed(2)} mm`)
    lines.push(`Position:    Row ${minResult.row}, Col ${minResult.col}`)
    lines.push(`Physical:    X=${minResult.physicalX.toFixed(1)} mm, Y=${minResult.physicalY.toFixed(1)} mm`)
    lines.push(`Wall Loss:   ${minResult.wallLossPercent.toFixed(1)}%`)
    lines.push("")
  }

  // MAWP
  const mawp = calculateMAWP(map)
  lines.push("-".repeat(40))
  lines.push("MAWP CALCULATION")
  lines.push("-".repeat(40))
  lines.push(`Method:         ${mawp.method}`)
  lines.push(`t_min:          ${mawp.tMin.toFixed(2)} mm`)
  lines.push(`MAWP:           ${mawp.mawp.toFixed(3)} MPa (${mawp.mawpPsi.toFixed(0)} psi)`)
  lines.push(`Design P:       ${map.designPressure.toFixed(3)} MPa`)
  lines.push(`Safety Margin:  ${mawp.safetyMargin.toFixed(2)}`)
  lines.push(`Fit for Service:${mawp.fitForService ? " YES" : " NO"}`)
  lines.push("")

  // CML points
  if (map.cmlPoints.length > 0) {
    lines.push("-".repeat(40))
    lines.push("CML POINTS")
    lines.push("-".repeat(40))
    lines.push(`${"ID".padEnd(12)} ${"Label".padEnd(10)} ${"Thick.".padEnd(8)} ${"Rate".padEnd(10)} ${"R.Life".padEnd(8)} Severity`)
    map.cmlPoints.forEach((cml) => {
      const lastReading = cml.readings.length > 0 ? cml.readings[cml.readings.length - 1].thickness : 0
      lines.push(
        `${cml.id.padEnd(12)} ` +
        `${cml.label.padEnd(10)} ` +
        `${lastReading.toFixed(2).padEnd(8)} ` +
        `${(cml.corrosionRate?.toFixed(3) ?? "N/A").padEnd(10)} ` +
        `${(cml.remainingLife?.toFixed(1) ?? "N/A").padEnd(8)} ` +
        `${cml.severity}`,
      )
    })
    lines.push("")
  }

  // Thickness grid
  lines.push("-".repeat(40))
  lines.push("THICKNESS GRID (mm)")
  lines.push("-".repeat(40))

  // Column headers
  const colHeaders = "     " + Array.from({ length: map.cols }, (_, i) =>
    String(i + 1).padStart(7),
  ).join("")
  lines.push(colHeaders)

  for (let r = 0; r < map.rows; r++) {
    const rowLabel = String(r + 1).padStart(3) + "  "
    const cells = map.grid[r].map((cell) => {
      if (!cell.hasData) return "  ---  "
      return cell.thickness.toFixed(2).padStart(7)
    }).join("")
    lines.push(rowLabel + cells)
  }

  lines.push("")
  lines.push(sep.repeat(70))
  lines.push("END OF REPORT")
  lines.push(sep.repeat(70))

  return lines.join("\n")
}

// ---------------------------------------------------------------------------
// Demo data generator for testing
// ---------------------------------------------------------------------------

export function generateDemoCorrosionMap(): CorrosionMap {
  const rows = 20
  const cols = 24
  const nominal = 10.0 // mm

  let map = createCorrosionMap({
    id: "demo-corrosion-001",
    label: "8\" Pipe Section - 6 O'Clock",
    rows,
    cols,
    physicalWidth: 600,
    physicalHeight: 500,
    nominalThickness: nominal,
    retirementThickness: 3.0,
    designPressure: 2.5,
    outerDiameter: 219.1,
    allowableStress: 138,
    jointEfficiency: 1.0,
    componentType: "pipe",
  })

  // Set previous inspection data
  const msPerYear = 365.25 * 24 * 3600 * 1000
  map = {
    ...map,
    previousInspection: {
      date: Date.now() - 3 * msPerYear,
      minThickness: 6.8,
      avgThickness: 8.9,
    },
  }

  // Generate realistic corrosion pattern
  const data: (number | null)[][] = []
  for (let r = 0; r < rows; r++) {
    data[r] = []
    for (let c = 0; c < cols; c++) {
      let thickness = nominal

      // General thinning gradient (bottom of pipe corrodes more)
      const yFactor = r / rows
      thickness -= yFactor * 1.2

      // Corrosion patch 1: general thinning area
      const d1x = (c - 8) / cols * 2
      const d1y = (r - 10) / rows * 2
      const dist1 = Math.sqrt(d1x * d1x + d1y * d1y)
      if (dist1 < 0.4) {
        thickness -= (0.4 - dist1) * 8
      }

      // Corrosion patch 2: pitting cluster
      const d2x = (c - 18) / cols * 2
      const d2y = (r - 6) / rows * 2
      const dist2 = Math.sqrt(d2x * d2x + d2y * d2y)
      if (dist2 < 0.25) {
        thickness -= (0.25 - dist2) * 5
        // Add pitting randomness
        thickness -= Math.random() * 1.5
      }

      // Corrosion patch 3: mild thinning
      const d3x = (c - 15) / cols * 2
      const d3y = (r - 15) / rows * 2
      const dist3 = Math.sqrt(d3x * d3x + d3y * d3y)
      if (dist3 < 0.35) {
        thickness -= (0.35 - dist3) * 4
      }

      // Add measurement noise
      thickness += (Math.random() - 0.5) * 0.3

      // Clamp
      thickness = Math.max(1.0, Math.min(nominal + 0.5, thickness))

      data[r][c] = thickness
    }
  }

  map = loadThicknessGrid(map, data)

  // Add CML points
  map = addCMLPoint(map, { label: "CML-1", row: 5, col: 5, notes: "Upstream of corrosion zone" })
  map = addCMLPoint(map, { label: "CML-2", row: 10, col: 8, notes: "Center of general thinning" })
  map = addCMLPoint(map, { label: "CML-3", row: 6, col: 18, notes: "Pitting cluster area" })
  map = addCMLPoint(map, { label: "CML-4", row: 15, col: 15, notes: "Mild thinning zone" })
  map = addCMLPoint(map, { label: "CML-5", row: 3, col: 12, notes: "Reference - near nominal" })

  // Add historical readings to CMLs for rate calculation
  const now = Date.now()
  map.cmlPoints.forEach((cml, i) => {
    const currentThickness = map.grid[cml.row]?.[cml.col]?.thickness ?? nominal
    // Simulate 3 years of readings
    const readings: CMLReading[] = [
      { thickness: currentThickness + 1.2, timestamp: now - 3 * msPerYear },
      { thickness: currentThickness + 0.6, timestamp: now - 1.5 * msPerYear },
      { thickness: currentThickness, timestamp: now },
    ]
    map = addCMLReading(map, cml.id, readings[0])
    map = addCMLReading(map, cml.id, readings[1])
    map = addCMLReading(map, cml.id, readings[2])
  })

  map = updateCMLsFromGrid(map)

  return map
}
