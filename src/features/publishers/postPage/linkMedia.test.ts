import {storyLinkMedia} from './linkMedia'

function link(uri: `${string}:${string}`, thumb?: `${string}:${string}`) {
  return {uri, title: 'A title', description: '', thumb}
}

it('plays a video link in a wide player', () => {
  expect(
    storyLinkMedia(link('https://www.youtube.com/watch?v=videoId'), undefined),
  ).toMatchObject({type: 'player', width: 'wide'})
})

it('plays an audio link in a column-width player', () => {
  expect(
    storyLinkMedia(link('https://open.spotify.com/track/abc123'), undefined),
  ).toMatchObject({type: 'player', width: 'column'})
})

it("shows the preview image when the reader has hidden that player's source", () => {
  expect(
    storyLinkMedia(
      link('https://www.youtube.com/watch?v=videoId', 'https://img/thumb.jpg'),
      {youtube: 'hide'},
    ),
  ).toEqual({type: 'image'})
})

it('shows nothing when the source is hidden and the link has no preview image', () => {
  expect(
    storyLinkMedia(link('https://www.youtube.com/watch?v=videoId'), {
      youtube: 'hide',
    }),
  ).toEqual({type: 'none'})
})

it('animates a Giphy link', () => {
  expect(
    storyLinkMedia(link('https://giphy.com/gifs/funny-cat-abc123'), undefined),
  ).toMatchObject({type: 'gif', provider: 'external'})
})

it('animates a Tenor link even when Tenor is hidden, as normal posts do', () => {
  expect(
    storyLinkMedia(
      link('https://media.tenor.com/xyzAAAAC/cat.gif?hh=200&ww=300'),
      {tenor: 'hide'},
    ),
  ).toMatchObject({type: 'gif', provider: 'embedded'})
})

it('shows the preview image of an ordinary article link', () => {
  expect(
    storyLinkMedia(
      link('https://www.theguardian.com/story', 'https://img/thumb.jpg'),
      undefined,
    ),
  ).toEqual({type: 'image'})
})

it('shows nothing for an article link without a preview image', () => {
  expect(
    storyLinkMedia(link('https://www.theguardian.com/story'), undefined),
  ).toEqual({type: 'none'})
})
