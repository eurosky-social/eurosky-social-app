import {type app} from '#/lexicons'
import {getEditedAt, withEditMetadata, withRecordHistory} from './metadata'

const createdAt = '2026-12-16T12:00:00.000Z'
const updatedAt = '2026-12-16T12:01:00.000Z'
const editedAt = '2026-12-16T12:02:00.000Z'
const indexedEdit = '2026-12-16T12:02:01.000Z'
const original: app.bsky.feed.post.Main = {
  $type: 'app.bsky.feed.post',
  text: 'first',
  createdAt,
}

const view: app.bsky.feed.defs.PostView = {
  uri: 'at://did:plc:alice/app.bsky.feed.post/1',
  cid: 'bafyreidljrqzwk2pdszzzmogqjp4fc67twv4hd6bqfvkmr5tr3hgmfz2ra',
  author: {did: 'did:plc:alice', handle: 'alice.example'},
  indexedAt: indexedEdit,
  record: original,
}

it('prefers the view over record metadata and accepts legacy timestamps', () => {
  const record = {editedAt, updatedAt}
  expect(getEditedAt({editedAt: indexedEdit, record})).toBe(indexedEdit)
  expect(getEditedAt({record})).toBe(editedAt)
  expect(getEditedAt({record: {editedAt: 'bad', updatedAt}})).toBe(updatedAt)
  expect(getEditedAt({record: {updatedAt: 123}})).toBeUndefined()
  expect(getEditedAt({record: original})).toBeUndefined()
})

it('does not spend an edit on normalized text or empty optional fields', () => {
  expect(
    withEditMetadata(original, {...original, facets: [], langs: []}),
  ).toBeUndefined()
})

it('keeps the previous text even for a non-text edit', () => {
  for (const change of [{text: 'second'}, {langs: ['de']}]) {
    const next = {...original, ...change}
    const saved = withEditMetadata(original, next)
    expect(saved).toMatchObject({...next, originalText: 'first'})
    expect(getEditedAt({record: saved})).toBe(saved?.editedAt)
  }
})

it.each([{editedAt}, {updatedAt}])(
  'reconstructs text-only history newest first from %o',
  metadata => {
    const record = {...original, ...metadata, originalText: '', facets: []}
    const post = {
      ...view,
      record,
      likeCount: 3,
    }
    const [current, first] = withRecordHistory([post])
    expect(current.editedAt).toBe(getEditedAt({record}))
    expect(current.record).toBe(record)
    expect(first.indexedAt).toBe(createdAt)
    expect(first.record).toEqual({...original, text: ''})
    expect(first.likeCount).toBeUndefined()
    expect(getEditedAt(first)).toBeUndefined()
  },
)

it('leaves real versions and incomplete records alone', () => {
  const post = {...view, record: {...original, editedAt}}
  const edited = {
    ...view,
    record: {...original, editedAt, originalText: 'first'},
  }
  for (const versions of [[], [post], [edited, post]]) {
    expect(withRecordHistory(versions)).toBe(versions)
  }
})
