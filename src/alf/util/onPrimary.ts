import {type Theme} from '@bsky.app/alf'

import {contrastRatio} from '#/alf/util/colorGeneration'

const INK = '#000000'
const PAPER = '#FFFFFF'
const cache = new Map<string, string>()

/**
 * The color for text and icons drawn on top of an accent fill
 * (`t.palette.primary_500`): black on a light accent such as yellow, white on
 * a dark one. Use it instead of a hard-coded white so every accent family
 * stays legible.
 */
export function onPrimary(t: Theme): string {
  const fill = t.palette.primary_500
  let color = cache.get(fill)
  if (!color) {
    const vsInk = contrastRatio(fill, INK) ?? 0
    const vsPaper = contrastRatio(fill, PAPER) ?? 0
    color = vsInk >= vsPaper ? INK : PAPER
    cache.set(fill, color)
  }
  return color
}
