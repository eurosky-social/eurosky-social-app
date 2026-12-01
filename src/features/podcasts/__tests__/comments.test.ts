import {describe, expect, it} from '@jest/globals'

import {type app} from '#/lexicons'
import {readEpisodeComments, timedComments} from '../moments/comments'
import {episodeTimeUrl, episodeUrl} from '../moments/episodeLink'

type PostView = app.bsky.feed.defs.PostView

const FEED = 'https://feeds.example.eu/show.xml'
const URL = episodeUrl(FEED, 'e1')
const OTHER = episodeUrl(FEED, 'e2')

function post(
  rkey: string,
  {
    card,
    link,
    field,
    reply,
  }: {card?: string; link?: string; field?: number; reply?: boolean} = {},
): PostView {
  return {
    $type: 'app.bsky.feed.defs#postView',
    uri: `at://did:plc:someone/app.bsky.feed.post/${rkey}`,
    cid: 'bafyreib2rxk3rybk3aobmv5cjuql3bm2twh4jo5uxgf5kpqcsgz7soitae',
    author: {did: 'did:plc:someone', handle: 'someone.test'},
    indexedAt: '2026-12-01T10:00:00.000Z',
    record: {
      $type: 'app.bsky.feed.post',
      text: 'A thought',
      createdAt: '2026-12-01T10:00:00.000Z',
      ...(link
        ? {
            facets: [
              {
                index: {byteStart: 0, byteEnd: 1},
                features: [{$type: 'app.bsky.richtext.facet#link', uri: link}],
              },
            ],
          }
        : {}),
      ...(field !== undefined
        ? {
            'network.eurosky.mediaTime': {
              $type: 'network.eurosky.mediaTime',
              seconds: field,
            },
          }
        : {}),
      ...(reply
        ? {
            reply: {
              root: {uri: 'at://did:plc:x/app.bsky.feed.post/r', cid: 'c'},
              parent: {uri: 'at://did:plc:x/app.bsky.feed.post/r', cid: 'c'},
            },
          }
        : {}),
    },
    ...(card
      ? {
          embed: {
            $type: 'app.bsky.embed.external#view',
            external: {uri: card, title: 'Episode', description: 'Show'},
          },
        }
      : {}),
  } as unknown as PostView
}

describe('readEpisodeComments', () => {
  it('keeps posts whose card or link is the episode, and reads the second', () => {
    const comments = readEpisodeComments(
      [
        post('card-and-field', {card: URL, field: 41}),
        post('link-only', {link: episodeTimeUrl(FEED, 'e1', 95)}),
        post('whole-episode', {card: URL}),
        post('field-wins', {
          card: URL,
          link: episodeTimeUrl(FEED, 'e1', 10),
          field: 20,
        }),
      ],
      URL,
    )
    expect(comments.map(c => [c.post.uri.split('/').pop(), c.seconds])).toEqual(
      [
        ['card-and-field', 41],
        ['link-only', 95],
        ['whole-episode', undefined],
        ['field-wins', 20],
      ],
    )
    expect(timedComments(comments).map(c => c.seconds)).toEqual([41, 95, 20])
  })

  it('leaves out what the search matched loosely', () => {
    expect(
      readEpisodeComments(
        [
          post('other-episode', {card: OTHER, field: 5}),
          post('no-link'),
          post('a-reply', {card: URL, reply: true}),
          post('twice', {card: URL}),
          post('twice', {card: URL}),
        ],
        URL,
      ).map(c => c.post.uri.split('/').pop()),
    ).toEqual(['twice'])
  })
})
