import {DutchApiError, DutchTimeoutError} from '#/features/news/dutch/errors'
import {isNewsAccessError, retryNewsRead} from '../errors'

describe('news API errors', () => {
  it('tells a refused account server (403) from other errors', () => {
    expect(isNewsAccessError(new DutchApiError(403, '/api/threads'))).toBe(true)
    expect(isNewsAccessError(new DutchApiError(500, '/api/threads'))).toBe(
      false,
    )
    expect(isNewsAccessError(new Error('offline'))).toBe(false)
  })

  it('does not retry a refusal, a rejected request or a missing key', () => {
    expect(retryNewsRead(0, new DutchApiError(400, '/x'))).toBe(false)
    expect(retryNewsRead(0, new DutchApiError(403, '/x'))).toBe(false)
    expect(retryNewsRead(0, new DutchApiError(404, '/x'))).toBe(false)
    expect(retryNewsRead(0, new DutchApiError(503, '/x'))).toBe(true)
    expect(retryNewsRead(2, new Error('offline'))).toBe(false)
  })

  it('does not retry a read that timed out', () => {
    expect(retryNewsRead(0, new DutchTimeoutError('slow'))).toBe(false)
  })
})
