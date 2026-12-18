import {fireEvent, render, screen} from '@testing-library/react-native'

import {PreviewCardActions} from './PreviewCardActions'

jest.mock('@lingui/react', () => ({
  useLingui: () => ({
    _: ({message}: {message: string}) => message,
    i18n: {_: ({message}: {message: string}) => message},
  }),
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  web: (style: unknown) => style,
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: new Proxy({}, {get: () => '#000'}),
  }),
}))
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/components/PostControls/PostControlButton', () => {
  const {Pressable} = require('react-native') as typeof import('react-native')
  return {
    PostControlButton: Pressable,
    PostControlButtonIcon: () => null,
  }
})
jest.mock('./CardActions', () => ({
  useCardTime: () => ({label: '2m ago', full: '11 Nov 2026, 09:58'}),
}))

/** Counts are hidden from assistive technology; the card's label reads them. */
const hidden = {includeHiddenElements: true}

const post = {
  uri: 'at://did:plc:fake-a/app.bsky.feed.post/one',
  cid: 'bafyfake',
  author: {did: 'did:plc:fake-a', handle: 'a.news.example'},
  record: {},
  indexedAt: '2026-11-27T08:00:00Z',
  replyCount: 3,
  repostCount: 4,
  likeCount: 12,
} as unknown as Parameters<typeof PreviewCardActions>[0]['post']

it('toggles a like on screen only', () => {
  render(<PreviewCardActions post={post} createdAt={post.indexedAt} />)
  const like = screen.getByTestId('newsCardLike')
  expect(like.props.label).toBe('Like')
  expect(screen.getByTestId('newsCardLikeCount', hidden)).toHaveTextContent(
    '12',
  )
  fireEvent.press(like)
  expect(screen.getByTestId('newsCardLike').props.label).toBe('Unlike')
  expect(screen.getByTestId('newsCardLikeCount', hidden)).toHaveTextContent(
    '13',
  )
})

it('toggles repost and bookmark on screen only', () => {
  render(<PreviewCardActions post={post} createdAt={post.indexedAt} />)
  fireEvent.press(screen.getByTestId('newsCardRepost'))
  expect(screen.getByTestId('newsCardRepostCount', hidden)).toHaveTextContent(
    '5',
  )
  fireEvent.press(screen.getByTestId('newsCardBookmark'))
  expect(screen.getByTestId('newsCardBookmark').props.label).toBe(
    'Remove from saved posts',
  )
})

it('shows the time and links nowhere', () => {
  render(<PreviewCardActions post={post} createdAt={post.indexedAt} />)
  expect(screen.getByTestId('newsCardTime')).toHaveTextContent('2m ago')
  expect(
    screen.UNSAFE_root.findAll(node => node.props.to !== undefined),
  ).toHaveLength(0)
})
