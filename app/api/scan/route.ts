import { NextResponse } from "next/server"
import path from "path"
import { readFileSync } from "fs"

import type { Material, CoatingMaterial, Probe, ReadingMode } from "@/lib/scan/types"
import { loadSpecimen } from "@/lib/scan/specimens/loadSpecimen"
import { sampleProbeFootprint } from "@/lib/scan/probeFootprint"
import { simulateReading } from "@/lib/scan/simulateReading"

// --- Lazy singleton: load specimen + catalogs once at module scope ---

const dataDir = path.join(process.cwd(), "scan-data")

const materials = JSON.parse(
  readFileSync(path.join(dataDir, "materials", "materials.json"), "utf-8"),
) as Material[]

const coatings = JSON.parse(
  readFileSync(path.join(dataDir, "coatings", "coatings.json"), "utf-8"),
) as CoatingMaterial[]

const probes = JSON.parse(
  readFileSync(path.join(dataDir, "probes", "probes.json"), "utf-8"),
) as Probe[]

const specimen = loadSpecimen({
  specimenId: "corrosion-001",
  specimenDir: path.join(dataDir, "specimens", "corrosion-001"),
  materials,
  coatings,
  probes,
})

const defaultProbe = probes.find((p) => p.key === "D790")
if (!defaultProbe) throw new Error("D790 probe not found in catalog")

const defaultMaterial = materials.find((m) => m.key === "carbon-steel")
if (!defaultMaterial) throw new Error("carbon-steel material not found in catalog")

const VALID_MODES: ReadingMode[] = ["pulse-echo", "auto-echo-echo", "manual-echo-echo", "thru-coat"]

export async function POST(request: Request) {
  let parsed: { xMm?: unknown; yMm?: unknown; mode?: unknown }
  try {
    parsed = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const xMm = Number(parsed.xMm)
  const yMm = Number(parsed.yMm)
  const mode: ReadingMode =
    typeof parsed.mode === "string" && VALID_MODES.includes(parsed.mode as ReadingMode)
      ? (parsed.mode as ReadingMode)
      : "pulse-echo"

  if (!isFinite(xMm) || !isFinite(yMm)) {
    return NextResponse.json({ error: "xMm and yMm must be finite numbers" }, { status: 400 })
  }

  try {
    const map = specimen.normalizedMap

    // Flip Y: ScanSurface Y=0 is bottom; map row-0 is top
    const mappedY = map.heightMm - yMm

    // Clamp to map bounds
    const clampedX = Math.max(0, Math.min(map.widthMm, xMm))
    const clampedY = Math.max(0, Math.min(map.heightMm, mappedY))

    const footprint = sampleProbeFootprint({
      map,
      probe: defaultProbe,
      center: { xMm: clampedX, yMm: clampedY },
    })

    const result = simulateReading({
      footprint,
      probe: defaultProbe,
      material: defaultMaterial,
      metadata: specimen.metadata,
      mode,
    })

    return NextResponse.json({
      displayedThicknessMm: result.displayedThicknessMm,
      effectiveMetalThicknessMm: result.effectiveMetalThicknessMm,
      stability: result.stability,
      confidence: result.confidence,
      mode: result.mode,
      probeKey: result.probeKey,
    })
  } catch (err) {
    console.error("[scan API] Domain error:", err)
    return NextResponse.json({ error: "Domain computation failed" }, { status: 500 })
  }
}
