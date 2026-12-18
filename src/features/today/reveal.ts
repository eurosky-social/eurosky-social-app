/**
 * Whether Today should open with the “ready” reveal and confetti. Only the
 * end of setup asks for it, and Today takes it once, so a reload, a return
 * visit or a second tab never plays it again. Kept in memory on purpose:
 * nothing about it should outlive the moment setup finishes.
 */
let pending = false

/** Called by setup as it hands over to Today. */
export function requestReveal() {
  pending = true
}

/**
 * Whether a reveal is waiting. Reading does not clear it, because React may
 * run a state initializer twice; Today clears it once mounted.
 */
export function revealPending() {
  return pending
}

/** Today has shown the reveal, or chosen not to. */
export function clearReveal() {
  pending = false
}
