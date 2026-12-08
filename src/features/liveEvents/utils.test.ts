import {getLiveEventFeedUri} from '#/features/liveEvents/utils'

describe('getLiveEventFeedUri', () => {
  it('turns an app feed link into the feed generator URI', () => {
    expect(
      getLiveEventFeedUri(
        'https://bsky.app/profile/did:plc:z72i7hdynmk6r22z27h6tvur/feed/whats-hot',
      ),
    ).toBe(
      'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot',
    )
  })

  it.each([
    'https://bsky.app/profile/<handle>/feed/<rkey>',
    'https://bsky.app/profile/alice.test',
    'https://example.com/profile/alice.test/feed/news',
    'not a url',
  ])('rejects %s', url => {
    expect(getLiveEventFeedUri(url)).toBeUndefined()
  })
})
