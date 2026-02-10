// ---------------------------------------------------------------------------
// ut-settings.ts -- Application settings management for UT Training Platform
//
// Provides typed settings schema with sensible defaults, localStorage
// persistence, section-level and full reset, JSON import/export, and
// versioned migration for forward-compatible updates.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Settings version -- bump when adding/removing/renaming fields
// ---------------------------------------------------------------------------

export const SETTINGS_VERSION = 1
export const SETTINGS_STORAGE_KEY = "ut-platform-settings"

// ---------------------------------------------------------------------------
// Sub-section types
// ---------------------------------------------------------------------------

/** Phosphor color presets matching real CRT/LCD instrument displays */
export type PhosphorColor = "green" | "yellow" | "white" | "blue" | "amber"

/** Theme modes */
export type ThemeMode = "dark" | "light" | "instrument"

/** Rectification presets for A-scan default */
export type RectificationDefault = "rf" | "half-wave" | "full-wave"

/** B-scan color palettes */
export type BScanPalette = "grayscale" | "rainbow" | "hot" | "cool" | "red-blue"

/** Difficulty levels for training */
export type DifficultyLevel = 1 | 2 | 3 | 4 | 5

/** Export format options */
export type ExportFormat = "csv" | "json" | "pdf"

/** Amplitude scale mode */
export type AmplitudeScale = "linear" | "logarithmic"

/** Peak hold behavior */
export type PeakHoldBehavior = "manual-clear" | "timed" | "per-scan"

/** Averaging mode */
export type AveragingMode = "none" | "running" | "exponential"

// ---------------------------------------------------------------------------
// Section interfaces
// ---------------------------------------------------------------------------

export interface DisplaySettings {
  /** Phosphor/trace color on A-scan */
  phosphorColor: PhosphorColor
  /** Grid line brightness 0-100 */
  gridBrightness: number
  /** Signal persistence (afterglow) on screen */
  persistenceEnabled: boolean
  /** Persistence decay time in frames (higher = longer tail) */
  persistenceFrames: number
  /** UI font size in px */
  fontSize: number
  /** Amplitude scale mode */
  amplitudeScale: AmplitudeScale
  /** Theme mode */
  theme: ThemeMode
  /** Show graticule labels on A-scan */
  showGraticuleLabels: boolean
  /** Envelope display on A-scan */
  showEnvelope: boolean
}

export interface UnitSettings {
  /** Default length unit */
  lengthUnit: "mm" | "in"
  /** Default temperature unit */
  temperatureUnit: "C" | "F"
}

export interface AudioSettings {
  /** Master volume 0-100 */
  masterVolume: number
  /** Gate alarm beep enabled */
  gateBeepEnabled: boolean
  /** Thickness alarm tone enabled */
  alarmToneEnabled: boolean
  /** Coupling loss warning sound */
  couplingWarningEnabled: boolean
  /** Key click feedback */
  keyClickEnabled: boolean
  /** Measurement save confirmation beep */
  saveBeepEnabled: boolean
}

export interface ControlSettings {
  /** Gain step sizes in dB */
  gainSteps: {
    fine: number
    normal: number
    coarse: number
  }
  /** Range step size in mm */
  rangeStep: number
  /** Delay step size in microseconds */
  delayStep: number
  /** Gate start step size in microseconds */
  gateStartStep: number
  /** Gate threshold step size in % FSH */
  gateThresholdStep: number
  /** Gate width step size in microseconds */
  gateWidthStep: number
  /** Mouse drag sensitivity multiplier 0.1-3.0 */
  mouseSensitivity: number
  /** Scroll wheel gain step multiplier */
  scrollGainMultiplier: number
}

export interface AScanSettings {
  /** Default rectification mode */
  defaultRectification: RectificationDefault
  /** Reject level in % FSH (signals below this are blanked) */
  rejectLevel: number
  /** Peak hold behavior */
  peakHoldBehavior: PeakHoldBehavior
  /** Peak hold timed duration in seconds (when behavior = timed) */
  peakHoldDuration: number
  /** Default display range in mm */
  defaultRange: number
  /** Default gain in dB */
  defaultGain: number
  /** Default PRF in Hz */
  defaultPRF: number
}

export interface BScanSettings {
  /** Color palette for B-scan strip */
  colorPalette: BScanPalette
  /** Scroll speed in pixels/update */
  scrollSpeed: number
  /** History length in data points */
  historyLength: number
  /** Auto-scroll enabled */
  autoScroll: boolean
  /** Show depth ruler */
  showDepthRuler: boolean
}

