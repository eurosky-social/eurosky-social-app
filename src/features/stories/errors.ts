import {DutchApiError, DutchTimeoutError} from '#/features/news/dutch/errors'

/**
 * The news service refuses a signed-in reader whose account is hosted on a
 * server it does not accept, with HTTP 403. Screens say so specifically,
 * rather than showing a generic error.
 */
export function isNewsAccessError(error: unknown): boolean {
  return error instanceof DutchApiError && error.status === 403
}

/** Not found (404): a key never served, or an address the service lacks. */
export function isNewsNotFoundError(error: unknown): boolean {
  return error instanceof DutchApiError && error.status === 404
}

/** A request the service rejected as malformed (400). */
export function isNewsBadRequestError(error: unknown): boolean {
  return error instanceof DutchApiError && error.status === 400
}

/**
 * Retry a failed read twice, but not one the service refused, rejected or
 * does not have: asking again changes nothing. Nor one that timed out: the
 * service is still working on it, and asking again only adds to the load
 * that made it slow.
 */
export function retryNewsRead(failureCount: number, error: unknown): boolean {
  return (
    !(error instanceof DutchTimeoutError) &&
    !isNewsAccessError(error) &&
    !isNewsNotFoundError(error) &&
    !isNewsBadRequestError(error) &&
    failureCount < 2
  )
}
