import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {DutchTimeoutError} from '#/features/news/dutch/errors'
import {type DutchThread} from '#/features/news/dutch/types'
import {story as makeStory} from '#/features/stories/__tests__/fixtures'
import {
  createTodayStoriesQueryKey,
  type TodayListParams,
  useTodayStoryLists,
} from '../queries'

const mockFetch = jest.fn()

jest.mock('#/state/session', () => ({
  useMaybePdsClient: () => ({}),
}))
jest.mock('#/features/news/dutch/config', () => ({
  DUTCH_WORLD_SCOPE: 'all',
  IS_DUTCH_API_CONFIGURED: true,
  buildDutchApiUrl: (path: string, params: Record<string, unknown>) =>
    `${path}?${Object.entries(params)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${String(value)}`)
      .join('&')}`,
}))
jest.mock('#/features/news/dutch/queries', () => ({
  fetchDutchApi: (...args: unknown[]) => mockFetch(...args),
}))

/** The `sort` and `theme` of a read, from its address. */
function listOf(url: string) {
  const params = new URLSearchParams(url.split('?')[1])
  return params.get('theme') ?? params.get('sort') ?? ''
}

function answer(threads: DutchThread[]) {
  return Promise.resolve({threads})
}

function render(lists: TodayListParams[], queryClient = new QueryClient()) {
  const hook = renderHook(
    ({value}: {value: TodayListParams[]}) => useTodayStoryLists(value),
    {
      initialProps: {value: lists},
      wrapper: ({children}) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    },
  )
  return {...hook, queryClient}
}

const TOP: TodayListParams = {sort: 'burst', days: 1}
const topics = ['economy', 'science', 'culture', 'health', 'climate'].map(
  (theme): TodayListParams => ({sort: 'burst', theme}),
)

beforeEach(() => {
  mockFetch.mockReset()
})

describe('useTodayStoryLists', () => {
  it('asks for Top stories alone, then the rest a few at a time', async () => {
    let releaseTop: () => void = () => {}
    mockFetch.mockImplementation((_client: unknown, url: string) =>
      listOf(url) === 'burst'
        ? new Promise(resolve => {
            releaseTop = () => resolve({threads: [makeStory()]})
          })
        : answer([makeStory()]),
    )
    const {result} = render([TOP, ...topics])
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))
    expect(result.current.loading).toBe(true)

    act(() => releaseTop())
    await waitFor(() => expect(result.current.loading).toBe(false))
    const asked = mockFetch.mock.calls.map(([, url]) => listOf(url as string))
    expect(asked[0]).toBe('burst')
    expect(asked.slice(1).sort()).toEqual(topics.map(t => t.theme).sort())
  })

  it('starts again from Top stories alone when the lists change', async () => {
    mockFetch.mockImplementation(() => answer([makeStory()]))
    const {result, rerender} = render([TOP, ...topics])
    await waitFor(() => expect(result.current.loading).toBe(false))

    mockFetch.mockClear()
    let releaseTop: () => void = () => {}
    mockFetch.mockImplementation((_client: unknown, url: string) =>
      listOf(url) === 'burst'
        ? new Promise(resolve => {
            releaseTop = () => resolve({threads: [makeStory()]})
          })
        : answer([makeStory()]),
    )
    /* Following a publication changes every list. */
    const boosted = [TOP, ...topics].map(list => ({...list, boost: 'did:a'}))
    rerender({value: boosted})
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    expect(mockFetch).toHaveBeenCalledTimes(1)
    act(() => releaseTop())
    await waitFor(() => expect(result.current.loading).toBe(false))
  })

  it('reports a list that failed, so the page never says it is up to date', async () => {
    mockFetch.mockImplementation((_client: unknown, url: string) =>
      listOf(url) === 'science'
        ? Promise.reject(new DutchTimeoutError('took longer than 20s'))
        : answer([makeStory()]),
    )
    const {result} = render([TOP, ...topics])
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.failedCount).toBe(1)
    expect(result.current.allFailed).toBe(false)
    expect(result.current.lists[2]).toEqual([])
    expect(result.current.firstError).toBeInstanceOf(DutchTimeoutError)
  })

  it('keeps the stories it had when a refresh fails', async () => {
    const story = makeStory({key: 'kept'})
    mockFetch.mockImplementation(() => answer([story]))
    const {result, queryClient} = render([TOP])
    await waitFor(() => expect(result.current.lists[0]).toEqual([story]))

    mockFetch.mockImplementation(() =>
      Promise.reject(new DutchTimeoutError('took longer than 20s')),
    )
    await act(async () => {
      await queryClient.refetchQueries()
    })
    await waitFor(() => expect(result.current.refreshFailed).toBe(true))
    expect(result.current.lists[0]).toEqual([story])
    expect(result.current.failedCount).toBe(0)
    expect(result.current.allFailed).toBe(false)
  })

  it('reads a list without the lift when the lifted read is too slow', async () => {
    mockFetch.mockImplementation(
      (_client: unknown, url: string, {timeoutMs}: {timeoutMs: number}) =>
        url.includes('boost=')
          ? Promise.reject(
              new DutchTimeoutError(`took longer than ${timeoutMs}ms`),
            )
          : answer([makeStory()]),
    )
    const {result} = render([{...TOP, boost: 'did:a'}])
    await waitFor(() => expect(result.current.lists[0]).toHaveLength(1))
    const [first, second] = mockFetch.mock.calls as [
      unknown,
      string,
      {timeoutMs: number},
    ][]
    expect(first[1]).toContain('boost=did:a')
    expect(first[2]).toEqual({timeoutMs: 8_000})
    expect(second[1]).not.toContain('boost=')
    expect(second[2]).toEqual({timeoutMs: 20_000})
  })

  it('says Top stories failed, and asks for nothing more, when there are no earlier ones', async () => {
    mockFetch.mockImplementation(() =>
      Promise.reject(new DutchTimeoutError('took longer than 20s')),
    )
    const {result} = render([TOP, ...topics])
    await waitFor(() => expect(result.current.allFailed).toBe(true))
    expect(result.current.loading).toBe(false)
    expect(result.current.refreshFailed).toBe(false)
    expect(result.current.lists[0]).toEqual([])
    /* The service was too slow for Top stories: the topics wait. */
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('shows the last Top stories while this edition’s load', async () => {
    const earlier = makeStory({key: 'earlier'})
    const queryClient = new QueryClient()
    queryClient.setQueryData(
      createTodayStoriesQueryKey(
        {sort: 'burst', days: 1, lang: 'nl'},
        {persist: true},
      ),
      [earlier],
    )
    mockFetch.mockImplementation(() => new Promise(() => {}))
    const {result} = render([TOP, ...topics], queryClient)
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))
    expect(result.current.lists[0]).toEqual([earlier])
    expect(result.current.loading).toBe(true)
    expect(result.current.refreshFailed).toBe(false)
  })

  it('keeps the last Top stories when this edition’s fail, and tries again from them', async () => {
    const earlier = makeStory({key: 'earlier'})
    const queryClient = new QueryClient()
    queryClient.setQueryData(
      createTodayStoriesQueryKey(
        {sort: 'burst', days: 1, lang: 'nl'},
        {persist: true},
      ),
      [earlier],
    )
    mockFetch.mockImplementation(() =>
      Promise.reject(new DutchTimeoutError('took longer than 20s')),
    )
    const {result} = render([TOP, ...topics], queryClient)
    await waitFor(() => expect(result.current.refreshFailed).toBe(true))
    expect(result.current.lists[0]).toEqual([earlier])
    expect(result.current.allFailed).toBe(false)
    expect(result.current.loading).toBe(false)
    expect(result.current.updatedAt).toBeDefined()
    expect(mockFetch).toHaveBeenCalledTimes(1)

    const fresh = makeStory({key: 'fresh'})
    mockFetch.mockImplementation(() => answer([fresh]))
    await act(async () => {
      await result.current.retryFailed()
    })
    await waitFor(() => expect(result.current.lists[0]).toEqual([fresh]))
    expect(result.current.refreshFailed).toBe(false)
    /* Top stories answered, so the topics are asked for now. */
    await waitFor(() =>
      expect(result.current.lists.slice(1)).toEqual(topics.map(() => [fresh])),
    )
    expect(result.current.loading).toBe(false)
  })
})
