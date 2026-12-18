import {
  type DutchArchivedEvent,
  type DutchArchivedThread,
  type DutchEvent,
  type DutchThread,
} from '#/features/news/dutch/types'

/** An archived snapshot: the headline is left, the articles and posts are not. */
export function isArchivedStory(
  thread: DutchThread | DutchArchivedThread,
): thread is DutchArchivedThread {
  return thread.state === 'archived'
}

export function isArchivedEvent(
  event: DutchEvent | DutchArchivedEvent,
): event is DutchArchivedEvent {
  return event.state === 'archived'
}
