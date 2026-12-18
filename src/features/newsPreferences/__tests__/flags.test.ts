import {Nux} from '#/state/queries/nuxs/definitions'
import {parseAppNux, serializeAppNux} from '#/state/queries/nuxs/util'
import {
  onboardedFromNuxs,
  setupNux,
  welcomedFromNuxs,
  welcomeNux,
} from '../flags'

describe('news setup and welcome flags', () => {
  it('reads an account that never ran setup as not onboarded', () => {
    expect(onboardedFromNuxs([])).toBeUndefined()
    expect(welcomedFromNuxs([])).toBeUndefined()
  })

  it('reads how setup ended', () => {
    expect(onboardedFromNuxs([setupNux('done')])).toBe('done')
    expect(onboardedFromNuxs([setupNux('skipped')])).toBe('skipped')
  })

  it('reads a setup flag without its data as done', () => {
    expect(
      onboardedFromNuxs([
        {id: Nux.NewsSetup, completed: true, data: undefined},
      ]),
    ).toBe('done')
  })

  it('ignores a setup flag that is not completed', () => {
    expect(onboardedFromNuxs([{...setupNux('done'), completed: false}])).toBe(
      undefined,
    )
  })

  it('owes the welcome once setup ran, until it is seen', () => {
    expect(welcomedFromNuxs([setupNux('done')])).toBe(false)
    expect(welcomedFromNuxs([setupNux('done'), welcomeNux()])).toBe(true)
  })

  it('gives no welcome to a reader who never ran setup', () => {
    expect(welcomedFromNuxs([welcomeNux()])).toBeUndefined()
  })

  it('round-trips through the account preference format', () => {
    for (const nux of [setupNux('skipped'), welcomeNux()]) {
      expect(parseAppNux(serializeAppNux(nux))).toEqual(nux)
    }
  })
})
