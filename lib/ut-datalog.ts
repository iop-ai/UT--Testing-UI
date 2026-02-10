// Ultrasonic Testing Data Logging Engine
// Comprehensive data logging with grid-based organization, statistics,
// trend analysis, data validation, and search/filter capabilities.
//
// Compatible with common UT data formats (CSV, JSON, grid-based thickness mapping).

// ---------------------------------------------------------------------------
// Type Definitions
// ---------------------------------------------------------------------------

/** Flags that can be applied to individual readings */
export type ReadingFlag =
  | "valid"
  | "suspect"
  | "outlier"
  | "coupling-loss"
  | "unstable"
  | "manual-entry"
  | "edited"
  | "deleted"

/** A single logged measurement reading */
export interface LogEntry {
  /** Unique identifier */
  id: string
  /** ISO-8601 timestamp when reading was taken */
  timestamp: string
  /** Grid row index (0-based), or -1 if not on grid */
  row: number
  /** Grid column index (0-based), or -1 if not on grid */
  col: number
  /** Row label (e.g., "A", "B", "C" or "1", "2", "3") */
  rowLabel: string
  /** Column label (e.g., "1", "2", "3") */
  colLabel: string
  /** Scan position as percentage of surface (0-100) */
  positionX: number
  /** Scan position as percentage of surface (0-100) */
  positionY: number
  /** Measured wall thickness in mm */
  thickness: number
  /** Peak amplitude as % FSH */
  amplitude: number
  /** Gate A triggered */
  gateATriggered: boolean
  /** Gate A peak time in microseconds */
  gateATime: number
  /** Gate A peak amplitude % FSH */
  gateAAmplitude: number
  /** Gate B triggered */
  gateBTriggered: boolean
  /** Gate B peak time in microseconds */
  gateBTime: number
  /** Gate B peak amplitude % FSH */
  gateBAmplitude: number
  /** Coupling quality 0-1 */
  couplingQuality: number
  /** Sound velocity used for this reading (m/s) */
  velocity: number
  /** Probe frequency (MHz) */
  frequency: number
  /** Data quality flag */
  flag: ReadingFlag
  /** Optional operator notes */
  notes: string
}

/** Grid configuration for organizing readings */
export interface GridConfig {
  /** Number of rows in the grid */
  rows: number
  /** Number of columns in the grid */
  cols: number
  /** Row labeling mode */
  rowLabelMode: "alpha" | "numeric" | "custom"
  /** Column labeling mode */
  colLabelMode: "alpha" | "numeric" | "custom"
  /** Custom row labels (used when rowLabelMode = "custom") */
  customRowLabels?: string[]
  /** Custom column labels (used when colLabelMode = "custom") */
  customColLabels?: string[]
  /** Grid origin position (top-left corner) in mm from reference */
  originX: number
  /** Grid origin position (top-left corner) in mm from reference */
  originY: number
  /** Row spacing in mm */
  rowSpacing: number
  /** Column spacing in mm */
  colSpacing: number
  /** Nominal wall thickness for the grid area (mm) */
  nominalThickness: number
  /** Minimum acceptable thickness (mm) -- used for color coding */
  minAcceptableThickness: number
}

/** Statistics for a single grid cell or region */
export interface GridCell {
  /** Grid row index */
  row: number
  /** Grid column index */
  col: number
  /** Row label */
  rowLabel: string
  /** Column label */
  colLabel: string
  /** All readings logged in this cell */
  readings: LogEntry[]
  /** Number of valid readings */
  count: number
  /** Minimum thickness reading */
  min: number
  /** Maximum thickness reading */
  max: number
  /** Average (mean) thickness */
  average: number
  /** Standard deviation of thickness readings */
  stdDev: number
  /** Most recent reading */
  lastReading: LogEntry | null
  /** Whether this cell has any flagged readings */
  hasFlaggedReadings: boolean
  /** Whether thickness is below minimum acceptable */
  belowMinimum: boolean
}

