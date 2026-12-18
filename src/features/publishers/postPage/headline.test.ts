import {RichText as RichTextAPI} from '@bsky/sdk/richtext'

import {splitHeadline} from './headline'

function linkFacet(text: string, target: string, uri: `${string}:${string}`) {
  const encoder = new TextEncoder()
  const start = text.indexOf(target)
  const byteStart = encoder.encode(text.slice(0, start)).length
  return {
    index: {byteStart, byteEnd: byteStart + encoder.encode(target).length},
    features: [{$type: 'app.bsky.richtext.facet#link' as const, uri}],
  }
}

it('uses the first line as the headline and the rest as the body', () => {
  const {headline, body} = splitHeadline(
    new RichTextAPI({text: 'Photos: The storm hits\nMore at our live page.'}),
  )
  expect(headline.text).toBe('Photos: The storm hits')
  expect(body?.text).toBe('More at our live page.')
})

it('uses the whole text as the headline when there is a single line', () => {
  const {headline, body} = splitHeadline(
    new RichTextAPI({text: 'The storm hits the coast'}),
  )
  expect(headline.text).toBe('The storm hits the coast')
  expect(body).toBeUndefined()
})

it('drops the blank lines between headline and body', () => {
  const {body} = splitHeadline(
    new RichTextAPI({text: 'Headline\n\n\nFirst paragraph'}),
  )
  expect(body?.text).toBe('First paragraph')
})

it('keeps a link in the body pointing at the same words after the split', () => {
  const text = 'Headline 🌊\nRead more at example.com today'
  const {headline, body} = splitHeadline(
    new RichTextAPI({
      text,
      facets: [linkFacet(text, 'example.com', 'https://example.com')],
    }),
  )
  expect(headline.facets ?? []).toHaveLength(0)
  const facet = body?.facets?.[0]
  const bytes = new TextEncoder().encode(body?.text)
  expect(
    new TextDecoder().decode(
      bytes.slice(facet?.index.byteStart, facet?.index.byteEnd),
    ),
  ).toBe('example.com')
})

it('keeps a link in the headline', () => {
  const text = 'Live: example.com coverage\nBody'
  const {headline} = splitHeadline(
    new RichTextAPI({
      text,
      facets: [linkFacet(text, 'example.com', 'https://example.com')],
    }),
  )
  expect(headline.facets).toHaveLength(1)
})
