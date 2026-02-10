"use client"

import { useCallback, useEffect, useRef, useState } from "react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Sound types available from the instrument */
export type InstrumentSoundType =
  | "gate-trigger"      // Short click/beep when gate threshold is crossed
  | "alarm"             // Continuous tone for alarm conditions
  | "coupling-lost"     // Intermittent warning tone
  | "button-click"      // Tactile click feedback for key presses
  | "gain-tick"         // Subtle tick for gain changes
  | "save-confirm"      // Short confirmation chirp

/** Configuration for the sounds hook */
export interface UseInstrumentSoundsOptions {
  /** Master volume 0-1 (default 0.3) */
  volume?: number
  /** Whether all sounds are muted (default false) */
  muted?: boolean
  /** Individual sound enable/disable overrides */
  enabledSounds?: Partial<Record<InstrumentSoundType, boolean>>
}

/** Return value from the hook */
export interface InstrumentSoundsState {
  /** Play a one-shot sound effect */
  play: (type: InstrumentSoundType) => void
  /** Start a continuous/looping sound (alarm, coupling-lost) */
  startLoop: (type: "alarm" | "coupling-lost") => void
  /** Stop a looping sound */
  stopLoop: (type: "alarm" | "coupling-lost") => void
  /** Stop all currently playing sounds */
  stopAll: () => void
  /** Current master volume */
  volume: number
  /** Set master volume (0-1) */
  setVolume: (v: number) => void
  /** Whether muted */
  muted: boolean
  /** Toggle mute */
  setMuted: (m: boolean) => void
  /** Whether the AudioContext has been initialized (requires user gesture) */
  initialized: boolean
}

// ---------------------------------------------------------------------------
// Audio synthesis parameters for each sound type
// ---------------------------------------------------------------------------

interface ToneParams {
  frequency: number     // Hz
  duration: number      // seconds
  type: OscillatorType
  attack: number        // seconds
  decay: number         // seconds
  volume: number        // relative volume 0-1
}

const SOUND_PARAMS: Record<InstrumentSoundType, ToneParams | ToneParams[]> = {
  "gate-trigger": {
    frequency: 2400,
    duration: 0.06,
    type: "square",
    attack: 0.002,
    decay: 0.04,
    volume: 0.4,
  },
  alarm: {
    // Two-tone alarm: alternating frequencies handled in the loop
    frequency: 880,
    duration: 0.3,
    type: "square",
    attack: 0.01,
    decay: 0.05,
    volume: 0.5,
  },
  "coupling-lost": {
    // Intermittent beep-beep pattern
    frequency: 1200,
    duration: 0.1,
    type: "sine",
    attack: 0.005,
    decay: 0.05,
    volume: 0.35,
  },
  "button-click": [
    // Two-part click: attack transient + body
    {
      frequency: 6000,
      duration: 0.008,
      type: "square",
      attack: 0.001,
      decay: 0.007,
      volume: 0.15,
    },
    {
      frequency: 3000,
      duration: 0.015,
      type: "sine",
      attack: 0.001,
      decay: 0.012,
      volume: 0.1,
    },
  ],
  "gain-tick": {
    frequency: 4000,
    duration: 0.012,
    type: "sine",
    attack: 0.001,
    decay: 0.01,
    volume: 0.08,
  },
  "save-confirm": [
    // Rising two-note chirp
    {
      frequency: 1000,
      duration: 0.08,
      type: "sine",
      attack: 0.005,
      decay: 0.03,
      volume: 0.25,
    },
    {
      frequency: 1500,
      duration: 0.12,
      type: "sine",
      attack: 0.005,
      decay: 0.06,
      volume: 0.3,
    },
  ],
}

// ---------------------------------------------------------------------------
// Helper: play a single tone on a given AudioContext
// ---------------------------------------------------------------------------

