"use client"

// ---------------------------------------------------------------------------
// use-settings.ts -- React context and hook for application settings
//
// Provides a SettingsContext with provider component and useSettings() hook.
// Settings auto-persist to localStorage with debounced writes to avoid
// excessive serialization during rapid slider/knob adjustments.
// ---------------------------------------------------------------------------

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react"
import React from "react"
import {
  type AppSettings,
  type SettingsSection,
  loadSettings,
  saveSettings,
  resetSection,
  resetAllSettings,
  downloadSettingsFile,
  importSettingsFromFile,
  DEFAULT_SETTINGS,
} from "@/lib/ut-settings"

// ---------------------------------------------------------------------------
// Context value type
// ---------------------------------------------------------------------------

export interface SettingsContextValue {
  /** Current application settings */
  settings: AppSettings

  /** Update the entire settings object */
  setSettings: (settings: AppSettings) => void

  /** Update a single section of settings */
  updateSection: <K extends SettingsSection>(
    section: K,
    updates: Partial<AppSettings[K]>,
  ) => void

  /** Update a deeply nested setting value */
  updateSetting: <K extends SettingsSection>(
    section: K,
    key: string,
    value: unknown,
  ) => void

  /** Reset a single section to defaults */
  resetSectionToDefaults: (section: SettingsSection) => void

  /** Reset all settings to factory defaults */
  resetAll: () => void

  /** Export settings to a downloadable JSON file */
  exportSettings: () => void

  /** Import settings from a File object. Returns true on success. */
  importSettings: (file: File) => Promise<boolean>

  /** Whether settings have been modified from defaults */
  isDirty: boolean

  /** Whether settings are currently being saved */
  isSaving: boolean
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const SettingsContext = createContext<SettingsContextValue | null>(null)

// ---------------------------------------------------------------------------
// Debounce helper
// ---------------------------------------------------------------------------

function useDebouncedCallback<T extends (...args: unknown[]) => void>(
  callback: T,
  delay: number,
): T {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  return useCallback(
    (...args: unknown[]) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      timeoutRef.current = setTimeout(() => {
        callbackRef.current(...args)
        timeoutRef.current = null
      }, delay)
    },
    [delay],
  ) as T
}

// ---------------------------------------------------------------------------
// Deep equality check for detecting dirtiness
// ---------------------------------------------------------------------------

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  if (typeof a !== typeof b) return false
  if (typeof a !== "object") return false

  const aObj = a as Record<string, unknown>
  const bObj = b as Record<string, unknown>

  const aKeys = Object.keys(aObj)
  const bKeys = Object.keys(bObj)

  if (aKeys.length !== bKeys.length) return false

  for (const key of aKeys) {
    if (!deepEqual(aObj[key], bObj[key])) return false
  }

  return true
}

// ---------------------------------------------------------------------------
// Provider component
// ---------------------------------------------------------------------------

export interface SettingsProviderProps {
  children: ReactNode
  /** Override initial settings (for testing or SSR) */
  initialSettings?: AppSettings
  /** Debounce delay for localStorage writes in ms (default: 500) */
  saveDelay?: number
}

