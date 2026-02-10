"use client"

// ---------------------------------------------------------------------------
// useAnimationFrame -- Optimized requestAnimationFrame rendering hook
// ---------------------------------------------------------------------------
// Provides a professional-grade animation loop for canvas-based displays:
//   1. requestAnimationFrame loop with proper lifecycle management
//   2. Frame rate control: target 60fps with automatic throttling
//   3. Accurate delta time for smooth, frame-rate-independent animations
//   4. Pause/resume tied to frozen state
//   5. Performance monitoring: actual FPS, frame timing, dropped frames
//   6. Canvas optimization helpers: double-buffering, dirty rectangle tracking
// ---------------------------------------------------------------------------

import { useRef, useCallback, useEffect, useState } from "react"

// ── Types ──────────────────────────────────────────────────────────────────────

export interface FrameInfo {
  /** Time elapsed since last frame in milliseconds */
  deltaTime: number
  /** Total time elapsed since the loop started in milliseconds */
  elapsedTime: number
  /** Current frame number (monotonically increasing) */
  frameNumber: number
  /** The DOMHighResTimeStamp from requestAnimationFrame */
  timestamp: number
  /** Measured frames per second (rolling average over ~1 second) */
  fps: number
  /** Whether the frame was throttled (skipped render due to target fps) */
  throttled: boolean
}

export interface PerformanceStats {
  /** Current measured FPS (rolling 1-second window) */
  fps: number
  /** Average frame time in ms */
  avgFrameTime: number
  /** Maximum frame time in ms (worst frame in the window) */
  maxFrameTime: number
  /** Minimum frame time in ms (best frame in the window) */
  minFrameTime: number
  /** Number of dropped frames (frames exceeding 2x target interval) */
  droppedFrames: number
  /** Total frames rendered since start */
  totalFrames: number
  /** Whether the loop is currently running */
  running: boolean
}

export interface UseAnimationFrameOptions {
  /** Target frames per second (default 60) */
  targetFps?: number
  /** Whether the animation is paused (tied to frozen state) */
  paused?: boolean
  /** Callback invoked every frame. Return false to stop the loop. */
  onFrame: (info: FrameInfo) => void | false
  /** Whether to automatically start the loop (default true) */
  autoStart?: boolean
}

export interface UseAnimationFrameReturn {
  /** Current performance statistics */
  stats: PerformanceStats
  /** Manually start the animation loop */
  start: () => void
  /** Manually stop the animation loop */
  stop: () => void
  /** Whether the loop is currently active */
  isRunning: boolean
}

// ── Double-buffer helper ───────────────────────────────────────────────────────

export interface DoubleBuffer {
  /** The back (offscreen) canvas to draw on */
  backCanvas: HTMLCanvasElement
  /** The back canvas 2D context */
  backCtx: CanvasRenderingContext2D
  /** Swap: copy back buffer to front canvas */
  swap: (frontCtx: CanvasRenderingContext2D) => void
  /** Resize both buffers */
  resize: (width: number, height: number) => void
  /** Clean up the offscreen canvas */
  dispose: () => void
}

/**
 * Create a double-buffer for flicker-free canvas rendering.
 *
 * Usage:
 *   const db = createDoubleBuffer(800, 600)
 *   // Draw to db.backCtx
 *   db.backCtx.fillRect(0, 0, 800, 600)
 *   // Then swap to the visible canvas
 *   db.swap(frontCtx)
 */
export function createDoubleBuffer(width: number, height: number): DoubleBuffer {
  const backCanvas = document.createElement("canvas")
  backCanvas.width = width
  backCanvas.height = height
  const backCtx = backCanvas.getContext("2d")!

  return {
    backCanvas,
    backCtx,
    swap(frontCtx: CanvasRenderingContext2D) {
      frontCtx.clearRect(0, 0, frontCtx.canvas.width, frontCtx.canvas.height)
      frontCtx.drawImage(backCanvas, 0, 0)
    },
    resize(w: number, h: number) {
      backCanvas.width = w
      backCanvas.height = h
    },
    dispose() {
      backCanvas.width = 0
      backCanvas.height = 0
    },
  }
}

