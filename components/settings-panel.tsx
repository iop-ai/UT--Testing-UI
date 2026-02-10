"use client"

// ---------------------------------------------------------------------------
// settings-panel.tsx -- Comprehensive settings dialog for UT Training Platform
//
// Tabbed modal dialog covering Display, Controls, Audio, Measurement,
// Data Logging, Training, and About sections. Uses shadcn/ui primitives
// throughout with per-section reset buttons.
// ---------------------------------------------------------------------------

import { useState, useCallback, useRef } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Settings2,
  Monitor,
  Volume2,
  SlidersHorizontal,
  Gauge,
  Database,
  GraduationCap,
  Info,
  RotateCcw,
  Download,
  Upload,
  Keyboard,
  Check,
  AlertTriangle,
} from "lucide-react"
import { useSettings } from "@/hooks/use-settings"
import {
  type PhosphorColor,
  type ThemeMode,
  type RectificationDefault,
  type BScanPalette,
  type PeakHoldBehavior,
  type AveragingMode,
  type ExportFormat,
  type AmplitudeScale,
  type DifficultyLevel,
  type SettingsSection,
  PHOSPHOR_COLORS,
  BSCAN_PALETTES,
  SETTINGS_VERSION,
} from "@/lib/ut-settings"
import { SHORTCUT_DEFINITIONS } from "@/hooks/use-keyboard-controls"

// ---------------------------------------------------------------------------
// Reusable sub-components for settings rows
// ---------------------------------------------------------------------------

/** A labeled row with a control on the right side */
function SettingRow({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="flex-1 min-w-0">
        <Label className="text-sm font-medium text-foreground">{label}</Label>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  )
}

/** A slider row with value display */
function SliderRow({
  label,
  description,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string
  description?: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (value: number) => void
}) {
  return (
    <div className="space-y-2 py-2">
      <div className="flex items-center justify-between">
        <div>
          <Label className="text-sm font-medium text-foreground">{label}</Label>
          {description && (
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          )}
        </div>
        <span className="text-sm font-mono text-muted-foreground tabular-nums">
          {value}{unit ? ` ${unit}` : ""}
        </span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step ?? 1}
        onValueChange={([v]) => onChange(v)}
        className="w-full"
      />
    </div>
  )
}

