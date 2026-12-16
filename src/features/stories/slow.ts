import {useEffect, useState} from 'react'

/** How long a page waits for stories before it says the service is slow. */
const SLOW_AFTER_MS = 5_000

/**
 * True once `waiting` has stayed true for a while, so a page can say the
 * news service is slow rather than look stuck.
 */
export function useSlow(waiting: boolean, afterMs = SLOW_AFTER_MS): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setSlow(true), afterMs)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [waiting, afterMs])
  return waiting && slow
}

/**
 * True once `waiting` has stayed true for `afterMs`, and from then on, so a
 * page can stop waiting on something slow and never go back to waiting.
 */
export function useWaitedTooLong(waiting: boolean, afterMs: number): boolean {
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (!waiting || waited) return
    const timer = setTimeout(() => setWaited(true), afterMs)
    return () => clearTimeout(timer)
  }, [waiting, waited, afterMs])
  return waited
}