export interface MeasurementSettings {
  /** Number of readings to average */
  averagingCount: number
  /** Averaging mode */
  averagingMode: AveragingMode
  /** Stability threshold -- min coupling quality for valid reading */
  stabilityThreshold: number
  /** Hi alarm threshold in mm */
  alarmHiThreshold: number
  /** Lo alarm threshold in mm */
  alarmLoThreshold: number
  /** Hi alarm enabled by default */
  alarmHiEnabled: boolean
  /** Lo alarm enabled by default */
  alarmLoEnabled: boolean
  /** Decimal places for thickness display */
  decimalPlaces: number
  /** Min/max tracking enabled by default */
  minMaxTrackingEnabled: boolean
}

export interface DataLoggingSettings {
  /** Auto-log interval in milliseconds (0 = disabled) */
  autoLogInterval: number
  /** Default grid size for systematic scanning (% of specimen) */
  gridSizePercent: number
  /** Maximum log entries before auto-trim */
  maxLogEntries: number
  /** Auto-save to localStorage */
  autoSaveEnabled: boolean
  /** Default export format */
  exportFormat: ExportFormat
  /** Include waveform snapshots in export */
  includeWaveforms: boolean
  /** Include screenshot in export */
  includeScreenshots: boolean
}

export interface TrainingSettings {
  /** Difficulty level 1-5 */
  difficultyLevel: DifficultyLevel
  /** Show hints and guidance */
  hintsEnabled: boolean
  /** Show real-time scoring */
  showScoring: boolean
  /** Scoring weights */
  scoringWeights: {
    accuracy: number   // 0-1, should sum to 1.0
    speed: number
    technique: number
  }
  /** Show indication locations after grading */
  showAnswersAfterGrade: boolean
  /** Guided calibration by default */
  guidedCalibration: boolean
  /** Auto-start calibration workflow on specimen load */
  autoStartCalibration: boolean
}

export interface InterfaceSettings {
  /** Default left panel open state */
  leftPanelOpen: boolean
  /** Default right panel open state */
  rightPanelOpen: boolean
  /** Compact mode reduces padding/margins */
  compactMode: boolean
  /** Show top toolbar */
  showToolbar: boolean
  /** Default left tab */
  defaultLeftTab: string
  /** Default right tab */
  defaultRightTab: string
  /** Animation speed multiplier (0 = no animations) */
  animationSpeed: number
  /** Show tooltips */
  showTooltips: boolean
}

// ---------------------------------------------------------------------------
// Complete settings type
// ---------------------------------------------------------------------------

export interface AppSettings {
  /** Schema version for migration */
  version: number
  display: DisplaySettings
  units: UnitSettings
  audio: AudioSettings
  controls: ControlSettings
  ascan: AScanSettings
  bscan: BScanSettings
  measurement: MeasurementSettings
  dataLogging: DataLoggingSettings
  training: TrainingSettings
  interface: InterfaceSettings
}

/** Section name keys for per-section operations */
export type SettingsSection = keyof Omit<AppSettings, "version">

// ---------------------------------------------------------------------------
// Default values -- professional instrument defaults
// ---------------------------------------------------------------------------

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  phosphorColor: "green",
  gridBrightness: 40,
  persistenceEnabled: false,
  persistenceFrames: 8,
  fontSize: 14,
  amplitudeScale: "linear",
  theme: "dark",
  showGraticuleLabels: true,
  showEnvelope: false,
}

export const DEFAULT_UNIT_SETTINGS: UnitSettings = {
  lengthUnit: "mm",
  temperatureUnit: "C",
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 70,
  gateBeepEnabled: true,
  alarmToneEnabled: true,
  couplingWarningEnabled: true,
  keyClickEnabled: false,
  saveBeepEnabled: true,
}

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  gainSteps: {
    fine: 0.1,
    normal: 1,
    coarse: 6,
  },
  rangeStep: 5,
  delayStep: 0.5,
  gateStartStep: 0.5,
  gateThresholdStep: 2,
  gateWidthStep: 0.5,
  mouseSensitivity: 1.0,
  scrollGainMultiplier: 1.0,
}

