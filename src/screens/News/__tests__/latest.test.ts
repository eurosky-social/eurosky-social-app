import {type PostArticle} from '#/features/articles/articles'
import {type Publisher} from '#/features/publishers/registry'
import {
  latestItems,
  localPlaces,
  placePublishers,
  toLatestLink,
} from '../latest'

const IRISH: Publisher = {
  id: 'irish-times',
  name: 'The Irish Times',
  domain: 'irishtimes.com',
  did: 'did:plc:irish',
  language: 'en',
  country: 'ie',
}
const DUTCH: Publisher = {
  id: 'nos',
  name: 'NOS',
  domain: 'nos.nl',
  did: 'did:plc:nos',
  language: 'nl',
  country: 'nl',
}
const UNKNOWN: Publisher = {
  id: 'rte',
  name: 'RTÉ',
  domain: 'rte.ie',
  did: 'did:plc:rte',
  country: 'ie',
}

let next = 0
function post({
  did = IRISH.did,
  createdAt = '2026-12-17T10:00:00.000Z',
  link,
  video,
  langs,
}: {
  did?: string
  createdAt?: string
  link?: {uri: string; title: string; thumb?: string}
  video?: boolean
  langs?: string[]
}): PostArticle {
  const id = next++
  const uri = `at://${did}/app.bsky.feed.post/${id}`
  const record = {
    $type: 'app.bsky.feed.post',
    text: `Post ${id}`,
    createdAt,
    ...(langs ? {langs} : {}),
  }
  const embed = link
    ? {
        $type: 'app.bsky.embed.external#view',
        external: {
          uri: link.uri,
          title: link.title,
          description: 'What it says',
          thumb: link.thumb,
        },
      }
    : video
      ? {
          $type: 'app.bsky.embed.video#view',
          cid: `cid${id}`,
          playlist: `https://video/${id}.m3u8`,
          thumbnail: `https://video/${id}.jpg`,
          aspectRatio: {width: 16, height: 9},
        }
      : undefined
  const author = {did, handle: 'irishtimes.com', displayName: 'The Irish Times'}
  return {
    item: {
      uri,
      record,
      post: {
        uri,
        cid: `cid${id}`,
        author,
        record,
        embed,
        indexedAt: createdAt,
        likeCount: 0,
        repostCount: 0,
        replyCount: 0,
        quoteCount: 0,
      },
    },
    title: link?.title ?? record.text,
    description: '',
    imageAlt: '',
    url: link?.uri,
    external: link
      ? {
          uri: link.uri,
          title: link.title,
          description: 'What it says',
          thumb: link.thumb,
        }
      : undefined,
    media: video
      ? ({type: 'video', view: embed} as unknown as PostArticle['media'])
      : undefined,
  } as unknown as PostArticle
}

const find = (did: string) => [IRISH, DUTCH].find(p => p.did === did)

describe('localPlaces', () => {
  it('puts home first, then the countries added, each once', () => {
    expect(localPlaces({home: 'de', places: ['ie', 'gb', 'de']})).toEqual([
      'de',
      'ie',
      'gb',
    ])
  })

  it('leaves out global news, the EU and continents', () => {
    expect(localPlaces({places: ['g', 'eu', 'c:europe', 'nl']})).toEqual(['nl'])
  })

  it('is empty without a home or a country', () => {
    expect(localPlaces({places: []})).toEqual([])
  })
})

describe('placePublishers', () => {
  it('keeps the country’s publications the reader can read', () => {
    expect(
      placePublishers([IRISH, DUTCH, UNKNOWN], 'ie', ['en']).map(p => p.id),
    ).toEqual(['irish-times', 'rte'])
  })

  it('leaves out a publication in a language the reader can’t read', () => {
    expect(placePublishers([DUTCH], 'nl', ['en'])).toEqual([])
  })

  it('leaves out publications the reader unticked', () => {
    expect(
      placePublishers([IRISH], 'ie', ['en'], new Set([IRISH.did])),
    ).toEqual([])
  })
})

describe('toLatestLink', () => {
  it('opens the article on the publication’s own site', () => {
    const link = toLatestLink(
      post({
        link: {
          uri: 'https://www.irishtimes.com/a',
          title: ' Budget agreed ',
          thumb: 'https://img/a.jpg',
        },
        langs: ['en-IE'],
      }),
      IRISH,
    )
    expect(link).toMatchObject({
      href: 'https://www.irishtimes.com/a',
      title: 'Budget agreed',
      summary: 'What it says',
      imageUrl: 'https://img/a.jpg',
      lang: 'en',
      outlet: {slug: 'irish-times', name: 'The Irish Times', country: 'ie'},
    })
  })

  it('is null for a post with no article', () => {
    expect(toLatestLink(post({}), IRISH)).toBeNull()
  })
})

describe('latestItems', () => {
  it('splits articles from videos, each newest first', () => {
    const older = post({
      createdAt: '2026-12-17T08:00:00.000Z',
      link: {uri: 'https://x/older', title: 'Older'},
    })
    const newer = post({
      createdAt: '2026-12-17T09:00:00.000Z',
      link: {uri: 'https://x/newer', title: 'Newer'},
    })
    const clip = post({createdAt: '2026-12-17T07:00:00.000Z', video: true})
    const {links, videos} = latestItems([older, clip, newer], find)
    expect(links.map(link => link.title)).toEqual(['Newer', 'Older'])
    expect(videos).toHaveLength(1)
    expect(videos[0].uri).toBe(clip.item.uri)
  })

  it('shows an article posted twice once', () => {
    const first = post({link: {uri: 'https://x/same', title: 'Same'}})
    const again = post({link: {uri: 'https://x/same', title: 'Same'}})
    expect(latestItems([first, again], find).links).toHaveLength(1)
  })

  it('shows an article posted twice with different tracking once', () => {
    const first = post({
      link: {uri: 'https://www.x.ie/a/?utm_source=a', title: 'Same'},
    })
    const again = post({
      link: {
        uri: 'https://x.ie/a?utm_source=a&utm_campaign=b#top',
        title: 'Same',
      },
    })
    expect(latestItems([first, again], find).links).toHaveLength(1)
  })

  it('leaves out GIFs', () => {
    const gif = post({video: true})
    const media = gif.media as unknown as {view: {presentation?: string}}
    media.view.presentation = 'gif'
    expect(latestItems([gif], find).videos).toEqual([])
  })

  it('leaves out posts that are neither an article nor a video', () => {
    expect(latestItems([post({})], find)).toEqual({links: [], videos: []})
  })
})
