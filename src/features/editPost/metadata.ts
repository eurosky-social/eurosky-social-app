import {isDatetimeString, toDatetimeString} from '@atproto/syntax'
import deepEqual from 'fast-deep-equal'

import {type app} from '#/lexicons'

type Post = app.bsky.feed.post.Main
type PostView = app.bsky.feed.defs.PostView

/** AppView metadata wins over author-provided fields, including legacy edits. */
export function getEditedAt({
  editedAt,
  record,
}: {
  editedAt?: string
  record?: unknown
}) {
  if (isDatetimeString(editedAt)) return editedAt
  if (!record || typeof record !== 'object') return
  for (const key of ['editedAt', 'updatedAt'] as const) {
    const value = (record as Record<string, unknown>)[key]
    if (isDatetimeString(value)) return value
  }
}

/** Compare the resolved fields before adding metadata: even a metadata-only write spends the edit. */
export function withEditMetadata(original: Post, next: Post) {
  if (
    original.text === next.text &&
    deepEqual(original.facets ?? [], next.facets ?? []) &&
    deepEqual(original.langs ?? [], next.langs ?? []) &&
    deepEqual(original.embed, next.embed) &&
    deepEqual(original.labels, next.labels)
  ) {
    return
  }
  return {
    ...next,
    editedAt: toDatetimeString(new Date()),
    originalText: original.text,
  }
}

/** Reconstruct only text, not the current text's facet offsets or engagement. */
export function withRecordHistory(versions: PostView[]): PostView[] {
  if (versions.length !== 1) return versions
  const [post] = versions
  const editedAt = getEditedAt(post)
  const record = post.record as Post & {originalText?: unknown}
  if (
    !editedAt ||
    typeof record?.originalText !== 'string' ||
    !isDatetimeString(record.createdAt)
  ) {
    return versions
  }
  const original: PostView = {
    uri: post.uri,
    author: post.author,
    cid: post.cid,
    indexedAt: record.createdAt,
    labels: post.labels,
    record: {
      $type: 'app.bsky.feed.post',
      createdAt: record.createdAt,
      text: record.originalText,
    },
  }
  return [{...post, editedAt}, original]
}
