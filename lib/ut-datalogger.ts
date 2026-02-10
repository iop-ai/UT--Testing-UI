// Thickness Gauge-style Data Logger for Ultrasonic Thickness Gauging
//
// Comprehensive data logger modelled after the a thickness gauge instrument.
// Provides file management, multiple grid patterns, per-reading storage with
// full instrument state capture, navigation, statistics, and export.
//
// All data is persisted in localStorage under the key prefix "ut-dl-".

import type { WaveformPoint } from "./ut-signal"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_PREFIX = "ut-dl-"
const FILE_INDEX_KEY = "ut-dl-index"
const MAX_WAVEFORM_POINTS = 200 // Compressed A-scan snapshot size
const MAX_BSCAN_STRIP_LINES = 500

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Grid pattern types matching Thickness Gauge */
export type GridPattern =
  | "linear"    // Sequential: ID001, ID002, ...
  | "grid-2d"   // Rows x Columns: A1, A2, B1, B2, ...
  | "custom"    // User-defined point identifiers
  | "boiler"    // Circumferential: 12:00, 1:00, 2:00, ...
  | "sequence"  // Start/increment: CML-001, CML-002, ...

/** Reading flags */
export type ReadingFlag = "normal" | "LOS" | "low-amp" | "alarm" | "manual" | "suspect"

/** Measurement mode at time of capture */
export type MeasurementMode =
  | "pulse-echo"
  | "echo-echo"
  | "thru-transmission"
  | "mode-3"

/** Grid configuration */
export interface GridConfig {
  pattern: GridPattern
  // Linear
  linearPrefix: string        // e.g. "ID"
  linearStart: number         // starting number
  linearCount: number         // total points

  // 2D Grid
  gridRows: number            // number of rows
  gridCols: number            // number of columns
  rowLabelMode: "alpha" | "numeric" // A,B,C or 1,2,3
  colLabelMode: "alpha" | "numeric"

  // Custom
  customIDs: string[]

  // Boiler (circumferential)
  boilerPositions: number     // how many clock positions (12 = every hour)
  boilerElevations: number    // number of vertical levels
  boilerElevationLabels: string[] // custom labels for each level

  // Sequence
  sequencePrefix: string      // e.g. "CML-"
  sequenceStart: number       // starting number
  sequenceIncrement: number   // step between IDs
  sequenceCount: number       // total points
  sequenceZeroPad: number     // zero-padding width (3 = 001)
}

/** File header -- stored metadata about the inspection */
export interface FileHeader {
  jobName: string
  inspector: string
  date: string                // ISO date string
  probe: string               // probe description
  velocity: number            // m/s at time of file creation
  zeroOffset: number          // mm
  material: string
  serialNumber: string
  notes: string
}

/** Compressed A-scan waveform snapshot */
export interface WaveformSnapshot {
  /** Downsampled amplitude values */
  amplitudes: number[]
  /** Time range [startUs, endUs] */
  timeRange: [number, number]
  /** Rectification mode used */
  rectification: "rf" | "half-wave" | "full-wave"
}

/** B-scan strip data point */
export interface BScanStripPoint {
  thickness: number
  amplitude: number
  timestamp: number
}

/** Individual measurement data point */
export interface DataPoint {
  /** Unique point identifier (e.g. "A1", "ID001", "12:00 L1") */
  pointID: string
  /** Thickness value in mm (NaN if LOS) */
  thickness: number
  /** Peak amplitude in % FSH */
  amplitude: number
  /** Compressed A-scan waveform snapshot */
  waveformSnapshot: WaveformSnapshot | null
  /** B-scan strip data for this point */
  bScanStrip: BScanStripPoint[]
  /** Measurement mode used */
  measurementMode: MeasurementMode
  /** Sound velocity at time of measurement (m/s) */
  velocity: number
  /** Zero offset at time of measurement (mm) */
  zeroOffset: number
  /** Reading flag */
  flag: ReadingFlag
  /** ISO timestamp */
  timestamp: string
  /** User notes */
  notes: string
  /** Whether this cell has been stored (vs empty placeholder) */
  stored: boolean
  /** Gate A measurement time (us) */
  gateTime: number
  /** Gate A peak amplitude (% FSH) */
  gateAmplitude: number
  /** Sound path (mm) */
  soundPath: number
  /** Gain at time of measurement (dB) */
  gain: number
}

