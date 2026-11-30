import {describe, expect, it, jest} from '@jest/globals'

jest.mock('../config', () => ({PODCAST_ANCHOR_DID: 'did:plc:anchor'}))

const {
  anchorRkey,
  episodeAnchorRkey,
  episodeAnchorUri,
  isPodcastAnchorUri,
  readEpisodeRef,
  // Required after the mock above, which an import would run ahead of.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
} = require('../moments/anchor') as typeof import('../moments/anchor')

describe('episodeAnchorRkey', () => {
  /*
   * The same three answers come out of `services/podcasts/dev-proxy.mjs`,
   * which writes the posts. If these change, comments on every episode
   * already discussed are orphaned.
   */
  it('gives the keys the anchor service gives', () => {
    expect(
      episodeAnchorRkey('https://feeds.example.eu/show.xml', 'guid-1'),
    ).toBe('3kqwmgzoxvuij')
    expect(
      episodeAnchorRkey(
        'https://www.tagesschau.de/multimedia/sendung/tagesschau_20_uhr/podcast-ts2000-video-100~podcast.xml',
        'https://media.tagesschau.de/video/2026/1128/TV-20261128-2015-0600.webxl.h264.mp4',
      ),
    ).toBe('3kyaqfo2cadng')
    expect(episodeAnchorRkey('https://a.example.eu/f', 'Ünïcödé — guid')).toBe(
      '3l4jbhe4oalss',
    )
  })

  it('gives valid record keys for posts, different per episode', () => {
    const keys = new Set<string>()
    for (let i = 0; i < 2000; i++) {
      const key = episodeAnchorRkey(
        'https://feeds.example.eu/show.xml',
        `e${i}`,
      )
      expect(key).toMatch(
        /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/,
      )
      keys.add(key)
    }
    expect(keys.size).toBe(2000)
  })
})

describe('anchor addresses', () => {
  const uri = 'at://did:plc:anchor/app.bsky.feed.post/3kqwmgzoxvuij'

  it('names an episode’s post under the anchor account', () => {
    expect(
      episodeAnchorUri('https://feeds.example.eu/show.xml', 'guid-1'),
    ).toBe(uri)
  })

  it('tells the anchor account’s posts from anyone else’s', () => {
    expect(isPodcastAnchorUri(uri)).toBe(true)
    expect(anchorRkey(uri)).toBe('3kqwmgzoxvuij')
    expect(
      isPodcastAnchorUri('at://did:plc:other/app.bsky.feed.post/3kqwmgzoxvuij'),
    ).toBe(false)
    expect(
      isPodcastAnchorUri(
        'at://did:plc:anchor/app.bsky.feed.like/3kqwmgzoxvuij',
      ),
    ).toBe(false)
    expect(isPodcastAnchorUri(undefined)).toBe(false)
  })
})

describe('readEpisodeRef', () => {
  it('reads which episode a post is for', () => {
    expect(
      readEpisodeRef({
        text: 'Show: Episode',
        'network.eurosky.podcastEpisode': {
          feedUrl: 'https://feeds.example.eu/show.xml',
          guid: 'guid-1',
          title: 'Episode',
        },
      }),
    ).toEqual({feedUrl: 'https://feeds.example.eu/show.xml', guid: 'guid-1'})
  })

  it('refuses a post without one, or with a feed that is not a web address', () => {
    expect(readEpisodeRef({text: 'hello'})).toBeUndefined()
    expect(readEpisodeRef(undefined)).toBeUndefined()
    expect(
      readEpisodeRef({
        'network.eurosky.podcastEpisode': {feedUrl: 'javascript:x', guid: 'g'},
      }),
    ).toBeUndefined()
  })
})