export const DEFAULT_ASCAN_SETTINGS: AScanSettings = {
  defaultRectification: "full-wave",
  rejectLevel: 0,
  peakHoldBehavior: "manual-clear",
  peakHoldDuration: 5,
  defaultRange: 100,
  defaultGain: 50,
  defaultPRF: 1000,
}

export const DEFAULT_BSCAN_SETTINGS: BScanSettings = {
  colorPalette: "grayscale",
  scrollSpeed: 2,
  historyLength: 200,
  autoScroll: true,
  showDepthRuler: true,
}

export const DEFAULT_MEASUREMENT_SETTINGS: MeasurementSettings = {
  averagingCount: 4,
  averagingMode: "none",
  stabilityThreshold: 0.3,
  alarmHiThreshold: 30,
  alarmLoThreshold: 5,
  alarmHiEnabled: false,
  alarmLoEnabled: true,
  decimalPlaces: 2,
  minMaxTrackingEnabled: true,
}

export const DEFAULT_DATA_LOGGING_SETTINGS: DataLoggingSettings = {
  autoLogInterval: 0,
  gridSizePercent: 5,
  maxLogEntries: 5000,
  autoSaveEnabled: true,
  exportFormat: "csv",
  includeWaveforms: false,
  includeScreenshots: false,
}

export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  difficultyLevel: 2,
  hintsEnabled: true,
  showScoring: true,
  scoringWeights: {
    accuracy: 0.5,
    speed: 0.2,
    technique: 0.3,
  },
  showAnswersAfterGrade: true,
  guidedCalibration: true,
  autoStartCalibration: false,
}

export const DEFAULT_INTERFACE_SETTINGS: InterfaceSettings = {
  leftPanelOpen: true,
  rightPanelOpen: true,
  compactMode: false,
  showToolbar: true,
  defaultLeftTab: "instrument",
  defaultRightTab: "training",
  animationSpeed: 1.0,
  showTooltips: true,
}

export const DEFAULT_SETTINGS: AppSettings = {
  version: SETTINGS_VERSION,
  display: { ...DEFAULT_DISPLAY_SETTINGS },
  units: { ...DEFAULT_UNIT_SETTINGS },
  audio: { ...DEFAULT_AUDIO_SETTINGS },
  controls: { ...DEFAULT_CONTROL_SETTINGS },
  ascan: { ...DEFAULT_ASCAN_SETTINGS },
  bscan: { ...DEFAULT_BSCAN_SETTINGS },
  measurement: { ...DEFAULT_MEASUREMENT_SETTINGS },
  dataLogging: { ...DEFAULT_DATA_LOGGING_SETTINGS },
  training: { ...DEFAULT_TRAINING_SETTINGS },
  interface: { ...DEFAULT_INTERFACE_SETTINGS },
}

// ---------------------------------------------------------------------------
// Deep clone utility
// ---------------------------------------------------------------------------

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj))
}

// ---------------------------------------------------------------------------
// Settings migration
// ---------------------------------------------------------------------------

/**
 * Migrations are keyed by the version they migrate FROM.
 * Each migration receives the raw parsed object and returns the
 * transformed object at the next version.
 */
type MigrationFn = (settings: Record<string, unknown>) => Record<string, unknown>

const MIGRATIONS: Record<number, MigrationFn> = {
  // Example: version 1 -> 2 migration (for future use)
  // 1: (settings) => {
  //   // Add new field, rename old field, etc.
  //   settings.version = 2
  //   return settings
  // },
}

/**
 * Apply all necessary migrations to bring settings up to the current version.
 */
function migrateSettings(raw: Record<string, unknown>): AppSettings {
  let current = raw
  let version = (current.version as number) ?? 0

  while (version < SETTINGS_VERSION) {
    const migration = MIGRATIONS[version]
    if (migration) {
      current = migration(current)
      version = (current.version as number) ?? version + 1
    } else {
      // No migration defined -- bump version and fill defaults
      version++
      current.version = version
    }
  }

  // Merge with defaults to fill any missing fields after migration
  return mergeWithDefaults(current as Partial<AppSettings>)
}

// ---------------------------------------------------------------------------
// Merge helper -- fills in missing values from defaults
// ---------------------------------------------------------------------------

