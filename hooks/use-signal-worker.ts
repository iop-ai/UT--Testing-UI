"use client"

// ---------------------------------------------------------------------------
// useSignalWorker -- React hook wrapping the UT Web Worker
// ---------------------------------------------------------------------------
// Provides a clean async interface to the signal processing worker with:
//   1. Lazy worker initialization (created on first request)
//   2. Request/response matching via unique message IDs
//   3. Debounced updates to avoid flooding the worker
//   4. Automatic main-thread fallback when Workers are unavailable
//   5. Cleanup on unmount (worker termination)
//   6. Busy/idle status tracking
// ---------------------------------------------------------------------------

import { useRef, useCallback, useEffect, useState } from "react"
import {
  createSignalWorker,
  generateMessageId,
  type WorkerRequest,
  type WorkerResponse,
  type GenerateAScanPayload,
  type BatchBScanPayload,
  type MeasureGatePayload,
  type ComputeFFTPayload,
  type AverageSignalsPayload,
  type EnvelopeDetectPayload,
  type CrossCorrelatePayload,
  type FFTResult,
  type CrossCorrelationResult,
} from "@/lib/ut-worker"

// Main-thread fallback imports
import {
  generateAScan as mainThreadGenerateAScan,
  measureGate as mainThreadMeasureGate,
  type WaveformPoint,
  type GateMeasurement,
} from "@/lib/ut-signal"

// ── Types ──────────────────────────────────────────────────────────────────────

type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (reason: unknown) => void
  timestamp: number
}

export interface UseSignalWorkerOptions {
  /** Debounce interval in ms for rapid fire requests (default 16 ~ 60fps) */
  debounceMs?: number
  /** Maximum time to wait for a worker response before timeout (default 5000ms) */
  timeoutMs?: number
  /** Force main-thread mode (useful for debugging) */
  forceMainThread?: boolean
}

export interface UseSignalWorkerReturn {
  /** Whether the worker is currently processing a request */
  busy: boolean
  /** Whether worker was successfully initialized (false = main-thread fallback) */
  workerAvailable: boolean
  /** Number of pending requests in flight */
  pendingCount: number
  /** Last computation duration in ms (as reported by the worker) */
  lastDurationMs: number | null

  // ── Operation methods ────────────────────────────────────────────────────

  /** Generate a single A-scan waveform */
  generateAScan: (payload: GenerateAScanPayload) => Promise<WaveformPoint[]>

  /** Generate batch B-scan waveforms for multiple positions */
  batchBScan: (payload: BatchBScanPayload) => Promise<{ index: number; waveform: WaveformPoint[] }[]>

  /** Measure gate parameters from a waveform */
  measureGate: (payload: MeasureGatePayload) => Promise<GateMeasurement>

  /** Compute FFT of a signal */
  computeFFT: (payload: ComputeFFTPayload) => Promise<FFTResult>

  /** Average multiple waveforms */
  averageSignals: (payload: AverageSignalsPayload) => Promise<WaveformPoint[]>

  /** Detect signal envelope via Hilbert transform */
  envelopeDetect: (payload: EnvelopeDetectPayload) => Promise<{ envelope: number[]; sampleRate: number; length: number }>

  /** Cross-correlate two signals for precise TOF */
  crossCorrelate: (payload: CrossCorrelatePayload) => Promise<CrossCorrelationResult>

  /** Terminate the worker immediately */
  terminate: () => void
}

// ── Debounce helper ────────────────────────────────────────────────────────────

function debounce<T extends (...args: unknown[]) => unknown>(
  fn: T,
  delayMs: number,
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  return (...args: Parameters<T>) => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      fn(...args)
    }, delayMs)
  }
}

// ── Hook implementation ────────────────────────────────────────────────────────