/** Section header with reset button */
function SectionHeader({
  title,
  section,
  onReset,
}: {
  title: string
  section: SettingsSection
  onReset: (section: SettingsSection) => void
}) {
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="flex items-center justify-between pb-2">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {confirming ? (
        <div className="flex items-center gap-1">
          <Button
            variant="destructive"
            size="sm"
            className="h-6 text-xs px-2"
            onClick={() => {
              onReset(section)
              setConfirming(false)
            }}
          >
            Confirm Reset
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs px-2"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="h-6 text-xs gap-1 text-muted-foreground hover:text-foreground"
          onClick={() => setConfirming(true)}
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </Button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab content components
// ---------------------------------------------------------------------------

function DisplayTab() {
  const { settings, updateSection, resetSectionToDefaults } = useSettings()
  const display = settings.display

  return (
    <div className="space-y-4">
      <SectionHeader title="Display Settings" section="display" onReset={resetSectionToDefaults} />

      {/* Phosphor Color */}
      <div className="space-y-2 py-2">
        <Label className="text-sm font-medium text-foreground">Phosphor Color</Label>
        <p className="text-xs text-muted-foreground">A-scan trace color matching classic CRT phosphor types</p>
        <div className="grid grid-cols-5 gap-2 mt-2">
          {(Object.keys(PHOSPHOR_COLORS) as PhosphorColor[]).map((color) => {
            const pc = PHOSPHOR_COLORS[color]
            const isSelected = display.phosphorColor === color
            return (
              <button
                key={color}
                onClick={() => updateSection("display", { phosphorColor: color })}
                className={`flex flex-col items-center gap-1.5 rounded-lg border-2 p-2 transition-colors ${
                  isSelected
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-muted-foreground/50"
                }`}
              >
                <div
                  className="w-6 h-6 rounded-full border border-border"
                  style={{ backgroundColor: pc.primary, boxShadow: `0 0 8px ${pc.glow}` }}
                />
                <span className="text-[10px] text-muted-foreground">{pc.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <Separator />

      {/* Theme */}
      <SettingRow label="Theme" description="Interface color scheme">
        <Select
          value={display.theme}
          onValueChange={(v) => updateSection("display", { theme: v as ThemeMode })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="dark" className="text-xs">Dark</SelectItem>
            <SelectItem value="light" className="text-xs">Light</SelectItem>
            <SelectItem value="instrument" className="text-xs">Instrument</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      {/* Amplitude Scale */}
      <SettingRow label="Amplitude Scale" description="Linear or logarithmic display">
        <Select
          value={display.amplitudeScale}
          onValueChange={(v) => updateSection("display", { amplitudeScale: v as AmplitudeScale })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="linear" className="text-xs">Linear</SelectItem>
            <SelectItem value="logarithmic" className="text-xs">Logarithmic (dB)</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <Separator />

      {/* Grid Brightness */}
      <SliderRow
        label="Grid Brightness"
        description="Graticule line opacity"
        value={display.gridBrightness}
        min={0}
        max={100}
        unit="%"
        onChange={(v) => updateSection("display", { gridBrightness: v })}
      />

      {/* Font Size */}
      <SliderRow
        label="Font Size"
        description="UI text size"
        value={display.fontSize}
        min={10}
        max={20}
        unit="px"
        onChange={(v) => updateSection("display", { fontSize: v })}
      />

      <Separator />

      {/* Persistence */}
      <SettingRow label="Persistence" description="Signal afterglow effect">
        <Switch
          checked={display.persistenceEnabled}
          onCheckedChange={(v) => updateSection("display", { persistenceEnabled: v })}
        />
      </SettingRow>

      {display.persistenceEnabled && (
        <SliderRow
          label="Persistence Duration"
          description="Number of frames for decay"
          value={display.persistenceFrames}
          min={2}
          max={30}
          unit="frames"
          onChange={(v) => updateSection("display", { persistenceFrames: v })}
        />
      )}

      {/* Graticule Labels */}
      <SettingRow label="Graticule Labels" description="Show scale numbers on A-scan grid">
        <Switch
          checked={display.showGraticuleLabels}
          onCheckedChange={(v) => updateSection("display", { showGraticuleLabels: v })}
        />
      </SettingRow>

      {/* Envelope */}
      <SettingRow label="Envelope Display" description="Show signal envelope curve">
        <Switch
          checked={display.showEnvelope}
          onCheckedChange={(v) => updateSection("display", { showEnvelope: v })}
        />
      </SettingRow>
    </div>
  )
}

function ControlsTab() {
  const { settings, updateSection, updateSetting, resetSectionToDefaults } = useSettings()
  const controls = settings.controls

  return (
    <div className="space-y-4">
      <SectionHeader title="Control Settings" section="controls" onReset={resetSectionToDefaults} />

      {/* Gain Steps */}
      <div className="space-y-2">
        <Label className="text-sm font-medium text-foreground">Gain Step Sizes</Label>
        <p className="text-xs text-muted-foreground">Increment sizes for gain adjustment (dB)</p>
      </div>

      <SliderRow
        label="Fine Step (Ctrl + Arrow)"
        value={controls.gainSteps.fine}
        min={0.05}
        max={0.5}
        step={0.05}
        unit="dB"
        onChange={(v) => updateSetting("controls", "gainSteps.fine", v)}
      />

      <SliderRow
        label="Normal Step (Arrow)"
        value={controls.gainSteps.normal}
        min={0.5}
        max={3}
        step={0.5}
        unit="dB"
        onChange={(v) => updateSetting("controls", "gainSteps.normal", v)}
      />

      <SliderRow
        label="Coarse Step (Shift + Arrow)"
        value={controls.gainSteps.coarse}
        min={3}
        max={12}
        step={1}
        unit="dB"
        onChange={(v) => updateSetting("controls", "gainSteps.coarse", v)}
      />

      <Separator />

      {/* Other step sizes */}
      <SliderRow
        label="Range Step"
        description="Arrow key range adjustment"
        value={controls.rangeStep}
        min={1}
        max={25}
        step={1}
        unit="mm"
        onChange={(v) => updateSection("controls", { rangeStep: v })}
      />

      <SliderRow
        label="Delay Step"
        description="Shift+Arrow delay adjustment"
        value={controls.delayStep}
        min={0.1}
        max={2.0}
        step={0.1}
        unit="us"
        onChange={(v) => updateSection("controls", { delayStep: v })}
      />

      <SliderRow
        label="Gate Start Step"
        description="Arrow key gate position adjustment"
        value={controls.gateStartStep}
        min={0.1}
        max={2.0}
        step={0.1}
        unit="us"
        onChange={(v) => updateSection("controls", { gateStartStep: v })}
      />

      <SliderRow
        label="Gate Threshold Step"
        description="Arrow key gate threshold adjustment"
        value={controls.gateThresholdStep}
        min={1}
        max={10}
        step={1}
        unit="% FSH"
        onChange={(v) => updateSection("controls", { gateThresholdStep: v })}
      />

      <SliderRow
        label="Gate Width Step"
        description="W/N key gate width adjustment"
        value={controls.gateWidthStep}
        min={0.1}
        max={2.0}
        step={0.1}
        unit="us"
        onChange={(v) => updateSection("controls", { gateWidthStep: v })}
      />

      <Separator />

      {/* Mouse Sensitivity */}
      <SliderRow
        label="Mouse Sensitivity"
        description="Drag sensitivity multiplier"
        value={controls.mouseSensitivity}
        min={0.1}
        max={3.0}
        step={0.1}
        onChange={(v) => updateSection("controls", { mouseSensitivity: v })}
      />

      <SliderRow
        label="Scroll Wheel Gain"
        description="Mouse wheel gain adjustment multiplier"
        value={controls.scrollGainMultiplier}
        min={0.1}
        max={3.0}
        step={0.1}
        onChange={(v) => updateSection("controls", { scrollGainMultiplier: v })}
      />
    </div>
  )
}

function AudioTab() {
  const { settings, updateSection, resetSectionToDefaults } = useSettings()
  const audio = settings.audio

  const playTestTone = useCallback((frequency: number, duration: number) => {
    try {
      const ctx = new AudioContext()
      const osc = ctx.createOscillator()
      const gainNode = ctx.createGain()
      osc.frequency.value = frequency
      osc.type = "sine"
      gainNode.gain.value = audio.masterVolume / 100 * 0.3
      osc.connect(gainNode)
      gainNode.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + duration)
      osc.onended = () => ctx.close()
    } catch {
      // AudioContext not available
    }
  }, [audio.masterVolume])

  return (
    <div className="space-y-4">
      <SectionHeader title="Audio Settings" section="audio" onReset={resetSectionToDefaults} />

      {/* Master Volume */}
      <SliderRow
        label="Master Volume"
        description="Overall volume level"
        value={audio.masterVolume}
        min={0}
        max={100}
        unit="%"
        onChange={(v) => updateSection("audio", { masterVolume: v })}
      />

      <Separator />

      {/* Individual sound toggles with test buttons */}
      <div className="space-y-1">
        <div className="flex items-center justify-between py-2">
          <div className="flex-1">
            <Label className="text-sm font-medium">Gate Alarm Beep</Label>
            <p className="text-xs text-muted-foreground">Sound when gate threshold is exceeded</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs px-2"
              onClick={() => playTestTone(880, 0.15)}
              disabled={!audio.gateBeepEnabled}
            >
              Test
            </Button>
            <Switch
              checked={audio.gateBeepEnabled}
              onCheckedChange={(v) => updateSection("audio", { gateBeepEnabled: v })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex-1">
            <Label className="text-sm font-medium">Thickness Alarm</Label>
            <p className="text-xs text-muted-foreground">Alarm when thickness exceeds Hi/Lo limits</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs px-2"
              onClick={() => playTestTone(1200, 0.3)}
              disabled={!audio.alarmToneEnabled}
            >
              Test
            </Button>
            <Switch
              checked={audio.alarmToneEnabled}
              onCheckedChange={(v) => updateSection("audio", { alarmToneEnabled: v })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex-1">
            <Label className="text-sm font-medium">Coupling Warning</Label>
            <p className="text-xs text-muted-foreground">Alert when coupling quality drops</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs px-2"
              onClick={() => playTestTone(440, 0.2)}
              disabled={!audio.couplingWarningEnabled}
            >
              Test
            </Button>
            <Switch
              checked={audio.couplingWarningEnabled}
              onCheckedChange={(v) => updateSection("audio", { couplingWarningEnabled: v })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex-1">
            <Label className="text-sm font-medium">Key Click</Label>
            <p className="text-xs text-muted-foreground">Feedback sound on button presses</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs px-2"
              onClick={() => playTestTone(1000, 0.05)}
              disabled={!audio.keyClickEnabled}
            >
              Test
            </Button>
            <Switch
              checked={audio.keyClickEnabled}
              onCheckedChange={(v) => updateSection("audio", { keyClickEnabled: v })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex-1">
            <Label className="text-sm font-medium">Save Confirmation</Label>
            <p className="text-xs text-muted-foreground">Beep on measurement save</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-xs px-2"
              onClick={() => playTestTone(660, 0.1)}
              disabled={!audio.saveBeepEnabled}
            >
              Test
            </Button>
            <Switch
              checked={audio.saveBeepEnabled}
              onCheckedChange={(v) => updateSection("audio", { saveBeepEnabled: v })}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function MeasurementTab() {
  const { settings, updateSection, resetSectionToDefaults } = useSettings()
  const measurement = settings.measurement
  const units = settings.units
  const ascan = settings.ascan
  const bscan = settings.bscan

  return (
    <div className="space-y-4">
      {/* --- Units Section --- */}
      <SectionHeader title="Units" section="units" onReset={resetSectionToDefaults} />

      <SettingRow label="Length Unit" description="Default measurement unit">
        <Select
          value={units.lengthUnit}
          onValueChange={(v) => updateSection("units", { lengthUnit: v as "mm" | "in" })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="mm" className="text-xs">Millimeters (mm)</SelectItem>
            <SelectItem value="in" className="text-xs">Inches (in)</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <SettingRow label="Temperature Unit" description="Temperature display format">
        <Select
          value={units.temperatureUnit}
          onValueChange={(v) => updateSection("units", { temperatureUnit: v as "C" | "F" })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="C" className="text-xs">Celsius</SelectItem>
            <SelectItem value="F" className="text-xs">Fahrenheit</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <Separator />

      {/* --- A-Scan Defaults --- */}
      <SectionHeader title="A-Scan Defaults" section="ascan" onReset={resetSectionToDefaults} />

      <SettingRow label="Default Rectification">
        <Select
          value={ascan.defaultRectification}
          onValueChange={(v) => updateSection("ascan", { defaultRectification: v as RectificationDefault })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="rf" className="text-xs">RF</SelectItem>
            <SelectItem value="half-wave" className="text-xs">Half Wave</SelectItem>
            <SelectItem value="full-wave" className="text-xs">Full Wave</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <SliderRow
        label="Reject Level"
        description="Signals below this are blanked"
        value={ascan.rejectLevel}
        min={0}
        max={50}
        unit="% FSH"
        onChange={(v) => updateSection("ascan", { rejectLevel: v })}
      />

      <SettingRow label="Peak Hold Behavior">
        <Select
          value={ascan.peakHoldBehavior}
          onValueChange={(v) => updateSection("ascan", { peakHoldBehavior: v as PeakHoldBehavior })}
        >
          <SelectTrigger className="w-36 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="manual-clear" className="text-xs">Manual Clear</SelectItem>
            <SelectItem value="timed" className="text-xs">Timed Auto-Clear</SelectItem>
            <SelectItem value="per-scan" className="text-xs">Per Scan Position</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      {ascan.peakHoldBehavior === "timed" && (
        <SliderRow
          label="Peak Hold Duration"
          value={ascan.peakHoldDuration}
          min={1}
          max={30}
          unit="sec"
          onChange={(v) => updateSection("ascan", { peakHoldDuration: v })}
        />
      )}

      <SliderRow
        label="Default Range"
        value={ascan.defaultRange}
        min={10}
        max={500}
        step={5}
        unit="mm"
        onChange={(v) => updateSection("ascan", { defaultRange: v })}
      />

      <SliderRow
        label="Default Gain"
        value={ascan.defaultGain}
        min={0}
        max={100}
        step={1}
        unit="dB"
        onChange={(v) => updateSection("ascan", { defaultGain: v })}
      />

      <SliderRow
        label="Default PRF"
        description="Pulse repetition frequency"
        value={ascan.defaultPRF}
        min={100}
        max={5000}
        step={100}
        unit="Hz"
        onChange={(v) => updateSection("ascan", { defaultPRF: v })}
      />

      <Separator />

      {/* --- B-Scan Settings --- */}
      <SectionHeader title="B-Scan Display" section="bscan" onReset={resetSectionToDefaults} />

      <SettingRow label="Color Palette">
        <Select
          value={bscan.colorPalette}
          onValueChange={(v) => updateSection("bscan", { colorPalette: v as BScanPalette })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(BSCAN_PALETTES) as BScanPalette[]).map((key) => (
              <SelectItem key={key} value={key} className="text-xs">
                {BSCAN_PALETTES[key].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>

      <SliderRow
        label="Scroll Speed"
        value={bscan.scrollSpeed}
        min={1}
        max={10}
        unit="px/update"
        onChange={(v) => updateSection("bscan", { scrollSpeed: v })}
      />

      <SliderRow
        label="History Length"
        description="Number of data points to retain"
        value={bscan.historyLength}
        min={50}
        max={1000}
        step={50}
        onChange={(v) => updateSection("bscan", { historyLength: v })}
      />

      <SettingRow label="Auto Scroll" description="Auto-scroll B-scan strip">
        <Switch
          checked={bscan.autoScroll}
          onCheckedChange={(v) => updateSection("bscan", { autoScroll: v })}
        />
      </SettingRow>

      <SettingRow label="Depth Ruler" description="Show depth scale on B-scan">
        <Switch
          checked={bscan.showDepthRuler}
          onCheckedChange={(v) => updateSection("bscan", { showDepthRuler: v })}
        />
      </SettingRow>

      <Separator />

      {/* --- Measurement Settings --- */}
      <SectionHeader title="Measurement" section="measurement" onReset={resetSectionToDefaults} />

      <SettingRow label="Averaging Mode" description="How readings are averaged">
        <Select
          value={measurement.averagingMode}
          onValueChange={(v) => updateSection("measurement", { averagingMode: v as AveragingMode })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none" className="text-xs">None</SelectItem>
            <SelectItem value="running" className="text-xs">Running</SelectItem>
            <SelectItem value="exponential" className="text-xs">Exponential</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      {measurement.averagingMode !== "none" && (
        <SliderRow
          label="Averaging Count"
          description="Number of readings to average"
          value={measurement.averagingCount}
          min={2}
          max={16}
          onChange={(v) => updateSection("measurement", { averagingCount: v })}
        />
      )}

      <SliderRow
        label="Stability Threshold"
        description="Minimum coupling quality for valid reading"
        value={measurement.stabilityThreshold}
        min={0.1}
        max={0.9}
        step={0.05}
        onChange={(v) => updateSection("measurement", { stabilityThreshold: v })}
      />

      <SliderRow
        label="Decimal Places"
        description="Thickness display precision"
        value={measurement.decimalPlaces}
        min={1}
        max={3}
        onChange={(v) => updateSection("measurement", { decimalPlaces: v })}
      />

      <SettingRow label="Min/Max Tracking" description="Track minimum and maximum thickness">
        <Switch
          checked={measurement.minMaxTrackingEnabled}
          onCheckedChange={(v) => updateSection("measurement", { minMaxTrackingEnabled: v })}
        />
      </SettingRow>

      <Separator />

      {/* Default Alarm Thresholds */}
      <div className="space-y-2">
        <Label className="text-sm font-medium text-foreground">Default Alarm Thresholds</Label>
      </div>

      <SettingRow label="Hi Alarm Enabled">
        <Switch
          checked={measurement.alarmHiEnabled}
          onCheckedChange={(v) => updateSection("measurement", { alarmHiEnabled: v })}
        />
      </SettingRow>

      <SliderRow
        label="Hi Alarm Threshold"
        value={measurement.alarmHiThreshold}
        min={1}
        max={100}
        step={0.5}
        unit="mm"
        onChange={(v) => updateSection("measurement", { alarmHiThreshold: v })}
      />

      <SettingRow label="Lo Alarm Enabled">
        <Switch
          checked={measurement.alarmLoEnabled}
          onCheckedChange={(v) => updateSection("measurement", { alarmLoEnabled: v })}
        />
      </SettingRow>

      <SliderRow
        label="Lo Alarm Threshold"
        value={measurement.alarmLoThreshold}
        min={0.5}
        max={50}
        step={0.5}
        unit="mm"
        onChange={(v) => updateSection("measurement", { alarmLoThreshold: v })}
      />
    </div>
  )
}

function DataTab() {
  const { settings, updateSection, resetSectionToDefaults } = useSettings()
  const dataLogging = settings.dataLogging

  return (
    <div className="space-y-4">
      <SectionHeader title="Data Logging" section="dataLogging" onReset={resetSectionToDefaults} />

      <SettingRow label="Auto-Save" description="Automatically save data to browser storage">
        <Switch
          checked={dataLogging.autoSaveEnabled}
          onCheckedChange={(v) => updateSection("dataLogging", { autoSaveEnabled: v })}
        />
      </SettingRow>

      <SliderRow
        label="Auto-Log Interval"
        description="Automatic reading capture interval (0 = disabled)"
        value={dataLogging.autoLogInterval}
        min={0}
        max={10000}
        step={500}
        unit="ms"
        onChange={(v) => updateSection("dataLogging", { autoLogInterval: v })}
      />

      <SliderRow
        label="Grid Size"
        description="Default grid cell size for systematic scanning"
        value={dataLogging.gridSizePercent}
        min={2}
        max={20}
        step={1}
        unit="%"
        onChange={(v) => updateSection("dataLogging", { gridSizePercent: v })}
      />

      <SliderRow
        label="Max Log Entries"
        description="Maximum stored readings before oldest are trimmed"
        value={dataLogging.maxLogEntries}
        min={500}
        max={20000}
        step={500}
        onChange={(v) => updateSection("dataLogging", { maxLogEntries: v })}
      />

      <Separator />

      <SettingRow label="Export Format" description="Default file format for data export">
        <Select
          value={dataLogging.exportFormat}
          onValueChange={(v) => updateSection("dataLogging", { exportFormat: v as ExportFormat })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="csv" className="text-xs">CSV</SelectItem>
            <SelectItem value="json" className="text-xs">JSON</SelectItem>
            <SelectItem value="pdf" className="text-xs">PDF Report</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <SettingRow label="Include Waveforms" description="Embed A-scan snapshots in exports">
        <Switch
          checked={dataLogging.includeWaveforms}
          onCheckedChange={(v) => updateSection("dataLogging", { includeWaveforms: v })}
        />
      </SettingRow>

      <SettingRow label="Include Screenshots" description="Capture display screenshots in exports">
        <Switch
          checked={dataLogging.includeScreenshots}
          onCheckedChange={(v) => updateSection("dataLogging", { includeScreenshots: v })}
        />
      </SettingRow>
    </div>
  )
}

function TrainingTab() {
  const { settings, updateSection, updateSetting, resetSectionToDefaults } = useSettings()
  const training = settings.training

  const difficultyLabels: Record<DifficultyLevel, string> = {
    1: "Beginner",
    2: "Intermediate",
    3: "Advanced",
    4: "Expert",
    5: "Certification",
  }

  return (
    <div className="space-y-4">
      <SectionHeader title="Training Settings" section="training" onReset={resetSectionToDefaults} />

      {/* Difficulty Level */}
      <div className="space-y-2 py-2">
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm font-medium text-foreground">Difficulty Level</Label>
            <p className="text-xs text-muted-foreground">Controls hint detail and time expectations</p>
          </div>
          <Badge variant="outline" className="text-xs">
            {training.difficultyLevel}/5 -- {difficultyLabels[training.difficultyLevel]}
          </Badge>
        </div>
        <Slider
          value={[training.difficultyLevel]}
          min={1}
          max={5}
          step={1}
          onValueChange={([v]) => updateSection("training", { difficultyLevel: v as DifficultyLevel })}
          className="w-full"
        />
        <div className="flex justify-between text-[10px] text-muted-foreground px-1">
          <span>Beginner</span>
          <span>Intermediate</span>
          <span>Advanced</span>
          <span>Expert</span>
          <span>Cert.</span>
        </div>
      </div>

      <Separator />

      <SettingRow label="Hints" description="Show contextual hints during scanning">
        <Switch
          checked={training.hintsEnabled}
          onCheckedChange={(v) => updateSection("training", { hintsEnabled: v })}
        />
      </SettingRow>

      <SettingRow label="Live Scoring" description="Display real-time scoring metrics">
        <Switch
          checked={training.showScoring}
          onCheckedChange={(v) => updateSection("training", { showScoring: v })}
        />
      </SettingRow>

      <SettingRow label="Show Answers" description="Reveal indication locations after grading">
        <Switch
          checked={training.showAnswersAfterGrade}
          onCheckedChange={(v) => updateSection("training", { showAnswersAfterGrade: v })}
        />
      </SettingRow>

      <SettingRow label="Guided Calibration" description="Step-by-step calibration workflow">
        <Switch
          checked={training.guidedCalibration}
          onCheckedChange={(v) => updateSection("training", { guidedCalibration: v })}
        />
      </SettingRow>

      <SettingRow label="Auto-Start Calibration" description="Start calibration workflow on specimen load">
        <Switch
          checked={training.autoStartCalibration}
          onCheckedChange={(v) => updateSection("training", { autoStartCalibration: v })}
        />
      </SettingRow>

      <Separator />

      {/* Scoring Weights */}
      <div className="space-y-2">
        <Label className="text-sm font-medium text-foreground">Scoring Weights</Label>
        <p className="text-xs text-muted-foreground">
          Relative importance of each component (auto-normalized to 100%)
        </p>
      </div>

      <SliderRow
        label="Accuracy"
        description="Weight for finding indications correctly"
        value={Math.round(training.scoringWeights.accuracy * 100)}
        min={10}
        max={80}
        unit="%"
        onChange={(v) => {
          const acc = v / 100
          const remaining = 1 - acc
          const speedRatio = training.scoringWeights.speed / (training.scoringWeights.speed + training.scoringWeights.technique)
          updateSetting("training", "scoringWeights", {
            accuracy: acc,
            speed: remaining * speedRatio,
            technique: remaining * (1 - speedRatio),
          })
        }}
      />

      <SliderRow
        label="Speed"
        description="Weight for completing in target time"
        value={Math.round(training.scoringWeights.speed * 100)}
        min={5}
        max={60}
        unit="%"
        onChange={(v) => {
          const spd = v / 100
          const remaining = 1 - spd
          const accRatio = training.scoringWeights.accuracy / (training.scoringWeights.accuracy + training.scoringWeights.technique)
          updateSetting("training", "scoringWeights", {
            accuracy: remaining * accRatio,
            speed: spd,
            technique: remaining * (1 - accRatio),
          })
        }}
      />

      <SliderRow
        label="Technique"
        description="Weight for scan coverage and pattern"
        value={Math.round(training.scoringWeights.technique * 100)}
        min={5}
        max={60}
        unit="%"
        onChange={(v) => {
          const tech = v / 100
          const remaining = 1 - tech
          const accRatio = training.scoringWeights.accuracy / (training.scoringWeights.accuracy + training.scoringWeights.speed)
          updateSetting("training", "scoringWeights", {
            accuracy: remaining * accRatio,
            speed: remaining * (1 - accRatio),
            technique: tech,
          })
        }}
      />
    </div>
  )
}

function InterfaceTab() {
  const { settings, updateSection, resetSectionToDefaults } = useSettings()
  const iface = settings.interface

  return (
    <div className="space-y-4">
      <SectionHeader title="Interface Settings" section="interface" onReset={resetSectionToDefaults} />

      <SettingRow label="Left Panel Open" description="Configuration panel visible on launch">
        <Switch
          checked={iface.leftPanelOpen}
          onCheckedChange={(v) => updateSection("interface", { leftPanelOpen: v })}
        />
      </SettingRow>

      <SettingRow label="Right Panel Open" description="Training panel visible on launch">
        <Switch
          checked={iface.rightPanelOpen}
          onCheckedChange={(v) => updateSection("interface", { rightPanelOpen: v })}
        />
      </SettingRow>

      <SettingRow label="Compact Mode" description="Reduced padding for smaller screens">
        <Switch
          checked={iface.compactMode}
          onCheckedChange={(v) => updateSection("interface", { compactMode: v })}
        />
      </SettingRow>

      <SettingRow label="Show Toolbar" description="Display top toolbar row">
        <Switch
          checked={iface.showToolbar}
          onCheckedChange={(v) => updateSection("interface", { showToolbar: v })}
        />
      </SettingRow>

      <SettingRow label="Show Tooltips" description="Hover tooltips on controls">
        <Switch
          checked={iface.showTooltips}
          onCheckedChange={(v) => updateSection("interface", { showTooltips: v })}
        />
      </SettingRow>

      <SliderRow
        label="Animation Speed"
        description="UI animation speed (0 = instant)"
        value={iface.animationSpeed}
        min={0}
        max={2.0}
        step={0.1}
        onChange={(v) => updateSection("interface", { animationSpeed: v })}
      />

      <Separator />

      <SettingRow label="Default Left Tab">
        <Select
          value={iface.defaultLeftTab}
          onValueChange={(v) => updateSection("interface", { defaultLeftTab: v })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="instrument" className="text-xs">Instrument</SelectItem>
            <SelectItem value="material" className="text-xs">Material</SelectItem>
            <SelectItem value="settings" className="text-xs">Probe</SelectItem>
            <SelectItem value="calibration" className="text-xs">Calibration</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>

      <SettingRow label="Default Right Tab">
        <Select
          value={iface.defaultRightTab}
          onValueChange={(v) => updateSection("interface", { defaultRightTab: v })}
        >
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="training" className="text-xs">Training</SelectItem>
            <SelectItem value="data" className="text-xs">Data Log</SelectItem>
          </SelectContent>
        </Select>
      </SettingRow>
    </div>
  )
}

function AboutTab() {
  const { settings, exportSettings, importSettings, resetAll, isDirty, isSaving } = useSettings()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importStatus, setImportStatus] = useState<"idle" | "success" | "error">("idle")
  const [resetConfirm, setResetConfirm] = useState(false)

  const handleImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const success = await importSettings(file)
    setImportStatus(success ? "success" : "error")
    setTimeout(() => setImportStatus("idle"), 3000)

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }, [importSettings])

  // Group shortcuts by category
  const shortcutGroups = SHORTCUT_DEFINITIONS.reduce<Record<string, typeof SHORTCUT_DEFINITIONS>>((acc, def) => {
    if (!acc[def.group]) acc[def.group] = []
    acc[def.group].push(def)
    return acc
  }, {})

  const groupLabels: Record<string, string> = {
    gain: "Gain",
    range: "Range",
    delay: "Delay",
    gate: "Gate",
    display: "Display",
    measurement: "Measurement",
    navigation: "Navigation",
  }

  return (
    <div className="space-y-4">
      {/* Version Info */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">About</h3>
        <div className="rounded-lg border border-border bg-secondary/30 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Application</span>
            <span className="font-medium">UT Training Platform</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Settings Version</span>
            <span className="font-mono">{SETTINGS_VERSION}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Settings Status</span>
            <div className="flex items-center gap-1.5">
              {isSaving ? (
                <Badge variant="outline" className="text-[10px] h-5">Saving...</Badge>
              ) : isDirty ? (
                <Badge variant="outline" className="text-[10px] h-5 border-amber-500/50 text-amber-500">
                  Modified
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] h-5 border-green-500/50 text-green-500">
                  Default
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      <Separator />

      {/* Import/Export */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Settings Management</h3>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 h-8 text-xs gap-1.5"
            onClick={exportSettings}
          >
            <Download className="h-3.5 w-3.5" />
            Export Settings
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="flex-1 h-8 text-xs gap-1.5"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Import Settings
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImport}
          />
        </div>

        {importStatus === "success" && (
          <div className="flex items-center gap-2 text-xs text-green-500 bg-green-500/10 rounded-md p-2">
            <Check className="h-3.5 w-3.5" />
            Settings imported successfully
          </div>
        )}

        {importStatus === "error" && (
          <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/10 rounded-md p-2">
            <AlertTriangle className="h-3.5 w-3.5" />
            Failed to import settings -- invalid file format
          </div>
        )}

        <Separator />

        {/* Full Reset */}
        {resetConfirm ? (
          <div className="flex items-center gap-2">
            <Button
              variant="destructive"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => {
                resetAll()
                setResetConfirm(false)
              }}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Confirm Full Reset
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setResetConfirm(false)}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
            onClick={() => setResetConfirm(true)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All Settings to Defaults
          </Button>
        )}
      </div>

      <Separator />

      {/* Keyboard Shortcuts Reference */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Keyboard className="h-4 w-4" />
          Keyboard Shortcuts
        </h3>

        {Object.entries(shortcutGroups).map(([group, shortcuts]) => (
          <div key={group} className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {groupLabels[group] ?? group}
            </span>
            {shortcuts.map((shortcut, i) => (
              <div key={i} className="flex items-center justify-between py-1">
                <span className="text-xs text-foreground">{shortcut.description}</span>
                <div className="flex gap-1">
                  {shortcut.keys.map((key, ki) => (
                    <kbd
                      key={ki}
                      className="inline-flex items-center justify-center rounded border border-border bg-secondary/50 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
                    >
                      {key}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <Separator />

      {/* Credits */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">Credits</h3>
        <div className="text-xs text-muted-foreground space-y-1">
          <p>
            Built for NDT professionals and students as an interactive training
            tool for ultrasonic thickness testing techniques.
          </p>
          <p>
            Signal processing algorithms based on standard UT physics models.
            Specimen defect patterns follow ASME and AWS inspection codes.
          </p>
          <p className="pt-1 text-[10px]">
            This application is for educational purposes only and should not
            replace hands-on training with certified equipment.
          </p>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main settings panel component
// ---------------------------------------------------------------------------

export interface SettingsPanelProps {
  /** External open state control */
  open?: boolean
  /** External open state change handler */
  onOpenChange?: (open: boolean) => void
  /** Default tab to open to */
  defaultTab?: string
  /** Render the trigger button (default: gear icon) */
  children?: React.ReactNode
}

export function SettingsPanel({
  open,
  onOpenChange,
  defaultTab = "display",
  children,
}: SettingsPanelProps) {
  const [activeTab, setActiveTab] = useState(defaultTab)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children !== undefined ? (
        <DialogTrigger asChild>{children}</DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <Settings2 className="h-4 w-4" />
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="max-w-2xl max-h-[85vh] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-0">
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Settings2 className="h-4.5 w-4.5 text-primary" />
            Settings & Preferences
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Configure display, controls, audio, measurement, and training preferences
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="px-6 pt-3">
            <TabsList className="w-full grid grid-cols-7 h-9">
              <TabsTrigger value="display" className="text-xs gap-1 px-1">
                <Monitor className="h-3.5 w-3.5 hidden sm:block" />
                Display
              </TabsTrigger>
              <TabsTrigger value="controls" className="text-xs gap-1 px-1">
                <SlidersHorizontal className="h-3.5 w-3.5 hidden sm:block" />
                Controls
              </TabsTrigger>
              <TabsTrigger value="audio" className="text-xs gap-1 px-1">
                <Volume2 className="h-3.5 w-3.5 hidden sm:block" />
                Audio
              </TabsTrigger>
              <TabsTrigger value="measurement" className="text-xs gap-1 px-1">
                <Gauge className="h-3.5 w-3.5 hidden sm:block" />
                Measure
              </TabsTrigger>
              <TabsTrigger value="data" className="text-xs gap-1 px-1">
                <Database className="h-3.5 w-3.5 hidden sm:block" />
                Data
              </TabsTrigger>
              <TabsTrigger value="training" className="text-xs gap-1 px-1">
                <GraduationCap className="h-3.5 w-3.5 hidden sm:block" />
                Training
              </TabsTrigger>
              <TabsTrigger value="about" className="text-xs gap-1 px-1">
                <Info className="h-3.5 w-3.5 hidden sm:block" />
                About
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="flex-1 px-6 pb-6 pt-2" style={{ maxHeight: "calc(85vh - 140px)" }}>
            <TabsContent value="display" className="mt-0 focus-visible:outline-none">
              <DisplayTab />
            </TabsContent>

            <TabsContent value="controls" className="mt-0 focus-visible:outline-none">
              <ControlsTab />
            </TabsContent>

            <TabsContent value="audio" className="mt-0 focus-visible:outline-none">
              <AudioTab />
            </TabsContent>

            <TabsContent value="measurement" className="mt-0 focus-visible:outline-none">
              <MeasurementTab />
            </TabsContent>

            <TabsContent value="data" className="mt-0 focus-visible:outline-none">
              <DataTab />
            </TabsContent>

            <TabsContent value="training" className="mt-0 focus-visible:outline-none">
              <TrainingTab />
            </TabsContent>

            <TabsContent value="about" className="mt-0 focus-visible:outline-none">
              <AboutTab />
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
