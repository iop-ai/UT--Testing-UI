"use client"

import { useState, useCallback, useMemo, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Grid3x3,
  BarChart3,
  Download,
  FileJson,
  FileSpreadsheet,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Save,
  FolderOpen,
  FilePlus,
  X,
  SkipForward,
  Eye,
  Flag,
  AlertTriangle,
  MapPin,
  Activity,
} from "lucide-react"
import {
  type DataFile,
  type GridPattern,
  type GridConfig,
  type FileHeader,
  type FileStats,
  type FileSummary,
  type StoreReadingParams,
  type ReadingFlag,
  type WaveformSnapshot,
  createFile,
  openFile,
  closeFile,
  deleteFile,
  listFiles,
  saveFile,
  storeReading,
  deleteReading,
  advanceCursor,
  moveCursorForward,
  moveCursorBackward,
  jumpToID,
  jumpToNextEmpty,
  getCurrentPointID,
  getCurrentPoint,
  getFileStats,
  getGridView,
  getThicknessColor,
  getFlagColor,
  getFlagLabel,
  getPatternDisplayName,
  getPatternDescription,
  updateReadingFlag,
  downloadCSV,
  downloadGridCSV,
  downloadJSON,
} from "@/lib/ut-datalogger"

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface DataloggerPanelProps {
  /** Current measured thickness (mm) */
  thickness: number
  /** Current amplitude (% FSH) */
  amplitude: number
  /** Whether measurement is stable */
  stable: boolean
  /** Current sound velocity (m/s) */
  velocity: number
  /** Current zero offset (mm) */
  zeroOffset: number
  /** Current gain (dB) */
  gain: number
  /** Current rectification mode */
  rectification?: "rf" | "half-wave" | "full-wave"
  /** Current waveform data (for snapshot storage) */
  waveform?: { time: number; amplitude: number }[]
  /** Gate A time (us) */
  gateTime?: number
  /** Gate A amplitude (% FSH) */
  gateAmplitude?: number
  /** Sound path (mm) */
  soundPath?: number
  /** Nominal wall thickness for color coding (mm) */
  nominalThickness?: number
  /** Minimum acceptable thickness for alarm (mm) */
  minAcceptableThickness?: number
  /** Probe description */
  probeDescription?: string
  /** Material name */
  materialName?: string
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DataloggerPanel({
  thickness,
  amplitude,
  stable,
  velocity,
  zeroOffset,
  gain,
  rectification = "full-wave",
  waveform,
  gateTime = 0,
  gateAmplitude = 0,
  soundPath = 0,
  nominalThickness = 25,
  minAcceptableThickness = 3,
  probeDescription = "",
  materialName = "Carbon Steel",
}: DataloggerPanelProps) {
  // =========================================================================
  // STATE
  // =========================================================================

  // Active file
  const [currentFile, setCurrentFile] = useState<DataFile | null>(null)

  // UI views
  const [activeTab, setActiveTab] = useState<string>("grid")
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [showFileBrowser, setShowFileBrowser] = useState(true)
  const [showReadingDetail, setShowReadingDetail] = useState(false)
  const [selectedPointID, setSelectedPointID] = useState<string | null>(null)

  // File browser
  const [fileSummaries, setFileSummaries] = useState<FileSummary[]>([])

  // Create file dialog state
  const [newFileName, setNewFileName] = useState("")
  const [newPattern, setNewPattern] = useState<GridPattern>("grid-2d")
  const [newJobName, setNewJobName] = useState("")
  const [newInspector, setNewInspector] = useState("")
  const [newGridRows, setNewGridRows] = useState(10)
  const [newGridCols, setNewGridCols] = useState(10)
  const [newLinearCount, setNewLinearCount] = useState(100)
  const [newLinearPrefix, setNewLinearPrefix] = useState("ID")
  const [newSequencePrefix, setNewSequencePrefix] = useState("CML-")
  const [newSequenceCount, setNewSequenceCount] = useState(50)
  const [newBoilerPositions, setNewBoilerPositions] = useState(12)
  const [newBoilerElevations, setNewBoilerElevations] = useState(3)
  const [newCustomIDs, setNewCustomIDs] = useState("")

  // Review mode
  const [reviewMode, setReviewMode] = useState(false)

  // =========================================================================
  // EFFECTS
  // =========================================================================

  // Load file list on mount
  useEffect(() => {
    refreshFileList()
  }, [])

  // =========================================================================
  // COMPUTED
  // =========================================================================

  const stats = useMemo<FileStats | null>(() => {
    if (!currentFile) return null
    return getFileStats(currentFile)
  }, [currentFile])

  const currentPointID = useMemo(() => {
    if (!currentFile) return null
    return getCurrentPointID(currentFile)
  }, [currentFile])

  const currentPoint = useMemo(() => {
    if (!currentFile) return null
    return getCurrentPoint(currentFile)
  }, [currentFile])

  const gridView = useMemo(() => {
    if (!currentFile) return []
    return getGridView(currentFile)
  }, [currentFile])

  // =========================================================================
  // HANDLERS
  // =========================================================================

  function refreshFileList() {
    setFileSummaries(listFiles())
  }

  /** Create a new file */
  const handleCreateFile = useCallback(() => {
    if (!newFileName.trim()) return

    const header: Partial<FileHeader> = {
      jobName: newJobName,
      inspector: newInspector,
      date: new Date().toISOString().split("T")[0],
      probe: probeDescription,
      velocity,
      zeroOffset,
      material: materialName,
    }

    const gridConfig: Partial<GridConfig> = {
      pattern: newPattern,
      gridRows: newGridRows,
      gridCols: newGridCols,
      linearCount: newLinearCount,
      linearPrefix: newLinearPrefix,
      sequencePrefix: newSequencePrefix,
      sequenceCount: newSequenceCount,
      boilerPositions: newBoilerPositions,
      boilerElevations: newBoilerElevations,
      customIDs: newCustomIDs
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    }

    const file = createFile(newFileName.trim(), header, gridConfig)
    setCurrentFile(file)
    setShowCreateDialog(false)
    setShowFileBrowser(false)
    refreshFileList()

    // Reset form
    setNewFileName("")
    setNewJobName("")
    setNewInspector("")
  }, [
    newFileName, newPattern, newJobName, newInspector, newGridRows, newGridCols,
    newLinearCount, newLinearPrefix, newSequencePrefix, newSequenceCount,
    newBoilerPositions, newBoilerElevations, newCustomIDs,
    probeDescription, velocity, zeroOffset, materialName,
  ])

  /** Open an existing file */
  const handleOpenFile = useCallback((id: string) => {
    const file = openFile(id)
    if (file) {
      setCurrentFile(file)
      setShowFileBrowser(false)
    }
  }, [])

  /** Close the current file */
  const handleCloseFile = useCallback(() => {
    if (currentFile) {
      closeFile(currentFile)
    }
    setCurrentFile(null)
    setShowFileBrowser(true)
    refreshFileList()
  }, [currentFile])

  /** Delete a file */
  const handleDeleteFile = useCallback((id: string) => {
    deleteFile(id)
    refreshFileList()
    if (currentFile?.id === id) {
      setCurrentFile(null)
      setShowFileBrowser(true)
    }
  }, [currentFile])

  /** Store current reading */
  const handleStoreReading = useCallback(() => {
    if (!currentFile || !stable) return

    const params: StoreReadingParams = {
      thickness,
      amplitude,
      waveform,
      rectification,
      velocity,
      zeroOffset,
      gain,
      gateTime,
      gateAmplitude,
      soundPath,
      flag: amplitude < 15 ? "low-amp" : "normal",
    }

    let updated = storeReading(currentFile, params)
    updated = advanceCursor(updated)
    updated = saveFile(updated)
    setCurrentFile(updated)
  }, [
    currentFile, stable, thickness, amplitude, waveform, rectification,
    velocity, zeroOffset, gain, gateTime, gateAmplitude, soundPath,
  ])

  /** Store LOS reading */
  const handleStoreLOS = useCallback(() => {
    if (!currentFile) return

    const params: StoreReadingParams = {
      thickness: NaN,
      amplitude: 0,
      velocity,
      zeroOffset,
      gain,
      flag: "LOS",
    }

    let updated = storeReading(currentFile, params)
    updated = advanceCursor(updated)
    updated = saveFile(updated)
    setCurrentFile(updated)
  }, [currentFile, velocity, zeroOffset, gain])

  /** Navigation handlers */
  const handlePrev = useCallback(() => {
    if (!currentFile) return
    setCurrentFile(moveCursorBackward(currentFile))
  }, [currentFile])

  const handleNext = useCallback(() => {
    if (!currentFile) return
    setCurrentFile(moveCursorForward(currentFile))
  }, [currentFile])

  const handleJumpEmpty = useCallback(() => {
    if (!currentFile) return
    setCurrentFile(jumpToNextEmpty(currentFile))
  }, [currentFile])

  const handleJumpToID = useCallback((pointID: string) => {
    if (!currentFile) return
    setCurrentFile(jumpToID(currentFile, pointID))
  }, [currentFile])

  /** Delete a reading */
  const handleDeleteReading = useCallback((pointID: string) => {
    if (!currentFile) return
    const updated = deleteReading(currentFile, pointID)
    setCurrentFile(saveFile(updated))
  }, [currentFile])

  /** Flag a reading */
  const handleFlagReading = useCallback((pointID: string, flag: ReadingFlag) => {
    if (!currentFile) return
    const updated = updateReadingFlag(currentFile, pointID, flag)
    setCurrentFile(saveFile(updated))
  }, [currentFile])

  /** Toggle review mode */
  const handleToggleReview = useCallback(() => {
    setReviewMode((prev) => !prev)
  }, [])

  /** Export handlers */
  const handleExportCSV = useCallback(() => {
    if (!currentFile) return
    downloadCSV(currentFile)
  }, [currentFile])

  const handleExportGridCSV = useCallback(() => {
    if (!currentFile) return
    downloadGridCSV(currentFile)
  }, [currentFile])

  const handleExportJSON = useCallback(() => {
    if (!currentFile) return
    downloadJSON(currentFile)
  }, [currentFile])

  // =========================================================================
  // SUB-RENDERS
  // =========================================================================

  /** Mini waveform thumbnail from snapshot */
  function renderWaveformThumbnail(snapshot: WaveformSnapshot | null) {
    if (!snapshot || snapshot.amplitudes.length === 0) {
      return (
        <div className="w-full h-12 bg-secondary/30 rounded flex items-center justify-center">
          <span className="text-[9px] text-muted-foreground">No waveform</span>
        </div>
      )
    }

    const amps = snapshot.amplitudes
    const width = 120
    const height = 40
    const xStep = width / amps.length

    // Build SVG polyline points
    const points = amps
      .map((a, i) => {
        const x = i * xStep
        const y = height / 2 - a * (height / 2) * 0.9
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(" ")

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-12 bg-secondary/30 rounded"
        preserveAspectRatio="none"
      >
        {/* Zero line */}
        <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="currentColor" strokeOpacity="0.1" />
        {/* Waveform */}
        <polyline
          points={points}
          fill="none"
          stroke="#00d4aa"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    )
  }

  // =========================================================================
  // RENDER: FILE BROWSER
  // =========================================================================

  if (showFileBrowser && !currentFile) {
    return (
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex-shrink-0 p-3 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-foreground">38DL Data Logger</span>
            </div>
            <Button
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => setShowCreateDialog(true)}
            >
              <FilePlus className="h-3 w-3" />
              New File
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {/* Create file dialog */}
          {showCreateDialog && (
            <div className="rounded-lg border-2 border-primary/30 bg-card p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Create New Data File</span>
                <button onClick={() => setShowCreateDialog(false)}>
                  <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                </button>
              </div>

              {/* File name */}
              <div>
                <Label className="text-[10px]">File Name *</Label>
                <Input
                  className="h-7 text-xs"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="INSP-2024-001"
                />
              </div>

              {/* Pattern type */}
              <div>
                <Label className="text-[10px]">Grid Pattern</Label>
                <Select value={newPattern} onValueChange={(v) => setNewPattern(v as GridPattern)}>
                  <SelectTrigger className="h-7 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="grid-2d" className="text-xs">2D Grid (Rows x Cols)</SelectItem>
                    <SelectItem value="linear" className="text-xs">Linear (Sequential)</SelectItem>
                    <SelectItem value="sequence" className="text-xs">Sequence (Prefix + Number)</SelectItem>
                    <SelectItem value="boiler" className="text-xs">Boiler/Tube (Clock Positions)</SelectItem>
                    <SelectItem value="custom" className="text-xs">Custom IDs</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[9px] text-muted-foreground mt-0.5">
                  {getPatternDescription(newPattern)}
                </p>
              </div>

              {/* Pattern-specific config */}
              {newPattern === "grid-2d" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px]">Rows</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      className="h-7 text-xs"
                      value={newGridRows}
                      onChange={(e) => setNewGridRows(parseInt(e.target.value) || 1)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Columns</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      className="h-7 text-xs"
                      value={newGridCols}
                      onChange={(e) => setNewGridCols(parseInt(e.target.value) || 1)}
                    />
                  </div>
                </div>
              )}

              {newPattern === "linear" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px]">Prefix</Label>
                    <Input
                      className="h-7 text-xs"
                      value={newLinearPrefix}
                      onChange={(e) => setNewLinearPrefix(e.target.value)}
                      placeholder="ID"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Count</Label>
                    <Input
                      type="number"
                      min={1}
                      max={9999}
                      className="h-7 text-xs"
                      value={newLinearCount}
                      onChange={(e) => setNewLinearCount(parseInt(e.target.value) || 1)}
                    />
                  </div>
                </div>
              )}

              {newPattern === "sequence" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px]">Prefix</Label>
                    <Input
                      className="h-7 text-xs"
                      value={newSequencePrefix}
                      onChange={(e) => setNewSequencePrefix(e.target.value)}
                      placeholder="CML-"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Count</Label>
                    <Input
                      type="number"
                      min={1}
                      max={9999}
                      className="h-7 text-xs"
                      value={newSequenceCount}
                      onChange={(e) => setNewSequenceCount(parseInt(e.target.value) || 1)}
                    />
                  </div>
                </div>
              )}

              {newPattern === "boiler" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px]">Clock Positions</Label>
                    <Input
                      type="number"
                      min={4}
                      max={24}
                      className="h-7 text-xs"
                      value={newBoilerPositions}
                      onChange={(e) => setNewBoilerPositions(parseInt(e.target.value) || 12)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Elevations</Label>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      className="h-7 text-xs"
                      value={newBoilerElevations}
                      onChange={(e) => setNewBoilerElevations(parseInt(e.target.value) || 1)}
                    />
                  </div>
                </div>
              )}

              {newPattern === "custom" && (
                <div>
                  <Label className="text-[10px]">Point IDs (one per line)</Label>
                  <textarea
                    className="w-full h-20 text-xs bg-secondary/50 border border-border rounded px-2 py-1 font-mono resize-none"
                    value={newCustomIDs}
                    onChange={(e) => setNewCustomIDs(e.target.value)}
                    placeholder={"PIPE-N\nPIPE-S\nPIPE-E\nPIPE-W\nFLANGE-1\nFLANGE-2"}
                  />
                </div>
              )}

              {/* Header info */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[10px]">Job Name</Label>
                  <Input
                    className="h-7 text-xs"
                    value={newJobName}
                    onChange={(e) => setNewJobName(e.target.value)}
                    placeholder="WO-12345"
                  />
                </div>
                <div>
                  <Label className="text-[10px]">Inspector</Label>
                  <Input
                    className="h-7 text-xs"
                    value={newInspector}
                    onChange={(e) => setNewInspector(e.target.value)}
                    placeholder="Name / ID"
                  />
                </div>
              </div>

              {/* Create button */}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="h-8 text-xs flex-1"
                  onClick={handleCreateFile}
                  disabled={!newFileName.trim()}
                >
                  <FilePlus className="h-3 w-3 mr-1" />
                  Create File
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setShowCreateDialog(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* File list */}
          {fileSummaries.length === 0 && !showCreateDialog ? (
            <div className="text-center py-8 text-muted-foreground">
              <FolderOpen className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="text-xs">No data files saved</p>
              <p className="text-[10px] mt-1">Create a new file to start logging</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {fileSummaries.map((summary) => (
                <div
                  key={summary.id}
                  className="rounded-lg border border-border bg-card hover:bg-secondary/30 transition-colors p-2.5 cursor-pointer"
                  onClick={() => handleOpenFile(summary.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Grid3x3 className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                      <span className="text-xs font-semibold text-foreground truncate">
                        {summary.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="h-4 text-[9px] font-mono">
                        {summary.storedCount}/{summary.totalCells}
                      </Badge>
                      <button
                        className="text-muted-foreground hover:text-destructive p-0.5"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleDeleteFile(summary.id)
                        }}
                        title="Delete file"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-[9px] text-muted-foreground">
                    <span>{getPatternDisplayName(summary.pattern)}</span>
                    {summary.jobName && <span>Job: {summary.jobName}</span>}
                    {summary.inspector && <span>By: {summary.inspector}</span>}
                    <span>{summary.date}</span>
                  </div>
                  {/* Progress bar */}
                  <div className="mt-1.5 h-1 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all"
                      style={{
                        width: `${summary.totalCells > 0
                          ? (summary.storedCount / summary.totalCells) * 100
                          : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // =========================================================================
  // RENDER: ACTIVE FILE VIEW
  // =========================================================================

  if (!currentFile) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
        No file open
      </div>
    )
  }

  const fileStats = stats!
  const cursorPID = currentPointID
  const cursorPoint = currentPoint
  const cursorIdx = currentFile.cursorIndex
  const totalPoints = currentFile.pointIDs.length

  return (
    <div className="flex flex-col h-full">
      {/* ===== HEADER with file info and store button ===== */}
      <div className="flex-shrink-0 p-2.5 border-b border-border space-y-1.5">
        {/* File name and close */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Grid3x3 className="h-3.5 w-3.5 text-primary flex-shrink-0" />
            <span className="text-xs font-semibold text-foreground truncate">
              {currentFile.name}
            </span>
            <Badge variant="outline" className="h-4 text-[9px] font-mono flex-shrink-0">
              {getPatternDisplayName(currentFile.gridConfig.pattern)}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              onClick={handleToggleReview}
              title={reviewMode ? "Exit review mode" : "Review mode"}
            >
              <Eye className="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              onClick={handleCloseFile}
              title="Close file"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>

        {/* Current position indicator */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-secondary/50 rounded px-2 py-1 min-w-0">
            <MapPin className="h-3 w-3 text-primary flex-shrink-0" />
            <span className="text-xs font-mono font-bold text-foreground truncate">
              {cursorPID ?? "---"}
            </span>
            <span className="text-[9px] text-muted-foreground flex-shrink-0">
              ({cursorIdx + 1}/{totalPoints})
            </span>
          </div>

          {/* Reading value at cursor */}
          {cursorPoint?.stored ? (
            <div className="flex items-center gap-1 text-[10px]">
              <span
                className="font-mono font-bold"
                style={{
                  color: isNaN(cursorPoint.thickness)
                    ? "#6b7280"
                    : getThicknessColor(cursorPoint.thickness, nominalThickness, minAcceptableThickness),
                }}
              >
                {isNaN(cursorPoint.thickness) ? "LOS" : `${cursorPoint.thickness.toFixed(2)} mm`}
              </span>
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: getFlagColor(cursorPoint.flag) }}
                title={getFlagLabel(cursorPoint.flag)}
              />
            </div>
          ) : (
            <span className="text-[10px] text-muted-foreground italic">Empty</span>
          )}
        </div>

        {/* Navigation + Store controls */}
        <div className="flex items-center gap-1.5">
          {/* Nav buttons */}
          <div className="flex items-center gap-0.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handlePrev}
              title="Previous (Ctrl+Left)"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handleNext}
              title="Next (Ctrl+Right)"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handleJumpEmpty}
              title="Jump to next empty"
            >
              <SkipForward className="h-3 w-3" />
            </Button>
          </div>

          {/* Current reading */}
          <div className="flex-1 grid grid-cols-2 gap-1 text-[9px] font-mono">
            <div className="bg-secondary/40 rounded px-1.5 py-0.5 text-center">
              <span className="text-muted-foreground">THK </span>
              <span className={`font-semibold ${stable ? "text-foreground" : "text-muted-foreground"}`}>
                {stable ? thickness.toFixed(2) : "---"}
              </span>
            </div>
            <div className="bg-secondary/40 rounded px-1.5 py-0.5 text-center">
              <span className="text-muted-foreground">AMP </span>
              <span className={`font-semibold ${stable ? "text-foreground" : "text-muted-foreground"}`}>
                {stable ? amplitude.toFixed(1) : "---"}
              </span>
              <span className="text-muted-foreground">%</span>
            </div>
          </div>

          {/* Store buttons */}
          <div className="flex items-center gap-0.5">
            <Button
              size="sm"
              className="h-7 text-[10px] gap-0.5 px-2"
              onClick={handleStoreReading}
              disabled={!stable}
              title="Store reading (Enter)"
            >
              <Save className="h-3 w-3" />
              Store
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-[10px] px-1.5"
              onClick={handleStoreLOS}
              title="Store LOS (loss of signal)"
            >
              LOS
            </Button>
          </div>
        </div>

        {/* Statistics summary bar */}
        <div className="flex items-center gap-2 text-[9px] font-mono text-muted-foreground">
          <span className="flex items-center gap-0.5">
            <Activity className="h-2.5 w-2.5" />
            {fileStats.storedCount}/{fileStats.totalCells}
            <span className="text-[8px]">({fileStats.completionPct.toFixed(0)}%)</span>
          </span>
          {fileStats.min && (
            <span>
              Min: <span className="text-red-500 font-semibold">{fileStats.min.value.toFixed(2)}</span>
              <span className="text-[8px]"> @{fileStats.min.pointID}</span>
            </span>
          )}
          {fileStats.max && (
            <span>
              Max: <span className="text-green-500 font-semibold">{fileStats.max.value.toFixed(2)}</span>
            </span>
          )}
          {fileStats.storedCount > 0 && (
            <span>
              Avg: <span className="text-blue-400 font-semibold">{fileStats.average.toFixed(2)}</span>
            </span>
          )}
        </div>
      </div>

      {/* ===== TABS ===== */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        <TabsList className="mx-2.5 mt-1.5 grid grid-cols-4">
          <TabsTrigger value="grid" className="text-[10px] gap-0.5">
            <Grid3x3 className="h-3 w-3" />
            Grid
          </TabsTrigger>
          <TabsTrigger value="detail" className="text-[10px] gap-0.5">
            <Eye className="h-3 w-3" />
            Detail
          </TabsTrigger>
          <TabsTrigger value="stats" className="text-[10px] gap-0.5">
            <BarChart3 className="h-3 w-3" />
            Stats
          </TabsTrigger>
          <TabsTrigger value="export" className="text-[10px] gap-0.5">
            <Download className="h-3 w-3" />
            Export
          </TabsTrigger>
        </TabsList>

        <div className="flex-1 overflow-y-auto p-2.5 min-h-0">
          {/* ============================================================= */}
          {/* GRID VIEW TAB */}
          {/* ============================================================= */}
          <TabsContent value="grid" className="mt-0">
            <div className="overflow-auto max-h-[500px]">
              {gridView.length > 0 ? (
                <table className="w-full text-[9px] font-mono border-collapse">
                  <thead>
                    <tr>
                      <th className="sticky left-0 top-0 z-20 bg-card border border-border p-0.5 w-8 text-[8px] text-muted-foreground"></th>
                      {gridView[0]!.map((cell, c) => (
                        <th
                          key={c}
                          className="sticky top-0 z-10 bg-card border border-border p-0.5 min-w-[36px] text-center text-muted-foreground text-[8px]"
                        >
                          {cell.colLabel}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {gridView.map((row, r) => (
                      <tr key={r}>
                        <th className="sticky left-0 z-10 bg-card border border-border p-0.5 text-center text-muted-foreground text-[8px]">
                          {row[0]?.rowLabel}
                        </th>
                        {row.map((cell) => {
                          const isCursor = cell.pointID === cursorPID
                          const isStored = cell.point.stored
                          const thkColor = isStored && !isNaN(cell.point.thickness)
                            ? getThicknessColor(
                                cell.point.thickness,
                                nominalThickness,
                                minAcceptableThickness,
                              )
                            : undefined

                          return (
                            <td
                              key={cell.pointID}
                              className={`border border-border p-0.5 text-center cursor-pointer transition-colors hover:bg-accent/30
                                ${isCursor ? "ring-2 ring-primary ring-inset" : ""}
                              `}
                              style={
                                isStored && thkColor
                                  ? { backgroundColor: `${thkColor}18`, color: thkColor }
                                  : undefined
                              }
                              onClick={() => handleJumpToID(cell.pointID)}
                              title={
                                isStored
                                  ? `${cell.pointID}: ${
                                      isNaN(cell.point.thickness) ? "LOS" : cell.point.thickness.toFixed(2) + " mm"
                                    } | ${cell.point.amplitude.toFixed(0)}% | ${getFlagLabel(cell.point.flag)}`
                                  : `${cell.pointID}: empty`
                              }
                            >
                              {isStored ? (
                                <div>
                                  <div className="font-semibold leading-tight text-[9px]">
                                    {isNaN(cell.point.thickness)
                                      ? "LOS"
                                      : cell.point.thickness.toFixed(1)}
                                  </div>
                                  {cell.point.flag !== "normal" && (
                                    <div className="flex justify-center mt-0.5">
                                      <span
                                        className="w-1 h-1 rounded-full"
                                        style={{ backgroundColor: getFlagColor(cell.point.flag) }}
                                      />
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground/25">--</span>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-8 text-muted-foreground text-xs">
                  No grid data to display
                </div>
              )}
            </div>

            {/* B-scan strip preview */}
            {currentFile.bScanStripLog.length > 0 && (
              <div className="mt-2">
                <span className="text-[9px] text-muted-foreground">B-Scan Strip Log ({currentFile.bScanStripLog.length} pts)</span>
                <div className="h-8 bg-secondary/30 rounded mt-0.5 overflow-hidden">
                  <svg
                    viewBox={`0 0 ${currentFile.bScanStripLog.length} 30`}
                    className="w-full h-full"
                    preserveAspectRatio="none"
                  >
                    {currentFile.bScanStripLog.map((pt, i) => {
                      const maxThk = nominalThickness * 1.2
                      const y = isNaN(pt.thickness)
                        ? 0
                        : Math.max(0, Math.min(30, (pt.thickness / maxThk) * 30))
                      const color = isNaN(pt.thickness)
                        ? "#6b7280"
                        : getThicknessColor(pt.thickness, nominalThickness, minAcceptableThickness)
                      return (
                        <rect
                          key={i}
                          x={i}
                          y={30 - y}
                          width={1}
                          height={y}
                          fill={color}
                          opacity={0.7}
                        />
                      )
                    })}
                  </svg>
                </div>
              </div>
            )}
          </TabsContent>

          {/* ============================================================= */}
          {/* DETAIL VIEW TAB */}
          {/* ============================================================= */}
          <TabsContent value="detail" className="mt-0 space-y-2">
            {/* Current point detail */}
            {cursorPoint ? (
              <div className="space-y-2">
                {/* Point header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-mono font-bold text-foreground">{cursorPID}</span>
                    {cursorPoint.stored && (
                      <Badge
                        variant="outline"
                        className="h-4 text-[9px]"
                        style={{
                          borderColor: getFlagColor(cursorPoint.flag),
                          color: getFlagColor(cursorPoint.flag),
                        }}
                      >
                        {getFlagLabel(cursorPoint.flag)}
                      </Badge>
                    )}
                  </div>
                  {cursorPoint.stored && (
                    <div className="flex gap-0.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() =>
                          handleFlagReading(
                            cursorPID!,
                            cursorPoint.flag === "suspect" ? "normal" : "suspect",
                          )
                        }
                        title={cursorPoint.flag === "suspect" ? "Unflag" : "Flag suspect"}
                      >
                        <Flag className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-destructive"
                        onClick={() => handleDeleteReading(cursorPID!)}
                        title="Delete reading"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>

                {cursorPoint.stored ? (
                  <>
                    {/* Thickness + Amplitude */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                        <div className="text-[10px] text-muted-foreground uppercase">Thickness</div>
                        <div
                          className="text-xl font-mono font-bold"
                          style={{
                            color: isNaN(cursorPoint.thickness)
                              ? "#6b7280"
                              : getThicknessColor(
                                  cursorPoint.thickness,
                                  nominalThickness,
                                  minAcceptableThickness,
                                ),
                          }}
                        >
                          {isNaN(cursorPoint.thickness) ? "LOS" : cursorPoint.thickness.toFixed(3)}
                        </div>
                        <div className="text-[10px] text-muted-foreground">mm</div>
                      </div>
                      <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                        <div className="text-[10px] text-muted-foreground uppercase">Amplitude</div>
                        <div className="text-xl font-mono font-bold text-foreground">
                          {cursorPoint.amplitude.toFixed(1)}
                        </div>
                        <div className="text-[10px] text-muted-foreground">% FSH</div>
                      </div>
                    </div>

                    {/* Waveform thumbnail */}
                    <div>
                      <span className="text-[10px] text-muted-foreground">A-Scan Snapshot</span>
                      {renderWaveformThumbnail(cursorPoint.waveformSnapshot)}
                    </div>

                    {/* Measurement details */}
                    <div className="rounded-lg border border-border bg-secondary/20 p-2 space-y-1">
                      <span className="text-[10px] font-medium text-foreground">Measurement Details</span>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px]">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Velocity:</span>
                          <span className="font-mono">{cursorPoint.velocity.toFixed(0)} m/s</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Zero Offset:</span>
                          <span className="font-mono">{cursorPoint.zeroOffset.toFixed(3)} mm</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Sound Path:</span>
                          <span className="font-mono">{cursorPoint.soundPath.toFixed(2)} mm</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Gain:</span>
                          <span className="font-mono">{cursorPoint.gain.toFixed(1)} dB</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Gate Time:</span>
                          <span className="font-mono">{cursorPoint.gateTime.toFixed(2)} us</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Gate Amp:</span>
                          <span className="font-mono">{cursorPoint.gateAmplitude.toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Mode:</span>
                          <span className="font-mono">{cursorPoint.measurementMode}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Timestamp:</span>
                          <span className="font-mono text-[9px]">
                            {new Date(cursorPoint.timestamp).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Notes */}
                    {cursorPoint.notes && (
                      <div className="rounded-lg border border-border bg-secondary/20 p-2">
                        <span className="text-[10px] text-muted-foreground">Notes:</span>
                        <p className="text-xs text-foreground mt-0.5">{cursorPoint.notes}</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-6 text-muted-foreground">
                    <span className="text-xs">No reading stored at this position</span>
                    <div className="mt-2 flex justify-center gap-2">
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        onClick={handleStoreReading}
                        disabled={!stable}
                      >
                        <Save className="h-3 w-3 mr-1" />
                        Store Reading
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={handleStoreLOS}
                      >
                        Store LOS
                      </Button>
                    </div>
                  </div>
                )}

                {/* Quick navigation in detail */}
                <div className="flex items-center justify-center gap-1 pt-1 border-t border-border">
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={handlePrev}>
                    <ChevronsLeft className="h-3 w-3" />
                  </Button>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={handlePrev}>
                    <ChevronLeft className="h-3 w-3" />
                  </Button>
                  <span className="text-[10px] text-muted-foreground font-mono px-2">
                    {cursorIdx + 1} / {totalPoints}
                  </span>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={handleNext}>
                    <ChevronRight className="h-3 w-3" />
                  </Button>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={handleNext}>
                    <ChevronsRight className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-xs">
                No point selected
              </div>
            )}
          </TabsContent>

          {/* ============================================================= */}
          {/* STATISTICS TAB */}
          {/* ============================================================= */}
          <TabsContent value="stats" className="mt-0 space-y-2">
            {/* Summary boxes */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Minimum</div>
                <div className="text-lg font-mono font-bold text-red-500">
                  {fileStats.min ? fileStats.min.value.toFixed(2) : "--"}
                </div>
                {fileStats.min && (
                  <div className="text-[9px] text-muted-foreground">@{fileStats.min.pointID}</div>
                )}
              </div>
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Maximum</div>
                <div className="text-lg font-mono font-bold text-green-500">
                  {fileStats.max ? fileStats.max.value.toFixed(2) : "--"}
                </div>
                {fileStats.max && (
                  <div className="text-[9px] text-muted-foreground">@{fileStats.max.pointID}</div>
                )}
              </div>
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Average</div>
                <div className="text-lg font-mono font-bold text-blue-500">
                  {fileStats.storedCount > 0 ? fileStats.average.toFixed(2) : "--"}
                </div>
                <div className="text-[9px] text-muted-foreground">mm</div>
              </div>
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Std Dev</div>
                <div className="text-lg font-mono font-bold text-purple-500">
                  {fileStats.storedCount > 0 ? fileStats.standardDeviation.toFixed(3) : "--"}
                </div>
                <div className="text-[9px] text-muted-foreground">mm</div>
              </div>
            </div>

            {/* Reading counts */}
            <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
              <span className="text-[10px] font-medium text-foreground">Summary</span>
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Stored readings:</span>
                  <span className="font-mono">{fileStats.storedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total cells:</span>
                  <span className="font-mono">{fileStats.totalCells}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Completion:</span>
                  <span className="font-mono font-semibold">{fileStats.completionPct.toFixed(1)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Remaining:</span>
                  <span className="font-mono">{fileStats.totalCells - fileStats.storedCount}</span>
                </div>
              </div>
              {/* Progress bar */}
              <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${fileStats.completionPct}%` }}
                />
              </div>
            </div>

            {/* Flag breakdown */}
            <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
              <span className="text-[10px] font-medium text-foreground">Data Quality Flags</span>
              <div className="space-y-0.5 text-[10px]">
                {(Object.entries(fileStats.flagCounts) as [ReadingFlag, number][])
                  .filter(([, count]) => count > 0)
                  .map(([flag, count]) => (
                    <div key={flag} className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: getFlagColor(flag) }}
                        />
                        <span className="text-muted-foreground">{getFlagLabel(flag)}</span>
                      </div>
                      <span className="font-mono">{count}</span>
                    </div>
                  ))}
                {Object.values(fileStats.flagCounts).every((c) => c === 0) && (
                  <span className="text-muted-foreground">No readings stored yet</span>
                )}
              </div>
            </div>

            {/* Wall loss analysis */}
            {fileStats.min && fileStats.max && nominalThickness > 0 && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
                <span className="text-[10px] font-medium text-foreground">Wall Loss Analysis</span>
                <div className="space-y-0.5 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Nominal thickness:</span>
                    <span className="font-mono">{nominalThickness.toFixed(2)} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Max wall loss:</span>
                    <span className="font-mono font-semibold text-red-500">
                      {(((nominalThickness - fileStats.min.value) / nominalThickness) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Avg wall loss:</span>
                    <span className="font-mono">
                      {(((nominalThickness - fileStats.average) / nominalThickness) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Min acceptable:</span>
                    <span className="font-mono">{minAcceptableThickness.toFixed(2)} mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status:</span>
                    {fileStats.min.value >= minAcceptableThickness ? (
                      <span className="text-green-500 font-semibold">PASS - Above minimum</span>
                    ) : (
                      <span className="text-red-500 font-semibold flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        FAIL - Below minimum
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* File header info */}
            <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
              <span className="text-[10px] font-medium text-foreground">File Information</span>
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">File:</span>
                  <span className="font-mono">{currentFile.name}</span>
                </div>
                {currentFile.header.jobName && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Job:</span>
                    <span className="font-mono">{currentFile.header.jobName}</span>
                  </div>
                )}
                {currentFile.header.inspector && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Inspector:</span>
                    <span className="font-mono">{currentFile.header.inspector}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Date:</span>
                  <span className="font-mono">{currentFile.header.date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Velocity:</span>
                  <span className="font-mono">{currentFile.header.velocity} m/s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Material:</span>
                  <span className="font-mono">{currentFile.header.material}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pattern:</span>
                  <span className="font-mono">{getPatternDisplayName(currentFile.gridConfig.pattern)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Created:</span>
                  <span className="font-mono text-[9px]">
                    {new Date(currentFile.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ============================================================= */}
          {/* EXPORT TAB */}
          {/* ============================================================= */}
          <TabsContent value="export" className="mt-0 space-y-3">
            {/* Quick summary */}
            {fileStats.storedCount > 0 && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Data to export:</span>
                  <span className="font-mono">{fileStats.storedCount} readings</span>
                </div>
                {fileStats.min && fileStats.max && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Thickness range:</span>
                    <span className="font-mono">
                      {fileStats.min.value.toFixed(2)} - {fileStats.max.value.toFixed(2)} mm
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pattern:</span>
                  <span className="font-mono">{getPatternDisplayName(currentFile.gridConfig.pattern)}</span>
                </div>
              </div>
            )}

            {/* Export buttons */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-foreground">Export Formats</span>
              <div className="grid grid-cols-1 gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-2 justify-start"
                  onClick={handleExportCSV}
                  disabled={fileStats.storedCount === 0}
                >
                  <FileSpreadsheet className="h-4 w-4 text-green-500" />
                  <div className="text-left">
                    <div>CSV - Full Data</div>
                    <div className="text-[9px] text-muted-foreground">All readings with full metadata</div>
                  </div>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-2 justify-start"
                  onClick={handleExportGridCSV}
                  disabled={fileStats.storedCount === 0}
                >
                  <Grid3x3 className="h-4 w-4 text-green-500" />
                  <div className="text-left">
                    <div>CSV - Grid Layout</div>
                    <div className="text-[9px] text-muted-foreground">Thickness values in grid format</div>
                  </div>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-2 justify-start"
                  onClick={handleExportJSON}
                  disabled={fileStats.storedCount === 0}
                >
                  <FileJson className="h-4 w-4 text-blue-500" />
                  <div className="text-left">
                    <div>JSON - Complete Export</div>
                    <div className="text-[9px] text-muted-foreground">Full file with statistics and B-scan data</div>
                  </div>
                </Button>
              </div>
            </div>

            {/* File header summary */}
            <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
              <span className="text-[10px] font-medium text-foreground">File Header (included in exports)</span>
              <div className="space-y-0.5 text-[10px] text-muted-foreground">
                <div>File: <span className="text-foreground">{currentFile.name}</span></div>
                {currentFile.header.jobName && (
                  <div>Job: <span className="text-foreground">{currentFile.header.jobName}</span></div>
                )}
                {currentFile.header.inspector && (
                  <div>Inspector: <span className="text-foreground">{currentFile.header.inspector}</span></div>
                )}
                <div>Date: <span className="text-foreground">{currentFile.header.date}</span></div>
                <div>Probe: <span className="text-foreground">{currentFile.header.probe || "N/A"}</span></div>
                <div>
                  Material: <span className="text-foreground">{currentFile.header.material}</span>
                  {" | "}
                  Velocity: <span className="text-foreground">{currentFile.header.velocity} m/s</span>
                </div>
              </div>
            </div>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
