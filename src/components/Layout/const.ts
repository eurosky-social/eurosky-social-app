import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'

export const SCROLLBAR_OFFSET =
  'calc(-1 * var(--removed-body-scroll-bar-size, 0px) / 2)' as `${number}%`
export const SCROLLBAR_OFFSET_POSITIVE =
  'calc(var(--removed-body-scroll-bar-size, 0px) / 2)' as `${number}%`

/**
 * Useful for visually aligning icons within header buttons with the elements
 * below them on the screen. Apply positively or negatively depending on side
 * of the screen you're on.
 */
export const BUTTON_VISUAL_ALIGNMENT_OFFSET = 3

/**
 * Corresponds to the width of a small square or round button
 */
export const HEADER_SLOT_SIZE = 33

/**
 * How far to shift the center column when in the tablet breakpoint
 */
export const CENTER_COLUMN_OFFSET = -105

/**
 * How wide the center column is.
 *
 * EUROSKY: wider in the experimental web build, where the side menu sits at
 * the window's edge and leaves the room (`#/features/experimentalWeb/shell`).
 */
export const CENTER_COLUMN_WIDTH = EXPERIMENTAL_WEB_ENABLED ? 720 : 600

/**
 * Where something that sticks to the top of the window stops.
 *
 * EUROSKY: in the experimental web build a bar can run across the top of the
 * window, and what sticks stops under it. The bar says how far down that is
 * in a CSS variable while it is on the page, so this is 0 without it. The
 * value is a length in CSS and is only typed as the number it is elsewhere.
 */
export const STICKY_TOP: number = EXPERIMENTAL_WEB_ENABLED
  ? ('var(--shell-top, 0px)' as unknown as number)
  : 0

/** `STICKY_TOP` and so many pixels further down. */
export function stickyTopPlus(px: number): number {
  return EXPERIMENTAL_WEB_ENABLED
    ? (`calc(var(--shell-top, 0px) + ${px}px)` as unknown as number)
    : px
}

/**
 * The height of the window under whatever is fixed to its top, as a CSS
 * length: the whole of it, less the experimental web build's top bar.
 */
export const VIEWPORT_HEIGHT = EXPERIMENTAL_WEB_ENABLED
  ? 'calc(100dvh - var(--shell-top, 0px))'
  : '100dvh'