/** File-level statistics */
export interface FileStats {
  /** Minimum thickness with location */
  min: { value: number; pointID: string } | null
  /** Maximum thickness with location */
  max: { value: number; pointID: string } | null
  /** Average thickness */
  average: number
  /** Number of stored readings */
  storedCount: number
  /** Total number of cells/slots */
  totalCells: number
  /** Standard deviation */
  standardDeviation: number
  /** Count by flag type */
  flagCounts: Record<ReadingFlag, number>
  /** Completion percentage */
  completionPct: number
}

/** Complete data file */
export interface DataFile {
  /** Unique file identifier */
  id: string
  /** File name (user-facing) */
  name: string
  /** File header with job metadata */
  header: FileHeader
  /** Grid configuration */
  gridConfig: GridConfig
  /** All data point IDs in order */
  pointIDs: string[]
  /** Map of point ID -> DataPoint */
  points: Record<string, DataPoint>
  /** Current cursor position (index into pointIDs) */
  cursorIndex: number
  /** B-scan strip log (continuous, independent of grid) */
  bScanStripLog: BScanStripPoint[]
  /** Creation timestamp */
  createdAt: string
  /** Last modified timestamp */
  modifiedAt: string
  /** File is currently open */
  isOpen: boolean
}

// ---------------------------------------------------------------------------
// Grid ID generation
// ---------------------------------------------------------------------------

/** Generate row labels: A, B, C, ... or 1, 2, 3, ... */
function generateLabels(count: number, mode: "alpha" | "numeric"): string[] {
  const labels: string[] = []
  if (mode === "alpha") {
    for (let i = 0; i < count; i++) {
      // A-Z, then AA, AB, ...
      if (i < 26) {
        labels.push(String.fromCharCode(65 + i))
      } else {
        const first = String.fromCharCode(65 + Math.floor(i / 26) - 1)
        const second = String.fromCharCode(65 + (i % 26))
        labels.push(first + second)
      }
    }
  } else {
    for (let i = 0; i < count; i++) {
      labels.push(String(i + 1))
    }
  }
  return labels
}

/** Zero-pad a number */
function zeroPad(num: number, width: number): string {
  return String(num).padStart(width, "0")
}

/** Generate all point IDs for a given grid configuration */
export function generatePointIDs(config: GridConfig): string[] {
  const ids: string[] = []

  switch (config.pattern) {
    case "linear": {
      for (let i = 0; i < config.linearCount; i++) {
        ids.push(`${config.linearPrefix}${zeroPad(config.linearStart + i, 3)}`)
      }
      break
    }

    case "grid-2d": {
      const rowLabels = generateLabels(config.gridRows, config.rowLabelMode)
      const colLabels = generateLabels(config.gridCols, config.colLabelMode)
      for (const row of rowLabels) {
        for (const col of colLabels) {
          ids.push(`${row}${col}`)
        }
      }
      break
    }

    case "custom": {
      ids.push(...config.customIDs)
      break
    }

    case "boiler": {
      const positions = config.boilerPositions
      for (let elev = 0; elev < config.boilerElevations; elev++) {
        const elevLabel = config.boilerElevationLabels[elev] || `L${elev + 1}`
        for (let pos = 0; pos < positions; pos++) {
          // Clock position formatting
          const hour = pos === 0 ? 12 : pos
          const clockLabel = `${hour}:00`
          ids.push(`${clockLabel} ${elevLabel}`)
        }
      }
      break
    }

    case "sequence": {
      for (let i = 0; i < config.sequenceCount; i++) {
        const num = config.sequenceStart + i * config.sequenceIncrement
        ids.push(`${config.sequencePrefix}${zeroPad(num, config.sequenceZeroPad)}`)
      }
      break
    }
  }

  return ids
}

// ---------------------------------------------------------------------------
// Default factories
// ---------------------------------------------------------------------------

/** Create a default grid configuration */
export function createDefaultGridConfig(pattern: GridPattern = "linear"): GridConfig {
  return {
    pattern,
    // Linear
    linearPrefix: "ID",
    linearStart: 1,
    linearCount: 100,
    // 2D Grid
    gridRows: 10,
    gridCols: 10,
    rowLabelMode: "alpha",
    colLabelMode: "numeric",
    // Custom
    customIDs: [],
    // Boiler
    boilerPositions: 12,
    boilerElevations: 3,
    boilerElevationLabels: ["Top", "Mid", "Bot"],
    // Sequence
    sequencePrefix: "CML-",
    sequenceStart: 1,
    sequenceIncrement: 1,
    sequenceCount: 50,
    sequenceZeroPad: 3,
  }
}

