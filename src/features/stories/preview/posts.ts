/*
 * Sample Bluesky posts for the dev-only design preview, shaped like
 * `app.bsky.feed.getPosts` answers. Placeholder people and text.
 */
import {type ModerationOpts} from '@bsky/sdk/moderation'

import {type app} from '#/lexicons'

const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const HOUR = 60 * 60 * 1000

function avatar(color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${color}"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function thumb(from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const PEOPLE = [
  [
    'aaaaaaaaaaaaaaaaaaaaaaaa',
    'energydesk.bsky.social',
    'Energy Desk',
    '#5d7a91',
  ],
  [
    'bbbbbbbbbbbbbbbbbbbbbbbb',
    'marta.bsky.social',
    'Marta Kowalska',
    '#8e7360',
  ],
  ['cccccccccccccccccccccccc', 'policywonk.eu', 'Policy Wonk', '#5e9a5c'],
  ['dddddddddddddddddddddddd', 'reuters.com', 'Reuters', '#8e4f78'],
  [
    'eeeeeeeeeeeeeeeeeeeeeeee',
    'janvdb.bsky.social',
    'Jan van den Berg',
    '#5d6596',
  ],
] as const

function samplePost(
  index: number,
  text: string,
  hoursAgo: number,
  counts: [number, number, number],
  embed?: app.bsky.feed.defs.PostView['embed'],
): app.bsky.feed.defs.PostView {
  const [id, handle, displayName, color] = PEOPLE[index % PEOPLE.length]
  const did = `did:plc:${id}` as const
  const createdAt = new Date(Date.now() - hoursAgo * HOUR).toISOString()
  return {
    $type: 'app.bsky.feed.defs#postView',
    uri: `at://${did}/app.bsky.feed.post/3lpreview${index}aa`,
    cid: CID,
    author: {
      $type: 'app.bsky.actor.defs#profileViewBasic',
      did,
      handle,
      displayName,
      avatar: avatar(color),
      /* Marta and Jan are people the reader follows. */
      ...(index % PEOPLE.length === 1 || index % PEOPLE.length === 4
        ? {
            viewer: {
              following: `at://did:plc:reader/app.bsky.graph.follow/${id}`,
            },
          }
        : {}),
    },
    record: {$type: 'app.bsky.feed.post', text, createdAt, langs: ['en']},
    embed,
    replyCount: counts[0],
    repostCount: counts[1],
    likeCount: counts[2],
    indexedAt: createdAt,
    labels: [],
  } as app.bsky.feed.defs.PostView
}

function link(title: string, description: string, host: string) {
  return {
    $type: 'app.bsky.embed.external#view',
    external: {
      uri: `https://${host}/energy-deal`,
      title,
      description,
      thumb: thumb('#c9b09a', '#8e7360'),
    },
  } as app.bsky.feed.defs.PostView['embed']
}

const VIDEO = {
  $type: 'app.bsky.embed.video#view',
  cid: CID,
  playlist: 'https://video.example/playlist.m3u8',
  thumbnail: thumb('#9fb4c7', '#5d7a91'),
  aspectRatio: {width: 16, height: 9},
} as app.bsky.feed.defs.PostView['embed']

/** Posts linking to the preview story's coverage, newest event first. */
export const PREVIEW_POSTS: app.bsky.feed.defs.PostView[] = [
  samplePost(
    3,
    'EU energy ministers agree joint gas purchasing and a cap on wholesale prices after overnight talks.',
    3,
    [12, 48, 131],
    link(
      'Ministers agree joint gas buying and price cap',
      'EU energy ministers agreed a joint gas purchasing scheme…',
      'reuters.example',
    ),
  ),
  samplePost(
    0,
    'Here is what the price cap actually does, in 90 seconds.',
    4,
    [8, 30, 96],
    VIDEO,
  ),
  samplePost(
    1,
    'Finally. Southern states have pushed for this since the summer. The detail on the cap trigger is what to watch.',
    5,
    [3, 6, 41],
    link(
      'Ministers agree joint gas buying and price cap',
      'Le Monde’s report from Brussels.',
      'lemonde.example',
    ),
  ),
  samplePost(
    2,
    'Read the text before celebrating: the cap only applies after three days above the trigger price.',
    7,
    [5, 11, 58],
  ),
  samplePost(
    4,
    'Talks ran through the night. Good thread from the Brussels desk on how the deadlock broke.',
    26,
    [1, 2, 19],
    link(
      'Talks run through the night as deadlock holds',
      'NOS live coverage.',
      'nos.example',
    ),
  ),
]

/** Moderation settings that hide nothing, for the preview. */
export const PREVIEW_MODERATION_OPTS: ModerationOpts = {
  userDid: undefined,
  prefs: {
    adultContentEnabled: false,
    labels: {},
    labelers: [],
    mutedWords: [],
    hiddenPosts: [],
  },
  labelDefs: {},
}
