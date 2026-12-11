import {type QueryClient} from '@tanstack/react-query'

import {type CommonNavigatorParams} from '#/lib/routes/types'
import {makeRecordUri} from '#/lib/strings/url-helpers'
import {RQKEY as resolvedDidQueryKey} from '#/state/queries/resolve-uri'
import {feedUriOfDescriptor} from './client'
import {topicFromParam} from './links'
import {topicPageTitle} from './queries'

/** Where a new thread starts, as the composer's options take it. */
export type ComposeStart = {startedFromFeed?: string; topic?: string}

/**
 * Where a new thread started over the screen `route` starts, for a compose
 * button outside the screen (the desktop left column): Home's feed, a feed
 * page's feed, or a topic page's topic. The composer asks the topics service
 * whether a feed is a topic's. A feed page opened by a handle gives its feed
 * once the page has resolved the handle.
 */
export function composeStartOf(
  route: {name: string; params?: object} | undefined,
  {
    selectedFeed,
    queryClient,
  }: {selectedFeed: string | null | undefined; queryClient: QueryClient},
): ComposeStart {
  switch (route?.name) {
    case 'Home':
      return {startedFromFeed: feedUriOfDescriptor(selectedFeed)}
    case 'CustomFeed': {
      const {name, rkey} = route.params as CommonNavigatorParams['CustomFeed']
      const did = name.startsWith('did:')
        ? name
        : queryClient.getQueryData<string>(resolvedDidQueryKey(name))
      return did
        ? {startedFromFeed: makeRecordUri(did, 'app.bsky.feed.generator', rkey)}
        : {}
    }
    case 'PostTopic': {
      const {topic} = route.params as CommonNavigatorParams['PostTopic']
      return {topic: topicPageTitle(queryClient, topicFromParam(topic))}
    }
    default:
      return {}
  }
}
