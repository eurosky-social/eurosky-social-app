import {describe, expect, it} from '@jest/globals'

import {
  normalizeFeedUrl,
  NotAPodcastFeedError,
  parseDuration,
  parseOpml,
  parsePodcastFeed,
} from '../parse'

const FEED_URL = 'https://feeds.example.eu/show.xml'

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>Inside &amp; Out</title>
    <link>https://example.eu/show</link>
    <description>&lt;p&gt;A weekly &lt;strong&gt;briefing&lt;/strong&gt; from Besan&amp;ccedil;on.&lt;/p&gt;</description>
    <language>en</language>
    <itunes:author>Example Radio</itunes:author>
    <itunes:image href="https://img.example.eu/cover.png?w=3000&amp;h=3000"/>
    <image>
      <url>https://img.example.eu/small.png</url>
      <title>Inside &amp; Out</title>
    </image>
    <item>
      <title>Spain&#039;s shift</title>
      <guid isPermaLink="false">ep-3</guid>
      <pubDate>Thu, 26 Nov 2026 17:11:00 GMT</pubDate>
      <description><![CDATA[<p>First line.</p><p>Second &amp; last.</p>]]></description>
      <enclosure url="https://cdn.example.eu/ep3.mp3?a=1&amp;b=2" type="audio/mpeg" length="58448601"/>
      <itunes:duration>54:00</itunes:duration>
      <itunes:image href="https://img.example.eu/ep3.png"/>
    </item>
    <item>
      <title>With a transcript attached</title>
      <guid>ep-2</guid>
      <pubDate>Thu, 19 Nov 2026 16:39:00 GMT</pubDate>
      <enclosure url="https://cdn.example.eu/ep2.pdf" type="application/pdf" length="10"/>
      <enclosure url="/audio/ep2.m4a" type="audio/x-m4a" length="46256000"/>
      <itunes:duration>01:02:03</itunes:duration>
    </item>
    <item>
      <title>A film</title>
      <guid>film-1</guid>
      <enclosure url="https://cdn.example.eu/film.mp4" type="video/mp4" length="48642068"/>
    </item>
    <item>
      <title>A text post with no audio</title>
      <guid>post-1</guid>
    </item>
    <item>
      <title>Spain&#039;s shift (repeat)</title>
      <guid isPermaLink="false">ep-3</guid>
      <enclosure url="https://cdn.example.eu/ep3-repeat.mp3" type="audio/mpeg"/>
    </item>
    <item>
      <title>No guid, untyped enclosure</title>
      <enclosure url="http://cdn.example.eu/ep1.mp3"/>
      <itunes:duration>1873</itunes:duration>
    </item>
  </channel>
