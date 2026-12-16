import {DEFAULT_TILE_ASPECT_RATIO} from './constants'
import {type TileSizing} from './sizing'

/** Where a mini's window is on the page, in CSS pixels. */
export type WindowBox = {x: number; y: number; width: number; height: number}
export type Viewport = {width: number; height: number}

/** The bar at the top of a window: its name and its buttons. */
export const WINDOW_BAR = 44
/**
 * How much of the page's width and height a window may take, however it gets
 * its size. It never covers the page, so that mu is always there around it: a
 * mini made to look like mu itself, or like the desktop, is then plainly a
 * window inside mu. It is there for safety, next to the check on a mini's
 * author, and is not a matter of looks.
 */
export const MAX_SHARE = 0.85
/** How much larger than it asks to be a mini may start out. */
const MAX_SCALE = 1.6
const MIN_WIDTH = 280
const MIN_HEIGHT = 200 + WINDOW_BAR
/** How much of a window has to stay on the page, to take hold of it. */
const KEEP_IN_VIEW = 80

/** The largest a window may be, on a page of this size. */
function largest(viewport: Viewport) {
  return {
    width: Math.max(MIN_WIDTH, Math.floor(viewport.width * MAX_SHARE)),
    height: Math.max(MIN_HEIGHT, Math.floor(viewport.height * MAX_SHARE)),
  }
}

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value))

/**
 * The window a mini first gets: as large as the page has room for, in the
 * shape its manifest asks for, up to a point (`MAX_SCALE`), in the middle.
 * A mini that asks for more height than there is keeps its width, and is
 * scrolled.
 */
export function firstWindow(
  sizing: TileSizing | undefined,
  viewport: Viewport,
): WindowBox {
  const max = largest(viewport)
  const roomWide = max.width
  const roomHigh = max.height - WINDOW_BAR
  const wantWidth = sizing?.width ?? 640
  const wantHeight = sizing?.height ?? wantWidth / DEFAULT_TILE_ASPECT_RATIO
  const scale = Math.min(roomWide / wantWidth, roomHigh / wantHeight, MAX_SCALE)
  const width = Math.round(
    Math.min(
      Math.max(wantWidth * scale, wantWidth, MIN_WIDTH),
      sizing?.maxWidth ?? Infinity,
      roomWide,
    ),
  )
  const height = Math.round(
    Math.min((width * wantHeight) / wantWidth, roomHigh) + WINDOW_BAR,
  )
  return centred({width, height}, viewport)
}

/** A window made as large as one may be, in the middle of the page. */
export function largestWindow(viewport: Viewport): WindowBox {
  return centred(largest(viewport), viewport)
}

function centred(size: Viewport, viewport: Viewport): WindowBox {
  return {
    x: Math.round((viewport.width - size.width) / 2),
    y: Math.round((viewport.height - size.height) / 2),
    ...size,
  }
}

/** A window moved by its bar, which always stays where it can be reached. */
export function moveWindow(
  box: WindowBox,
  dx: number,
  dy: number,
  viewport: Viewport,
): WindowBox {
  return {
    ...box,
    x: clamp(
      box.x + dx,
      KEEP_IN_VIEW - box.width,
      viewport.width - KEEP_IN_VIEW,
    ),
    y: clamp(box.y + dy, 0, Math.max(0, viewport.height - WINDOW_BAR)),
  }
}

/**
 * A window resized by its lower right corner, up to the edges of the page and
 * the largest size.
 */
export function resizeWindow(
  box: WindowBox,
  dx: number,
  dy: number,
  viewport: Viewport,
): WindowBox {
  const max = largest(viewport)
  return {
    ...box,
    width: clamp(
      box.width + dx,
      MIN_WIDTH,
      Math.max(MIN_WIDTH, Math.min(max.width, viewport.width - box.x)),
    ),
    height: clamp(
      box.height + dy,
      MIN_HEIGHT,
      Math.max(MIN_HEIGHT, Math.min(max.height, viewport.height - box.y)),
    ),
  }
}

/** The same window once the page has become smaller: still in it, still usable. */
export function fitWindow(box: WindowBox, viewport: Viewport): WindowBox {
  const max = largest(viewport)
  const width = Math.min(box.width, max.width)
  const height = Math.min(box.height, max.height)
  const fitted = moveWindow({...box, width, height}, 0, 0, viewport)
  const same = (Object.keys(box) as (keyof WindowBox)[]).every(
    key => box[key] === fitted[key],
  )
  return same ? box : fitted
}
