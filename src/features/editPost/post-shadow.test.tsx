import {type PropsWithChildren} from 'react'
import {RichText} from '@bsky/sdk/richtext'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {getShadowedPost} from '#/state/cache/post-shadow'
import {app, com} from '#/lexicons'
import {useEditPostMutation} from './useEditPostMutation'

const mockPds = jest.fn()
const mockAppView = jest.fn()
const mockFeed = jest.fn()
jest.mock('#/state/session', () => ({
  usePdsClient: () => ({call: mockPds}),
  useAppviewClient: () => ({call: mockAppView}),
}))
jest.mock('#/lib/api', () => ({
  resolveRT: (_client: unknown, rt: RichText) => ({
    text: rt.text.trim(),
    facets: rt.facets,
  }),
}))
jest.mock('#/state/queries/post-feed', () => ({
  findAllPostsInQueryData: () => mockFeed(),
}))
jest.mock('#/state/queries/bookmarks/useBookmarksQuery', () => ({
  findAllPostsInQueryData: () => [],
}))
jest.mock('#/state/queries/explore-feed-previews', () => ({
  findAllPostsInQueryData: () => [],
}))
jest.mock('#/state/queries/notifications/grouped', () => ({
  findAllPostsInQueryData: () => [],
}))
jest.mock('#/state/queries/post-quotes', () => ({
  findAllPostsInQueryData: () => [],
}))
jest.mock('#/state/queries/search-posts-v2', () => ({
  findAllPostsInQueryData: () => [],
}))
jest.mock('#/state/queries/usePostThread/queryCache', () => ({
  findAllPostsInQueryData: () => [],
}))

const original = {
  $type: 'app.bsky.feed.post',
  text: 'before',
  createdAt: '2026-12-16T12:00:00Z',
  tags: ['kept'],
  custom: {value: 'unchanged'},
}
const post: app.bsky.feed.defs.PostView = {
  uri: 'at://did:plc:alice/app.bsky.feed.post/1',
  cid: 'bafyreidljrqzwk2pdszzzmogqjp4fc67twv4hd6bqfvkmr5tr3hgmfz2ra',
  author: {did: 'did:plc:alice', handle: 'alice.example'},
  indexedAt: '2026-12-16T12:00:00Z',
  record: original,
}
const cid = 'bafyreidljrqzwk2pdszzzmogqjp4fc67twv4hd6bqfvkmr5tr3hgmfz2re'

async function edit(text: string) {
  mockPds
    .mockReset()
    .mockResolvedValueOnce({cid: post.cid, value: original})
    .mockResolvedValueOnce({cid})
  mockAppView.mockReset().mockResolvedValue({posts: [{cid}]})
  const client = new QueryClient({
    defaultOptions: {mutations: {gcTime: Infinity}},
  })
  const {result} = renderHook(useEditPostMutation, {
    wrapper: ({children}: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  act(() => {
    result.current.mutate({
      post,
      richtext: new RichText({text}),
      langs: [],
      alts: [],
      labels: [],
    })
  })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
}

it('writes only the text change and yields to indexed versions with or without editedAt', async () => {
  const stale = {...post}
  const indexed = {...post, cid, record: {...original, text: 'after'}}
  const edited = {...post, editedAt: '2026-12-16T12:01:00Z' as const}
  mockFeed.mockReturnValue([stale, indexed, edited])
  await edit('after')
  expect(mockPds.mock.calls[1]).toStrictEqual([
    com.atproto.repo.putRecord,
    {
      repo: post.author.did,
      collection: app.bsky.feed.post.$type,
      rkey: '1',
      swapRecord: post.cid,
      record: {...original, text: 'after'},
    },
  ])
  expect(mockAppView).toHaveBeenCalledWith(app.bsky.feed.getPosts, {
    uris: [post.uri],
  })
  expect(getShadowedPost(stale)).toMatchObject({
    cid,
    editedAt: expect.any(String),
    record: indexed.record,
  })
  expect(getShadowedPost(indexed)).not.toHaveProperty('editedAt')
  expect(getShadowedPost(edited)).toMatchObject({
    editedAt: edited.editedAt,
    cid: post.cid,
  })
})

it('does not write or poll for a normalized no-op', async () => {
  await edit('before   ')
  expect(mockPds).toHaveBeenCalledTimes(1)
  expect(mockAppView).not.toHaveBeenCalled()
})
