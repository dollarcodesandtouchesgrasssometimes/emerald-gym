import { useEffect } from 'react'
import { createStore } from '@/store/create-store'

/**
 * Rest countdown with start, pause, resume, reset and ±15 s.
 *
 * The state lives in a module-level store (not component state), so a running rest keeps
 * counting while the member moves between workout screens. Time is measured against
 * Date.now() end points, so it stays accurate when the browser throttles timers.
 */
interface TimerState {
  duration: number
  /** Seconds left when paused; ignored while running. */
  pausedRemaining: number
  /** Epoch ms when the rest ends, or null when paused/idle. */
  endsAt: number | null
  /** Re-render tick while running. */
  now: number
}

const timerStore = createStore<TimerState>(() => ({ duration: 0, pausedRemaining: 0, endsAt: null, now: Date.now() }))

let interval: number | undefined

function remainingOf(state: TimerState): number {
  return state.endsAt === null ? state.pausedRemaining : Math.max(0, (state.endsAt - state.now) / 1000)
}

function tick() {
  const state = timerStore.get()
  if (state.endsAt === null) return stopTicking()
  const now = Date.now()
  if (now >= state.endsAt) {
    timerStore.set({ ...state, endsAt: null, pausedRemaining: 0, now })
    stopTicking()
    // Completion feedback on phones that support it; the bar also shows "Rest over".
    navigator.vibrate?.(200)
    return
  }
  timerStore.set({ ...state, now })
}

function startTicking() {
  if (interval === undefined) interval = window.setInterval(tick, 250)
}

function stopTicking() {
  window.clearInterval(interval)
  interval = undefined
}

export const restTimer = {
  start(seconds: number) {
    const now = Date.now()
    timerStore.set({ duration: seconds, pausedRemaining: seconds, endsAt: seconds > 0 ? now + seconds * 1000 : null, now })
    if (seconds > 0) startTicking()
  },
  pause() {
    const state = timerStore.get()
    if (state.endsAt === null) return
    timerStore.set({ ...state, pausedRemaining: remainingOf({ ...state, now: Date.now() }), endsAt: null })
    stopTicking()
  },
  resume() {
    const state = timerStore.get()
    if (state.endsAt !== null || state.pausedRemaining <= 0) return
    const now = Date.now()
    timerStore.set({ ...state, endsAt: now + state.pausedRemaining * 1000, now })
    startTicking()
  },
  reset() {
    const state = timerStore.get()
    timerStore.set({ ...state, pausedRemaining: state.duration, endsAt: null })
    stopTicking()
  },
  adjust(delta: number) {
    const state = timerStore.get()
    const now = Date.now()
    const next = Math.max(0, remainingOf({ ...state, now }) + delta)
    timerStore.set({ ...state, duration: Math.max(state.duration, next), pausedRemaining: next, endsAt: state.endsAt === null ? null : now + next * 1000, now })
  },
  close() {
    timerStore.set({ duration: 0, pausedRemaining: 0, endsAt: null, now: Date.now() })
    stopTicking()
  },
}

export function useRestTimer() {
  const state = timerStore.useStore()
  // Restart ticking if the page was reopened while a rest was running.
  useEffect(() => {
    if (timerStore.get().endsAt !== null) startTicking()
  }, [])
  return {
    duration: state.duration,
    remaining: remainingOf(state),
    running: state.endsAt !== null,
    isVisible: state.duration > 0,
    ...restTimer,
  }
}

export type RestTimerState = ReturnType<typeof useRestTimer>