/** Create a default file header */
export function createDefaultFileHeader(): FileHeader {
  return {
    jobName: "",
    inspector: "",
    date: new Date().toISOString().split("T")[0]!,
    probe: "",
    velocity: 5900,
    zeroOffset: 0,
    material: "Carbon Steel",
    serialNumber: "",
    notes: "",
  }
}

/** Create an empty data point */
export function createEmptyDataPoint(pointID: string): DataPoint {
  return {
    pointID,
    thickness: NaN,
    amplitude: 0,
    waveformSnapshot: null,
    bScanStrip: [],
    measurementMode: "pulse-echo",
    velocity: 5900,
    zeroOffset: 0,
    flag: "normal",
    timestamp: "",
    notes: "",
    stored: false,
    gateTime: 0,
    gateAmplitude: 0,
    soundPath: 0,
    gain: 0,
  }
}

// ---------------------------------------------------------------------------
// Waveform compression
// ---------------------------------------------------------------------------

/** Compress a full waveform into a snapshot */
export function compressWaveform(
  waveform: WaveformPoint[],
  rectification: "rf" | "half-wave" | "full-wave",
): WaveformSnapshot | null {
  if (!waveform || waveform.length === 0) return null

  const step = Math.max(1, Math.floor(waveform.length / MAX_WAVEFORM_POINTS))
  const amplitudes: number[] = []
  for (let i = 0; i < waveform.length; i += step) {
    // Round to 3 decimal places for storage efficiency
    amplitudes.push(Math.round(waveform[i]!.amplitude * 1000) / 1000)
  }

  return {
    amplitudes,
    timeRange: [waveform[0]!.time, waveform[waveform.length - 1]!.time],
    rectification,
  }
}

// ---------------------------------------------------------------------------
// localStorage persistence
// ---------------------------------------------------------------------------

/** Get the file index from localStorage */
function getFileIndex(): string[] {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem(FILE_INDEX_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

/** Save the file index to localStorage */
function saveFileIndex(index: string[]): void {
  if (typeof window === "undefined") return
  localStorage.setItem(FILE_INDEX_KEY, JSON.stringify(index))
}

/** Save a file to localStorage */
function saveFileToStorage(file: DataFile): void {
  if (typeof window === "undefined") return
  const key = STORAGE_PREFIX + file.id
  localStorage.setItem(key, JSON.stringify(file))
}

/** Load a file from localStorage */
function loadFileFromStorage(id: string): DataFile | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** Delete a file from localStorage */
function removeFileFromStorage(id: string): void {
  if (typeof window === "undefined") return
  localStorage.removeItem(STORAGE_PREFIX + id)
}

// ---------------------------------------------------------------------------
// File management functions
// ---------------------------------------------------------------------------

/** Generate a unique file ID */
function generateFileID(): string {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 6)
  return `${timestamp}-${random}`
}

/**
 * Create a new data file.
 * Generates all point IDs from the grid config, initializes empty data points,
 * saves to localStorage, and returns the file.
 */
export function createFile(
  name: string,
  header: Partial<FileHeader> = {},
  gridConfig: Partial<GridConfig> = {},
): DataFile {
  const fullHeader: FileHeader = { ...createDefaultFileHeader(), ...header }
  const fullGridConfig: GridConfig = { ...createDefaultGridConfig(), ...gridConfig }
  const pointIDs = generatePointIDs(fullGridConfig)

  const points: Record<string, DataPoint> = {}
  for (const id of pointIDs) {
    points[id] = createEmptyDataPoint(id)
  }

  const file: DataFile = {
    id: generateFileID(),
    name,
    header: fullHeader,
    gridConfig: fullGridConfig,
    pointIDs,
    points,
    cursorIndex: 0,
    bScanStripLog: [],
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString(),
    isOpen: true,
  }

  // Save to localStorage
  saveFileToStorage(file)
  const index = getFileIndex()
  index.push(file.id)
  saveFileIndex(index)

  return file
}

/**
 * Open an existing file by ID.
 * Loads from localStorage and returns the file, or null if not found.
 */
export function openFile(id: string): DataFile | null {
  const file = loadFileFromStorage(id)
  if (file) {
    file.isOpen = true
    saveFileToStorage(file)
  }
  return file
}

/**
 * Close a file (marks it as not open, saves state).
 */
export function closeFile(file: DataFile): DataFile {
  const updated = { ...file, isOpen: false, modifiedAt: new Date().toISOString() }
  saveFileToStorage(updated)
  return updated
}

/**
 * Delete a file permanently from localStorage.
 */
export function deleteFile(id: string): boolean {
  const index = getFileIndex()
  const pos = index.indexOf(id)
  if (pos === -1) return false
  index.splice(pos, 1)
  saveFileIndex(index)
  removeFileFromStorage(id)
  return true
}

/** List file summary information */
export interface FileSummary {
  id: string
  name: string
  jobName: string
  inspector: string
  date: string
  pattern: GridPattern
  storedCount: number
  totalCells: number
  createdAt: string
  modifiedAt: string
}

/**
 * List all saved files with summary info.
 */
export function listFiles(): FileSummary[] {
  const index = getFileIndex()
  const summaries: FileSummary[] = []

  for (const id of index) {
    const file = loadFileFromStorage(id)
    if (!file) continue

    let storedCount = 0
    for (const pid of file.pointIDs) {
      if (file.points[pid]?.stored) storedCount++
    }

    summaries.push({
      id: file.id,
      name: file.name,
      jobName: file.header.jobName,
      inspector: file.header.inspector,
      date: file.header.date,
      pattern: file.gridConfig.pattern,
      storedCount,
      totalCells: file.pointIDs.length,
      createdAt: file.createdAt,
      modifiedAt: file.modifiedAt,
    })
  }

  // Sort by modified date, most recent first
  summaries.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime())
  return summaries
}