/** Trend data from multiple inspections at the same location */
export interface TrendData {
  /** Location identifier (e.g., "A-1", "B-3") */
  locationId: string
  /** Row label */
  rowLabel: string
  /** Column label */
  colLabel: string
  /** Array of inspection data points ordered by date */
  inspections: {
    date: string
    thickness: number
    inspectionId: string
  }[]
  /** Calculated corrosion rate (mm/year), negative = thinning */
  corrosionRate: number
  /** Correlation coefficient (R-squared) of the linear fit */
  rSquared: number
  /** Predicted remaining life in years (to reach minimum thickness) */
  remainingLife: number | null
  /** Confidence level: "high" if R^2 > 0.85, "medium" if > 0.5, "low" otherwise */
  confidence: "high" | "medium" | "low"
}

/** Filter criteria for searching log entries */
export interface LogFilter {
  /** Minimum thickness (inclusive) */
  minThickness?: number
  /** Maximum thickness (inclusive) */
  maxThickness?: number
  /** Minimum amplitude % FSH */
  minAmplitude?: number
  /** Maximum amplitude % FSH */
  maxAmplitude?: number
  /** Specific row indices to include */
  rows?: number[]
  /** Specific column indices to include */
  cols?: number[]
  /** Flags to include (if empty, all flags are included) */
  flags?: ReadingFlag[]
  /** Flags to exclude */
  excludeFlags?: ReadingFlag[]
  /** Start date (ISO-8601) */
  startDate?: string
  /** End date (ISO-8601) */
  endDate?: string
  /** Minimum coupling quality */
  minCouplingQuality?: number
  /** Text search in notes */
  notesSearch?: string
  /** Only include readings where gate A triggered */
  gateATriggered?: boolean
  /** Only include readings where gate B triggered */
  gateBTriggered?: boolean
}

/** Job information header for the data log */
export interface JobInfo {
  /** Job or work order number */
  jobNumber: string
  /** Inspector name / operator ID */
  inspectorName: string
  /** Inspector certification level (e.g., "UT Level II") */
  certificationLevel: string
  /** Component or asset identifier */
  componentId: string
  /** Component description */
  componentDescription: string
  /** Material specification */
  materialSpec: string
  /** Drawing or P&ID reference */
  drawingReference: string
  /** Inspection procedure reference */
  procedureReference: string
  /** Instrument make/model */
  instrumentId: string
  /** Instrument serial number */
  instrumentSerial: string
  /** Probe description */
  probeDescription: string
  /** Probe serial number */
  probeSerial: string
  /** Couplant type */
  couplantType: string
  /** Calibration block ID */
  calibrationBlockId: string
  /** Surface condition */
  surfaceCondition: string
  /** Surface temperature (deg C) */
  surfaceTemperature: number
  /** Inspection date (ISO-8601) */
  inspectionDate: string
  /** Acceptance criteria code reference */
  acceptanceCriteria: string
  /** General notes */
  notes: string
}

/** The complete data log container */
export interface DataLog {
  /** Unique log identifier */
  id: string
  /** Log format version for compatibility */
  version: string
  /** When the log was created */
  createdAt: string
  /** When the log was last modified */
  modifiedAt: string
  /** Job information header */
  jobInfo: JobInfo
  /** Grid configuration */
  gridConfig: GridConfig
  /** All log entries */
  entries: LogEntry[]
  /** Historical inspection data for trend analysis (from previous inspections) */
  historicalData?: {
    inspectionId: string
    date: string
    entries: { row: number; col: number; thickness: number }[]
  }[]
}

// ---------------------------------------------------------------------------
// Label Generation
// ---------------------------------------------------------------------------

/**
 * Generate a label for a row or column index.
 * "alpha" mode: A, B, C, ..., Z, AA, AB, ...
 * "numeric" mode: 1, 2, 3, ...
 */