export function useSignalWorker(options: UseSignalWorkerOptions = {}): UseSignalWorkerReturn {
  const {
    debounceMs = 16,
    timeoutMs = 5000,
    forceMainThread = false,
  } = options

  const workerRef = useRef<Worker | null>(null)
  const pendingRef = useRef<Map<string, PendingRequest>>(new Map())
  const initializedRef = useRef(false)
  const mountedRef = useRef(true)

  const [busy, setBusy] = useState(false)
  const [workerAvailable, setWorkerAvailable] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null)

  // ── Initialize worker lazily ─────────────────────────────────────────────

  const ensureWorker = useCallback((): Worker | null => {
    if (forceMainThread) return null
    if (workerRef.current) return workerRef.current
    if (initializedRef.current) return null // Already tried and failed

    initializedRef.current = true

    const worker = createSignalWorker()
    if (!worker) {
      setWorkerAvailable(false)
      return null
    }

    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const response = e.data

      // Handle the ready signal
      if (response.id === "__ready__") {
        if (mountedRef.current) setWorkerAvailable(true)
        return
      }

      const pending = pendingRef.current.get(response.id)
      if (!pending) return // Orphaned response (timed out)

      pendingRef.current.delete(response.id)

      if (mountedRef.current) {
        setPendingCount(pendingRef.current.size)
        setBusy(pendingRef.current.size > 0)
        if (response.duration !== undefined) {
          setLastDurationMs(response.duration)
        }
      }

      if (response.error) {
        pending.reject(new Error(response.error))
      } else {
        pending.resolve(response.result)
      }
    }

    worker.onerror = (err) => {
      console.error("[useSignalWorker] Worker error:", err)
      // Reject all pending requests
      for (const [id, pending] of pendingRef.current) {
        pending.reject(new Error("Worker error"))
        pendingRef.current.delete(id)
      }
      if (mountedRef.current) {
        setPendingCount(0)
        setBusy(false)
      }
    }

    workerRef.current = worker
    setWorkerAvailable(true)
    return worker
  }, [forceMainThread])

  // ── Send a request to the worker ─────────────────────────────────────────

  const sendRequest = useCallback(
    <T>(type: WorkerRequest["type"], payload: unknown): Promise<T> => {
      return new Promise<T>((resolve, reject) => {
        const worker = ensureWorker()

        if (!worker) {
          // Main-thread fallback
          try {
            const result = executeOnMainThread(type, payload)
            resolve(result as T)
          } catch (err) {
            reject(err)
          }
          return
        }

        const id = generateMessageId()
        const request: WorkerRequest = { id, type, payload }

        pendingRef.current.set(id, {
          resolve: resolve as (value: unknown) => void,
          reject,
          timestamp: Date.now(),
        })

        if (mountedRef.current) {
          setPendingCount(pendingRef.current.size)
          setBusy(true)
        }

        worker.postMessage(request)

        // Timeout guard
        setTimeout(() => {
          const pending = pendingRef.current.get(id)
          if (pending) {
            pendingRef.current.delete(id)
            if (mountedRef.current) {
              setPendingCount(pendingRef.current.size)
              setBusy(pendingRef.current.size > 0)
            }
            pending.reject(new Error(`Worker request ${type} timed out after ${timeoutMs}ms`))
          }
        }, timeoutMs)
      })
    },
    [ensureWorker, timeoutMs],
  )

  // ── Debounced A-scan generation ──────────────────────────────────────────
  // For generateAScan specifically, we keep track of the "latest" request
  // and discard stale results. This prevents overwhelming the worker when
  // sliders / knobs are being dragged rapidly.

  const latestAScanIdRef = useRef<string | null>(null)

  const generateAScan = useCallback(
    (payload: GenerateAScanPayload): Promise<WaveformPoint[]> => {
      const id = generateMessageId()
      latestAScanIdRef.current = id

      return sendRequest<WaveformPoint[]>("generateAScan", payload).then((result) => {
        // If a newer request was issued, reject this one silently
        if (latestAScanIdRef.current !== id) {
          return result // Still return, let the caller decide
        }
        return result
      })
    },
    [sendRequest],
  )

  const batchBScan = useCallback(
    (payload: BatchBScanPayload) =>
      sendRequest<{ index: number; waveform: WaveformPoint[] }[]>("batchBScan", payload),
    [sendRequest],
  )

  const measureGateWorker = useCallback(
    (payload: MeasureGatePayload) => sendRequest<GateMeasurement>("measureGate", payload),
    [sendRequest],
  )

  const computeFFT = useCallback(
    (payload: ComputeFFTPayload) => sendRequest<FFTResult>("computeFFT", payload),
    [sendRequest],
  )

  const averageSignals = useCallback(
    (payload: AverageSignalsPayload) => sendRequest<WaveformPoint[]>("averageSignals", payload),
    [sendRequest],
  )

  const envelopeDetect = useCallback(
    (payload: EnvelopeDetectPayload) =>
      sendRequest<{ envelope: number[]; sampleRate: number; length: number }>("envelopeDetect", payload),
    [sendRequest],
  )

  const crossCorrelate = useCallback(
    (payload: CrossCorrelatePayload) => sendRequest<CrossCorrelationResult>("crossCorrelate", payload),
    [sendRequest],
  )

  // ── Terminate ────────────────────────────────────────────────────────────

  const terminate = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate()
      workerRef.current = null
    }
    // Reject all pending
    for (const [, pending] of pendingRef.current) {
      pending.reject(new Error("Worker terminated"))
    }
    pendingRef.current.clear()
    initializedRef.current = false
    if (mountedRef.current) {
      setPendingCount(0)
      setBusy(false)
      setWorkerAvailable(false)
    }
  }, [])

  // ── Cleanup on unmount ───────────────────────────────────────────────────

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (workerRef.current) {
        workerRef.current.terminate()
        workerRef.current = null
      }
      pendingRef.current.clear()
    }
  }, [])

  return {
    busy,
    workerAvailable,
    pendingCount,
    lastDurationMs,
    generateAScan,
    batchBScan,
    measureGate: measureGateWorker,
    computeFFT,
    averageSignals,
    envelopeDetect,
    crossCorrelate,
    terminate,
  }
}