/**
 * Save the current state of a file to localStorage.
 * Call this after any mutation to persist changes.
 */
export function saveFile(file: DataFile): DataFile {
  const updated = { ...file, modifiedAt: new Date().toISOString() }
  saveFileToStorage(updated)
  return updated
}

// ---------------------------------------------------------------------------
// Reading storage
// ---------------------------------------------------------------------------

/** Parameters for storing a reading */
export interface StoreReadingParams {
  thickness: number
  amplitude: number
  waveform?: WaveformPoint[]
  rectification?: "rf" | "half-wave" | "full-wave"
  measurementMode?: MeasurementMode
  velocity: number
  zeroOffset: number
  flag?: ReadingFlag
  notes?: string
  gateTime?: number
  gateAmplitude?: number
  soundPath?: number
  gain?: number
}

/**
 * Store a reading at the current cursor position.
 * Returns the updated file (auto-saved to localStorage).
 */
export function storeReading(file: DataFile, params: StoreReadingParams): DataFile {
  const pointID = file.pointIDs[file.cursorIndex]
  if (!pointID) return file

  const snapshot = params.waveform
    ? compressWaveform(params.waveform, params.rectification ?? "full-wave")
    : null

  const dataPoint: DataPoint = {
    pointID,
    thickness: params.thickness,
    amplitude: params.amplitude,
    waveformSnapshot: snapshot,
    bScanStrip: [],
    measurementMode: params.measurementMode ?? "pulse-echo",
    velocity: params.velocity,
    zeroOffset: params.zeroOffset,
    flag: params.flag ?? "normal",
    timestamp: new Date().toISOString(),
    notes: params.notes ?? "",
    stored: true,
    gateTime: params.gateTime ?? 0,
    gateAmplitude: params.gateAmplitude ?? 0,
    soundPath: params.soundPath ?? 0,
    gain: params.gain ?? 0,
  }

  const updated: DataFile = {
    ...file,
    points: { ...file.points, [pointID]: dataPoint },
    modifiedAt: new Date().toISOString(),
  }

  // Also add to B-scan strip log
  updated.bScanStripLog = [
    ...file.bScanStripLog,
    {
      thickness: params.thickness,
      amplitude: params.amplitude,
      timestamp: Date.now(),
    },
  ].slice(-MAX_BSCAN_STRIP_LINES)

  saveFileToStorage(updated)
  return updated
}

/**
 * Store a reading at a specific point ID (not necessarily at the cursor).
 */
export function storeReadingAt(
  file: DataFile,
  pointID: string,
  params: StoreReadingParams,
): DataFile {
  const idx = file.pointIDs.indexOf(pointID)
  if (idx === -1) return file

  // Temporarily move cursor, store, then restore
  const withCursor = { ...file, cursorIndex: idx }
  const afterStore = storeReading(withCursor, params)
  return { ...afterStore, cursorIndex: file.cursorIndex }
}

/**
 * Get the reading at a specific point ID.
 */
export function getReading(file: DataFile, pointID: string): DataPoint | null {
  return file.points[pointID] ?? null
}

/**
 * Delete (clear) a reading at a specific point ID.
 * Replaces it with an empty data point.
 */
