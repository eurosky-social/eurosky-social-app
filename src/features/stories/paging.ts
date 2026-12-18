import {type DutchThreadsResponse} from '#/features/news/dutch/types'

/**
 * The offset of the page after `page`, or undefined at the end: when the
 * service has no more, or sent an empty page.
 */
export function nextStoriesOffset(
  page: Pick<DutchThreadsResponse, 'offset' | 'threads' | 'total'>,
): number | undefined {
  const next = page.offset + page.threads.length
  return page.threads.length > 0 && next < page.total ? next : undefined
}
