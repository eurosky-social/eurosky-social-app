import {type AppNux} from '#/state/queries/nuxs/definitions'
import {makeDefaultNewsFeedPrefs} from '#/features/newsFeed/state/prefs'
import {type AccountPrefsState, decideNewsFirstRun} from '../firstRun'
import {setupNux, welcomeNux} from '../flags'

jest.mock('#/state/session', () => ({}))
jest.mock('#/state/queries/preferences', () => ({}))

const pending: AccountPrefsState = {status: 'pending'}
const failed: AccountPrefsState = {status: 'error'}
const answered = (
  prefs: ReturnType<typeof makeDefaultNewsFeedPrefs> | null,
  nuxs: AppNux[] = [],
): AccountPrefsState => ({status: 'success', prefs, nuxs})
const reader = {signedIn: true, justSignedUp: false, onDevice: undefined}

describe('news first run', () => {
  it('never shows setup to a reader who is not signed in', () => {
    expect(
      decideNewsFirstRun({
        ...reader,
        signedIn: false,
        justSignedUp: true,
        accountPrefs: answered(null),
      }),
    ).toBe('app')
  })

  it('shows setup to an account with no news prefs at all', () => {
    expect(decideNewsFirstRun({...reader, accountPrefs: answered(null)})).toBe(
      'setup',
    )
  })

  it('shows setup when only the news feed has written prefs', () => {
    const prefs = {...makeDefaultNewsFeedPrefs(), topics: ['tech']}
    expect(decideNewsFirstRun({...reader, accountPrefs: answered(prefs)})).toBe(
      'setup',
    )
  })

  it('shows setup again to a reader who left before the end', () => {
    const prefs = {...makeDefaultNewsFeedPrefs(), places: ['nl'], name: 'Ana'}
    expect(decideNewsFirstRun({...reader, accountPrefs: answered(prefs)})).toBe(
      'setup',
    )
  })

  it('remembers on the account that setup ran, finished or skipped', () => {
    for (const ended of ['done', 'skipped'] as const) {
      expect(
        decideNewsFirstRun({
          ...reader,
          justSignedUp: true,
          accountPrefs: answered(makeDefaultNewsFeedPrefs(), [setupNux(ended)]),
        }),
      ).toBe('app')
    }
  })

  it('trusts the setup flag even when the account holds no news prefs', () => {
    expect(
      decideNewsFirstRun({
        ...reader,
        accountPrefs: answered(null, [setupNux('skipped')]),
      }),
    ).toBe('app')
  })

  it('does not take the welcome flag alone as setup having run', () => {
    expect(
      decideNewsFirstRun({
        ...reader,
        accountPrefs: answered(null, [welcomeNux()]),
      }),
    ).toBe('setup')
  })

  it('counts the old onboarded field until it is moved to the flag', () => {
    for (const onboarded of ['done', 'skipped'] as const) {
      const prefs = {...makeDefaultNewsFeedPrefs(), onboarded}
      expect(
        decideNewsFirstRun({...reader, accountPrefs: answered(prefs)}),
      ).toBe('app')
    }
  })

  it('follows the account over this device once the account answers', () => {
    const reset = {...makeDefaultNewsFeedPrefs(), places: []}
    expect(
      decideNewsFirstRun({
        ...reader,
        onDevice: 'done',
        accountPrefs: answered(reset),
      }),
    ).toBe('setup')
  })

  it('trusts this device when the account holds none of its choices yet', () => {
    expect(
      decideNewsFirstRun({
        ...reader,
        onDevice: 'done',
        accountPrefs: answered(null),
      }),
    ).toBe('app')
  })

  it('opens setup straight after sign-up, before the account answers', () => {
    expect(
      decideNewsFirstRun({
        ...reader,
        justSignedUp: true,
        accountPrefs: pending,
      }),
    ).toBe('setup')
  })

  it('waits for the account when this device knows nothing', () => {
    expect(decideNewsFirstRun({...reader, accountPrefs: pending})).toBe('wait')
    expect(
      decideNewsFirstRun({...reader, onDevice: 'done', accountPrefs: pending}),
    ).toBe('app')
  })

  it('opens the app when the account cannot be read', () => {
    expect(decideNewsFirstRun({...reader, accountPrefs: failed})).toBe('app')
    expect(
      decideNewsFirstRun({...reader, justSignedUp: true, accountPrefs: failed}),
    ).toBe('setup')
  })
})