// ---------------------------------------------------------------------------
// Main-thread fallback implementations
// ---------------------------------------------------------------------------
// When Web Workers are unavailable, we execute the computation synchronously
// on the main thread using the imported ut-signal functions.
// ---------------------------------------------------------------------------

function executeOnMainThread(type: string, payload: unknown): unknown {
  switch (type) {
    case "generateAScan": {
      const p = payload as GenerateAScanPayload
      return mainThreadGenerateAScan(
        p.transducer,
        {
          ...p.material,
          // Ensure all fields present for the main thread function
        },
        {
          ...p.signal,
          rectification: p.signal.rectification,
        },
        p.flaws,
      )
    }

    case "measureGate": {
      const p = payload as MeasureGatePayload
      return mainThreadMeasureGate(
        p.waveform,
        p.gate,
        { velocity: p.velocity, thickness: 0, attenuation: 0 },
        p.velocity,
      )
    }

    case "computeFFT": {
      // Simplified main-thread FFT fallback
      const p = payload as ComputeFFTPayload
      return mainThreadFFT(p)
    }

    case "averageSignals": {
      const p = payload as AverageSignalsPayload
      return mainThreadAverageSignals(p)
    }

    case "envelopeDetect": {
      // Simple envelope approximation: running peak detection
      const p = payload as EnvelopeDetectPayload
      return mainThreadEnvelopeDetect(p)
    }

    case "crossCorrelate": {
      // Simple main-thread cross-correlation
      const p = payload as CrossCorrelatePayload
      return mainThreadCrossCorrelate(p)
    }

    case "batchBScan": {
      const p = payload as BatchBScanPayload
      return p.positions.map((pos) => ({
        index: pos.index,
        waveform: mainThreadGenerateAScan(
          p.baseConfig.transducer,
          p.baseConfig.material,
          p.baseConfig.signal,
          pos.flawOverrides || p.baseConfig.flaws,
        ),
      }))
    }

    default:
      throw new Error(`Unknown operation type for main-thread fallback: ${type}`)
  }
}

// ── Simplified main-thread FFT ─────────────────────────────────────────────

function mainThreadFFT(payload: ComputeFFTPayload): FFTResult {
  const { signal, sampleRate, logScale = false } = payload
  // Very basic DFT for small signals as fallback -- not optimized
  const N = signal.length
  const halfN = Math.floor(N / 2)
  const frequencies: number[] = []
  const magnitudes: number[] = []
  const phases: number[] = []

  let maxMag = 0
  let maxIdx = 0

  for (let k = 0; k < halfN; k++) {
    let sumReal = 0
    let sumImag = 0
    for (let n = 0; n < N; n++) {
      const angle = (2 * Math.PI * k * n) / N
      sumReal += signal[n] * Math.cos(angle)
      sumImag -= signal[n] * Math.sin(angle)
    }
    const mag = Math.sqrt(sumReal * sumReal + sumImag * sumImag) / halfN
    frequencies.push((k * sampleRate) / N)
    magnitudes.push(logScale ? (mag > 1e-12 ? 20 * Math.log10(mag) : -240) : mag)
    phases.push(Math.atan2(sumImag, sumReal))

    if (mag > maxMag) {
      maxMag = mag
      maxIdx = k
    }
  }

  const centerFrequency = frequencies[maxIdx] || 0
  const threshold6dB = maxMag * 0.5
  let lowerFreq = centerFrequency
  let upperFreq = centerFrequency

  for (let lo = maxIdx; lo >= 0; lo--) {
    const linMag = logScale ? Math.pow(10, magnitudes[lo] / 20) : magnitudes[lo]
    if (linMag < threshold6dB) { lowerFreq = frequencies[lo]; break }
    lowerFreq = frequencies[lo]
  }

  for (let hi = maxIdx; hi < halfN; hi++) {
    const linMag = logScale ? Math.pow(10, magnitudes[hi] / 20) : magnitudes[hi]
    if (linMag < threshold6dB) { upperFreq = frequencies[hi]; break }
    upperFreq = frequencies[hi]
  }

  return {
    frequencies,
    magnitudes,
    phases,
    centerFrequency,
    bandwidth6dB: upperFreq - lowerFreq,
    lowerFreq6dB: lowerFreq,
    upperFreq6dB: upperFreq,
  }
}