export function SettingsProvider({
  children,
  initialSettings,
  saveDelay = 500,
}: SettingsProviderProps) {
  // Initialize from localStorage or provided initial settings
  const [settings, setSettingsState] = useState<AppSettings>(() => {
    if (initialSettings) return initialSettings
    return loadSettings()
  })

  const [isSaving, setIsSaving] = useState(false)

  // Track whether settings differ from defaults
  const isDirty = !deepEqual(settings, DEFAULT_SETTINGS)

  // Debounced save function
  const debouncedSave = useDebouncedCallback(
    (settingsToSave: unknown) => {
      setIsSaving(true)
      saveSettings(settingsToSave as AppSettings)
      // Brief visual indicator that save completed
      setTimeout(() => setIsSaving(false), 200)
    },
    saveDelay,
  )

  // Persist whenever settings change
  const settingsRef = useRef(settings)
  useEffect(() => {
    // Skip the initial mount (settings loaded from localStorage already)
    if (settingsRef.current === settings) return
    settingsRef.current = settings
    debouncedSave(settings)
  }, [settings, debouncedSave])

  // Set entire settings object
  const setSettings = useCallback((newSettings: AppSettings) => {
    setSettingsState(newSettings)
  }, [])

  // Update a single section with partial values
  const updateSection = useCallback(<K extends SettingsSection>(
    section: K,
    updates: Partial<AppSettings[K]>,
  ) => {
    setSettingsState((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        ...updates,
      },
    }))
  }, [])

  // Update a single deeply nested setting
  const updateSetting = useCallback(<K extends SettingsSection>(
    section: K,
    key: string,
    value: unknown,
  ) => {
    setSettingsState((prev) => {
      const sectionObj = prev[section] as Record<string, unknown>

      // Handle dot-separated paths like "gainSteps.fine"
      if (key.includes(".")) {
        const parts = key.split(".")
        const newSection = { ...sectionObj }
        let current: Record<string, unknown> = newSection

        for (let i = 0; i < parts.length - 1; i++) {
          const part = parts[i]
          current[part] = { ...(current[part] as Record<string, unknown>) }
          current = current[part] as Record<string, unknown>
        }

        current[parts[parts.length - 1]] = value

        return {
          ...prev,
          [section]: newSection,
        }
      }

      return {
        ...prev,
        [section]: {
          ...sectionObj,
          [key]: value,
        },
      }
    })
  }, [])

  // Reset a section
  const resetSectionToDefaults = useCallback((section: SettingsSection) => {
    setSettingsState((prev) => resetSection(prev, section))
  }, [])

  // Reset everything
  const resetAll = useCallback(() => {
    setSettingsState(resetAllSettings())
  }, [])

  // Export to file
  const exportSettings = useCallback(() => {
    downloadSettingsFile(settings)
  }, [settings])

  // Import from file
  const importSettingsHandler = useCallback(async (file: File): Promise<boolean> => {
    const imported = await importSettingsFromFile(file)
    if (imported) {
      setSettingsState(imported)
      return true
    }
    return false
  }, [])

  const value: SettingsContextValue = {
    settings,
    setSettings,
    updateSection,
    updateSetting,
    resetSectionToDefaults,
    resetAll,
    exportSettings,
    importSettings: importSettingsHandler,
    isDirty,
    isSaving,
  }

  return React.createElement(
    SettingsContext.Provider,
    { value },
    children,
  )
}

// ---------------------------------------------------------------------------
// Consumer hook
// ---------------------------------------------------------------------------

/**
 * Access application settings from any component within the SettingsProvider.
 *
 * @example
 * ```tsx
 * const { settings, updateSection } = useSettings()
 *
 * // Read a setting
 * const color = settings.display.phosphorColor
 *
 * // Update a setting
 * updateSection("display", { phosphorColor: "yellow" })
 * ```
 */
export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error(
      "useSettings() must be used within a <SettingsProvider>. " +
      "Wrap your application or page with <SettingsProvider> in the layout.",
    )
  }
  return context
}

// ---------------------------------------------------------------------------
// Convenience hooks for specific sections
// ---------------------------------------------------------------------------

/** Shorthand hook for display settings only */
export function useDisplaySettings() {
  const { settings, updateSection } = useSettings()
  return {
    display: settings.display,
    setDisplay: (updates: Partial<AppSettings["display"]>) =>
      updateSection("display", updates),
  }
}

/** Shorthand hook for audio settings only */
export function useAudioSettings() {
  const { settings, updateSection } = useSettings()
  return {
    audio: settings.audio,
    setAudio: (updates: Partial<AppSettings["audio"]>) =>
      updateSection("audio", updates),
  }
}

/** Shorthand hook for control settings only */
export function useControlSettings() {
  const { settings, updateSection } = useSettings()
  return {
    controls: settings.controls,
    setControls: (updates: Partial<AppSettings["controls"]>) =>
      updateSection("controls", updates),
  }
}

/** Shorthand hook for measurement settings only */
export function useMeasurementSettings() {
  const { settings, updateSection } = useSettings()
  return {
    measurement: settings.measurement,
    setMeasurement: (updates: Partial<AppSettings["measurement"]>) =>
      updateSection("measurement", updates),
  }
}

/** Shorthand hook for training settings only */
export function useTrainingSettings() {
  const { settings, updateSection } = useSettings()
  return {
    training: settings.training,
    setTraining: (updates: Partial<AppSettings["training"]>) =>
      updateSection("training", updates),
  }
}