</rss>`

describe('parsePodcastFeed', () => {
  const feed = parsePodcastFeed(FEED, FEED_URL)

  it('reads the show', () => {
    expect(feed.show).toEqual({
      feedUrl: FEED_URL,
      title: 'Inside & Out',
      author: 'Example Radio',
      description: 'A weekly briefing from Besançon.',
      imageUrl: 'https://img.example.eu/cover.png?w=3000&h=3000',
      link: 'https://example.eu/show',
      language: 'en',
    })
  })

  it('keeps items with audio, once each', () => {
    expect(feed.episodes.map(e => e.id)).toEqual([
      'ep-3',
      'ep-2',
      'film-1',
      'https://cdn.example.eu/ep1.mp3',
    ])
  })

  it('reads an episode', () => {
    expect(feed.episodes[0]).toEqual({
      id: 'ep-3',
      feedUrl: FEED_URL,
      title: "Spain's shift",
      audioUrl: 'https://cdn.example.eu/ep3.mp3?a=1&b=2',
      mimeType: 'audio/mpeg',
      publishedAt: '2026-11-26T17:11:00.000Z',
      duration: 3240,
      description: 'First line.\nSecond & last.',
      imageUrl: 'https://img.example.eu/ep3.png',
    })
  })

  it('picks the audio enclosure and resolves it against the feed', () => {
    expect(feed.episodes[1].audioUrl).toBe(
      'https://feeds.example.eu/audio/ep2.m4a',
    )
    expect(feed.episodes[1].duration).toBe(3723)
  })

  it('reads plain http as https', () => {
    expect(feed.episodes[3].audioUrl).toBe('https://cdn.example.eu/ep1.mp3')
  })

  it('marks video episodes', () => {
    expect(feed.episodes[2]).toMatchObject({
      audioUrl: 'https://cdn.example.eu/film.mp4',
      mimeType: 'video/mp4',
      video: true,
    })
    expect(feed.episodes[0].video).toBeUndefined()
  })

  it('stops at the episode limit', () => {
    expect(
      parsePodcastFeed(FEED, FEED_URL, {maxEpisodes: 1}).episodes,
    ).toHaveLength(1)
  })

  it('falls back to the channel image and the host name', () => {
    const bare = `<rss><channel>
      <image><url>https://img.example.eu/small.png</url></image>
    </channel></rss>`
    const {show, episodes} = parsePodcastFeed(bare, FEED_URL)
    expect(show.title).toBe('feeds.example.eu')
    expect(show.imageUrl).toBe('https://img.example.eu/small.png')
    expect(episodes).toEqual([])
  })

  it('refuses a web page', () => {
    expect(() =>
      parsePodcastFeed('<!doctype html><html><body>Hi</body></html>', FEED_URL),
    ).toThrow(NotAPodcastFeedError)
  })

  it('refuses an article feed', () => {
    const articles = `<rss><channel><title>News</title>
      <item><title>Story</title><link>https://example.eu/a</link></item>
    </channel></rss>`
    expect(() => parsePodcastFeed(articles, FEED_URL)).toThrow(
      NotAPodcastFeedError,
    )
  })
})

describe('parseDuration', () => {
  it('reads seconds, MM:SS and HH:MM:SS', () => {
    expect(parseDuration('1873')).toBe(1873)
    expect(parseDuration('54:00')).toBe(3240)
    expect(parseDuration('00:13:01')).toBe(781)
  })

  it('gives nothing for anything else', () => {
    expect(parseDuration('')).toBeUndefined()
    expect(parseDuration('about an hour')).toBeUndefined()
    expect(parseDuration('0')).toBeUndefined()
  })
})

describe('normalizeFeedUrl', () => {
  it('adds a scheme and reads feed schemes as https', () => {
    expect(normalizeFeedUrl(' example.eu/feed.xml ')).toBe(
      'https://example.eu/feed.xml',
    )
    expect(normalizeFeedUrl('feed://example.eu/feed.xml')).toBe(
      'https://example.eu/feed.xml',
    )
    expect(normalizeFeedUrl('feed:https://example.eu/feed.xml')).toBe(
      'https://example.eu/feed.xml',
    )
  })

  it('refuses what is not a web address', () => {
    expect(normalizeFeedUrl('')).toBeUndefined()
    expect(normalizeFeedUrl('javascript:alert(1)')).toBeUndefined()
    expect(normalizeFeedUrl('my favourite show')).toBeUndefined()
    expect(normalizeFeedUrl('localhost')).toBeUndefined()
  })
})

describe('parseOpml', () => {
  it('lists each feed once', () => {
    const opml = `<opml version="1.0"><body>
      <outline text="feeds">
        <outline type="rss" text="One &amp; Two" xmlUrl="https://example.eu/one.xml"/>
        <outline type="rss" title="Three" xmlUrl="https://example.eu/three.xml" />
        <outline type="rss" text="Again" xmlUrl="https://example.eu/one.xml"/>
      </outline>
    </body></opml>`
    expect(parseOpml(opml)).toEqual([
      {feedUrl: 'https://example.eu/one.xml', title: 'One & Two'},
      {feedUrl: 'https://example.eu/three.xml', title: 'Three'},
    ])
  })
})