export function generateLabel(
  index: number,
  mode: "alpha" | "numeric" | "custom",
  customLabels?: string[],
): string {
  if (mode === "custom" && customLabels && index < customLabels.length) {
    return customLabels[index]
  }
  if (mode === "numeric") {
    return String(index + 1)
  }
  // Alpha mode
  let label = ""
  let n = index
  do {
    label = String.fromCharCode(65 + (n % 26)) + label
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return label
}

/**
 * Generate all row labels for a grid configuration.
 */
export function generateRowLabels(config: GridConfig): string[] {
  const labels: string[] = []
  for (let i = 0; i < config.rows; i++) {
    labels.push(generateLabel(i, config.rowLabelMode, config.customRowLabels))
  }
  return labels
}

/**
 * Generate all column labels for a grid configuration.
 */
export function generateColLabels(config: GridConfig): string[] {
  const labels: string[] = []
  for (let i = 0; i < config.cols; i++) {
    labels.push(generateLabel(i, config.colLabelMode, config.customColLabels))
  }
  return labels
}

// ---------------------------------------------------------------------------
// DataLog Factory
// ---------------------------------------------------------------------------

/** Create a new empty DataLog */
export function createDataLog(jobInfo?: Partial<JobInfo>, gridConfig?: Partial<GridConfig>): DataLog {
  const now = new Date().toISOString()
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    version: "1.0.0",
    createdAt: now,
    modifiedAt: now,
    jobInfo: {
      jobNumber: "",
      inspectorName: "",
      certificationLevel: "",
      componentId: "",
      componentDescription: "",
      materialSpec: "",
      drawingReference: "",
      procedureReference: "",
      instrumentId: "",
      instrumentSerial: "",
      probeDescription: "",
      probeSerial: "",
      couplantType: "Glycerin",
      calibrationBlockId: "",
      surfaceCondition: "",
      surfaceTemperature: 20,
      inspectionDate: now.split("T")[0],
      acceptanceCriteria: "",
      notes: "",
      ...jobInfo,
    },
    gridConfig: {
      rows: 10,
      cols: 10,
      rowLabelMode: "alpha",
      colLabelMode: "numeric",
      originX: 0,
      originY: 0,
      rowSpacing: 25,
      colSpacing: 25,
      nominalThickness: 10,
      minAcceptableThickness: 5,
      ...gridConfig,
    },
    entries: [],
  }
}

/** Create a default empty JobInfo */
export function createDefaultJobInfo(): JobInfo {
  return {
    jobNumber: "",
    inspectorName: "",
    certificationLevel: "",
    componentId: "",
    componentDescription: "",
    materialSpec: "",
    drawingReference: "",
    procedureReference: "",
    instrumentId: "",
    instrumentSerial: "",
    probeDescription: "",
    probeSerial: "",
    couplantType: "Glycerin",
    calibrationBlockId: "",
    surfaceCondition: "",
    surfaceTemperature: 20,
    inspectionDate: new Date().toISOString().split("T")[0],
    acceptanceCriteria: "",
    notes: "",
  }
}

/** Create a default GridConfig */
export function createDefaultGridConfig(): GridConfig {
  return {
    rows: 10,
    cols: 10,
    rowLabelMode: "alpha",
    colLabelMode: "numeric",
    originX: 0,
    originY: 0,
    rowSpacing: 25,
    colSpacing: 25,
    nominalThickness: 10,
    minAcceptableThickness: 5,
  }
}

// ---------------------------------------------------------------------------
// Log Entry Operations
// ---------------------------------------------------------------------------

