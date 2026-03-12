/**
 * Parse raw CSV text into a numeric 2D array.
 *
 * Assumptions:
 * - no header row
 * - comma-separated numeric values only
 */
export function parseCsvGrid(csvText: string): number[][] {
  const trimmed = csvText.trim()

  if (!trimmed) {
    throw new Error("CSV is empty.")
  }

  return trimmed.split(/\r?\n/).map((line) =>
    line.split(",").map((cell) => {
      const value = Number(cell.trim())
      return value
    }),
  )
}