export function deleteReading(file: DataFile, pointID: string): DataFile {
  if (!file.points[pointID]) return file

  const updated: DataFile = {
    ...file,
    points: {
      ...file.points,
      [pointID]: createEmptyDataPoint(pointID),
    },
    modifiedAt: new Date().toISOString(),
  }

  saveFileToStorage(updated)
  return updated
}

/**
 * Update notes for a specific reading.
 */
export function updateReadingNotes(file: DataFile, pointID: string, notes: string): DataFile {
  const point = file.points[pointID]
  if (!point) return file

  const updated: DataFile = {
    ...file,
    points: {
      ...file.points,
      [pointID]: { ...point, notes },
    },
    modifiedAt: new Date().toISOString(),
  }

  saveFileToStorage(updated)
  return updated
}

/**
 * Update the flag for a specific reading.
 */
export function updateReadingFlag(file: DataFile, pointID: string, flag: ReadingFlag): DataFile {
  const point = file.points[pointID]
  if (!point) return file

  const updated: DataFile = {
    ...file,
    points: {
      ...file.points,
      [pointID]: { ...point, flag },
    },
    modifiedAt: new Date().toISOString(),
  }

  saveFileToStorage(updated)
  return updated
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

/**
 * Get the next empty (unstored) point ID from the current cursor position.
 * If no empty points remain after the cursor, wraps around to the beginning.
 * Returns null if all points are stored.
 */
export function getNextEmptyID(file: DataFile): string | null {
  const total = file.pointIDs.length
  if (total === 0) return null

  // Search forward from cursor
  for (let offset = 0; offset < total; offset++) {
    const idx = (file.cursorIndex + offset) % total
    const pid = file.pointIDs[idx]!
    if (!file.points[pid]?.stored) {
      return pid
    }
  }

  return null // All stored
}

/**
 * Advance the cursor to the next empty cell after storing.
 * This is the standard Thickness Gauge behaviour: after logging a reading,
 * the cursor automatically moves to the next unstored slot.
 */
export function advanceCursor(file: DataFile): DataFile {
  const total = file.pointIDs.length
  if (total === 0) return file

  // Try positions after the current one
  for (let offset = 1; offset <= total; offset++) {
    const idx = (file.cursorIndex + offset) % total
    const pid = file.pointIDs[idx]!
    if (!file.points[pid]?.stored) {
      return { ...file, cursorIndex: idx }
    }
  }

  // All filled -- stay on next sequential position or wrap to 0
  const nextIdx = (file.cursorIndex + 1) % total
  return { ...file, cursorIndex: nextIdx }
}

/**
 * Move cursor forward by one position (regardless of stored state).
 */
export function moveCursorForward(file: DataFile): DataFile {
  if (file.pointIDs.length === 0) return file
  return {
    ...file,
    cursorIndex: (file.cursorIndex + 1) % file.pointIDs.length,
  }
}

/**
 * Move cursor backward by one position (regardless of stored state).
 */
export function moveCursorBackward(file: DataFile): DataFile {
  if (file.pointIDs.length === 0) return file
  return {
    ...file,
    cursorIndex: (file.cursorIndex - 1 + file.pointIDs.length) % file.pointIDs.length,
  }
}

/**
 * Jump cursor to a specific point ID.
 * Returns the file with updated cursor, or unchanged if ID not found.
 */
export function jumpToID(file: DataFile, pointID: string): DataFile {
  const idx = file.pointIDs.indexOf(pointID)
  if (idx === -1) return file
  return { ...file, cursorIndex: idx }
}

/**
 * Jump cursor to the next empty cell (searching forward from current).
 */
export function jumpToNextEmpty(file: DataFile): DataFile {
  const nextID = getNextEmptyID(file)
  if (!nextID) return file
  return jumpToID(file, nextID)
}

/**
 * Get the current cursor point ID.
 */
export function getCurrentPointID(file: DataFile): string | null {
  return file.pointIDs[file.cursorIndex] ?? null
}

/**
 * Get the current cursor data point.
 */
export function getCurrentPoint(file: DataFile): DataPoint | null {
  const pid = getCurrentPointID(file)
  if (!pid) return null
  return file.points[pid] ?? null
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

/**
 * Calculate comprehensive file statistics.
 */
export function getFileStats(file: DataFile): FileStats {
  const flagCounts: Record<ReadingFlag, number> = {
    normal: 0,
    LOS: 0,
    "low-amp": 0,
    alarm: 0,
    manual: 0,
    suspect: 0,
  }

  const storedValues: { value: number; pointID: string }[] = []
  let storedCount = 0

  for (const pid of file.pointIDs) {
    const point = file.points[pid]
    if (!point?.stored) continue
    storedCount++
    flagCounts[point.flag]++

    if (!isNaN(point.thickness) && point.thickness > 0) {
      storedValues.push({ value: point.thickness, pointID: pid })
    }
  }

  if (storedValues.length === 0) {
    return {
      min: null,
      max: null,
      average: 0,
      storedCount,
      totalCells: file.pointIDs.length,
      standardDeviation: 0,
      flagCounts,
      completionPct: file.pointIDs.length > 0
        ? (storedCount / file.pointIDs.length) * 100
        : 0,
    }
  }

  // Find min/max
  let minEntry = storedValues[0]!
  let maxEntry = storedValues[0]!
  let sum = 0
  for (const entry of storedValues) {
    if (entry.value < minEntry.value) minEntry = entry
    if (entry.value > maxEntry.value) maxEntry = entry
    sum += entry.value
  }
  const average = sum / storedValues.length

  // Standard deviation
  let sumSqDiff = 0
  for (const entry of storedValues) {
    const diff = entry.value - average
    sumSqDiff += diff * diff
  }
  const standardDeviation = Math.sqrt(sumSqDiff / storedValues.length)

  return {
    min: { value: minEntry.value, pointID: minEntry.pointID },
    max: { value: maxEntry.value, pointID: maxEntry.pointID },
    average,
    storedCount,
    totalCells: file.pointIDs.length,
    standardDeviation,
    flagCounts,
    completionPct: file.pointIDs.length > 0
      ? (storedCount / file.pointIDs.length) * 100
      : 0,
  }
}

// ---------------------------------------------------------------------------
// Grid view helpers (for 2D grid pattern)
// ---------------------------------------------------------------------------

/** Structured grid cell for display */
export interface GridViewCell {
  pointID: string
  point: DataPoint
  row: number
  col: number
  rowLabel: string
  colLabel: string
}

/**
 * Get the 2D grid view for grid-2d pattern files.
 * Returns a 2D array of GridViewCell for rendering in a table.
 * For non-grid patterns, returns a single-row representation.
 */
export function getGridView(file: DataFile): GridViewCell[][] {
  const config = file.gridConfig

  if (config.pattern === "grid-2d") {
    const rowLabels = generateLabels(config.gridRows, config.rowLabelMode)
    const colLabels = generateLabels(config.gridCols, config.colLabelMode)
    const grid: GridViewCell[][] = []

    let idx = 0
    for (let r = 0; r < config.gridRows; r++) {
      const row: GridViewCell[] = []
      for (let c = 0; c < config.gridCols; c++) {
        const pid = file.pointIDs[idx] ?? ""
        const point = file.points[pid] ?? createEmptyDataPoint(pid)
        row.push({
          pointID: pid,
          point,
          row: r,
          col: c,
          rowLabel: rowLabels[r] ?? String(r),
          colLabel: colLabels[c] ?? String(c),
        })
        idx++
      }
      grid.push(row)
    }
    return grid
  }

  if (config.pattern === "boiler") {
    // Boiler pattern: rows = elevations, cols = clock positions
    const grid: GridViewCell[][] = []
    let idx = 0
    for (let elev = 0; elev < config.boilerElevations; elev++) {
      const row: GridViewCell[] = []
      for (let pos = 0; pos < config.boilerPositions; pos++) {
        const pid = file.pointIDs[idx] ?? ""
        const point = file.points[pid] ?? createEmptyDataPoint(pid)
        const hour = pos === 0 ? 12 : pos
        row.push({
          pointID: pid,
          point,
          row: elev,
          col: pos,
          rowLabel: config.boilerElevationLabels[elev] ?? `L${elev + 1}`,
          colLabel: `${hour}:00`,
        })
        idx++
      }
      grid.push(row)
    }
    return grid
  }

  // Linear, sequence, custom: single row per point (for list-style display)
  const grid: GridViewCell[][] = []
  // Group into rows of 10 for display purposes
  const cols = 10
  const rows = Math.ceil(file.pointIDs.length / cols)
  let idx = 0
  for (let r = 0; r < rows; r++) {
    const row: GridViewCell[] = []
    for (let c = 0; c < cols && idx < file.pointIDs.length; c++) {
      const pid = file.pointIDs[idx]!
      const point = file.points[pid] ?? createEmptyDataPoint(pid)
      row.push({
        pointID: pid,
        point,
        row: r,
        col: c,
        rowLabel: String(r + 1),
        colLabel: String(c + 1),
      })
      idx++
    }
    grid.push(row)
  }
  return grid
}

// ---------------------------------------------------------------------------
// Color coding helpers
// ---------------------------------------------------------------------------

/** Get color for a thickness value relative to nominal */
export function getThicknessColor(
  thickness: number,
  nominalThickness: number,
  minAcceptable: number,
): string {
  if (isNaN(thickness) || thickness <= 0) return "#6b7280" // gray
  if (thickness < minAcceptable) return "#ef4444"           // red - below minimum
  if (thickness < nominalThickness * 0.8) return "#f97316"  // orange - significant loss
  if (thickness < nominalThickness * 0.9) return "#eab308"  // yellow - moderate loss
  if (thickness < nominalThickness * 1.1) return "#22c55e"  // green - nominal
  return "#3b82f6"                                          // blue - above nominal
}

/** Get color for a reading flag */
export function getFlagColor(flag: ReadingFlag): string {
  switch (flag) {
    case "normal":  return "#22c55e"
    case "LOS":     return "#6b7280"
    case "low-amp": return "#f97316"
    case "alarm":   return "#ef4444"
    case "manual":  return "#8b5cf6"
    case "suspect": return "#eab308"
  }
}

/** Get display label for a reading flag */
export function getFlagLabel(flag: ReadingFlag): string {
  switch (flag) {
    case "normal":  return "Normal"
    case "LOS":     return "Loss of Signal"
    case "low-amp": return "Low Amplitude"
    case "alarm":   return "Alarm"
    case "manual":  return "Manual Entry"
    case "suspect": return "Suspect"
  }
}

// ---------------------------------------------------------------------------
// Export functions
// ---------------------------------------------------------------------------

/**
 * Export file data as CSV string.
 * Columns: Point ID, Thickness (mm), Amplitude (% FSH), Velocity (m/s),
 *          Zero Offset (mm), Flag, Timestamp, Notes
 */
export function exportFileCSV(file: DataFile): string {
  const lines: string[] = []

  // Header comment lines
  lines.push(`# File: ${file.name}`)
  lines.push(`# Job: ${file.header.jobName}`)
  lines.push(`# Inspector: ${file.header.inspector}`)
  lines.push(`# Date: ${file.header.date}`)
  lines.push(`# Probe: ${file.header.probe}`)
  lines.push(`# Material: ${file.header.material}`)
  lines.push(`# Velocity: ${file.header.velocity} m/s`)
  lines.push(`# Zero Offset: ${file.header.zeroOffset} mm`)
  lines.push(`# Pattern: ${file.gridConfig.pattern}`)
  lines.push(`# Created: ${file.createdAt}`)
  lines.push(`# Modified: ${file.modifiedAt}`)
  lines.push("")

  // CSV header
  lines.push(
    "Point ID,Thickness (mm),Amplitude (%FSH),Sound Path (mm),Velocity (m/s),Zero Offset (mm),Gain (dB),Mode,Flag,Timestamp,Notes",
  )

  // Data rows (only stored readings)
  for (const pid of file.pointIDs) {
    const point = file.points[pid]
    if (!point?.stored) continue

    const thickness = isNaN(point.thickness) ? "LOS" : point.thickness.toFixed(3)
    const notes = point.notes.replace(/"/g, '""') // escape quotes

    lines.push(
      [
        `"${pid}"`,
        thickness,
        point.amplitude.toFixed(1),
        point.soundPath.toFixed(2),
        point.velocity.toFixed(0),
        point.zeroOffset.toFixed(3),
        point.gain.toFixed(1),
        point.measurementMode,
        point.flag,
        point.timestamp,
        `"${notes}"`,
      ].join(","),
    )
  }

  return lines.join("\n")
}

/**
 * Export file data as a grid CSV (for 2D grid or boiler patterns).
 * Each cell contains the minimum thickness value.
 */
export function exportFileGridCSV(file: DataFile): string {
  const grid = getGridView(file)
  if (grid.length === 0) return ""

  const lines: string[] = []

  // Header comment
  lines.push(`# Grid Export: ${file.name}`)
  lines.push(`# ${file.header.jobName} - ${file.header.date}`)
  lines.push("")

  // Column headers
  const firstRow = grid[0]!
  lines.push("," + firstRow.map((c) => c.colLabel).join(","))

  // Data rows
  for (const row of grid) {
    const rowLabel = row[0]?.rowLabel ?? ""
    const values = row.map((cell) => {
      if (!cell.point.stored) return ""
      if (isNaN(cell.point.thickness)) return "LOS"
      return cell.point.thickness.toFixed(2)
    })
    lines.push(`${rowLabel},${values.join(",")}`)
  }

  return lines.join("\n")
}

/**
 * Export complete file data as JSON.
 */
export function exportFileJSON(file: DataFile): string {
  // Build a clean export object
  const exportData = {
    fileInfo: {
      name: file.name,
      id: file.id,
      createdAt: file.createdAt,
      modifiedAt: file.modifiedAt,
    },
    header: file.header,
    gridConfig: {
      pattern: file.gridConfig.pattern,
      totalPoints: file.pointIDs.length,
    },
    statistics: getFileStats(file),
    readings: file.pointIDs
      .filter((pid) => file.points[pid]?.stored)
      .map((pid) => {
        const p = file.points[pid]!
        return {
          pointID: p.pointID,
          thickness: isNaN(p.thickness) ? null : p.thickness,
          amplitude: p.amplitude,
          soundPath: p.soundPath,
          velocity: p.velocity,
          zeroOffset: p.zeroOffset,
          gain: p.gain,
          measurementMode: p.measurementMode,
          flag: p.flag,
          timestamp: p.timestamp,
          notes: p.notes,
          gateTime: p.gateTime,
          gateAmplitude: p.gateAmplitude,
        }
      }),
    bScanStrip: file.bScanStripLog,
  }

  return JSON.stringify(exportData, null, 2)
}

/**
 * Trigger a file download in the browser.
 */
export function downloadString(content: string, filename: string, mimeType: string): void {
  if (typeof window === "undefined") return
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Download file as CSV.
 */
export function downloadCSV(file: DataFile): void {
  const csv = exportFileCSV(file)
  const filename = `${file.name.replace(/[^a-zA-Z0-9-_]/g, "_")}_${file.header.date}.csv`
  downloadString(csv, filename, "text/csv")
}

/**
 * Download file as grid CSV.
 */
export function downloadGridCSV(file: DataFile): void {
  const csv = exportFileGridCSV(file)
  const filename = `${file.name.replace(/[^a-zA-Z0-9-_]/g, "_")}_grid_${file.header.date}.csv`
  downloadString(csv, filename, "text/csv")
}

/**
 * Download file as JSON.
 */
export function downloadJSON(file: DataFile): void {
  const json = exportFileJSON(file)
  const filename = `${file.name.replace(/[^a-zA-Z0-9-_]/g, "_")}_${file.header.date}.json`
  downloadString(json, filename, "application/json")
}

// ---------------------------------------------------------------------------
// B-scan strip log
// ---------------------------------------------------------------------------

/**
 * Append a point to the continuous B-scan strip log.
 */
export function appendBScanStrip(
  file: DataFile,
  thickness: number,
  amplitude: number,
): DataFile {
  const entry: BScanStripPoint = {
    thickness,
    amplitude,
    timestamp: Date.now(),
  }

  const updated: DataFile = {
    ...file,
    bScanStripLog: [...file.bScanStripLog, entry].slice(-MAX_BSCAN_STRIP_LINES),
    modifiedAt: new Date().toISOString(),
  }

  return updated
}

/**
 * Clear the B-scan strip log.
 */
export function clearBScanStrip(file: DataFile): DataFile {
  return {
    ...file,
    bScanStripLog: [],
    modifiedAt: new Date().toISOString(),
  }
}

// ---------------------------------------------------------------------------
// Utility: Pattern display name
// ---------------------------------------------------------------------------

/** Get human-readable name for a grid pattern */
export function getPatternDisplayName(pattern: GridPattern): string {
  switch (pattern) {
    case "linear":   return "Linear"
    case "grid-2d":  return "2D Grid"
    case "custom":   return "Custom ID"
    case "boiler":   return "Boiler/Tube"
    case "sequence": return "Sequence"
  }
}

/** Get description for a grid pattern */
export function getPatternDescription(pattern: GridPattern): string {
  switch (pattern) {
    case "linear":   return "Sequential numbered readings (ID001, ID002, ...)"
    case "grid-2d":  return "Row x Column matrix (A1, A2, B1, B2, ...)"
    case "custom":   return "User-defined point identifiers"
    case "boiler":   return "Circumferential clock positions with elevations"
    case "sequence": return "Prefix + increment pattern (CML-001, CML-002, ...)"
  }
}
