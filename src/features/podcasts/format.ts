/** Seconds as a clock: `4:07`, `1:02:03`. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Whole minutes in a length of time, never less than one. */
export function wholeMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60))
}

/** A playback rate as shown on its button: `1×`, `1.5×`. */
export function formatRate(rate: number): string {
  return `${Number(rate.toFixed(2))}×`
}

/**
 * How far through an episode a position is, from 0 to 1. Zero when the
 * length is not known.
 */
export function fraction(
  position: number,
  duration: number | undefined,
): number {
  if (!duration || duration <= 0) return 0
  return Math.max(0, Math.min(1, position / duration))
}
