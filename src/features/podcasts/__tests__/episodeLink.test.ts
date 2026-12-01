import {describe, expect, it} from '@jest/globals'

import {
  episodeTimeUrl,
  episodeUrl,
  isPodcastEpisodeUrl,
  parseEpisodeUrl,
} from '../moments/episodeLink'

const FEED = 'https://feeds.example.eu/show.xml?lang=de&x=1'
const ID = 'guid 1/ä'

describe('episodeUrl', () => {
  /*
   * An episode's comments are found by this address, to the letter. If this
   * string changes, every comment made so far is lost to the episode.
   */
  it('is one exact address per episode', () => {
    expect(episodeUrl(FEED, ID)).toBe(
      'https://mu.social/podcasts/episode?feed=https%3A%2F%2Ffeeds.example.eu%2Fshow.xml%3Flang%3Dde%26x%3D1&id=guid%201%2F%C3%A4',
    )
  })

  it('puts a time after the #, which the search ignores', () => {
    expect(episodeTimeUrl(FEED, ID, 761.9)).toBe(
      `${episodeUrl(FEED, ID)}#t=761`,
    )
  })
})

describe('parseEpisodeUrl', () => {
  it('reads back what episodeUrl wrote', () => {
    expect(parseEpisodeUrl(episodeUrl(FEED, ID))).toEqual({
      feedUrl: FEED,
      episodeId: ID,
      url: episodeUrl(FEED, ID),
    })
  })

  it('reads the time from the # or from a t parameter', () => {
    expect(parseEpisodeUrl(episodeTimeUrl(FEED, ID, 95))?.seconds).toBe(95)
    expect(parseEpisodeUrl(`${episodeUrl(FEED, ID)}&t=95`)?.seconds).toBe(95)
    expect(parseEpisodeUrl(`${episodeUrl(FEED, ID)}#t=1m30`)?.seconds).toBe(
      undefined,
    )
  })

  it('gives this build’s address for a link from another host', () => {
    const elsewhere = episodeUrl(FEED, ID).replace('mu.social', 'dev.mu.social')
    expect(parseEpisodeUrl(elsewhere)?.url).toBe(episodeUrl(FEED, ID))
    expect(isPodcastEpisodeUrl(elsewhere)).toBe(false)
    expect(isPodcastEpisodeUrl(episodeUrl(FEED, ID))).toBe(true)
  })

  it('refuses anything else', () => {
    expect(parseEpisodeUrl(undefined)).toBeUndefined()
    expect(parseEpisodeUrl('not a url')).toBeUndefined()
    expect(
      parseEpisodeUrl('https://mu.social/podcasts/show?feed=x'),
    ).toBeUndefined()
    expect(
      parseEpisodeUrl(
        'https://mu.social/podcasts/episode?feed=javascript%3Ax&id=1',
      ),
    ).toBeUndefined()
    expect(
      parseEpisodeUrl(
        `https://mu.social/podcasts/episode?feed=${encodeURIComponent(FEED)}`,
      ),
    ).toBeUndefined()
    expect(isPodcastEpisodeUrl('https://example.eu/')).toBe(false)
  })
})