function mergeWithDefaults(partial: Partial<AppSettings>): AppSettings {
  const defaults = deepClone(DEFAULT_SETTINGS)

  function mergeDeep(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
    for (const key of Object.keys(source)) {
      const sourceVal = source[key]
      const targetVal = target[key]

      if (
        sourceVal !== null &&
        sourceVal !== undefined &&
        typeof sourceVal === "object" &&
        !Array.isArray(sourceVal) &&
        targetVal !== null &&
        targetVal !== undefined &&
        typeof targetVal === "object" &&
        !Array.isArray(targetVal)
      ) {
        target[key] = mergeDeep(
          targetVal as Record<string, unknown>,
          sourceVal as Record<string, unknown>,
        )
      } else if (sourceVal !== undefined) {
        target[key] = sourceVal
      }
    }
    return target
  }

  return mergeDeep(
    defaults as unknown as Record<string, unknown>,
    partial as unknown as Record<string, unknown>,
  ) as AppSettings
}

// ---------------------------------------------------------------------------
// localStorage persistence
// ---------------------------------------------------------------------------

/**
 * Load settings from localStorage. Returns defaults if nothing is stored
 * or if the stored data is corrupt. Automatically runs migrations.
 */
export function loadSettings(): AppSettings {
  if (typeof window === "undefined") {
    return deepClone(DEFAULT_SETTINGS)
  }

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) {
      return deepClone(DEFAULT_SETTINGS)
    }

    const parsed = JSON.parse(raw) as Record<string, unknown>

    // Check if migration is needed
    const storedVersion = (parsed.version as number) ?? 0
    if (storedVersion < SETTINGS_VERSION) {
      const migrated = migrateSettings(parsed)
      // Persist the migrated result
      saveSettings(migrated)
      return migrated
    }

    // Merge with defaults to fill any missing fields
    return mergeWithDefaults(parsed as Partial<AppSettings>)
  } catch {
    console.warn("[ut-settings] Failed to parse stored settings, using defaults")
    return deepClone(DEFAULT_SETTINGS)
  }
}

/**
 * Save the entire settings object to localStorage.
 */
export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return

  try {
    const serialized = JSON.stringify(settings)
    localStorage.setItem(SETTINGS_STORAGE_KEY, serialized)
  } catch (err) {
    console.error("[ut-settings] Failed to save settings:", err)
  }
}

/**
 * Remove all stored settings from localStorage.
 */
export function clearStoredSettings(): void {
  if (typeof window === "undefined") return
  localStorage.removeItem(SETTINGS_STORAGE_KEY)
}

// ---------------------------------------------------------------------------
// Reset operations
// ---------------------------------------------------------------------------

/**
 * Reset a single settings section to its defaults.
 * Returns a new AppSettings object with the specified section reset.
 */
export function resetSection(settings: AppSettings, section: SettingsSection): AppSettings {
  const defaults = deepClone(DEFAULT_SETTINGS)
  return {
    ...deepClone(settings),
    [section]: defaults[section],
  }
}

/**
 * Reset all settings to factory defaults.
 */
export function resetAllSettings(): AppSettings {
  return deepClone(DEFAULT_SETTINGS)
}

// ---------------------------------------------------------------------------
// Import / Export
// ---------------------------------------------------------------------------

export interface SettingsExport {
  _type: "ut-platform-settings-export"
  _exportedAt: string
  _version: number
  settings: AppSettings
}

/**
 * Export settings to a JSON string suitable for saving to a file.
 */
export function exportSettingsToJSON(settings: AppSettings): string {
  const exportData: SettingsExport = {
    _type: "ut-platform-settings-export",
    _exportedAt: new Date().toISOString(),
    _version: SETTINGS_VERSION,
    settings: deepClone(settings),
  }
  return JSON.stringify(exportData, null, 2)
}

/**
 * Import settings from a JSON string. Validates the format and runs
 * migrations if necessary. Returns null if the data is invalid.
 */
export function importSettingsFromJSON(jsonString: string): AppSettings | null {
  try {
    const parsed = JSON.parse(jsonString)

    // Check if this is a wrapped export format
    if (parsed._type === "ut-platform-settings-export" && parsed.settings) {
      const imported = parsed.settings as Record<string, unknown>
      const version = (imported.version as number) ?? 0

      if (version < SETTINGS_VERSION) {
        return migrateSettings(imported)
      }

      return mergeWithDefaults(imported as Partial<AppSettings>)
    }

    // Try to interpret as raw settings object
    if (parsed.version !== undefined && parsed.display !== undefined) {
      const version = (parsed.version as number) ?? 0
      if (version < SETTINGS_VERSION) {
        return migrateSettings(parsed as Record<string, unknown>)
      }
      return mergeWithDefaults(parsed as Partial<AppSettings>)
    }

    console.warn("[ut-settings] Unrecognized import format")
    return null
  } catch {
    console.warn("[ut-settings] Failed to parse import JSON")
    return null
  }
}

