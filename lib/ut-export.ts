// Ultrasonic Testing Export Engine
// Comprehensive export capabilities for UT inspection data including
// CSV, JSON, PDF report generation, screenshot capture, and clipboard copy.

import {
  type DataLog,
  type LogEntry,
  type GridCell,
  type TrendData,
  type JobInfo,
  type GridConfig,
  buildGrid,
  getOverallStats,
  getThicknessColor,
  getFlagDescription,
  generateRowLabels,
  generateColLabels,
  calculateAllTrends,
} from "./ut-datalog"

// ---------------------------------------------------------------------------
// CSV Export
// ---------------------------------------------------------------------------

/**
 * Export log entries to CSV format.
 * Generates a standard comma-separated file compatible with Excel and most
 * thickness data management software.
 *
 * Includes a header section with job info followed by the readings table.
 */
export function exportCSV(log: DataLog): string {
  const lines: string[] = []

  // Header section
  lines.push("# ULTRASONIC THICKNESS DATA LOG")
  lines.push(`# Version,${log.version}`)
  lines.push(`# Log ID,${log.id}`)
  lines.push(`# Created,${log.createdAt}`)
  lines.push(`# Modified,${log.modifiedAt}`)
  lines.push("#")
  lines.push("# JOB INFORMATION")
  lines.push(`# Job Number,${escapeCSV(log.jobInfo.jobNumber)}`)
  lines.push(`# Inspector,${escapeCSV(log.jobInfo.inspectorName)}`)
  lines.push(`# Certification,${escapeCSV(log.jobInfo.certificationLevel)}`)
  lines.push(`# Component ID,${escapeCSV(log.jobInfo.componentId)}`)
  lines.push(`# Component,${escapeCSV(log.jobInfo.componentDescription)}`)
  lines.push(`# Material,${escapeCSV(log.jobInfo.materialSpec)}`)
  lines.push(`# Drawing,${escapeCSV(log.jobInfo.drawingReference)}`)
  lines.push(`# Procedure,${escapeCSV(log.jobInfo.procedureReference)}`)
  lines.push(`# Instrument,${escapeCSV(log.jobInfo.instrumentId)}`)
  lines.push(`# Instrument S/N,${escapeCSV(log.jobInfo.instrumentSerial)}`)
  lines.push(`# Probe,${escapeCSV(log.jobInfo.probeDescription)}`)
  lines.push(`# Probe S/N,${escapeCSV(log.jobInfo.probeSerial)}`)
  lines.push(`# Couplant,${escapeCSV(log.jobInfo.couplantType)}`)
  lines.push(`# Cal. Block,${escapeCSV(log.jobInfo.calibrationBlockId)}`)
  lines.push(`# Surface,${escapeCSV(log.jobInfo.surfaceCondition)}`)
  lines.push(`# Temperature,${log.jobInfo.surfaceTemperature}`)
  lines.push(`# Date,${log.jobInfo.inspectionDate}`)
  lines.push(`# Acceptance,${escapeCSV(log.jobInfo.acceptanceCriteria)}`)
  lines.push(`# Notes,${escapeCSV(log.jobInfo.notes)}`)
  lines.push("#")
  lines.push("# GRID CONFIGURATION")
  lines.push(`# Rows,${log.gridConfig.rows}`)
  lines.push(`# Columns,${log.gridConfig.cols}`)
  lines.push(`# Nominal Thickness (mm),${log.gridConfig.nominalThickness}`)
  lines.push(`# Min Acceptable (mm),${log.gridConfig.minAcceptableThickness}`)
  lines.push(`# Row Spacing (mm),${log.gridConfig.rowSpacing}`)
  lines.push(`# Col Spacing (mm),${log.gridConfig.colSpacing}`)
  lines.push("#")

  // Summary statistics
  const stats = getOverallStats(log)
  lines.push("# SUMMARY STATISTICS")
  lines.push(`# Total Readings,${stats.totalReadings}`)
  lines.push(`# Valid Readings,${stats.validReadings}`)
  lines.push(`# Filled Cells,${stats.filledCells} of ${stats.totalCells}`)
  lines.push(`# Minimum (mm),${stats.min.toFixed(2)}`)
  lines.push(`# Maximum (mm),${stats.max.toFixed(2)}`)
  lines.push(`# Average (mm),${stats.average.toFixed(2)}`)
  lines.push(`# Std Dev (mm),${stats.stdDev.toFixed(3)}`)
  lines.push("#")

  // Column headers for data
  const headers = [
    "ID",
    "Timestamp",
    "Row",
    "Col",
    "Row Label",
    "Col Label",
    "Position X (%)",
    "Position Y (%)",
    "Thickness (mm)",
    "Amplitude (%FSH)",
    "Gate A Triggered",
    "Gate A Time (us)",
    "Gate A Amp (%FSH)",
    "Gate B Triggered",
    "Gate B Time (us)",
    "Gate B Amp (%FSH)",
    "Coupling Quality",
    "Velocity (m/s)",
    "Frequency (MHz)",
    "Flag",
    "Notes",
  ]
  lines.push(headers.join(","))

  // Data rows (exclude soft-deleted entries)
  const entries = log.entries.filter((e) => e.flag !== "deleted")
  for (const entry of entries) {
    const row = [
      escapeCSV(entry.id),
      escapeCSV(entry.timestamp),
      entry.row,
      entry.col,
      escapeCSV(entry.rowLabel),
      escapeCSV(entry.colLabel),
      entry.positionX.toFixed(1),
      entry.positionY.toFixed(1),
      entry.thickness.toFixed(2),
      entry.amplitude.toFixed(1),
      entry.gateATriggered ? "Y" : "N",
      entry.gateATime.toFixed(3),
      entry.gateAAmplitude.toFixed(1),
      entry.gateBTriggered ? "Y" : "N",
      entry.gateBTime.toFixed(3),
      entry.gateBAmplitude.toFixed(1),
      entry.couplingQuality.toFixed(2),
      entry.velocity,
      entry.frequency,
      entry.flag,
      escapeCSV(entry.notes),
    ]
    lines.push(row.join(","))
  }

  return lines.join("\n")
}