function playTone(
  ctx: AudioContext,
  params: ToneParams,
  masterGain: GainNode,
  startOffset: number = 0,
): void {
  const now = ctx.currentTime + startOffset

  const osc = ctx.createOscillator()
  const env = ctx.createGain()

  osc.type = params.type
  osc.frequency.setValueAtTime(params.frequency, now)

  // ADSR-like envelope: attack -> sustain -> decay
  env.gain.setValueAtTime(0, now)
  env.gain.linearRampToValueAtTime(params.volume, now + params.attack)
  env.gain.setValueAtTime(params.volume, now + params.duration - params.decay)
  env.gain.linearRampToValueAtTime(0, now + params.duration)

  osc.connect(env)
  env.connect(masterGain)

  osc.start(now)
  osc.stop(now + params.duration + 0.01)
}

// ---------------------------------------------------------------------------
// Hook implementation
// ---------------------------------------------------------------------------

export function useInstrumentSounds(
  options: UseInstrumentSoundsOptions = {},
): InstrumentSoundsState {
  const {
    volume: initialVolume = 0.3,
    muted: initialMuted = false,
    enabledSounds: initialEnabledSounds,
  } = options

  const [volume, setVolume] = useState(initialVolume)
  const [muted, setMuted] = useState(initialMuted)
  const [initialized, setInitialized] = useState(false)

  // Refs for audio context and nodes (persist across renders)
  const ctxRef = useRef<AudioContext | null>(null)
  const masterGainRef = useRef<GainNode | null>(null)
  const enabledSoundsRef = useRef(initialEnabledSounds)
  enabledSoundsRef.current = initialEnabledSounds

  // Active loop state
  const activeLoopsRef = useRef<Map<string, { stop: () => void }>>(new Map())

  // ---------------------------------------------------------------------------
  // Initialize AudioContext on first user interaction
  // ---------------------------------------------------------------------------

  const ensureContext = useCallback((): AudioContext | null => {
    if (ctxRef.current) {
      // Resume if suspended (browser autoplay policy)
      if (ctxRef.current.state === "suspended") {
        ctxRef.current.resume()
      }
      return ctxRef.current
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      if (!AudioCtx) return null

      const ctx = new AudioCtx()
      const master = ctx.createGain()
      master.gain.setValueAtTime(muted ? 0 : volume, ctx.currentTime)
      master.connect(ctx.destination)

      ctxRef.current = ctx
      masterGainRef.current = master
      setInitialized(true)

      return ctx
    } catch {
      console.warn("Web Audio API not available")
      return null
    }
  }, [muted, volume])

  // ---------------------------------------------------------------------------
  // Update master gain when volume or muted changes
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (masterGainRef.current && ctxRef.current) {
      const targetGain = muted ? 0 : volume
      masterGainRef.current.gain.setTargetAtTime(
        targetGain,
        ctxRef.current.currentTime,
        0.02,
      )
    }
  }, [volume, muted])

  // ---------------------------------------------------------------------------
  // Cleanup on unmount
  // ---------------------------------------------------------------------------

  useEffect(() => {
    return () => {
      // Stop all loops
      activeLoopsRef.current.forEach((loop) => loop.stop())
      activeLoopsRef.current.clear()

      // Close context
      if (ctxRef.current) {
        ctxRef.current.close()
        ctxRef.current = null
      }
    }
  }, [])

  // ---------------------------------------------------------------------------
  // Play a one-shot sound
  // ---------------------------------------------------------------------------

  const play = useCallback(
    (type: InstrumentSoundType) => {
      // Check if this sound type is enabled
      if (enabledSoundsRef.current && enabledSoundsRef.current[type] === false) {
        return
      }

      const ctx = ensureContext()
      if (!ctx || !masterGainRef.current) return

      const params = SOUND_PARAMS[type]
      if (Array.isArray(params)) {
        // Sequential multi-tone sound
        let offset = 0
        for (const tone of params) {
          playTone(ctx, tone, masterGainRef.current, offset)
          offset += tone.duration * 0.8 // Slight overlap for smoothness
        }
      } else {
        playTone(ctx, params, masterGainRef.current)
      }
    },
    [ensureContext],
  )

  // ---------------------------------------------------------------------------
  // Start a looping sound
  // ---------------------------------------------------------------------------

  const startLoop = useCallback(
    (type: "alarm" | "coupling-lost") => {
      // Don't start if already looping
      if (activeLoopsRef.current.has(type)) return

      if (enabledSoundsRef.current && enabledSoundsRef.current[type] === false) {
        return
      }

      const ctx = ensureContext()
      if (!ctx || !masterGainRef.current) return

      let stopped = false
      let timeoutId: ReturnType<typeof setTimeout> | null = null

      function scheduleNext() {
        if (stopped) return

        if (type === "alarm") {
          // Two-tone siren: alternate 880 Hz and 660 Hz
          const master = masterGainRef.current!
          const alarmCtx = ctxRef.current!

          // Tone 1
          const osc1 = alarmCtx.createOscillator()
          const env1 = alarmCtx.createGain()
          osc1.type = "square"
          osc1.frequency.setValueAtTime(880, alarmCtx.currentTime)
          env1.gain.setValueAtTime(0, alarmCtx.currentTime)
          env1.gain.linearRampToValueAtTime(0.4, alarmCtx.currentTime + 0.01)
          env1.gain.setValueAtTime(0.4, alarmCtx.currentTime + 0.25)
          env1.gain.linearRampToValueAtTime(0, alarmCtx.currentTime + 0.3)
          osc1.connect(env1)
          env1.connect(master)
          osc1.start(alarmCtx.currentTime)
          osc1.stop(alarmCtx.currentTime + 0.31)

          // Tone 2 (offset by 0.3s)
          const osc2 = alarmCtx.createOscillator()
          const env2 = alarmCtx.createGain()
          osc2.type = "square"
          osc2.frequency.setValueAtTime(660, alarmCtx.currentTime + 0.3)
          env2.gain.setValueAtTime(0, alarmCtx.currentTime + 0.3)
          env2.gain.linearRampToValueAtTime(0.4, alarmCtx.currentTime + 0.31)
          env2.gain.setValueAtTime(0.4, alarmCtx.currentTime + 0.55)
          env2.gain.linearRampToValueAtTime(0, alarmCtx.currentTime + 0.6)
          osc2.connect(env2)
          env2.connect(master)
          osc2.start(alarmCtx.currentTime + 0.3)
          osc2.stop(alarmCtx.currentTime + 0.61)

          // Schedule next cycle
          timeoutId = setTimeout(scheduleNext, 700)
        }

        if (type === "coupling-lost") {
          // Intermittent beep pattern: beep-beep-pause
          const master = masterGainRef.current!
          const clCtx = ctxRef.current!

          for (let i = 0; i < 2; i++) {
            const offset = i * 0.15
            const osc = clCtx.createOscillator()
            const env = clCtx.createGain()
            osc.type = "sine"
            osc.frequency.setValueAtTime(1200, clCtx.currentTime + offset)
            env.gain.setValueAtTime(0, clCtx.currentTime + offset)
            env.gain.linearRampToValueAtTime(
              0.3,
              clCtx.currentTime + offset + 0.005,
            )
            env.gain.setValueAtTime(
              0.3,
              clCtx.currentTime + offset + 0.07,
            )
            env.gain.linearRampToValueAtTime(
              0,
              clCtx.currentTime + offset + 0.1,
            )
            osc.connect(env)
            env.connect(master)
            osc.start(clCtx.currentTime + offset)
            osc.stop(clCtx.currentTime + offset + 0.11)
          }

          // Schedule next cycle after pause
          timeoutId = setTimeout(scheduleNext, 800)
        }
      }

      scheduleNext()

      activeLoopsRef.current.set(type, {
        stop: () => {
          stopped = true
          if (timeoutId !== null) clearTimeout(timeoutId)
        },
      })
    },
    [ensureContext],
  )

  // ---------------------------------------------------------------------------
  // Stop a looping sound
  // ---------------------------------------------------------------------------

  const stopLoop = useCallback((type: "alarm" | "coupling-lost") => {
    const loop = activeLoopsRef.current.get(type)
    if (loop) {
      loop.stop()
      activeLoopsRef.current.delete(type)
    }
  }, [])

  // ---------------------------------------------------------------------------
  // Stop all sounds
  // ---------------------------------------------------------------------------

  const stopAll = useCallback(() => {
    activeLoopsRef.current.forEach((loop) => loop.stop())
    activeLoopsRef.current.clear()
  }, [])

  return {
    play,
    startLoop,
    stopLoop,
    stopAll,
    volume,
    setVolume,
    muted,
    setMuted,
    initialized,
  }
}
