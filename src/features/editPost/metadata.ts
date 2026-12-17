import {isDatetimeString} from '@atproto/syntax'

import {type app} from '#/lexicons'

type PostView = app.bsky.feed.defs.PostView

/** Only the old delete-and-recreate editor stored both fields together. */
function getLegacyEdit(record: unknown) {
  const legacy = record as {updatedAt?: unknown; originalText?: unknown} | null
  if (
    isDatetimeString(legacy?.updatedAt) &&
    typeof legacy.originalText === 'string'
  ) {
    return {updatedAt: legacy.updatedAt, originalText: legacy.originalText}
  }
}

export function getEditedAt({
  editedAt,
  record,
}: {
  editedAt?: string
  record?: unknown
}) {
  return isDatetimeString(editedAt)
    ? editedAt
    : getLegacyEdit(record)?.updatedAt
}

/** Reconstruct only legacy text, not the current text's facet offsets or engagement. */
export function withRecordHistory(versions: PostView[]): PostView[] {
  if (versions.length !== 1) return versions
  const [post] = versions
  const legacy = getLegacyEdit(post.record)
  if (!legacy || !isDatetimeString(post.record.createdAt)) return versions

  const original: PostView = {
    uri: post.uri,
    author: post.author,
    cid: post.cid,
    indexedAt: post.record.createdAt,
    labels: post.labels,
    record: {
      $type: 'app.bsky.feed.post',
      createdAt: post.record.createdAt,
      text: legacy.originalText,
    },
  }
  return [post, original]
}