/**
 * Export thickness grid in a compact grid CSV format.
 * This format shows just the minimum thickness per cell in a grid layout,
 * which is the format most commonly used for corrosion mapping reports.
 */
export function exportGridCSV(log: DataLog): string {
  const lines: string[] = []
  const grid = buildGrid(log)
  const colLabels = generateColLabels(log.gridConfig)
  const rowLabels = generateRowLabels(log.gridConfig)

  lines.push(`# THICKNESS GRID (mm) - ${log.jobInfo.componentId}`)
  lines.push(`# Date: ${log.jobInfo.inspectionDate}`)
  lines.push(`# Nominal: ${log.gridConfig.nominalThickness} mm`)
  lines.push(`# Min Acceptable: ${log.gridConfig.minAcceptableThickness} mm`)
  lines.push("#")

  // Column header row
  lines.push(["", ...colLabels].join(","))

  // Data rows
  for (let r = 0; r < grid.length; r++) {
    const cells = grid[r].map((cell) => {
      if (cell.count === 0) return ""
      return cell.min.toFixed(2)
    })
    lines.push([rowLabels[r], ...cells].join(","))
  }

  return lines.join("\n")
}

// ---------------------------------------------------------------------------
// JSON Export
// ---------------------------------------------------------------------------

/**
 * Export the complete data log as a JSON string.
 * Includes all data, grid structure, statistics, and trend analysis.
 */
export function exportJSON(log: DataLog): string {
  const grid = buildGrid(log)
  const stats = getOverallStats(log)
  const trends = calculateAllTrends(log)

  const exportData = {
    format: "ut-datalog",
    version: log.version,
    exportedAt: new Date().toISOString(),
    log: {
      id: log.id,
      createdAt: log.createdAt,
      modifiedAt: log.modifiedAt,
      jobInfo: log.jobInfo,
      gridConfig: log.gridConfig,
      entries: log.entries.filter((e) => e.flag !== "deleted"),
    },
    statistics: stats,
    grid: grid.map((row) =>
      row.map((cell) => ({
        row: cell.row,
        col: cell.col,
        rowLabel: cell.rowLabel,
        colLabel: cell.colLabel,
        count: cell.count,
        min: cell.min,
        max: cell.max,
        average: cell.average,
        stdDev: cell.stdDev,
        belowMinimum: cell.belowMinimum,
        hasFlaggedReadings: cell.hasFlaggedReadings,
      })),
    ),
    trendAnalysis: trends.length > 0 ? trends : undefined,
    historicalData: log.historicalData,
  }

  return JSON.stringify(exportData, null, 2)
}

