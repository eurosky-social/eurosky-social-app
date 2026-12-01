import {buildFeedFetchUrl} from '../config'
import {coverUrl} from '../cover'
import {parsePodcastFeed} from '../parse'
import {isEpisode, parseEpisodeUrl} from './episodeLink'

/**
 * What a post's link card says about an episode: its title, its show, and
 * the cover. Read from the show's feed, because the episode's address is a
 * page of this app, which has nothing of its own to say about each episode.
 * A feed that cannot be read still gives a card, just a plain one.
 */
export async function describeEpisodeLink(
  uri: string,
): Promise<{title: string; description: string; image?: string}> {
  const link = parseEpisodeUrl(uri)
  if (link) {
    try {
      const res = await fetch(buildFeedFetchUrl(link.feedUrl), {
        headers: {
          Accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.8',
        },
      })
      if (res.ok) {
        const feed = parsePodcastFeed(await res.text(), link.feedUrl)
        const episode = feed.episodes.find(e => isEpisode(e.id, link.episodeId))
        if (episode) {
          return {
            title: episode.title,
            description: feed.show.title,
            image: coverUrl(episode.imageUrl ?? feed.show.imageUrl, 640),
          }
        }
        return {title: feed.show.title, description: ''}
      }
    } catch {
      // Falls through to the plain card.
    }
  }
  return {title: 'Podcast episode', description: ''}
}
