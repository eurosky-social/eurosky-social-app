/**
 * Where the reader is, as they shared it from their browser or phone. Kept on
 * this device only, one for each account signed in on it, and never saved to
 * the account or sent anywhere. It is used for the weather and to suggest a
 * place in "Where do you want news from?", nothing else.
 */
export type SharedLocation = {
  /** Degrees, as the device gave them. */
  lat: number
  lon: number
  /** How far off the position may be, in metres, as the device gave it. */
  accuracy?: number
  /**
   * The country it is in, lower-case ISO 3166-1 alpha-2, from the nearest
   * town in the town list. Undefined when no town is near enough to tell.
   */
  country?: string
  /** When the reader shared it, in ms since the epoch. */
  sharedAt: number
  /** When it was last found again, in ms since the epoch. */
  updatedAt: number
}

/**
 * What the app can say about the reader's location right now.
 *
 * - `unsupported`: this browser or page cannot give a location (no
 *   geolocation, or not a secure page), so nothing offers it.
 * - `checking`: reading what the browser allows, on open.
 * - `none`: nothing shared. `note` says why, when there is something to say.
 * - `asking`: the browser or phone is asking, or finding the position.
 * - `blocked`: the browser or phone refuses to give Mu News a location.
 *   `turnedOff` when a shared location was forgotten because of it.
 * - `shared`: the reader shared it.
 */
export type NewsLocation =
  | {status: 'unsupported'}
  | {status: 'checking'}
  | {status: 'none'; note?: NoLocationNote}
  | {status: 'asking'}
  | {status: 'blocked'; turnedOff?: boolean}
  | {status: 'shared'; location: SharedLocation}

/**
 * Why nothing is shared, when it is worth saying:
 * - `removed`: the reader removed it.
 * - `turnedOff`: the browser stopped allowing it, so it was forgotten.
 * - `noAnswer`: the browser's question was closed, or not answered in time.
 * - `unavailable`: the device could not find where it is.
 */
export type NoLocationNote =
  'removed' | 'turnedOff' | 'noAnswer' | 'unavailable'
