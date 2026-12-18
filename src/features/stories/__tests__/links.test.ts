import {articleHref, shareableUrl, storyHref} from '../links'

describe('links', () => {
  it('builds the story and article addresses', () => {
    expect(storyHref('a1b2c3d4e5f6')).toBe('/stories/a1b2c3d4e5f6')
    expect(articleHref('https://news.example/a?b=1&c=2')).toBe(
      '/article?url=https%3A%2F%2Fnews.example%2Fa%3Fb%3D1%26c%3D2',
    )
  })

  it('puts the page on the app’s own web address', () => {
    expect(shareableUrl('/stories/abc', 'https://news.mu.social/')).toBe(
      'https://news.mu.social/stories/abc',
    )
  })
})