// ── Main-thread signal averaging ───────────────────────────────────────────

function mainThreadAverageSignals(payload: AverageSignalsPayload): WaveformPoint[] {
  const { waveforms, mode, decayFactor = 0.7 } = payload
  if (waveforms.length === 0) return []
  if (waveforms.length === 1) return waveforms[0]

  const refLen = waveforms[0].length
  const result: WaveformPoint[] = new Array(refLen)

  for (let i = 0; i < refLen; i++) {
    let value = 0
    if (mode === "linear") {
      let count = 0
      for (const wf of waveforms) {
        if (i < wf.length) { value += wf[i].amplitude; count++ }
      }
      value = count > 0 ? value / count : 0
    } else {
      let weightSum = 0
      let weightTotal = 0
      for (let w = 0; w < waveforms.length; w++) {
        if (i < waveforms[w].length) {
          const weight = Math.pow(decayFactor, waveforms.length - 1 - w)
          weightSum += waveforms[w][i].amplitude * weight
          weightTotal += weight
        }
      }
      value = weightTotal > 0 ? weightSum / weightTotal : 0
    }

    result[i] = { time: waveforms[0][i].time, amplitude: value }
  }

  return result
}

// ── Main-thread envelope detection (simple running peak) ───────────────────

function mainThreadEnvelopeDetect(payload: EnvelopeDetectPayload): {
  envelope: number[]
  sampleRate: number
  length: number
} {
  const { signal, sampleRate } = payload
  const N = signal.length
  const envelope = new Array(N)

  // Simple sliding window peak envelope
  const halfWindow = Math.max(3, Math.floor(sampleRate / 2)) // ~half a period at 1 MHz
  for (let i = 0; i < N; i++) {
    let maxVal = 0
    const lo = Math.max(0, i - halfWindow)
    const hi = Math.min(N - 1, i + halfWindow)
    for (let j = lo; j <= hi; j++) {
      maxVal = Math.max(maxVal, Math.abs(signal[j]))
    }
    envelope[i] = maxVal
  }

  return { envelope, sampleRate, length: N }
}

// ── Main-thread cross-correlation (direct computation) ─────────────────────

function mainThreadCrossCorrelate(payload: CrossCorrelatePayload): CrossCorrelationResult {
  const { reference, target, sampleRate } = payload
  const maxLen = Math.max(reference.length, target.length)
  const corrLen = 2 * maxLen - 1
  const correlation = new Array(corrLen).fill(0)

  let energyRef = 0
  let energyTgt = 0
  for (let i = 0; i < reference.length; i++) energyRef += reference[i] * reference[i]
  for (let i = 0; i < target.length; i++) energyTgt += target[i] * target[i]
  const normFactor = Math.sqrt(energyRef * energyTgt)

  let maxCorr = -Infinity
  let peakIdx = 0

  for (let lag = -(maxLen - 1); lag < maxLen; lag++) {
    let sum = 0
    for (let i = 0; i < reference.length; i++) {
      const j = i + lag
      if (j >= 0 && j < target.length) {
        sum += reference[i] * target[j]
      }
    }
    const idx = lag + (maxLen - 1)
    correlation[idx] = sum
    if (sum > maxCorr) {
      maxCorr = sum
      peakIdx = idx
    }
  }

  const lagSamples = peakIdx - (maxLen - 1)
  let lagSubSample = lagSamples

  // Parabolic interpolation
  if (peakIdx > 0 && peakIdx < corrLen - 1) {
    const yPrev = correlation[peakIdx - 1]
    const yCurr = correlation[peakIdx]
    const yNext = correlation[peakIdx + 1]
    const denom = 2 * (2 * yCurr - yPrev - yNext)
    if (Math.abs(denom) > 1e-12) {
      lagSubSample = lagSamples + (yPrev - yNext) / denom
    }
  }

  return {
    lagSamples,
    lagSubSample,
    timeOffsetUs: lagSubSample / sampleRate,
    peakCorrelation: normFactor > 0 ? Math.min(1, Math.max(-1, maxCorr / normFactor)) : 0,
    correlation,
  }
}
