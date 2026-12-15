import {parseMediaTimeParam} from './record'

/**
 * On a wide web window, a video's screen (`PostVideo`) and a moment's screen
 * (`PostMoment`) show the same two columns (`WideVideoMoments`). Its panel
 * switches between the video's moments and one moment without changing
 * screens, so the video keeps playing. The screens' `panel` parameter says
 * what the panel shows: a moment, by the second it was opened at, or
 * {@link PANEL_ALL}. The address follows it ({@link panelAddress}), so the
 * open moment can be shared and reloaded.
 */
export const PANEL_ALL = 'all'

type VideoScreen = 'PostVideo' | 'PostMoment'

/**
 * The second of the moment a wide video screen's panel shows, or undefined
 * when it shows all of the video's moments. Until the panel changes, that is
 * the moment at a moment's address, and all moments at the video's.
 */
export function panelMomentSeconds(
  screen: VideoScreen,
  params: {t?: string; panel?: string},
): number | undefined {
  if (params.panel !== undefined) return parseMediaTimeParam(params.panel)
  return screen === 'PostMoment'
    ? (parseMediaTimeParam(params.t) ?? 0)
    : undefined
}

/**
 * The screen and parameters to build a video screen's address from, once its
 * panel changed: the moment's own address while the panel shows a moment,
 * else the video's. Undefined for other screens and before the panel
 * changed, whose address is built as usual.
 */
export function panelAddress(
  screen: string,
  params: object | undefined,
):
  | {name: 'PostMoment'; params: {name: string; rkey: string; t: string}}
  | {name: 'PostVideo'; params: {name: string; rkey: string}}
  | undefined {
  if (screen !== 'PostVideo' && screen !== 'PostMoment') return undefined
  const {name, rkey, panel} = (params ?? {}) as {
    name?: unknown
    rkey?: unknown
    panel?: unknown
  }
  if (
    typeof name !== 'string' ||
    typeof rkey !== 'string' ||
    typeof panel !== 'string'
  ) {
    return undefined
  }
  const seconds = parseMediaTimeParam(panel)
  return seconds === undefined
    ? {name: 'PostVideo', params: {name, rkey}}
    : {name: 'PostMoment', params: {name, rkey, t: String(seconds)}}
}
