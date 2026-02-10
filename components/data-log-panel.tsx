"use client"

import { useState, useCallback, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Grid3x3,
  List,
  BarChart3,
  Download,
  FileText,
  FileJson,
  FileSpreadsheet,
  Camera,
  ClipboardCopy,
  Plus,
  Trash2,
  Flag,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Settings2,
  ChevronUp,
  ChevronDown,
} from "lucide-react"
import {
  type DataLog,
  type LogEntry,
  type GridConfig,
  type GridCell,
  type JobInfo,
  type ReadingFlag,
  createDataLog,
  createLogEntry,
  createManualEntry,
  addEntry,
  updateEntry,
  flagEntry,
  softDeleteEntry,
  hardDeleteEntry,
  validateReadings,
  buildGrid,
  getOverallStats,
  getThicknessColor,
  getFlagColor,
  getFlagDescription,
  generateRowLabels,
  generateColLabels,
  positionToGridCell,
  gridCellToPosition,
  createDefaultJobInfo,
  createDefaultGridConfig,
} from "@/lib/ut-datalog"
import {
  downloadCSV,
  downloadGridCSV,
  downloadJSON,
  generatePDFReport,
  copyToClipboard,
  downloadScreenshot,
} from "@/lib/ut-export"

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface DataLogPanelProps {
  /** Current scan position (0-100%) */
  positionX: number
  positionY: number
  /** Current measured thickness (mm) */
  thickness: number
  /** Current amplitude (% FSH) */
  amplitude: number
  /** Gate A measurement data */
  gateATriggered: boolean
  gateATime: number
  gateAAmplitude: number
  /** Gate B measurement data */
  gateBTriggered: boolean
  gateBTime: number
  gateBAmplitude: number
  /** Current coupling quality (0-1) */
  couplingQuality: number
  /** Current sound velocity (m/s) */
  velocity: number
  /** Current probe frequency (MHz) */
  frequency: number
  /** Whether measurement is stable */
  stable: boolean
  /** Callback when user clicks a grid cell to navigate to position */
  onNavigateToPosition?: (posX: number, posY: number) => void
  /** CSS selector or ref for A-scan canvas (for screenshot) */
  aScanCanvasSelector?: string
  /** Nominal wall thickness (mm) for reference */
  nominalThickness?: number
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DataLogPanel({
  positionX,
  positionY,
  thickness,
  amplitude,
  gateATriggered,
  gateATime,
  gateAAmplitude,
  gateBTriggered,
  gateBTime,
  gateBAmplitude,
  couplingQuality,
  velocity,
  frequency,
  stable,
  onNavigateToPosition,
  aScanCanvasSelector,
  nominalThickness = 10,
}: DataLogPanelProps) {
  // Data log state
  const [dataLog, setDataLog] = useState<DataLog>(() =>
    createDataLog(
      { inspectionDate: new Date().toISOString().split("T")[0] },
      { nominalThickness },
    ),
  )

  // UI state
  const [activeTab, setActiveTab] = useState("grid")
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null)
  const [showJobInfo, setShowJobInfo] = useState(false)
  const [showGridConfig, setShowGridConfig] = useState(false)
  const [showManualEntry, setShowManualEntry] = useState(false)
  const [sortColumn, setSortColumn] = useState<"timestamp" | "thickness" | "amplitude" | "position">("timestamp")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc")
  const [clipboardCopied, setClipboardCopied] = useState(false)
  const [filterMinThickness, setFilterMinThickness] = useState("")
  const [filterMaxThickness, setFilterMaxThickness] = useState("")

  // Manual entry state
  const [manualRow, setManualRow] = useState(0)
  const [manualCol, setManualCol] = useState(0)
  const [manualThickness, setManualThickness] = useState("")
  const [manualNotes, setManualNotes] = useState("")

  // Computed values
  const grid = useMemo(() => buildGrid(dataLog), [dataLog])
  const stats = useMemo(() => getOverallStats(dataLog), [dataLog])
  const rowLabels = useMemo(() => generateRowLabels(dataLog.gridConfig), [dataLog.gridConfig])
  const colLabels = useMemo(() => generateColLabels(dataLog.gridConfig), [dataLog.gridConfig])
  const filledCount = stats.filledCells
  const totalCells = stats.totalCells

  // Current grid cell based on scan position
  const currentGridCell = useMemo(
    () => positionToGridCell(positionX, positionY, dataLog.gridConfig),
    [positionX, positionY, dataLog.gridConfig],
  )

  // Filtered entries for list view
  const filteredEntries = useMemo(() => {
    let entries = dataLog.entries.filter((e) => e.flag !== "deleted")

    if (filterMinThickness) {
      const min = parseFloat(filterMinThickness)
      if (!isNaN(min)) entries = entries.filter((e) => e.thickness >= min)
    }
    if (filterMaxThickness) {
      const max = parseFloat(filterMaxThickness)
      if (!isNaN(max)) entries = entries.filter((e) => e.thickness <= max)
    }

    entries.sort((a, b) => {
      let cmp = 0
      switch (sortColumn) {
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

    return entries
  }, [dataLog.entries, filterMinThickness, filterMaxThickness, sortColumn, sortOrder])

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  /** Log current reading at the current position */
  const handleLogReading = useCallback(() => {
    const { row, col } = currentGridCell
    const entry = createLogEntry(
      {
        row,
        col,
        positionX,
        positionY,
        thickness,
        amplitude,
        gateATriggered,
        gateATime,
        gateAAmplitude,
        gateBTriggered,
        gateBTime,
        gateBAmplitude,
        couplingQuality,
        velocity,
        frequency,
      },
      dataLog.gridConfig,
    )
    setDataLog((prev) => addEntry(prev, entry))
  }, [
    currentGridCell,
    positionX,
    positionY,
    thickness,
    amplitude,
    gateATriggered,
    gateATime,
    gateAAmplitude,
    gateBTriggered,
    gateBTime,
    gateBAmplitude,
    couplingQuality,
    velocity,
    frequency,
    dataLog.gridConfig,
  ])

  /** Log reading at a specific cell */
  const handleLogAtCell = useCallback(
    (row: number, col: number) => {
      const pos = gridCellToPosition(row, col, dataLog.gridConfig)
      const entry = createLogEntry(
        {
          row,
          col,
          positionX: pos.posX,
          positionY: pos.posY,
          thickness,
          amplitude,
          gateATriggered,
          gateATime,
          gateAAmplitude,
          gateBTriggered,
          gateBTime,
          gateBAmplitude,
          couplingQuality,
          velocity,
          frequency,
        },
        dataLog.gridConfig,
      )
      setDataLog((prev) => addEntry(prev, entry))
    },
    [
      dataLog.gridConfig,
      thickness,
      amplitude,
      gateATriggered,
      gateATime,
      gateAAmplitude,
      gateBTriggered,
      gateBTime,
      gateBAmplitude,
      couplingQuality,
      velocity,
      frequency,
    ],
  )

  /** Add manual entry */
  const handleManualEntry = useCallback(() => {
    const th = parseFloat(manualThickness)
    if (isNaN(th) || th <= 0) return
    const entry = createManualEntry(manualRow, manualCol, th, dataLog.gridConfig, manualNotes)
    setDataLog((prev) => addEntry(prev, entry))
    setManualThickness("")
    setManualNotes("")
    setShowManualEntry(false)
  }, [manualRow, manualCol, manualThickness, manualNotes, dataLog.gridConfig])

  /** Flag a reading */
  const handleFlagEntry = useCallback(
    (entryId: string, flag: ReadingFlag) => {
      setDataLog((prev) => flagEntry(prev, entryId, flag))
    },
    [],
  )

  /** Delete a reading */
  const handleDeleteEntry = useCallback((entryId: string) => {
    setDataLog((prev) => softDeleteEntry(prev, entryId))
  }, [])

  /** Validate all readings */
  const handleValidate = useCallback(() => {
    setDataLog((prev) => validateReadings(prev))
  }, [])

  /** Grid cell click handler */
  const handleCellClick = useCallback(
    (row: number, col: number) => {
      setSelectedCell({ row, col })
      if (onNavigateToPosition) {
        const pos = gridCellToPosition(row, col, dataLog.gridConfig)
        onNavigateToPosition(pos.posX, pos.posY)
      }
    },
    [dataLog.gridConfig, onNavigateToPosition],
  )

  /** Update job info */
  const handleJobInfoChange = useCallback(
    (field: keyof JobInfo, value: string | number) => {
      setDataLog((prev) => ({
        ...prev,
        jobInfo: { ...prev.jobInfo, [field]: value },
        modifiedAt: new Date().toISOString(),
      }))
    },
    [],
  )

  /** Update grid config */
  const handleGridConfigChange = useCallback(
    (field: keyof GridConfig, value: string | number) => {
      setDataLog((prev) => ({
        ...prev,
        gridConfig: { ...prev.gridConfig, [field]: value },
        modifiedAt: new Date().toISOString(),
      }))
    },
    [],
  )

  /** Export handlers */
  const handleExportCSV = useCallback(() => downloadCSV(dataLog), [dataLog])
  const handleExportGridCSV = useCallback(() => downloadGridCSV(dataLog), [dataLog])
  const handleExportJSON = useCallback(() => downloadJSON(dataLog), [dataLog])
  const handleExportPDF = useCallback(() => {
    const aScanImage = aScanCanvasSelector
      ? (() => {
          const canvas = document.querySelector<HTMLCanvasElement>(aScanCanvasSelector)
          return canvas?.toDataURL("image/png") ?? undefined
        })()
      : undefined
    generatePDFReport(dataLog, { aScanImage })
  }, [dataLog, aScanCanvasSelector])

  const handleCopyToClipboard = useCallback(async () => {
    const success = await copyToClipboard(dataLog, "grid")
    setClipboardCopied(success)
    if (success) {
      setTimeout(() => setClipboardCopied(false), 2000)
    }
  }, [dataLog])

  const handleScreenshot = useCallback(() => {
    if (aScanCanvasSelector) {
      downloadScreenshot(aScanCanvasSelector)
    }
  }, [aScanCanvasSelector])

  /** Sort toggle */
  const handleSortToggle = useCallback(
    (column: typeof sortColumn) => {
      if (sortColumn === column) {
        setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
      } else {
        setSortColumn(column)
        setSortOrder("desc")
      }
    },
    [sortColumn],
  )

  /** Clear all entries */
  const handleClearAll = useCallback(() => {
    setDataLog((prev) => ({
      ...prev,
      entries: [],
      modifiedAt: new Date().toISOString(),
    }))
  }, [])

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  const SortIcon = ({ column }: { column: typeof sortColumn }) => {
    if (sortColumn !== column) return null
    return sortOrder === "asc" ? (
      <ChevronUp className="h-3 w-3 inline" />
    ) : (
      <ChevronDown className="h-3 w-3 inline" />
    )
  }

  const gc = dataLog.gridConfig

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="flex flex-col h-full">
      {/* Header with reading counter and log button */}
      <div className="flex-shrink-0 p-3 border-b border-border space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Grid3x3 className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium text-foreground">Data Log</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="h-5 text-[10px] font-mono">
              {filledCount} / {totalCells} cells
            </Badge>
            <Badge
              variant={stable ? "default" : "secondary"}
              className="h-5 text-[10px]"
            >
              {rowLabels[currentGridCell.row]}-{colLabels[currentGridCell.col]}
            </Badge>
          </div>
        </div>

        {/* Current reading + Log button */}
        <div className="flex items-center gap-2">
          <div className="flex-1 grid grid-cols-3 gap-1 text-[10px] font-mono">
            <div className="bg-secondary/50 rounded px-1.5 py-0.5 text-center">
              <span className="text-muted-foreground">THK </span>
              <span className="font-semibold">{thickness.toFixed(2)}</span>
              <span className="text-muted-foreground"> mm</span>
            </div>
            <div className="bg-secondary/50 rounded px-1.5 py-0.5 text-center">
              <span className="text-muted-foreground">AMP </span>
              <span className="font-semibold">{amplitude.toFixed(1)}</span>
              <span className="text-muted-foreground"> %</span>
            </div>
            <div className="bg-secondary/50 rounded px-1.5 py-0.5 text-center">
              <span className="text-muted-foreground">CPL </span>
              <span className="font-semibold">{(couplingQuality * 100).toFixed(0)}</span>
              <span className="text-muted-foreground"> %</span>
            </div>
          </div>
          <Button
            size="sm"
            className="h-7 text-xs gap-1"
            onClick={handleLogReading}
            disabled={!stable}
          >
            <Plus className="h-3 w-3" />
            Log
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        <TabsList className="mx-3 mt-2 grid grid-cols-4">
          <TabsTrigger value="grid" className="text-[10px] gap-0.5">
            <Grid3x3 className="h-3 w-3" />
            Grid
          </TabsTrigger>
          <TabsTrigger value="list" className="text-[10px] gap-0.5">
            <List className="h-3 w-3" />
            List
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

        <div className="flex-1 overflow-y-auto p-3 min-h-0">
          {/* ============================================================= */}
          {/* GRID VIEW TAB */}
          {/* ============================================================= */}
          <TabsContent value="grid" className="mt-0 space-y-3">
            {/* Grid config toggle */}
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">
                {gc.rows}x{gc.cols} grid | {gc.rowSpacing}mm x {gc.colSpacing}mm spacing
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[10px]"
                onClick={() => setShowGridConfig(!showGridConfig)}
              >
                <Settings2 className="h-3 w-3 mr-1" />
                Config
              </Button>
            </div>

            {/* Grid configuration panel */}
            {showGridConfig && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-2">
                <span className="text-xs font-medium">Grid Configuration</span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px]">Rows</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      className="h-7 text-xs"
                      value={gc.rows}
                      onChange={(e) => handleGridConfigChange("rows", parseInt(e.target.value) || 1)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Columns</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      className="h-7 text-xs"
                      value={gc.cols}
                      onChange={(e) => handleGridConfigChange("cols", parseInt(e.target.value) || 1)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Row Spacing (mm)</Label>
                    <Input
                      type="number"
                      min={1}
                      className="h-7 text-xs"
                      value={gc.rowSpacing}
                      onChange={(e) => handleGridConfigChange("rowSpacing", parseFloat(e.target.value) || 25)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Col Spacing (mm)</Label>
                    <Input
                      type="number"
                      min={1}
                      className="h-7 text-xs"
                      value={gc.colSpacing}
                      onChange={(e) => handleGridConfigChange("colSpacing", parseFloat(e.target.value) || 25)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Row Labels</Label>
                    <Select
                      value={gc.rowLabelMode}
                      onValueChange={(v) => handleGridConfigChange("rowLabelMode", v)}
                    >
                      <SelectTrigger className="h-7 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="alpha" className="text-xs">A, B, C...</SelectItem>
                        <SelectItem value="numeric" className="text-xs">1, 2, 3...</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[10px]">Col Labels</Label>
                    <Select
                      value={gc.colLabelMode}
                      onValueChange={(v) => handleGridConfigChange("colLabelMode", v)}
                    >
                      <SelectTrigger className="h-7 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="alpha" className="text-xs">A, B, C...</SelectItem>
                        <SelectItem value="numeric" className="text-xs">1, 2, 3...</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[10px]">Nominal (mm)</Label>
                    <Input
                      type="number"
                      min={0.1}
                      step={0.1}
                      className="h-7 text-xs"
                      value={gc.nominalThickness}
                      onChange={(e) => handleGridConfigChange("nominalThickness", parseFloat(e.target.value) || 10)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Min Accept. (mm)</Label>
                    <Input
                      type="number"
                      min={0.1}
                      step={0.1}
                      className="h-7 text-xs"
                      value={gc.minAcceptableThickness}
                      onChange={(e) =>
                        handleGridConfigChange("minAcceptableThickness", parseFloat(e.target.value) || 5)
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Interactive grid */}
            <div className="overflow-auto max-h-[400px]">
              <table className="w-full text-[9px] font-mono border-collapse">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-20 bg-card border border-border p-0.5 w-6"></th>
                    {colLabels.map((label, c) => (
                      <th
                        key={c}
                        className="sticky top-0 z-10 bg-card border border-border p-0.5 min-w-[32px] text-center text-muted-foreground"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.map((row, r) => (
                    <tr key={r}>
                      <th className="sticky left-0 z-10 bg-card border border-border p-0.5 text-center text-muted-foreground">
                        {rowLabels[r]}
                      </th>
                      {row.map((cell, c) => {
                        const isCurrentCell =
                          currentGridCell.row === r && currentGridCell.col === c
                        const isSelected =
                          selectedCell?.row === r && selectedCell?.col === c
                        const color =
                          cell.count > 0
                            ? getThicknessColor(
                                cell.min,
                                gc.nominalThickness,
                                gc.minAcceptableThickness,
                              )
                            : undefined

                        return (
                          <td
                            key={c}
                            className={`border border-border p-0.5 text-center cursor-pointer transition-colors hover:bg-accent/30
                              ${isCurrentCell ? "ring-2 ring-primary ring-inset" : ""}
                              ${isSelected ? "ring-2 ring-accent ring-inset" : ""}
                            `}
                            style={
                              cell.count > 0
                                ? { backgroundColor: `${color}15`, color }
                                : undefined
                            }
                            onClick={() => handleCellClick(r, c)}
                            onDoubleClick={() => handleLogAtCell(r, c)}
                            title={
                              cell.count > 0
                                ? `${cell.rowLabel}-${cell.colLabel}: min=${cell.min.toFixed(2)}, avg=${cell.average.toFixed(2)}, n=${cell.count}`
                                : `${rowLabels[r]}-${colLabels[c]}: empty (double-click to log)`
                            }
                          >
                            {cell.count > 0 ? (
                              <div>
                                <div className="font-semibold leading-tight">
                                  {cell.min.toFixed(1)}
                                </div>
                                {cell.count > 1 && (
                                  <div className="text-[7px] opacity-60">
                                    n={cell.count}
                                  </div>
                                )}
                                {cell.hasFlaggedReadings && (
                                  <AlertTriangle className="h-2 w-2 text-amber-500 mx-auto" />
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground/30">--</span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Selected cell details */}
            {selectedCell && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">
                    Cell {rowLabels[selectedCell.row]}-{colLabels[selectedCell.col]}
                  </span>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px]"
                      onClick={() => handleLogAtCell(selectedCell.row, selectedCell.col)}
                      disabled={!stable}
                    >
                      <Plus className="h-3 w-3 mr-0.5" />
                      Log Here
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px]"
                      onClick={() => setSelectedCell(null)}
                    >
                      Close
                    </Button>
                  </div>
                </div>
                {(() => {
                  const cell = grid[selectedCell.row]?.[selectedCell.col]
                  if (!cell || cell.count === 0) {
                    return (
                      <p className="text-[10px] text-muted-foreground">
                        No readings in this cell. Click "Log Here" or double-click to add.
                      </p>
                    )
                  }
                  return (
                    <div className="space-y-1">
                      <div className="grid grid-cols-4 gap-1 text-[10px]">
                        <div className="text-center">
                          <div className="text-muted-foreground">Min</div>
                          <div className="font-mono font-semibold">{cell.min.toFixed(2)}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-muted-foreground">Max</div>
                          <div className="font-mono font-semibold">{cell.max.toFixed(2)}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-muted-foreground">Avg</div>
                          <div className="font-mono font-semibold">{cell.average.toFixed(2)}</div>
                        </div>
                        <div className="text-center">
                          <div className="text-muted-foreground">StdDev</div>
                          <div className="font-mono font-semibold">{cell.stdDev.toFixed(3)}</div>
                        </div>
                      </div>
                      {/* Readings in this cell */}
                      <div className="max-h-24 overflow-y-auto space-y-0.5">
                        {cell.readings.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center gap-1 text-[9px] font-mono bg-secondary/30 rounded px-1 py-0.5"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                              style={{ backgroundColor: getFlagColor(entry.flag) }}
                              title={getFlagDescription(entry.flag)}
                            />
                            <span className="flex-1">{entry.thickness.toFixed(2)} mm</span>
                            <span className="text-muted-foreground">
                              {entry.amplitude.toFixed(0)}%
                            </span>
                            <button
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => handleDeleteEntry(entry.id)}
                              title="Delete reading"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                            <button
                              className="text-muted-foreground hover:text-amber-500"
                              onClick={() =>
                                handleFlagEntry(
                                  entry.id,
                                  entry.flag === "suspect" ? "valid" : "suspect",
                                )
                              }
                              title={entry.flag === "suspect" ? "Mark as valid" : "Flag as suspect"}
                            >
                              <Flag className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })()}
              </div>
            )}

            {/* Manual entry */}
            {showManualEntry && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-2">
                <span className="text-xs font-medium">Manual Entry</span>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <Label className="text-[10px]">Row</Label>
                    <Input
                      type="number"
                      min={0}
                      max={gc.rows - 1}
                      className="h-7 text-xs"
                      value={manualRow}
                      onChange={(e) => setManualRow(parseInt(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Col</Label>
                    <Input
                      type="number"
                      min={0}
                      max={gc.cols - 1}
                      className="h-7 text-xs"
                      value={manualCol}
                      onChange={(e) => setManualCol(parseInt(e.target.value) || 0)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[10px]">Thickness (mm)</Label>
                    <Input
                      type="number"
                      min={0}
                      step={0.01}
                      className="h-7 text-xs"
                      value={manualThickness}
                      onChange={(e) => setManualThickness(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-[10px]">Notes</Label>
                  <Input
                    className="h-7 text-xs"
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="Optional notes..."
                  />
                </div>
                <div className="flex gap-1">
                  <Button size="sm" className="h-7 text-xs flex-1" onClick={handleManualEntry}>
                    Add Entry
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setShowManualEntry(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {/* Grid action buttons */}
            <div className="flex flex-wrap gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-6 text-[10px]"
                onClick={() => setShowManualEntry(!showManualEntry)}
              >
                <Plus className="h-3 w-3 mr-0.5" />
                Manual
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-6 text-[10px]"
                onClick={handleValidate}
              >
                <CheckCircle2 className="h-3 w-3 mr-0.5" />
                Validate
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-6 text-[10px] text-destructive"
                onClick={handleClearAll}
              >
                <Trash2 className="h-3 w-3 mr-0.5" />
                Clear All
              </Button>
            </div>
          </TabsContent>

          {/* ============================================================= */}
          {/* LIST VIEW TAB */}
          {/* ============================================================= */}
          <TabsContent value="list" className="mt-0 space-y-2">
            {/* Filter row */}
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Label className="text-[10px]">Min mm</Label>
                <Input
                  type="number"
                  step={0.1}
                  className="h-7 text-xs"
                  value={filterMinThickness}
                  onChange={(e) => setFilterMinThickness(e.target.value)}
                  placeholder="Min"
                />
              </div>
              <div className="flex-1">
                <Label className="text-[10px]">Max mm</Label>
                <Input
                  type="number"
                  step={0.1}
                  className="h-7 text-xs"
                  value={filterMaxThickness}
                  onChange={(e) => setFilterMaxThickness(e.target.value)}
                  placeholder="Max"
                />
              </div>
              <Badge variant="outline" className="h-7 text-[10px]">
                {filteredEntries.length} readings
              </Badge>
            </div>

            {/* Scrollable table */}
            <div className="overflow-auto max-h-[450px] rounded border border-border">
              <table className="w-full text-[9px] font-mono border-collapse">
                <thead className="sticky top-0 bg-card z-10">
                  <tr>
                    <th className="border-b border-border p-1 text-left font-medium text-muted-foreground">
                      <button
                        className="hover:text-foreground"
                        onClick={() => handleSortToggle("position")}
                      >
                        Loc <SortIcon column="position" />
                      </button>
                    </th>
                    <th className="border-b border-border p-1 text-right font-medium text-muted-foreground">
                      <button
                        className="hover:text-foreground"
                        onClick={() => handleSortToggle("thickness")}
                      >
                        Thk <SortIcon column="thickness" />
                      </button>
                    </th>
                    <th className="border-b border-border p-1 text-right font-medium text-muted-foreground">
                      <button
                        className="hover:text-foreground"
                        onClick={() => handleSortToggle("amplitude")}
                      >
                        Amp <SortIcon column="amplitude" />
                      </button>
                    </th>
                    <th className="border-b border-border p-1 text-center font-medium text-muted-foreground">
                      Flag
                    </th>
                    <th className="border-b border-border p-1 text-right font-medium text-muted-foreground">
                      <button
                        className="hover:text-foreground"
                        onClick={() => handleSortToggle("timestamp")}
                      >
                        Time <SortIcon column="timestamp" />
                      </button>
                    </th>
                    <th className="border-b border-border p-1 w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-secondary/30 transition-colors"
                    >
                      <td className="border-b border-border/50 p-1">
                        {entry.rowLabel}-{entry.colLabel}
                      </td>
                      <td className="border-b border-border/50 p-1 text-right font-semibold">
                        <span
                          style={{
                            color: getThicknessColor(
                              entry.thickness,
                              gc.nominalThickness,
                              gc.minAcceptableThickness,
                            ),
                          }}
                        >
                          {entry.thickness.toFixed(2)}
                        </span>
                      </td>
                      <td className="border-b border-border/50 p-1 text-right">
                        {entry.amplitude.toFixed(0)}%
                      </td>
                      <td className="border-b border-border/50 p-1 text-center">
                        <span
                          className="inline-block w-2 h-2 rounded-full"
                          style={{ backgroundColor: getFlagColor(entry.flag) }}
                          title={getFlagDescription(entry.flag)}
                        />
                      </td>
                      <td className="border-b border-border/50 p-1 text-right text-muted-foreground">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="border-b border-border/50 p-1">
                        <div className="flex gap-0.5">
                          <button
                            className="text-muted-foreground hover:text-amber-500"
                            onClick={() =>
                              handleFlagEntry(
                                entry.id,
                                entry.flag === "suspect" ? "valid" : "suspect",
                              )
                            }
                            title={
                              entry.flag === "suspect"
                                ? "Mark valid"
                                : "Flag suspect"
                            }
                          >
                            <Flag className="h-2.5 w-2.5" />
                          </button>
                          <button
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => handleDeleteEntry(entry.id)}
                            title="Delete"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredEntries.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-4 text-center text-muted-foreground text-xs"
                      >
                        No readings logged yet. Use the Log button or double-click a grid cell.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* ============================================================= */}
          {/* STATISTICS TAB */}
          {/* ============================================================= */}
          <TabsContent value="stats" className="mt-0 space-y-3">
            {/* Summary boxes */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Minimum</div>
                <div className="text-lg font-mono font-bold text-red-500">
                  {stats.validReadings > 0 ? stats.min.toFixed(2) : "--"}
                </div>
                <div className="text-[10px] text-muted-foreground">mm</div>
              </div>
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Maximum</div>
                <div className="text-lg font-mono font-bold text-green-500">
                  {stats.validReadings > 0 ? stats.max.toFixed(2) : "--"}
                </div>
                <div className="text-[10px] text-muted-foreground">mm</div>
              </div>
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Average</div>
                <div className="text-lg font-mono font-bold text-blue-500">
                  {stats.validReadings > 0 ? stats.average.toFixed(2) : "--"}
                </div>
                <div className="text-[10px] text-muted-foreground">mm</div>
              </div>
              <div className="rounded-lg border border-border bg-secondary/20 p-2 text-center">
                <div className="text-[10px] text-muted-foreground uppercase">Std Dev</div>
                <div className="text-lg font-mono font-bold text-purple-500">
                  {stats.validReadings > 0 ? stats.stdDev.toFixed(3) : "--"}
                </div>
                <div className="text-[10px] text-muted-foreground">mm</div>
              </div>
            </div>

            {/* Reading counts */}
            <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
              <span className="text-xs font-medium">Reading Summary</span>
              <div className="space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total readings:</span>
                  <span className="font-mono">{stats.totalReadings}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Valid readings:</span>
                  <span className="font-mono">{stats.validReadings}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cells filled:</span>
                  <span className="font-mono">
                    {stats.filledCells} / {stats.totalCells} (
                    {((stats.filledCells / Math.max(1, stats.totalCells)) * 100).toFixed(0)}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Nominal thickness:</span>
                  <span className="font-mono">{gc.nominalThickness} mm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Min acceptable:</span>
                  <span className="font-mono">{gc.minAcceptableThickness} mm</span>
                </div>
              </div>
            </div>

            {/* Flag breakdown */}
            <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
              <span className="text-xs font-medium">Data Quality Flags</span>
              <div className="space-y-1 text-[10px]">
                {(Object.entries(stats.flagCounts) as [ReadingFlag, number][])
                  .filter(([, count]) => count > 0)
                  .map(([flag, count]) => (
                    <div key={flag} className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: getFlagColor(flag) }}
                        />
                        <span className="text-muted-foreground">
                          {getFlagDescription(flag)}
                        </span>
                      </div>
                      <span className="font-mono">{count}</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Wall loss analysis */}
            {stats.validReadings > 0 && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1.5">
                <span className="text-xs font-medium">Wall Loss Analysis</span>
                <div className="space-y-1 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Max wall loss:</span>
                    <span className="font-mono font-semibold text-red-500">
                      {(
                        ((gc.nominalThickness - stats.min) / gc.nominalThickness) *
                        100
                      ).toFixed(1)}
                      %
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Avg wall loss:</span>
                    <span className="font-mono">
                      {(
                        ((gc.nominalThickness - stats.average) / gc.nominalThickness) *
                        100
                      ).toFixed(1)}
                      %
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status:</span>
                    {stats.min >= gc.minAcceptableThickness ? (
                      <span className="flex items-center gap-1 text-green-500">
                        <CheckCircle2 className="h-3 w-3" />
                        Above minimum
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-red-500">
                        <XCircle className="h-3 w-3" />
                        Below minimum
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </TabsContent>

          {/* ============================================================= */}
          {/* EXPORT TAB */}
          {/* ============================================================= */}
          <TabsContent value="export" className="mt-0 space-y-3">
            {/* Job info toggle */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Job Information</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[10px]"
                onClick={() => setShowJobInfo(!showJobInfo)}
              >
                {showJobInfo ? "Hide" : "Edit"}
              </Button>
            </div>

            {/* Job info form */}
            {showJobInfo && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10px]">Job Number</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.jobNumber}
                      onChange={(e) => handleJobInfoChange("jobNumber", e.target.value)}
                      placeholder="WO-12345"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Inspector</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.inspectorName}
                      onChange={(e) => handleJobInfoChange("inspectorName", e.target.value)}
                      placeholder="Name"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Certification</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.certificationLevel}
                      onChange={(e) => handleJobInfoChange("certificationLevel", e.target.value)}
                      placeholder="UT Level II"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Date</Label>
                    <Input
                      type="date"
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.inspectionDate}
                      onChange={(e) => handleJobInfoChange("inspectionDate", e.target.value)}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[10px]">Component ID</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.componentId}
                      onChange={(e) => handleJobInfoChange("componentId", e.target.value)}
                      placeholder="Component identifier"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[10px]">Description</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.componentDescription}
                      onChange={(e) => handleJobInfoChange("componentDescription", e.target.value)}
                      placeholder="Component description"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Material</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.materialSpec}
                      onChange={(e) => handleJobInfoChange("materialSpec", e.target.value)}
                      placeholder="Carbon Steel"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Drawing Ref</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.drawingReference}
                      onChange={(e) => handleJobInfoChange("drawingReference", e.target.value)}
                      placeholder="DWG-001"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Instrument</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.instrumentId}
                      onChange={(e) => handleJobInfoChange("instrumentId", e.target.value)}
                      placeholder="Instrument ID"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Inst. S/N</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.instrumentSerial}
                      onChange={(e) => handleJobInfoChange("instrumentSerial", e.target.value)}
                      placeholder="Serial #"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Probe</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.probeDescription}
                      onChange={(e) => handleJobInfoChange("probeDescription", e.target.value)}
                      placeholder="5MHz 10mm"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Probe S/N</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.probeSerial}
                      onChange={(e) => handleJobInfoChange("probeSerial", e.target.value)}
                      placeholder="Serial #"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Couplant</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.couplantType}
                      onChange={(e) => handleJobInfoChange("couplantType", e.target.value)}
                      placeholder="Glycerin"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Cal. Block</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.calibrationBlockId}
                      onChange={(e) => handleJobInfoChange("calibrationBlockId", e.target.value)}
                      placeholder="IIW V1"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Surface</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.surfaceCondition}
                      onChange={(e) => handleJobInfoChange("surfaceCondition", e.target.value)}
                      placeholder="Ground"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px]">Temp (&deg;C)</Label>
                    <Input
                      type="number"
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.surfaceTemperature}
                      onChange={(e) =>
                        handleJobInfoChange("surfaceTemperature", parseFloat(e.target.value) || 20)
                      }
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[10px]">Procedure</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.procedureReference}
                      onChange={(e) => handleJobInfoChange("procedureReference", e.target.value)}
                      placeholder="Procedure reference"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[10px]">Acceptance Criteria</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.acceptanceCriteria}
                      onChange={(e) => handleJobInfoChange("acceptanceCriteria", e.target.value)}
                      placeholder="API 510, ASME B31.3, etc."
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[10px]">Notes</Label>
                    <Input
                      className="h-7 text-xs"
                      value={dataLog.jobInfo.notes}
                      onChange={(e) => handleJobInfoChange("notes", e.target.value)}
                      placeholder="General inspection notes..."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Job info summary (when collapsed) */}
            {!showJobInfo && (
              <div className="text-[10px] text-muted-foreground space-y-0.5">
                {dataLog.jobInfo.jobNumber && (
                  <div>
                    Job: <span className="text-foreground">{dataLog.jobInfo.jobNumber}</span>
                  </div>
                )}
                {dataLog.jobInfo.inspectorName && (
                  <div>
                    Inspector: <span className="text-foreground">{dataLog.jobInfo.inspectorName}</span>
                  </div>
                )}
                {dataLog.jobInfo.componentId && (
                  <div>
                    Component: <span className="text-foreground">{dataLog.jobInfo.componentId}</span>
                  </div>
                )}
                <div>
                  Date: <span className="text-foreground">{dataLog.jobInfo.inspectionDate}</span>
                </div>
              </div>
            )}

            {/* Export buttons */}
            <div className="space-y-2">
              <span className="text-xs font-medium">Export Data</span>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 justify-start"
                  onClick={handleExportCSV}
                  disabled={stats.totalReadings === 0}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-green-500" />
                  CSV (Full)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 justify-start"
                  onClick={handleExportGridCSV}
                  disabled={stats.totalReadings === 0}
                >
                  <Grid3x3 className="h-3.5 w-3.5 text-green-500" />
                  CSV (Grid)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 justify-start"
                  onClick={handleExportJSON}
                  disabled={stats.totalReadings === 0}
                >
                  <FileJson className="h-3.5 w-3.5 text-blue-500" />
                  JSON
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 justify-start"
                  onClick={handleExportPDF}
                  disabled={stats.totalReadings === 0}
                >
                  <FileText className="h-3.5 w-3.5 text-red-500" />
                  PDF Report
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5 justify-start"
                  onClick={handleScreenshot}
                  disabled={!aScanCanvasSelector}
                >
                  <Camera className="h-3.5 w-3.5 text-purple-500" />
                  Screenshot
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={`h-9 text-xs gap-1.5 justify-start ${clipboardCopied ? "border-green-500 text-green-500" : ""}`}
                  onClick={handleCopyToClipboard}
                  disabled={stats.totalReadings === 0}
                >
                  <ClipboardCopy className="h-3.5 w-3.5 text-orange-500" />
                  {clipboardCopied ? "Copied!" : "Clipboard"}
                </Button>
              </div>
            </div>

            {/* Quick stats for context */}
            {stats.validReadings > 0 && (
              <div className="rounded-lg border border-border bg-secondary/20 p-2.5 space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Data to export:</span>
                  <span className="font-mono">
                    {stats.validReadings} readings in {stats.filledCells} cells
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Thickness range:</span>
                  <span className="font-mono">
                    {stats.min.toFixed(2)} - {stats.max.toFixed(2)} mm
                  </span>
                </div>
              </div>
            )}
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