/** Generate a unique entry ID */
function generateEntryId(): string {
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/** Create a new log entry */
export function createLogEntry(
  data: {
    row: number
    col: number
    positionX: number
    positionY: number
    thickness: number
    amplitude: number
    gateATriggered?: boolean
    gateATime?: number
    gateAAmplitude?: number
    gateBTriggered?: boolean
    gateBTime?: number
    gateBAmplitude?: number
    couplingQuality?: number
    velocity?: number
    frequency?: number
    notes?: string
  },
  gridConfig: GridConfig,
): LogEntry {
  const rowLabel = generateLabel(data.row, gridConfig.rowLabelMode, gridConfig.customRowLabels)
  const colLabel = generateLabel(data.col, gridConfig.colLabelMode, gridConfig.customColLabels)

  return {
    id: generateEntryId(),
    timestamp: new Date().toISOString(),
    row: data.row,
    col: data.col,
    rowLabel,
    colLabel,
    positionX: data.positionX,
    positionY: data.positionY,
    thickness: data.thickness,
    amplitude: data.amplitude,
    gateATriggered: data.gateATriggered ?? false,
    gateATime: data.gateATime ?? 0,
    gateAAmplitude: data.gateAAmplitude ?? 0,
    gateBTriggered: data.gateBTriggered ?? false,
    gateBTime: data.gateBTime ?? 0,
    gateBAmplitude: data.gateBAmplitude ?? 0,
    couplingQuality: data.couplingQuality ?? 1.0,
    velocity: data.velocity ?? 5900,
    frequency: data.frequency ?? 5,
    flag: "valid",
    notes: data.notes ?? "",
  }
}

/** Create a manual log entry (flagged as manual-entry) */
export function createManualEntry(
  row: number,
  col: number,
  thickness: number,
  gridConfig: GridConfig,
  notes?: string,
): LogEntry {
  const entry = createLogEntry(
    {
      row,
      col,
      positionX: (col / Math.max(1, gridConfig.cols - 1)) * 100,
      positionY: (row / Math.max(1, gridConfig.rows - 1)) * 100,
      thickness,
      amplitude: 0,
      notes: notes ?? "Manual entry",
    },
    gridConfig,
  )
  entry.flag = "manual-entry"
  return entry
}

/** Add an entry to the data log */
export function addEntry(log: DataLog, entry: LogEntry): DataLog {
  return {
    ...log,
    modifiedAt: new Date().toISOString(),
    entries: [...log.entries, entry],
  }
}

/** Update an existing entry in the log */
export function updateEntry(log: DataLog, entryId: string, updates: Partial<LogEntry>): DataLog {
  return {
    ...log,
    modifiedAt: new Date().toISOString(),
    entries: log.entries.map((e) =>
      e.id === entryId ? { ...e, ...updates, flag: updates.flag ?? "edited" } : e,
    ),
  }
}

/** Flag an entry (mark as deleted, suspect, etc.) */
export function flagEntry(log: DataLog, entryId: string, flag: ReadingFlag): DataLog {
  return updateEntry(log, entryId, { flag })
}

/** Delete an entry by flagging it (soft delete) */
export function softDeleteEntry(log: DataLog, entryId: string): DataLog {
  return flagEntry(log, entryId, "deleted")
}

/** Hard delete an entry (permanently remove) */
export function hardDeleteEntry(log: DataLog, entryId: string): DataLog {
  return {
    ...log,
    modifiedAt: new Date().toISOString(),
    entries: log.entries.filter((e) => e.id !== entryId),
  }
}

// ---------------------------------------------------------------------------
// Data Validation
// ---------------------------------------------------------------------------

/**
 * Validate readings and automatically flag suspicious ones.
 * Returns a new DataLog with updated flags.
 *
 * Validation rules:
 * 1. Outlier detection: readings > 2 standard deviations from cell mean
 * 2. Coupling loss: coupling quality < 0.3
 * 3. Unstable: amplitude < 10% FSH
 * 4. Zero or negative thickness
 */
export function validateReadings(log: DataLog): DataLog {
  // First pass: compute cell statistics
  const cellStats = new Map<string, { mean: number; stdDev: number }>()
  const cellReadings = new Map<string, LogEntry[]>()

  for (const entry of log.entries) {
    if (entry.flag === "deleted") continue
    const key = `${entry.row}-${entry.col}`
    const existing = cellReadings.get(key) ?? []
    existing.push(entry)
    cellReadings.set(key, existing)
  }

  for (const [key, readings] of cellReadings) {
    const thicknesses = readings
      .filter((r) => r.flag !== "deleted")
      .map((r) => r.thickness)
    if (thicknesses.length === 0) continue
    const mean = thicknesses.reduce((a, b) => a + b, 0) / thicknesses.length
    const variance = thicknesses.reduce((sum, t) => sum + (t - mean) ** 2, 0) / thicknesses.length
    const stdDev = Math.sqrt(variance)
    cellStats.set(key, { mean, stdDev })
  }

  // Second pass: flag entries
  const updatedEntries = log.entries.map((entry) => {
    // Skip already-flagged or deleted entries
    if (entry.flag === "deleted" || entry.flag === "manual-entry") {
      return entry
    }

    const newEntry = { ...entry }

    // Rule: zero or negative thickness
    if (entry.thickness <= 0) {
      newEntry.flag = "suspect"
      return newEntry
    }

    // Rule: coupling loss
    if (entry.couplingQuality < 0.3) {
      newEntry.flag = "coupling-loss"
      return newEntry
    }

    // Rule: unstable signal
    if (entry.amplitude < 10) {
      newEntry.flag = "unstable"
      return newEntry
    }

    // Rule: outlier detection (only if cell has enough readings)
    const key = `${entry.row}-${entry.col}`
    const stats = cellStats.get(key)
    if (stats && stats.stdDev > 0) {
      const cellReadingsList = cellReadings.get(key) ?? []
      if (cellReadingsList.length >= 3) {
        const zScore = Math.abs(entry.thickness - stats.mean) / stats.stdDev
        if (zScore > 2.0) {
          newEntry.flag = "outlier"
          return newEntry
        }
      }
    }

    // All checks passed
    newEntry.flag = "valid"
    return newEntry
  })

  return {
    ...log,
    modifiedAt: new Date().toISOString(),
    entries: updatedEntries,
  }
}

// ---------------------------------------------------------------------------
// Grid Cell Statistics
// ---------------------------------------------------------------------------

/**
 * Calculate statistics for a single grid cell.
 */
export function calculateCellStats(
  entries: LogEntry[],
  row: number,
  col: number,
  gridConfig: GridConfig,
): GridCell {
  const rowLabel = generateLabel(row, gridConfig.rowLabelMode, gridConfig.customRowLabels)
  const colLabel = generateLabel(col, gridConfig.colLabelMode, gridConfig.customColLabels)

  // Filter to valid readings for this cell
  const cellEntries = entries.filter(
    (e) => e.row === row && e.col === col && e.flag !== "deleted",
  )

  if (cellEntries.length === 0) {
    return {
      row,
      col,
      rowLabel,
      colLabel,
      readings: [],
      count: 0,
      min: 0,
      max: 0,
      average: 0,
      stdDev: 0,
      lastReading: null,
      hasFlaggedReadings: false,
      belowMinimum: false,
    }
  }

  const thicknesses = cellEntries.map((e) => e.thickness)
  const min = Math.min(...thicknesses)
  const max = Math.max(...thicknesses)
  const sum = thicknesses.reduce((a, b) => a + b, 0)
  const average = sum / thicknesses.length
  const variance = thicknesses.reduce((acc, t) => acc + (t - average) ** 2, 0) / thicknesses.length
  const stdDev = Math.sqrt(variance)

  const hasFlaggedReadings = cellEntries.some(
    (e) => e.flag !== "valid" && e.flag !== "manual-entry",
  )

  // Sort by timestamp to get last reading
  const sorted = [...cellEntries].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  )

  return {
    row,
    col,
    rowLabel,
    colLabel,
    readings: cellEntries,
    count: cellEntries.length,
    min,
    max,
    average,
    stdDev,
    lastReading: sorted[0] ?? null,
    hasFlaggedReadings,
    belowMinimum: min < gridConfig.minAcceptableThickness,
  }
}

