import {type app} from '#/lexicons'
import {getEditedAt, withRecordHistory} from './metadata'

const createdAt = '2026-12-16T12:00:00.000Z'
const updatedAt = '2026-12-16T12:01:00.000Z'
const editedAt = '2026-12-16T12:02:00.000Z'
const legacy = {updatedAt, originalText: ''}
const view: app.bsky.feed.defs.PostView = {
  uri: 'at://did:plc:alice/app.bsky.feed.post/1',
  cid: 'bafyreidljrqzwk2pdszzzmogqjp4fc67twv4hd6bqfvkmr5tr3hgmfz2ra',
  author: {did: 'did:plc:alice', handle: 'alice.example'},
  indexedAt: updatedAt,
  record: {$type: 'app.bsky.feed.post', text: 'after', createdAt},
}

it('prefers the AppView timestamp and accepts the legacy pair', () => {
  expect(getEditedAt({editedAt, record: legacy})).toBe(editedAt)
  expect(getEditedAt({record: legacy})).toBe(updatedAt)
})

it.each([
  {updatedAt},
  {editedAt, originalText: 'before'},
  {updatedAt, originalText: 123},
  {updatedAt: 123, originalText: 'before'},
])('ignores unrelated record fields %o', fields => {
  const post = {...view, record: {...view.record, ...fields}}
  expect(getEditedAt(post)).toBeUndefined()
  expect(withRecordHistory([post])).toEqual([post])
  expect(withRecordHistory([{...post, editedAt}])).toHaveLength(1)
})

it('only reconstructs text for a legacy edit without server history', () => {
  const post = {
    ...view,
    record: {...view.record, ...legacy, facets: []},
    likeCount: 3,
  }
  const [current, first] = withRecordHistory([post])
  expect(current).toBe(post)
  expect(first.indexedAt).toBe(createdAt)
  expect(first.record).toEqual({
    $type: 'app.bsky.feed.post',
    createdAt,
    text: '',
  })
  expect(first.likeCount).toBeUndefined()
  expect(getEditedAt(first)).toBeUndefined()
  const real = [post, view]
  expect(withRecordHistory(real)).toBe(real)
})