// ---------------------------------------------------------------------------
// PDF Report Generation (Browser-based using DOM/Canvas)
// ---------------------------------------------------------------------------

/**
 * Generate a printable PDF report using browser DOM manipulation.
 * Creates a hidden iframe with formatted HTML content, then triggers print.
 *
 * The report includes:
 * - Header with job info, inspector name, date
 * - Equipment details (instrument, probe, calibration)
 * - Thickness grid/map with color coding
 * - Min/max/average summary statistics
 * - Indication list with locations and sizes
 * - Acceptance criteria and pass/fail status
 * - Signature line
 */
export function generatePDFReport(
  log: DataLog,
  options?: {
    /** Optional A-scan screenshot as data URL */
    aScanImage?: string
    /** Optional C-scan / plan view screenshot as data URL */
    cScanImage?: string
    /** Indication list to include in report */
    indications?: {
      location: string
      thickness: number
      wallLoss: number
      status: "accept" | "reject" | "evaluate"
      notes: string
    }[]
    /** Overall pass/fail determination */
    overallStatus?: "acceptable" | "rejectable" | "requires-evaluation"
    /** Include trend analysis section */
    includeTrends?: boolean
  },
): void {
  const grid = buildGrid(log)
  const stats = getOverallStats(log)
  const colLabels = generateColLabels(log.gridConfig)
  const rowLabels = generateRowLabels(log.gridConfig)
  const trends = options?.includeTrends ? calculateAllTrends(log) : []

  const html = buildReportHTML(log, grid, stats, colLabels, rowLabels, trends, options)

  // Create a hidden iframe for printing
  const iframe = document.createElement("iframe")
  iframe.style.position = "fixed"
  iframe.style.right = "0"
  iframe.style.bottom = "0"
  iframe.style.width = "0"
  iframe.style.height = "0"
  iframe.style.border = "none"
  document.body.appendChild(iframe)

  const iframeDoc = iframe.contentDocument ?? iframe.contentWindow?.document
  if (!iframeDoc) {
    document.body.removeChild(iframe)
    throw new Error("Failed to create print document")
  }

  iframeDoc.open()
  iframeDoc.write(html)
  iframeDoc.close()

  // Wait for images to load then print
  setTimeout(() => {
    iframe.contentWindow?.print()
    // Clean up after a delay to allow the print dialog to appear
    setTimeout(() => {
      document.body.removeChild(iframe)
    }, 2000)
  }, 500)
}

/**
 * Generate the report as an HTML string (for preview or external PDF generation).
 */
export function generateReportHTML(
  log: DataLog,
  options?: {
    aScanImage?: string
    cScanImage?: string
    indications?: {
      location: string
      thickness: number
      wallLoss: number
      status: "accept" | "reject" | "evaluate"
      notes: string
    }[]
    overallStatus?: "acceptable" | "rejectable" | "requires-evaluation"
    includeTrends?: boolean
  },
): string {
  const grid = buildGrid(log)
  const stats = getOverallStats(log)
  const colLabels = generateColLabels(log.gridConfig)
  const rowLabels = generateRowLabels(log.gridConfig)
  const trends = options?.includeTrends ? calculateAllTrends(log) : []

  return buildReportHTML(log, grid, stats, colLabels, rowLabels, trends, options)
}

