import JSConfetti from 'js-confetti'

import {ACCENTS} from '#/config/brand-theme'

/** Pieces are drawn at this radius, in CSS pixels. */
const RADIUS = 8
const PIECES = 500

/**
 * A burst of confetti from both sides of the window, in every accent colour
 * the app offers. It draws on its own canvas above everything, the reveal
 * curtain included, and removes the canvas once the last piece has fallen.
 */
export function celebrate() {
  const canvas = document.createElement('canvas')
  Object.assign(canvas.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    zIndex: '10001',
    pointerEvents: 'none',
  })
  canvas.setAttribute('aria-hidden', 'true')
  document.body.appendChild(canvas)
  const confetti = new JSConfetti({canvas})
  void confetti
    .addConfetti({
      confettiColors: Object.values(ACCENTS).map(ramp => ramp.primary_500),
      confettiRadius: RADIUS,
      confettiNumber: PIECES,
    })
    .finally(() => confetti.destroyCanvas())
}
