import {describe, expect, it, jest} from '@jest/globals'

jest.mock('../config', () => ({
  PODCASTS_ENABLED: true,
  PODCAST_MOMENTS_ENABLED: true,
}))
jest.mock('#/features/mediaTime/config', () => ({MEDIA_TIME_ENABLED: true}))

/* eslint-disable @typescript-eslint/no-require-imports */
const {resolveComposerMediaTime} =
  require('#/features/mediaTime/composer') as typeof import('#/features/mediaTime/composer')
const {appendMediaTimeLink, parseMediaTimeLink} =
  require('#/features/mediaTime/record') as typeof import('#/features/mediaTime/record')
const {episodeTimeUrl, episodeUrl} =
  require('../moments/episodeLink') as typeof import('../moments/episodeLink')
/* eslint-enable @typescript-eslint/no-require-imports */

const FEED = 'https://feeds.example.eu/show.xml'
const URL = episodeUrl(FEED, 'e1')

describe('a comment on an episode, in the comments-on-video code', () => {
  it('lets a new post with the episode’s link carry the second given', () => {
    const none = () => undefined
    expect(
      resolveComposerMediaTime({
        explicit: 95,
        replyTo: undefined,
        externalUri: URL,
        getWatchedSeconds: none,
      }),
    ).toBe(95)
    expect(
      resolveComposerMediaTime({
        explicit: 95,
        replyTo: undefined,
        externalUri: 'https://example.eu/article',
        getWatchedSeconds: none,
      }),
    ).toBeUndefined()
    expect(
      resolveComposerMediaTime({
        explicit: 95,
        replyTo: undefined,
        getWatchedSeconds: none,
      }),
    ).toBeUndefined()
  })

  it('writes the time link to the episode, and reads it back', () => {
    const linkUri = episodeTimeUrl(FEED, 'e1', 95)
    const {text, facets} = appendMediaTimeLink(
      {text: 'Good point'},
      {videoPostUri: URL, seconds: 95, linkUri},
    )
    expect(text).toMatch(/^Good point ▶︎? ?1:35$/)
    const feature = facets?.[0].features[0] as {uri: string}
    expect(feature.uri).toBe(linkUri)

    const linkText = text.slice('Good point '.length)
    expect(parseMediaTimeLink(linkUri, linkText)).toEqual({
      videoPostUri: URL,
      seconds: 95,
    })
    // Without a time it is an ordinary link.
    expect(parseMediaTimeLink(URL, linkText)).toBeUndefined()
  })
})