/**
 * Build the complete grid of cell statistics.
 */
export function buildGrid(log: DataLog): GridCell[][] {
  const grid: GridCell[][] = []
  for (let r = 0; r < log.gridConfig.rows; r++) {
    const row: GridCell[] = []
    for (let c = 0; c < log.gridConfig.cols; c++) {
      row.push(calculateCellStats(log.entries, r, c, log.gridConfig))
    }
    grid.push(row)
  }
  return grid
}

/**
 * Get overall statistics for the entire log.
 */
export function getOverallStats(log: DataLog): {
  totalReadings: number
  validReadings: number
  filledCells: number
  totalCells: number
  min: number
  max: number
  average: number
  stdDev: number
  flagCounts: Record<ReadingFlag, number>
} {
  const validEntries = log.entries.filter((e) => e.flag !== "deleted")
  const thicknesses = validEntries.map((e) => e.thickness)

  const flagCounts: Record<ReadingFlag, number> = {
    valid: 0,
    suspect: 0,
    outlier: 0,
    "coupling-loss": 0,
    unstable: 0,
    "manual-entry": 0,
    edited: 0,
    deleted: 0,
  }
  for (const entry of log.entries) {
    flagCounts[entry.flag]++
  }

  // Count filled cells
  const filledCells = new Set<string>()
  for (const entry of validEntries) {
    filledCells.add(`${entry.row}-${entry.col}`)
  }

  if (thicknesses.length === 0) {
    return {
      totalReadings: log.entries.length,
      validReadings: 0,
      filledCells: 0,
      totalCells: log.gridConfig.rows * log.gridConfig.cols,
      min: 0,
      max: 0,
      average: 0,
      stdDev: 0,
      flagCounts,
    }
  }

  const min = Math.min(...thicknesses)
  const max = Math.max(...thicknesses)
  const sum = thicknesses.reduce((a, b) => a + b, 0)
  const average = sum / thicknesses.length
  const variance = thicknesses.reduce((acc, t) => acc + (t - average) ** 2, 0) / thicknesses.length
  const stdDev = Math.sqrt(variance)

  return {
    totalReadings: log.entries.length,
    validReadings: validEntries.length,
    filledCells: filledCells.size,
    totalCells: log.gridConfig.rows * log.gridConfig.cols,
    min,
    max,
    average,
    stdDev,
    flagCounts,
  }
}