function buildReportHTML(
  log: DataLog,
  grid: GridCell[][],
  stats: ReturnType<typeof getOverallStats>,
  colLabels: string[],
  rowLabels: string[],
  trends: TrendData[],
  options?: {
    aScanImage?: string
    cScanImage?: string
    indications?: {
      location: string
      thickness: number
      wallLoss: number
      status: "accept" | "reject" | "evaluate"
      notes: string
    }[]
    overallStatus?: "acceptable" | "rejectable" | "requires-evaluation"
    includeTrends?: boolean
  },
): string {
  const ji = log.jobInfo
  const gc = log.gridConfig

  // Build thickness grid table
  let gridTableHTML = `<table class="grid-table"><thead><tr><th></th>`
  for (const cl of colLabels) {
    gridTableHTML += `<th>${cl}</th>`
  }
  gridTableHTML += `</tr></thead><tbody>`

  for (let r = 0; r < grid.length; r++) {
    gridTableHTML += `<tr><th>${rowLabels[r]}</th>`
    for (let c = 0; c < grid[r].length; c++) {
      const cell = grid[r][c]
      if (cell.count === 0) {
        gridTableHTML += `<td class="empty">--</td>`
      } else {
        const color = getThicknessColor(cell.min, gc.nominalThickness, gc.minAcceptableThickness)
        const wallLoss = ((gc.nominalThickness - cell.min) / gc.nominalThickness * 100)
        gridTableHTML += `<td style="background-color:${color}20;color:${color};font-weight:600;" title="Min: ${cell.min.toFixed(2)}mm, Avg: ${cell.average.toFixed(2)}mm, n=${cell.count}">${cell.min.toFixed(1)}</td>`
      }
    }
    gridTableHTML += `</tr>`
  }
  gridTableHTML += `</tbody></table>`

  // Build indications table
  let indicationsHTML = ""
  if (options?.indications && options.indications.length > 0) {
    indicationsHTML = `
      <h2>Indications</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Location</th>
            <th>Thickness (mm)</th>
            <th>Wall Loss (%)</th>
            <th>Status</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          ${options.indications
            .map(
              (ind, i) => `
            <tr>
              <td>${i + 1}</td>
              <td>${escapeHTML(ind.location)}</td>
              <td>${ind.thickness.toFixed(2)}</td>
              <td>${ind.wallLoss.toFixed(1)}%</td>
              <td class="status-${ind.status}">${ind.status.toUpperCase()}</td>
              <td>${escapeHTML(ind.notes)}</td>
            </tr>
          `,
            )
            .join("")}
        </tbody>
      </table>`
  }

  // Build trend analysis section
  let trendsHTML = ""
  if (trends.length > 0) {
    trendsHTML = `
      <h2>Corrosion Trend Analysis</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>Location</th>
            <th>Rate (mm/yr)</th>
            <th>R&sup2;</th>
            <th>Remaining Life (yr)</th>
            <th>Confidence</th>
          </tr>
        </thead>
        <tbody>
          ${trends
            .filter((t) => t.corrosionRate !== 0)
            .map(
              (t) => `
            <tr>
              <td>${t.locationId}</td>
              <td>${t.corrosionRate.toFixed(3)}</td>
              <td>${t.rSquared.toFixed(3)}</td>
              <td>${t.remainingLife !== null ? t.remainingLife.toFixed(1) : "N/A"}</td>
              <td class="confidence-${t.confidence}">${t.confidence.toUpperCase()}</td>
            </tr>
          `,
            )
            .join("")}
        </tbody>
      </table>`
  }

  // Screenshots
  let screenshotsHTML = ""
  if (options?.aScanImage || options?.cScanImage) {
    screenshotsHTML = `<h2>Display Screenshots</h2><div class="screenshots">`
    if (options?.aScanImage) {
      screenshotsHTML += `<div class="screenshot"><h3>A-Scan Display</h3><img src="${options.aScanImage}" alt="A-Scan" /></div>`
    }
    if (options?.cScanImage) {
      screenshotsHTML += `<div class="screenshot"><h3>C-Scan / Plan View</h3><img src="${options.cScanImage}" alt="C-Scan" /></div>`
    }
    screenshotsHTML += `</div>`
  }

  // Overall status
  let statusHTML = ""
  if (options?.overallStatus) {
    const statusClass = options.overallStatus === "acceptable"
      ? "pass"
      : options.overallStatus === "rejectable"
        ? "fail"
        : "evaluate"
    const statusText = options.overallStatus === "acceptable"
      ? "ACCEPTABLE"
      : options.overallStatus === "rejectable"
        ? "REJECTABLE"
        : "REQUIRES FURTHER EVALUATION"
    statusHTML = `
      <div class="overall-status ${statusClass}">
        <span class="status-label">Overall Determination:</span>
        <span class="status-value">${statusText}</span>
      </div>`
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>UT Inspection Report - ${escapeHTML(ji.jobNumber || "Untitled")}</title>
  <style>
    @page { margin: 15mm; size: A4; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      font-size: 9pt;
      color: #1a1a1a;
      line-height: 1.4;
      padding: 10mm;
    }
    h1 {
      font-size: 14pt;
      text-align: center;
      margin-bottom: 4mm;
      border-bottom: 2px solid #1a1a1a;
      padding-bottom: 2mm;
    }
    h2 {
      font-size: 11pt;
      margin-top: 6mm;
      margin-bottom: 3mm;
      border-bottom: 1px solid #ccc;
      padding-bottom: 1mm;
    }
    h3 { font-size: 10pt; margin-bottom: 2mm; }
    .report-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 4mm;
      font-size: 8pt;
      color: #555;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1mm 8mm;
      margin-bottom: 4mm;
    }
    .info-row {
      display: flex;
      gap: 2mm;
      padding: 0.5mm 0;
      border-bottom: 1px dotted #ddd;
    }
    .info-label {
      font-weight: 600;
      min-width: 35mm;
      color: #444;
    }
    .info-value { flex: 1; }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 3mm;
      margin: 3mm 0;
    }
    .stat-box {
      border: 1px solid #ddd;
      border-radius: 2mm;
      padding: 2mm 3mm;
      text-align: center;
    }
    .stat-box .label { font-size: 7pt; color: #777; text-transform: uppercase; }
    .stat-box .value { font-size: 14pt; font-weight: 700; }
    .stat-box.min .value { color: #ef4444; }
    .stat-box.max .value { color: #22c55e; }
    .stat-box.avg .value { color: #3b82f6; }
    .stat-box.count .value { color: #8b5cf6; }
    .grid-table {
      width: 100%;
      border-collapse: collapse;
      margin: 3mm 0;
      font-size: 8pt;
      font-family: "Consolas", "Courier New", monospace;
    }
    .grid-table th, .grid-table td {
      border: 1px solid #ccc;
      padding: 1mm 1.5mm;
      text-align: center;
      min-width: 8mm;
    }
    .grid-table th {
      background: #f5f5f5;
      font-weight: 600;
    }
    .grid-table td.empty { color: #ccc; }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin: 3mm 0;
      font-size: 8pt;
    }
    .data-table th, .data-table td {
      border: 1px solid #ddd;
      padding: 1.5mm 2mm;
      text-align: left;
    }
    .data-table th {
      background: #f5f5f5;
      font-weight: 600;
    }
    .data-table tr:nth-child(even) { background: #fafafa; }
    .status-accept { color: #22c55e; font-weight: 600; }
    .status-reject { color: #ef4444; font-weight: 600; }
    .status-evaluate { color: #f97316; font-weight: 600; }
    .confidence-high { color: #22c55e; }
    .confidence-medium { color: #eab308; }
    .confidence-low { color: #ef4444; }
    .overall-status {
      margin: 5mm 0;
      padding: 3mm 5mm;
      border: 2px solid;
      border-radius: 2mm;
      text-align: center;
      font-size: 12pt;
    }
    .overall-status.pass { border-color: #22c55e; background: #f0fdf4; }
    .overall-status.fail { border-color: #ef4444; background: #fef2f2; }
    .overall-status.evaluate { border-color: #f97316; background: #fff7ed; }
    .status-label { font-weight: 400; margin-right: 3mm; }
    .status-value { font-weight: 700; }
    .screenshots {
      display: flex;
      gap: 5mm;
      flex-wrap: wrap;
      margin: 3mm 0;
    }
    .screenshot { flex: 1; min-width: 60mm; }
    .screenshot img {
      width: 100%;
      max-height: 80mm;
      object-fit: contain;
      border: 1px solid #ddd;
      border-radius: 1mm;
    }
    .signature-block {
      margin-top: 10mm;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10mm;
    }
    .signature-line {
      border-top: 1px solid #1a1a1a;
      padding-top: 1mm;
      margin-top: 15mm;
      font-size: 8pt;
    }
    .page-break { page-break-before: always; }
    .footer {
      margin-top: 8mm;
      padding-top: 2mm;
      border-top: 1px solid #ddd;
      font-size: 7pt;
      color: #999;
      text-align: center;
    }
  </style>
</head>
<body>
  <h1>ULTRASONIC THICKNESS INSPECTION REPORT</h1>

  <div class="report-header">
    <span>Report ID: ${log.id}</span>
    <span>Generated: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</span>
  </div>

  <h2>Job Information</h2>
  <div class="info-grid">
    <div class="info-row"><span class="info-label">Job Number:</span><span class="info-value">${escapeHTML(ji.jobNumber || "--")}</span></div>
    <div class="info-row"><span class="info-label">Inspector:</span><span class="info-value">${escapeHTML(ji.inspectorName || "--")}</span></div>
    <div class="info-row"><span class="info-label">Certification:</span><span class="info-value">${escapeHTML(ji.certificationLevel || "--")}</span></div>
    <div class="info-row"><span class="info-label">Inspection Date:</span><span class="info-value">${escapeHTML(ji.inspectionDate || "--")}</span></div>
    <div class="info-row"><span class="info-label">Component ID:</span><span class="info-value">${escapeHTML(ji.componentId || "--")}</span></div>
    <div class="info-row"><span class="info-label">Description:</span><span class="info-value">${escapeHTML(ji.componentDescription || "--")}</span></div>
    <div class="info-row"><span class="info-label">Material:</span><span class="info-value">${escapeHTML(ji.materialSpec || "--")}</span></div>
    <div class="info-row"><span class="info-label">Drawing Ref:</span><span class="info-value">${escapeHTML(ji.drawingReference || "--")}</span></div>
    <div class="info-row"><span class="info-label">Procedure:</span><span class="info-value">${escapeHTML(ji.procedureReference || "--")}</span></div>
    <div class="info-row"><span class="info-label">Acceptance:</span><span class="info-value">${escapeHTML(ji.acceptanceCriteria || "--")}</span></div>
  </div>

  <h2>Equipment</h2>
  <div class="info-grid">
    <div class="info-row"><span class="info-label">Instrument:</span><span class="info-value">${escapeHTML(ji.instrumentId || "--")} (S/N: ${escapeHTML(ji.instrumentSerial || "--")})</span></div>
    <div class="info-row"><span class="info-label">Probe:</span><span class="info-value">${escapeHTML(ji.probeDescription || "--")} (S/N: ${escapeHTML(ji.probeSerial || "--")})</span></div>
    <div class="info-row"><span class="info-label">Couplant:</span><span class="info-value">${escapeHTML(ji.couplantType || "--")}</span></div>
    <div class="info-row"><span class="info-label">Cal. Block:</span><span class="info-value">${escapeHTML(ji.calibrationBlockId || "--")}</span></div>
    <div class="info-row"><span class="info-label">Surface:</span><span class="info-value">${escapeHTML(ji.surfaceCondition || "--")}</span></div>
    <div class="info-row"><span class="info-label">Temperature:</span><span class="info-value">${ji.surfaceTemperature}&deg;C</span></div>
  </div>

  <h2>Summary Statistics</h2>
  <div class="stats-grid">
    <div class="stat-box min">
      <div class="label">Minimum</div>
      <div class="value">${stats.min > 0 ? stats.min.toFixed(2) : "--"}</div>
      <div class="label">mm</div>
    </div>
    <div class="stat-box max">
      <div class="label">Maximum</div>
      <div class="value">${stats.max > 0 ? stats.max.toFixed(2) : "--"}</div>
      <div class="label">mm</div>
    </div>
    <div class="stat-box avg">
      <div class="label">Average</div>
      <div class="value">${stats.average > 0 ? stats.average.toFixed(2) : "--"}</div>
      <div class="label">mm</div>
    </div>
    <div class="stat-box count">
      <div class="label">Readings</div>
      <div class="value">${stats.filledCells}/${stats.totalCells}</div>
      <div class="label">cells filled</div>
    </div>
  </div>
  <p style="font-size:8pt;color:#666;">
    Nominal Thickness: ${gc.nominalThickness} mm |
    Min Acceptable: ${gc.minAcceptableThickness} mm |
    Std Dev: ${stats.stdDev.toFixed(3)} mm |
    Grid: ${gc.rows} x ${gc.cols} (${gc.rowSpacing}mm x ${gc.colSpacing}mm spacing)
  </p>

  <h2>Thickness Grid Map (mm)</h2>
  <p style="font-size:7pt;color:#888;margin-bottom:2mm;">
    Values shown are minimum thickness per cell. Color: green = nominal, yellow = thinning, orange = warning, red = below minimum.
  </p>
  ${gridTableHTML}

  ${screenshotsHTML}

  ${indicationsHTML}

  ${statusHTML}

  ${trendsHTML}

  ${ji.notes ? `<h2>Notes</h2><p style="font-size:9pt;white-space:pre-wrap;">${escapeHTML(ji.notes)}</p>` : ""}

  <div class="signature-block">
    <div>
      <div class="signature-line">Inspector: ${escapeHTML(ji.inspectorName || "________________")}</div>
      <div style="font-size:7pt;color:#888;margin-top:1mm;">${escapeHTML(ji.certificationLevel || "Certification Level")}</div>
    </div>
    <div>
      <div class="signature-line">Reviewed By: ________________</div>
      <div style="font-size:7pt;color:#888;margin-top:1mm;">Date: ____/____/________</div>
    </div>
  </div>

  <div class="footer">
    Ultrasonic Thickness Inspection Report | ${escapeHTML(ji.jobNumber || "No Job #")} | Page 1
  </div>
</body>
</html>`
}

// ---------------------------------------------------------------------------
// Screenshot / Canvas Capture
// ---------------------------------------------------------------------------

/**
 * Capture a canvas element as a PNG data URL.
 * Works with any HTMLCanvasElement or SVG-backed display.
 */
export function captureCanvas(
  canvasOrSelector: HTMLCanvasElement | string,
  options?: {
    /** Output format (default: "image/png") */
    format?: "image/png" | "image/jpeg"
    /** JPEG quality 0-1 (only for jpeg format) */
    quality?: number
    /** Scale factor for higher resolution capture */
    scale?: number
  },
): string | null {
  let canvas: HTMLCanvasElement | null = null

  if (typeof canvasOrSelector === "string") {
    canvas = document.querySelector<HTMLCanvasElement>(canvasOrSelector)
  } else {
    canvas = canvasOrSelector
  }

  if (!canvas) return null

  const format = options?.format ?? "image/png"
  const quality = options?.quality ?? 0.92
  const scale = options?.scale ?? 1

  if (scale === 1) {
    return canvas.toDataURL(format, quality)
  }

  // Create a scaled copy for higher resolution
  const scaledCanvas = document.createElement("canvas")
  scaledCanvas.width = canvas.width * scale
  scaledCanvas.height = canvas.height * scale
  const ctx = scaledCanvas.getContext("2d")
  if (!ctx) return canvas.toDataURL(format, quality)

  ctx.scale(scale, scale)
  ctx.drawImage(canvas, 0, 0)
  return scaledCanvas.toDataURL(format, quality)
}

/**
 * Capture any DOM element as a PNG image using the HTML-to-canvas approach.
 * This works by cloning the element into an SVG foreignObject and rendering it.
 *
 * Note: This is a simplified approach. For production use, consider using
 * a library like html2canvas for more robust rendering.
 */
export async function captureElement(
  element: HTMLElement,
  options?: {
    width?: number
    height?: number
    backgroundColor?: string
  },
): Promise<string | null> {
  const width = options?.width ?? element.offsetWidth
  const height = options?.height ?? element.offsetHeight
  const bg = options?.backgroundColor ?? "#ffffff"

  // Clone the element and its styles
  const clone = element.cloneNode(true) as HTMLElement
  clone.style.width = `${width}px`
  clone.style.height = `${height}px`

  // Serialize to XML for foreignObject
  const serializer = new XMLSerializer()
  const htmlString = serializer.serializeToString(clone)

  const svgString = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <foreignObject width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml">
          ${htmlString}
        </div>
      </foreignObject>
    </svg>`

  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" })
  const url = URL.createObjectURL(svgBlob)

  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        URL.revokeObjectURL(url)
        resolve(null)
        return
      }
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL("image/png"))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    img.src = url
  })
}

/**
 * Download a data URL as a file.
 */
export function downloadDataURL(dataURL: string, filename: string): void {
  const link = document.createElement("a")
  link.href = dataURL
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * Download a string as a file (for CSV, JSON exports).
 */
export function downloadString(content: string, filename: string, mimeType: string = "text/plain"): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

// ---------------------------------------------------------------------------
// Clipboard Copy
// ---------------------------------------------------------------------------

/**
 * Copy thickness readings to clipboard in a tab-separated format
 * suitable for pasting into Excel or Google Sheets.
 */
export async function copyToClipboard(log: DataLog, format: "grid" | "list" = "grid"): Promise<boolean> {
  try {
    let text: string

    if (format === "grid") {
      text = generateClipboardGrid(log)
    } else {
      text = generateClipboardList(log)
    }

    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for older browsers
    return copyToClipboardFallback(
      format === "grid" ? generateClipboardGrid(log) : generateClipboardList(log),
    )
  }
}

/**
 * Copy a specific subset of entries to clipboard.
 */
export async function copyEntriesToClipboard(entries: LogEntry[]): Promise<boolean> {
  const headers = [
    "Row",
    "Col",
    "Thickness (mm)",
    "Amplitude (%FSH)",
    "Coupling",
    "Flag",
    "Timestamp",
    "Notes",
  ]

  const rows = entries.map((e) => [
    `${e.rowLabel}-${e.colLabel}`,
    `${e.rowLabel}${e.colLabel}`,
    e.thickness.toFixed(2),
    e.amplitude.toFixed(1),
    (e.couplingQuality * 100).toFixed(0) + "%",
    e.flag,
    e.timestamp,
    e.notes,
  ])

  const text = [headers.join("\t"), ...rows.map((r) => r.join("\t"))].join("\n")

  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return copyToClipboardFallback(text)
  }
}

function generateClipboardGrid(log: DataLog): string {
  const grid = buildGrid(log)
  const colLabels = generateColLabels(log.gridConfig)
  const rowLabels = generateRowLabels(log.gridConfig)

  const lines: string[] = []

  // Header row
  lines.push(["", ...colLabels].join("\t"))

  // Data rows - show minimum thickness per cell
  for (let r = 0; r < grid.length; r++) {
    const cells = grid[r].map((cell) => {
      if (cell.count === 0) return ""
      return cell.min.toFixed(2)
    })
    lines.push([rowLabels[r], ...cells].join("\t"))
  }

  return lines.join("\n")
}

function generateClipboardList(log: DataLog): string {
  const headers = [
    "Location",
    "Thickness (mm)",
    "Amplitude (%FSH)",
    "Coupling (%)",
    "Flag",
    "Timestamp",
    "Notes",
  ]

  const entries = log.entries.filter((e) => e.flag !== "deleted")
  const rows = entries.map((e) => [
    `${e.rowLabel}-${e.colLabel}`,
    e.thickness.toFixed(2),
    e.amplitude.toFixed(1),
    (e.couplingQuality * 100).toFixed(0),
    e.flag,
    e.timestamp,
    e.notes,
  ])

  return [headers.join("\t"), ...rows.map((r) => r.join("\t"))].join("\n")
}

function copyToClipboardFallback(text: string): boolean {
  const textArea = document.createElement("textarea")
  textArea.value = text
  textArea.style.position = "fixed"
  textArea.style.left = "-9999px"
  textArea.style.top = "-9999px"
  document.body.appendChild(textArea)
  textArea.select()
  try {
    document.execCommand("copy")
    document.body.removeChild(textArea)
    return true
  } catch {
    document.body.removeChild(textArea)
    return false
  }
}

// ---------------------------------------------------------------------------
// Utility Functions
// ---------------------------------------------------------------------------

/** Escape a value for CSV (wrap in quotes if it contains commas, quotes, or newlines) */
function escapeCSV(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/** Escape HTML special characters */
function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

// ---------------------------------------------------------------------------
// Convenience Export Functions
// ---------------------------------------------------------------------------

/**
 * Quick export: Download CSV file.
 */
export function downloadCSV(log: DataLog, filename?: string): void {
  const csv = exportCSV(log)
  const fn = filename ?? `ut-report-${log.jobInfo.jobNumber || log.id}-${log.jobInfo.inspectionDate}.csv`
  downloadString(csv, fn, "text/csv")
}

/**
 * Quick export: Download grid-only CSV file.
 */
export function downloadGridCSV(log: DataLog, filename?: string): void {
  const csv = exportGridCSV(log)
  const fn = filename ?? `ut-grid-${log.jobInfo.jobNumber || log.id}-${log.jobInfo.inspectionDate}.csv`
  downloadString(csv, fn, "text/csv")
}

/**
 * Quick export: Download JSON file.
 */
export function downloadJSON(log: DataLog, filename?: string): void {
  const json = exportJSON(log)
  const fn = filename ?? `ut-data-${log.jobInfo.jobNumber || log.id}-${log.jobInfo.inspectionDate}.json`
  downloadString(json, fn, "application/json")
}

/**
 * Quick export: Download a canvas screenshot as PNG.
 */
export function downloadScreenshot(
  canvasOrSelector: HTMLCanvasElement | string,
  filename?: string,
): void {
  const dataURL = captureCanvas(canvasOrSelector, { scale: 2 })
  if (dataURL) {
    const fn = filename ?? `ut-screenshot-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.png`
    downloadDataURL(dataURL, fn)
  }
}
