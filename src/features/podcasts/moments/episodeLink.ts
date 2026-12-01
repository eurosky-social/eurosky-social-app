/*
 * A comment on an episode is an ordinary post that carries the episode's
 * link, and an episode's comments are every post that carries it, found by
 * searching for the link (as the newsroom does for an article). So the link
 * has to be one exact string per episode, whichever build wrote the post:
 * the search matches a link's path and query to the letter, and ignores
 * what follows a `#`.
 */

/**
 * Where episode links point. One fixed address for every build, so that a
 * comment written on a test build and one written in production are about
 * the same episode.
 */
export const PODCAST_LINK_ORIGIN =
  process.env.EXPO_PUBLIC_PODCAST_LINK_ORIGIN || 'https://mu.social'

const EPISODE_PATH = '/podcasts/episode'

/** The one address of an episode: what its comments link to. */
export function episodeUrl(feedUrl: string, episodeId: string): string {
  return `${PODCAST_LINK_ORIGIN}${EPISODE_PATH}?feed=${encodeURIComponent(
    feedUrl,
  )}&id=${encodeURIComponent(episodeId)}`
}

/**
 * An episode's address at a second of it. The time goes after a `#`, which
 * the search ignores, so a post holding only this link is still found among
 * the episode's comments.
 */
export function episodeTimeUrl(
  feedUrl: string,
  episodeId: string,
  seconds: number,
): string {
  return `${episodeUrl(feedUrl, episodeId)}#t=${Math.floor(seconds)}`
}

export type EpisodeLink = {
  feedUrl: string
  episodeId: string
  /** The episode's one address, without a time. */
  url: string
  seconds?: number
}

/**
 * Reads an episode link, with or without a time. Any host is accepted, so a
 * link written by another build of the app is read too; `url` is always the
 * address this build would give the episode.
 */
export function parseEpisodeUrl(
  value: string | undefined,
): EpisodeLink | undefined {
  if (!value) return undefined
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' || parsed.pathname !== EPISODE_PATH) {
    return undefined
  }
  const feedUrl = parsed.searchParams.get('feed')
  const episodeId = parsed.searchParams.get('id')
  if (!feedUrl || !episodeId || !/^https?:\/\//i.test(feedUrl)) return undefined
  const time =
    /^#t=(\d{1,6})$/.exec(parsed.hash)?.[1] ?? parsed.searchParams.get('t')
  const seconds = time && /^\d{1,6}$/.test(time) ? Number(time) : undefined
  return {
    feedUrl,
    episodeId,
    url: episodeUrl(feedUrl, episodeId),
    ...(seconds !== undefined ? {seconds} : {}),
  }
}

/** Whether a link is to this build's address for some episode. */
export function isPodcastEpisodeUrl(value: string | undefined): boolean {
  return (
    !!value &&
    value.startsWith(`${PODCAST_LINK_ORIGIN}${EPISODE_PATH}?`) &&
    !!parseEpisodeUrl(value)
  )
}