// ── Dirty rectangle tracker ────────────────────────────────────────────────────

export interface DirtyRect {
  x: number
  y: number
  width: number
  height: number
}

export interface DirtyRectTracker {
  /** Mark a region as dirty (needs redraw) */
  markDirty: (rect: DirtyRect) => void
  /** Mark the entire canvas as dirty */
  markAllDirty: () => void
  /** Get the bounding rectangle of all dirty regions, or null if clean */
  getDirtyBounds: () => DirtyRect | null
  /** Clear all dirty regions (call after redraw) */
  clear: () => void
  /** Check if any region is dirty */
  isDirty: () => boolean
}

/**
 * Create a dirty rectangle tracker for partial canvas redraws.
 *
 * Instead of redrawing the entire canvas every frame, track which
 * regions changed and only redraw those areas. This can significantly
 * reduce GPU/CPU load for mostly-static displays with small moving parts
 * (e.g., the transducer position on the plan view).
 */
export function createDirtyRectTracker(canvasWidth: number, canvasHeight: number): DirtyRectTracker {
  let dirtyRects: DirtyRect[] = []
  let allDirty = false

  return {
    markDirty(rect: DirtyRect) {
      if (allDirty) return
      dirtyRects.push(rect)
    },

    markAllDirty() {
      allDirty = true
      dirtyRects = []
    },

    getDirtyBounds(): DirtyRect | null {
      if (allDirty) {
        return { x: 0, y: 0, width: canvasWidth, height: canvasHeight }
      }
      if (dirtyRects.length === 0) return null

      // Compute bounding rectangle of all dirty rects
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity

      for (const r of dirtyRects) {
        minX = Math.min(minX, r.x)
        minY = Math.min(minY, r.y)
        maxX = Math.max(maxX, r.x + r.width)
        maxY = Math.max(maxY, r.y + r.height)
      }

      // Clamp to canvas bounds
      minX = Math.max(0, Math.floor(minX))
      minY = Math.max(0, Math.floor(minY))
      maxX = Math.min(canvasWidth, Math.ceil(maxX))
      maxY = Math.min(canvasHeight, Math.ceil(maxY))

      if (maxX <= minX || maxY <= minY) return null

      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
    },

    clear() {
      dirtyRects = []
      allDirty = false
    },

    isDirty() {
      return allDirty || dirtyRects.length > 0
    },
  }
}

// ── Hook implementation ────────────────────────────────────────────────────────

