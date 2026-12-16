/** A non-OK answer from the Dutch API, by status, for callers that tell them apart. */
export class DutchApiError extends Error {
  status: number
  /** The service's own reason, such as which query parameter is malformed. */
  detail?: string
  constructor(status: number, url: string, detail?: string) {
    super(`Dutch API ${status} for ${url}${detail ? `: ${detail}` : ''}`)
    this.status = status
    this.detail = detail
  }
}

/** A step of a news service read that took longer than its limit. */
export class DutchTimeoutError extends Error {}
