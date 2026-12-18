import {articleSourceDomain} from './sourceDomain'

it('names the article site without its www prefix', () => {
  expect(articleSourceDomain('https://www.theguardian.com/world/story')).toBe(
    'theguardian.com',
  )
})

it.each([
  ['https://n.pr/4abc', 'npr.org'],
  ['https://reut.rs/4abc', 'reuters.com'],
  ['https://f24.my/abc', 'france24.com'],
  ['https://ft.trib.al/abc', 'ft.com'],
])("names the publisher's site for its own short link %s", (url, domain) => {
  expect(articleSourceDomain(url)).toBe(domain)
})

it.each([
  'https://bit.ly/4abc',
  'https://buff.ly/4abc',
  'https://dlvr.it/TWG7LF',
  'https://ow.ly/abc',
  'https://tinyurl.com/abc',
  'https://t.co/abc',
])(
  'names no site for a generic short link %s, since its destination is unknown',
  url => {
    expect(articleSourceDomain(url)).toBeUndefined()
  },
)

it.each([
  ['https://www.politico.com/news/story', 'politico.com'],
  ['https://www.youtube.com/live/abc', 'youtube.com'],
  ['https://go.france24.com/abc', 'go.france24.com'],
])('keeps any other real site %s as it is', (url, domain) => {
  expect(articleSourceDomain(url)).toBe(domain)
})

it.each(['', 'not a url'])('names no site for %j', url => {
  expect(articleSourceDomain(url)).toBeUndefined()
})
