"use client"

import { useState, useRef, useCallback } from "react"
import type { ScanPositionMm } from "@/components/scan-surface"

type ReadingMode = "pulse-echo" | "auto-echo-echo" | "manual-echo-echo" | "thru-coat"

export interface PhysicsReading {
  displayedThicknessMm: number
  effectiveMetalThicknessMm: number
  stability: "stable" | "unstable"
  confidence: number
  mode: string
  probeKey: string
}

/**
 * Hook that manages throttled fetch + abort logic for scan readings.
 *
 * - Time throttle: 100ms min between fetches
 * - Distance throttle: skip if < 0.5mm movement
 * - AbortController: cancel stale requests
 * - modeRef to capture current mode without stale closures
 */
export function useScanReading(modeRef: React.RefObject<ReadingMode>) {
  const [physicsReading, setPhysicsReading] = useState<PhysicsReading | null>(null)

  const lastFetchTime = useRef<number>(0)
  const lastFetchedPos = useRef<ScanPositionMm | null>(null)
  const pendingFetch = useRef<AbortController | null>(null)

  const fetchReading = useCallback(async (pos: ScanPositionMm) => {
    const now = Date.now()
    if (now - lastFetchTime.current < 100) return

    const last = lastFetchedPos.current
    if (last) {
      const dx = pos.xMm - last.xMm
      const dy = pos.yMm - last.yMm
      if (Math.sqrt(dx * dx + dy * dy) < 0.5) return
    }

    pendingFetch.current?.abort()
    const controller = new AbortController()
    pendingFetch.current = controller

    lastFetchTime.current = now
    lastFetchedPos.current = pos

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ xMm: pos.xMm, yMm: pos.yMm, mode: modeRef.current }),
        signal: controller.signal,
      })
      if (res.ok) {
        const data: PhysicsReading = await res.json()
        setPhysicsReading(data)
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return
      console.warn("[useScanReading] fetch error:", err)
    }
  }, [modeRef])

  const resetPosition = useCallback(() => {
    lastFetchedPos.current = null
  }, [])

  return { physicsReading, fetchReading, resetPosition }
}
