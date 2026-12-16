/**
 * One page the reader opened: an article, a story or a video. Kept on this
 * device only, newest first, for the Recently read section of You.
 */
export type RecentRead = {
  /** The page's address in the app. Also what makes two reads the same. */
  href: string
  kind: 'article' | 'story' | 'video'
  title: string
  /** The publication or account it came from, where known. */
  source?: string
  /** A picture to show beside it, where there is one. */
  image?: string
  /** When it was opened, in milliseconds since the epoch. */
  at: number
}