// ---------------------------------------------------------------------------
// Trend Analysis
// ---------------------------------------------------------------------------

/**
 * Calculate corrosion rate and remaining life from multiple inspections.
 *
 * Uses linear regression on thickness vs time to determine:
 * - Corrosion rate (mm/year): slope of the regression line
 * - R-squared: goodness of fit
 * - Remaining life: time until thickness reaches minimum acceptable
 *
 * Requires at least 2 inspection data points at the same location.
 */
export function calculateTrend(
  locationId: string,
  rowLabel: string,
  colLabel: string,
  inspections: { date: string; thickness: number; inspectionId: string }[],
  minAcceptableThickness: number,
): TrendData {
  if (inspections.length < 2) {
    return {
      locationId,
      rowLabel,
      colLabel,
      inspections,
      corrosionRate: 0,
      rSquared: 0,
      remainingLife: null,
      confidence: "low",
    }
  }

  // Sort by date
  const sorted = [...inspections].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  )

  // Convert dates to years from first inspection
  const t0 = new Date(sorted[0].date).getTime()
  const msPerYear = 365.25 * 24 * 60 * 60 * 1000

  const xs = sorted.map((p) => (new Date(p.date).getTime() - t0) / msPerYear)
  const ys = sorted.map((p) => p.thickness)

  // Linear regression: y = mx + b
  const n = xs.length
  const sumX = xs.reduce((a, b) => a + b, 0)
  const sumY = ys.reduce((a, b) => a + b, 0)
  const sumXY = xs.reduce((acc, x, i) => acc + x * ys[i], 0)
  const sumX2 = xs.reduce((acc, x) => acc + x * x, 0)

  const denominator = n * sumX2 - sumX * sumX
  if (denominator === 0) {
    return {
      locationId,
      rowLabel,
      colLabel,
      inspections: sorted,
      corrosionRate: 0,
      rSquared: 0,
      remainingLife: null,
      confidence: "low",
    }
  }

  const slope = (n * sumXY - sumX * sumY) / denominator // mm/year
  const intercept = (sumY - slope * sumX) / n

  // R-squared calculation
  const meanY = sumY / n
  const ssTotal = ys.reduce((acc, y) => acc + (y - meanY) ** 2, 0)
  const ssResidual = xs.reduce((acc, x, i) => {
    const predicted = slope * x + intercept
    return acc + (ys[i] - predicted) ** 2
  }, 0)
  const rSquared = ssTotal > 0 ? 1 - ssResidual / ssTotal : 0

  // Remaining life calculation
  // Current thickness estimate (at last inspection time)
  const currentThickness = sorted[sorted.length - 1].thickness
  let remainingLife: number | null = null

  if (slope < 0 && currentThickness > minAcceptableThickness) {
    // slope is negative (thinning), calculate time to reach minimum
    remainingLife = (currentThickness - minAcceptableThickness) / Math.abs(slope)
  } else if (slope >= 0) {
    // Not thinning -- remaining life is effectively infinite
    remainingLife = null
  } else {
    // Already below minimum
    remainingLife = 0
  }

  // Confidence based on R-squared and number of points
  let confidence: TrendData["confidence"] = "low"
  if (rSquared > 0.85 && n >= 3) {
    confidence = "high"
  } else if (rSquared > 0.5 && n >= 2) {
    confidence = "medium"
  }

  return {
    locationId,
    rowLabel,
    colLabel,
    inspections: sorted,
    corrosionRate: slope, // negative = thinning
    rSquared,
    remainingLife,
    confidence,
  }
}

