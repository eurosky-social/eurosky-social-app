import {type PropsWithChildren} from 'react'
import {getMain, XrpcResponseError} from '@atproto/lex'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {app} from '#/lexicons'
import {usePostVersionsQuery} from '../post-versions'

const mockCall = jest.fn()
jest.mock('#/state/session', () => ({
  useAppviewClient: () => ({call: mockCall}),
}))

const uri = 'at://did:plc:alice/app.bsky.feed.post/1'
const post = {
  uri,
  record: {
    $type: 'app.bsky.feed.post',
    text: 'after',
    createdAt: '2026-12-16T12:00:00Z',
  },
}
const legacyPost = {
  ...post,
  record: {
    ...post.record,
    updatedAt: '2026-12-16T12:01:00Z',
    originalText: 'before',
  },
}

function history() {
  const client = new QueryClient({
    defaultOptions: {queries: {retry: false, gcTime: Infinity}},
  })
  return renderHook(() => usePostVersionsQuery({uri}), {
    wrapper: ({children}: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  }).result
}

beforeEach(() => mockCall.mockReset())

it.each([
  {current: post, texts: ['after']},
  {current: legacyPost, texts: ['after', 'before']},
])(
  'falls back to $texts when the versions endpoint is unsupported',
  async ({current, texts}) => {
    mockCall
      .mockRejectedValueOnce(
        new XrpcResponseError(
          getMain(app.bsky.feed.getPostVersions),
          new Response(null, {status: 400}),
          {encoding: 'application/json', body: {error: 'MethodNotImplemented'}},
        ),
      )
      .mockResolvedValueOnce({posts: [current]})
    const result = history()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockCall).toHaveBeenNthCalledWith(1, app.bsky.feed.getPostVersions, {
      uri,
    })
    expect(mockCall).toHaveBeenNthCalledWith(2, app.bsky.feed.getPosts, {
      uris: [uri],
    })
    expect(result.current.data?.versions.map(v => v.record.text)).toEqual(texts)
  },
)

it('uses record history for a single version, then real versions when available', async () => {
  const real = [legacyPost, {record: {text: 'server original'}}]
  mockCall
    .mockResolvedValueOnce({versions: [legacyPost]})
    .mockResolvedValueOnce({versions: real})
  const result = history()
  await waitFor(() =>
    expect(result.current.data?.versions[1]?.record.text).toBe('before'),
  )
  await act(async () => {
    await result.current.refetch()
  })
  await waitFor(() => expect(result.current.data?.versions).toEqual(real))
  expect(mockCall).toHaveBeenCalledTimes(2)
})

it('does not mask other failures', async () => {
  const error = new Error('offline')
  mockCall.mockRejectedValueOnce(error)
  const result = history()
  await waitFor(() => expect(result.current.error).toBe(error))
  expect(mockCall).toHaveBeenCalledTimes(1)
})
