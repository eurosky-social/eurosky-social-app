import {type Client} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {app} from '#/lexicons'
import {PODCAST_MOMENTS_ENABLED, PODCAST_PROXY_URL} from '../config'
import {episodeAnchorUri} from './anchor'

export type AnchorPost = app.bsky.feed.defs.PostView & {
  record: app.bsky.feed.post.Main
}

/** How often, and how many times, to look for a post just written. */
const ARRIVAL_WAIT = 1500
const ARRIVAL_TRIES = 8

export const createEpisodeAnchorQueryKey = (args: {uri: string}) =>
  createQueryKey('podcastEpisodeAnchor', args)

async function fetchAnchor(
  client: Client,
  uri: string,
): Promise<AnchorPost | null> {
  const data = await client.call(app.bsky.feed.getPosts, {
    uris: [uri as AtUriString],
  })
  return (data.posts[0] as AnchorPost | undefined) ?? null
}

/**
 * An episode's anchor post, the one its comments reply to. `null` when
 * nobody has commented on the episode yet: the post is written with the
 * first comment.
 */
export function useEpisodeAnchorQuery({
  feedUrl,
  episodeId,
}: {
  feedUrl: string
  episodeId: string
}) {
  const client = useAppviewClient()
  const uri = episodeAnchorUri(feedUrl, episodeId) ?? ''
  return useQuery({
    queryKey: createEpisodeAnchorQueryKey({uri}),
    queryFn: () => fetchAnchor(client, uri),
    enabled: PODCAST_MOMENTS_ENABLED && !!uri && !!episodeId,
    staleTime: STALE.MINUTES.ONE,
  })
}

/** The service refused: the show is not one it writes posts for. */
export class AnchorRefusedError extends Error {}

/**
 * Returns a function that makes sure an episode has its anchor post, asking
 * the service to write it when it is missing, and resolves to the post once
 * the reader's AppView has it.
 */
export function useEnsureEpisodeAnchor() {
  const client = useAppviewClient()
  const queryClient = useQueryClient()

  return async ({
    feedUrl,
    episodeId,
  }: {
    feedUrl: string
    episodeId: string
  }): Promise<AnchorPost> => {
    const uri = episodeAnchorUri(feedUrl, episodeId)
    if (!uri) throw new Error('Episode comments are not set up')
    const queryKey = createEpisodeAnchorQueryKey({uri})

    const existing = await fetchAnchor(client, uri)
    if (existing) {
      queryClient.setQueryData(queryKey, existing)
      return existing
    }

    const res = await fetch(`${PODCAST_PROXY_URL}?anchor`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({feedUrl, id: episodeId}),
    })
    if (res.status === 403 || res.status === 404) {
      throw new AnchorRefusedError(`Anchor refused: ${res.status}`)
    }
    if (!res.ok) throw new Error(`Anchor service answered ${res.status}`)
    const body = (await res.json()) as {uri?: unknown}
    // The service and the app must agree, or comments would go astray.
    if (body.uri !== uri) throw new Error('Anchor is not where it should be')

    // The AppView hears of a new post a moment after it is written.
    for (let i = 0; i < ARRIVAL_TRIES; i++) {
      const post = await fetchAnchor(client, uri)
      if (post) {
        queryClient.setQueryData(queryKey, post)
        return post
      }
      await new Promise(resolve => setTimeout(resolve, ARRIVAL_WAIT))
    }
    throw new Error('The episode’s post has not shown up yet')
  }
}