/**
 * Calculate trend data for all grid cells that have historical data.
 */
export function calculateAllTrends(log: DataLog): TrendData[] {
  if (!log.historicalData || log.historicalData.length === 0) {
    return []
  }

  const trends: TrendData[] = []
  const rowLabels = generateRowLabels(log.gridConfig)
  const colLabels = generateColLabels(log.gridConfig)

  for (let r = 0; r < log.gridConfig.rows; r++) {
    for (let c = 0; c < log.gridConfig.cols; c++) {
      const locationId = `${rowLabels[r]}-${colLabels[c]}`
      const inspections: { date: string; thickness: number; inspectionId: string }[] = []

      // Gather historical data for this cell
      for (const hist of log.historicalData) {
        const match = hist.entries.find((e) => e.row === r && e.col === c)
        if (match) {
          inspections.push({
            date: hist.date,
            thickness: match.thickness,
            inspectionId: hist.inspectionId,
          })
        }
      }

      // Add current inspection data
      const currentCell = calculateCellStats(log.entries, r, c, log.gridConfig)
      if (currentCell.count > 0) {
        inspections.push({
          date: log.jobInfo.inspectionDate,
          thickness: currentCell.average,
          inspectionId: log.id,
        })
      }

      if (inspections.length >= 2) {
        trends.push(
          calculateTrend(
            locationId,
            rowLabels[r],
            colLabels[c],
            inspections,
            log.gridConfig.minAcceptableThickness,
          ),
        )
      }
    }
  }

  return trends
}

// ---------------------------------------------------------------------------
// Search and Filter
// ---------------------------------------------------------------------------

/**
 * Filter log entries based on criteria.
 */
export function filterEntries(entries: LogEntry[], filter: LogFilter): LogEntry[] {
  return entries.filter((entry) => {
    // Thickness range
    if (filter.minThickness !== undefined && entry.thickness < filter.minThickness) return false
    if (filter.maxThickness !== undefined && entry.thickness > filter.maxThickness) return false

    // Amplitude range
    if (filter.minAmplitude !== undefined && entry.amplitude < filter.minAmplitude) return false
    if (filter.maxAmplitude !== undefined && entry.amplitude > filter.maxAmplitude) return false

    // Row filter
    if (filter.rows && filter.rows.length > 0 && !filter.rows.includes(entry.row)) return false

    // Column filter
    if (filter.cols && filter.cols.length > 0 && !filter.cols.includes(entry.col)) return false

    // Flag include filter
    if (filter.flags && filter.flags.length > 0 && !filter.flags.includes(entry.flag)) return false

    // Flag exclude filter
    if (filter.excludeFlags && filter.excludeFlags.length > 0 && filter.excludeFlags.includes(entry.flag)) {
      return false
    }

    // Date range
    if (filter.startDate) {
      const entryDate = new Date(entry.timestamp).getTime()
      const startDate = new Date(filter.startDate).getTime()
      if (entryDate < startDate) return false
    }
    if (filter.endDate) {
      const entryDate = new Date(entry.timestamp).getTime()
      const endDate = new Date(filter.endDate).getTime()
      if (entryDate > endDate) return false
    }

    // Coupling quality
    if (filter.minCouplingQuality !== undefined && entry.couplingQuality < filter.minCouplingQuality) {
      return false
    }

    // Notes search
    if (filter.notesSearch && filter.notesSearch.length > 0) {
      if (!entry.notes.toLowerCase().includes(filter.notesSearch.toLowerCase())) {
        return false
      }
    }

    // Gate triggers
    if (filter.gateATriggered !== undefined && entry.gateATriggered !== filter.gateATriggered) {
      return false
    }
    if (filter.gateBTriggered !== undefined && entry.gateBTriggered !== filter.gateBTriggered) {
      return false
    }

    return true
  })
}