/**
 * Download settings as a JSON file. Triggers a browser download.
 */
export function downloadSettingsFile(settings: AppSettings): void {
  const json = exportSettingsToJSON(settings)
  const blob = new Blob([json], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `ut-platform-settings-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Read a File object and attempt to import settings from it.
 * Returns a Promise that resolves to the parsed settings or null.
 */
export function importSettingsFromFile(file: File): Promise<AppSettings | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      const text = reader.result as string
      resolve(importSettingsFromJSON(text))
    }
    reader.onerror = () => {
      console.warn("[ut-settings] Failed to read import file")
      resolve(null)
    }
    reader.readAsText(file)
  })
}

// ---------------------------------------------------------------------------
// Phosphor color CSS values
// ---------------------------------------------------------------------------

export const PHOSPHOR_COLORS: Record<PhosphorColor, { primary: string; glow: string; label: string }> = {
  green:  { primary: "#00ff41", glow: "rgba(0, 255, 65, 0.3)",  label: "P31 Green" },
  yellow: { primary: "#ffd700", glow: "rgba(255, 215, 0, 0.3)", label: "P1 Yellow" },
  white:  { primary: "#e0e0e0", glow: "rgba(224, 224, 224, 0.2)", label: "P4 White" },
  blue:   { primary: "#00bfff", glow: "rgba(0, 191, 255, 0.3)", label: "P11 Blue" },
  amber:  { primary: "#ff8c00", glow: "rgba(255, 140, 0, 0.3)", label: "P12 Amber" },
}

// ---------------------------------------------------------------------------
// B-scan palette definitions
// ---------------------------------------------------------------------------

export const BSCAN_PALETTES: Record<BScanPalette, { label: string; description: string }> = {
  grayscale: { label: "Grayscale", description: "Standard gray amplitude map" },
  rainbow:   { label: "Rainbow", description: "Full-spectrum color map" },
  hot:       { label: "Hot", description: "Black-red-yellow-white thermal map" },
  cool:      { label: "Cool", description: "Blue-cyan-white cool tones" },
  "red-blue": { label: "Red-Blue", description: "Diverging red-white-blue map" },
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

/** Clamp a numeric value to a valid range. */
export function clampSetting(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Validate that scoring weights sum to approximately 1.0 */
export function validateScoringWeights(
  weights: TrainingSettings["scoringWeights"],
): TrainingSettings["scoringWeights"] {
  const sum = weights.accuracy + weights.speed + weights.technique
  if (Math.abs(sum - 1.0) > 0.01) {
    // Normalize to 1.0
    return {
      accuracy: weights.accuracy / sum,
      speed: weights.speed / sum,
      technique: weights.technique / sum,
    }
  }
  return weights
}

// ---------------------------------------------------------------------------
// Section metadata for UI
// ---------------------------------------------------------------------------

export interface SectionMeta {
  key: SettingsSection
  label: string
  description: string
  icon: string // lucide icon name
}

export const SETTINGS_SECTIONS: SectionMeta[] = [
  { key: "display", label: "Display", description: "Visual appearance and A-scan rendering", icon: "Monitor" },
  { key: "units", label: "Units", description: "Measurement units and formats", icon: "Ruler" },
  { key: "audio", label: "Audio", description: "Sound effects and alerts", icon: "Volume2" },
  { key: "controls", label: "Controls", description: "Keyboard and mouse sensitivity", icon: "SlidersHorizontal" },
  { key: "ascan", label: "A-Scan", description: "Default A-scan display settings", icon: "Activity" },
  { key: "bscan", label: "B-Scan", description: "B-scan strip display options", icon: "BarChart3" },
  { key: "measurement", label: "Measurement", description: "Thickness and alarm settings", icon: "Gauge" },
  { key: "dataLogging", label: "Data Logging", description: "Logging, grid, and export settings", icon: "Database" },
  { key: "training", label: "Training", description: "Training difficulty and scoring", icon: "GraduationCap" },
  { key: "interface", label: "Interface", description: "Panel layout and UI preferences", icon: "Layout" },
]
