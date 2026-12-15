import {describe, expect, it, jest} from '@jest/globals'
import {QueryClient} from '@tanstack/react-query'

import {RQKEY as resolvedDidQueryKey} from '#/state/queries/resolve-uri'
import {createQueryKey} from '#/state/queries/util'
import {composeStartOf} from '../compose'

jest.mock('../config', () => ({TOPICS_ENABLED: true}))
// Only their cache keys are used; the hooks there need the native app.
jest.mock('#/state/session', () => ({}))
jest.mock('#/state/queries/profile', () => ({}))

// No clean-up timer, so the test run ends as soon as the tests do.
const newQueryClient = () =>
  new QueryClient({defaultOptions: {queries: {gcTime: Infinity}}})

const feed = 'at://did:plc:topics/app.bsky.feed.generator/t-25f3aeb51f1cc784'

function start(
  route: {name: string; params?: object},
  fill: (queryClient: QueryClient) => void = () => {},
) {
  const queryClient = newQueryClient()
  fill(queryClient)
  return composeStartOf(route, {selectedFeed: `feedgen|${feed}`, queryClient})
}

describe('where a thread started from the desktop left column starts', () => {
  it('from Home, the feed it shows', () => {
    expect(start({name: 'Home'})).toEqual({startedFromFeed: feed})
  })

  it("from a feed's page, its feed", () => {
    const params = {name: 'did:plc:topics', rkey: 't-25f3aeb51f1cc784'}
    expect(start({name: 'CustomFeed', params})).toEqual({
      startedFromFeed: feed,
    })
  })

  it("from a feed's page opened by a handle, its feed once the page resolved it", () => {
    const params = {name: 'topics.eurosky.tech', rkey: 't-25f3aeb51f1cc784'}
    expect(start({name: 'CustomFeed', params})).toEqual({})
    expect(
      start({name: 'CustomFeed', params}, queryClient =>
        queryClient.setQueryData(
          resolvedDidQueryKey('topics.eurosky.tech'),
          'did:plc:topics',
        ),
      ),
    ).toEqual({startedFromFeed: feed})
  })

  it("from a topic's page, the topic as the page names it", () => {
    const params = {topic: encodeURIComponent('#formula1')}
    expect(start({name: 'PostTopic', params})).toEqual({topic: 'formula1'})
    expect(
      start({name: 'PostTopic', params}, queryClient =>
        queryClient.setQueryData(createQueryKey('topic', {key: 'formula1'}), {
          displayName: 'Formula 1',
        }),
      ),
    ).toEqual({topic: 'Formula 1'})
  })

  it('from anywhere else, nothing', () => {
    expect(start({name: 'Notifications'})).toEqual({})
    expect(
      composeStartOf(undefined, {
        selectedFeed: null,
        queryClient: newQueryClient(),
      }),
    ).toEqual({})
  })
})
