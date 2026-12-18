/** What the browser or phone allows, read without asking. */
export type Permission = 'granted' | 'denied' | 'prompt' | 'unknown'

/** The outcome of asking the browser or phone for the position. */
export type PositionResult =
  | {
      status: 'found'
      lat: number
      lon: number
      /** Metres. */
      accuracy?: number
    }
  /** Refused: the browser or phone will not give it without a settings change. */
  | {status: 'denied'}
  /** The question was closed without an answer. */
  | {status: 'dismissed'}
  | {status: 'timeout'}
  /** Allowed, but the device could not find where it is. */
  | {status: 'unavailable'}
  /** This browser or page cannot give a location. */
  | {status: 'unsupported'}
