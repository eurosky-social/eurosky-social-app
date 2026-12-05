import {describe, expect, it} from '@jest/globals'

import {
  canComment,
  episodeKey,
  episodeTimeUrl,
  episodeUrl,
  isEpisode,
  isPodcastEpisodeUrl,
  MAX_EPISODE_URL_LENGTH,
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

describe('episodeKey', () => {
  const LONG = `https://traffic.example.eu/redirect/${'a'.repeat(300)}.mp3`

  it('leaves an ordinary id as it is', () => {
    expect(episodeKey('guid-1')).toBe('guid-1')
    expect(episodeKey(ID)).toBe(ID)
  })

  /*
   * Pinned like the address: a different key for the same id would lose the
   * comments of every episode with a long id.
   */
  it('stands in for a long id with a short key, the same every time', () => {
    const key = episodeKey(LONG)
    expect(key).toMatch(/^~[2-7a-z]{13}$/)
    expect(key).toBe('~xyko3v5rdqz72')
    expect(episodeKey(key)).toBe(key)
    expect(episodeKey(`${LONG}x`)).not.toBe(key)
  })

  it('keeps the address of an episode with a long id searchable', () => {
    const url = episodeUrl(FEED, LONG)
    expect(url.length).toBeLessThanOrEqual(MAX_EPISODE_URL_LENGTH)
    expect(canComment(FEED, LONG)).toBe(true)
    const link = parseEpisodeUrl(url)
    expect(link?.url).toBe(url)
    expect(isEpisode(LONG, link?.episodeId ?? '')).toBe(true)
    expect(isEpisode('another', link?.episodeId ?? '')).toBe(false)
  })

  it('gives up on a show whose feed address alone is too long', () => {
    expect(canComment(`https://feeds.example.eu/${'f'.repeat(600)}`, 'e')).toBe(
      false,
    )
  })
})