export function useAnimationFrame(options: UseAnimationFrameOptions): UseAnimationFrameReturn {
  const {
    targetFps = 60,
    paused = false,
    onFrame,
    autoStart = true,
  } = options

  const rafIdRef = useRef<number>(0)
  const runningRef = useRef(false)
  const startTimeRef = useRef(0)
  const lastFrameTimeRef = useRef(0)
  const frameCountRef = useRef(0)
  const onFrameRef = useRef(onFrame)

  // Performance tracking
  const fpsWindowRef = useRef<number[]>([])    // frame timestamps in the last ~1s
  const frameTimesRef = useRef<number[]>([])   // frame durations in the last ~1s
  const droppedFramesRef = useRef(0)
  const totalFramesRef = useRef(0)

  // Keep onFrame ref up to date without restarting the loop
  useEffect(() => {
    onFrameRef.current = onFrame
  }, [onFrame])

  const [stats, setStats] = useState<PerformanceStats>({
    fps: 0,
    avgFrameTime: 0,
    maxFrameTime: 0,
    minFrameTime: 0,
    droppedFrames: 0,
    totalFrames: 0,
    running: false,
  })

  const [isRunning, setIsRunning] = useState(false)

  const targetInterval = 1000 / targetFps // ms per frame

  // ── Core animation loop ──────────────────────────────────────────────────

  const loop = useCallback(
    (timestamp: number) => {
      if (!runningRef.current) return

      const deltaTime = lastFrameTimeRef.current > 0
        ? timestamp - lastFrameTimeRef.current
        : targetInterval

      // Throttle: if we are ahead of schedule, skip this frame
      if (deltaTime < targetInterval * 0.85) {
        rafIdRef.current = requestAnimationFrame(loop)
        return
      }

      lastFrameTimeRef.current = timestamp
      const elapsedTime = timestamp - startTimeRef.current
      frameCountRef.current++
      totalFramesRef.current++

      // Track FPS -- keep timestamps from the last second
      const fpsWindow = fpsWindowRef.current
      fpsWindow.push(timestamp)
      while (fpsWindow.length > 0 && fpsWindow[0] < timestamp - 1000) {
        fpsWindow.shift()
      }
      const currentFps = fpsWindow.length

      // Track frame times for stats
      const frameTimes = frameTimesRef.current
      frameTimes.push(deltaTime)
      while (frameTimes.length > 60) frameTimes.shift() // Keep last ~60 frames

      // Detect dropped frames (frame took more than 2x the target)
      if (deltaTime > targetInterval * 2) {
        droppedFramesRef.current++
      }

      const frameInfo: FrameInfo = {
        deltaTime,
        elapsedTime,
        frameNumber: frameCountRef.current,
        timestamp,
        fps: currentFps,
        throttled: false,
      }

      // Call the user's frame callback
      const shouldContinue = onFrameRef.current(frameInfo)
      if (shouldContinue === false) {
        runningRef.current = false
        setIsRunning(false)
        return
      }

      // Update stats periodically (every ~30 frames to avoid excessive re-renders)
      if (frameCountRef.current % 30 === 0) {
        const ft = frameTimesRef.current
        const avgFt = ft.length > 0 ? ft.reduce((a, b) => a + b, 0) / ft.length : 0
        const maxFt = ft.length > 0 ? Math.max(...ft) : 0
        const minFt = ft.length > 0 ? Math.min(...ft) : 0

        setStats({
          fps: currentFps,
          avgFrameTime: avgFt,
          maxFrameTime: maxFt,
          minFrameTime: minFt,
          droppedFrames: droppedFramesRef.current,
          totalFrames: totalFramesRef.current,
          running: true,
        })
      }

      // Schedule next frame
      rafIdRef.current = requestAnimationFrame(loop)
    },
    [targetInterval],
  )

  // ── Start / stop methods ─────────────────────────────────────────────────

  const start = useCallback(() => {
    if (runningRef.current) return

    runningRef.current = true
    startTimeRef.current = performance.now()
    lastFrameTimeRef.current = 0
    frameCountRef.current = 0
    fpsWindowRef.current = []
    frameTimesRef.current = []

    setIsRunning(true)
    setStats((prev) => ({ ...prev, running: true }))

    rafIdRef.current = requestAnimationFrame(loop)
  }, [loop])

  const stop = useCallback(() => {
    runningRef.current = false

    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = 0
    }

    setIsRunning(false)
    setStats((prev) => ({ ...prev, running: false }))
  }, [])

  // ── Pause/resume based on the paused prop ────────────────────────────────

  useEffect(() => {
    if (paused) {
      stop()
    } else if (autoStart || totalFramesRef.current > 0) {
      // Resume if previously running, or auto-start
      start()
    }
  }, [paused, autoStart, start, stop])

  // ── Auto-start on mount ──────────────────────────────────────────────────

  useEffect(() => {
    if (autoStart && !paused) {
      start()
    }
    return () => {
      runningRef.current = false
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = 0
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    stats,
    start,
    stop,
    isRunning,
  }
}

// ---------------------------------------------------------------------------
// useCanvasAnimation -- convenience hook combining RAF loop with canvas ref
// ---------------------------------------------------------------------------
// A higher-level hook that manages a canvas element and provides the
// rendering context directly to the frame callback.
// ---------------------------------------------------------------------------

export interface UseCanvasAnimationOptions {
  /** Target FPS (default 60) */
  targetFps?: number
  /** Whether animation is paused */
  paused?: boolean
  /** Canvas width */
  width: number
  /** Canvas height */
  height: number
  /** Whether to use double-buffering (default false) */
  doubleBuffer?: boolean
  /** The render function called each frame */
  onRender: (
    ctx: CanvasRenderingContext2D,
    info: FrameInfo,
    canvas: HTMLCanvasElement,
  ) => void
}

export interface UseCanvasAnimationReturn {
  /** Ref to attach to the canvas element */
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  /** Performance stats */
  stats: PerformanceStats
  /** Whether the loop is running */
  isRunning: boolean
  /** Force a single-frame redraw (useful when paused but data changed) */
  requestRedraw: () => void
}

export function useCanvasAnimation(options: UseCanvasAnimationOptions): UseCanvasAnimationReturn {
  const {
    targetFps = 60,
    paused = false,
    width,
    height,
    doubleBuffer = false,
    onRender,
  } = options

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const doubleBufferRef = useRef<DoubleBuffer | null>(null)
  const onRenderRef = useRef(onRender)
  const redrawRequestedRef = useRef(false)

  useEffect(() => {
    onRenderRef.current = onRender
  }, [onRender])

  // Manage double buffer lifecycle
  useEffect(() => {
    if (doubleBuffer) {
      if (!doubleBufferRef.current) {
        doubleBufferRef.current = createDoubleBuffer(width, height)
      } else {
        doubleBufferRef.current.resize(width, height)
      }
    }
    return () => {
      if (doubleBufferRef.current) {
        doubleBufferRef.current.dispose()
        doubleBufferRef.current = null
      }
    }
  }, [doubleBuffer, width, height])

  const handleFrame = useCallback(
    (info: FrameInfo) => {
      const canvas = canvasRef.current
      if (!canvas) return

      // Ensure canvas dimensions match
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }

      if (doubleBuffer && doubleBufferRef.current) {
        const db = doubleBufferRef.current
        // Draw to back buffer
        onRenderRef.current(db.backCtx, info, canvas)
        // Swap to front
        const frontCtx = canvas.getContext("2d")
        if (frontCtx) db.swap(frontCtx)
      } else {
        const ctx = canvas.getContext("2d")
        if (ctx) {
          onRenderRef.current(ctx, info, canvas)
        }
      }

      redrawRequestedRef.current = false
    },
    [width, height, doubleBuffer],
  )

  const { stats, isRunning, start } = useAnimationFrame({
    targetFps,
    paused,
    onFrame: handleFrame,
    autoStart: true,
  })

  const requestRedraw = useCallback(() => {
    if (paused && canvasRef.current) {
      // When paused, we do a single manual frame render
      const canvas = canvasRef.current
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }

      const info: FrameInfo = {
        deltaTime: 0,
        elapsedTime: 0,
        frameNumber: 0,
        timestamp: performance.now(),
        fps: 0,
        throttled: false,
      }

      if (doubleBuffer && doubleBufferRef.current) {
        const db = doubleBufferRef.current
        onRenderRef.current(db.backCtx, info, canvas)
        const frontCtx = canvas.getContext("2d")
        if (frontCtx) db.swap(frontCtx)
      } else {
        const ctx = canvas.getContext("2d")
        if (ctx) onRenderRef.current(ctx, info, canvas)
      }
    } else {
      redrawRequestedRef.current = true
    }
  }, [paused, width, height, doubleBuffer])

  return {
    canvasRef,
    stats,
    isRunning,
    requestRedraw,
  }
}