/**
 * Search entries and return sorted results.
 */
export function searchEntries(
  log: DataLog,
  filter: LogFilter,
  sortBy: "timestamp" | "thickness" | "amplitude" | "position" = "timestamp",
  sortOrder: "asc" | "desc" = "desc",
): LogEntry[] {
  let results = filterEntries(log.entries, filter)

  // Sort
  results = results.sort((a, b) => {
    let cmp = 0
    switch (sortBy) {
      case "timestamp":
        cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        break
      case "thickness":
        cmp = a.thickness - b.thickness
        break
      case "amplitude":
        cmp = a.amplitude - b.amplitude
        break
      case "position":
        cmp = a.row * 1000 + a.col - (b.row * 1000 + b.col)
        break
    }
    return sortOrder === "asc" ? cmp : -cmp
  })

  return results
}

// ---------------------------------------------------------------------------
// Color Coding Utilities
// ---------------------------------------------------------------------------

/**
 * Get a color for a thickness value based on nominal and minimum thresholds.
 * Returns a CSS color string.
 *
 * Color scale:
 *   - Green: thickness >= nominal (healthy)
 *   - Yellow: between nominal and minimum (thinning)
 *   - Orange: near minimum (warning)
 *   - Red: below minimum (critical)
 *   - Gray: no reading
 */
export function getThicknessColor(
  thickness: number | null,
  nominalThickness: number,
  minAcceptableThickness: number,
): string {
  if (thickness === null || thickness === 0) return "#6b7280" // gray-500
  if (thickness >= nominalThickness * 0.95) return "#22c55e" // green-500
  if (thickness >= nominalThickness * 0.8) return "#84cc16" // lime-500
  if (thickness >= (nominalThickness + minAcceptableThickness) / 2) return "#eab308" // yellow-500
  if (thickness >= minAcceptableThickness) return "#f97316" // orange-500
  return "#ef4444" // red-500
}

/**
 * Get a flag color for display.
 */
export function getFlagColor(flag: ReadingFlag): string {
  switch (flag) {
    case "valid":
      return "#22c55e" // green
    case "suspect":
      return "#f97316" // orange
    case "outlier":
      return "#ef4444" // red
    case "coupling-loss":
      return "#a855f7" // purple
    case "unstable":
      return "#eab308" // yellow
    case "manual-entry":
      return "#3b82f6" // blue
    case "edited":
      return "#06b6d4" // cyan
    case "deleted":
      return "#6b7280" // gray
    default:
      return "#6b7280"
  }
}

/**
 * Get a human-readable flag description.
 */
export function getFlagDescription(flag: ReadingFlag): string {
  switch (flag) {
    case "valid":
      return "Valid reading"
    case "suspect":
      return "Suspicious reading"
    case "outlier":
      return "Statistical outlier"
    case "coupling-loss":
      return "Poor coupling detected"
    case "unstable":
      return "Unstable signal"
    case "manual-entry":
      return "Manually entered"
    case "edited":
      return "Edited by operator"
    case "deleted":
      return "Deleted"
    default:
      return "Unknown"
  }
}

// ---------------------------------------------------------------------------
// Position to Grid Mapping
// ---------------------------------------------------------------------------

/**
 * Convert a scan position (0-100 percentage) to the nearest grid cell.
 */
export function positionToGridCell(
  posX: number,
  posY: number,
  gridConfig: GridConfig,
): { row: number; col: number } {
  const col = Math.min(
    gridConfig.cols - 1,
    Math.max(0, Math.round((posX / 100) * (gridConfig.cols - 1))),
  )
  const row = Math.min(
    gridConfig.rows - 1,
    Math.max(0, Math.round((posY / 100) * (gridConfig.rows - 1))),
  )
  return { row, col }
}

/**
 * Convert a grid cell to a scan position (0-100 percentage).
 */
export function gridCellToPosition(
  row: number,
  col: number,
  gridConfig: GridConfig,
): { posX: number; posY: number } {
  const posX = gridConfig.cols > 1 ? (col / (gridConfig.cols - 1)) * 100 : 50
  const posY = gridConfig.rows > 1 ? (row / (gridConfig.rows - 1)) * 100 : 50
  return { posX, posY }
}
