import {type RichText as RichTextAPI} from '@bsky/sdk/richtext'

/**
 * Splits a post's text into a headline (its first line) and a body (the rest),
 * keeping links, mentions and tags attached to the right words in each.
 */
export function splitHeadline(text: RichTextAPI): {
  headline: RichTextAPI
  body?: RichTextAPI
} {
  const value = text.text
  const lineEnd = value.indexOf('\n')
  if (lineEnd === -1) {
    return {headline: text.clone()}
  }
  let bodyStart = lineEnd
  while (bodyStart < value.length && /\s/.test(value[bodyStart])) bodyStart++

  /* RichText edits take UTF-8 byte offsets, not string indices. */
  const toBytes = (index: number) =>
    text.unicodeText.utf16IndexToUtf8Index(index)
  const end = text.unicodeText.length
  const headline = text.clone().delete(toBytes(lineEnd), end)
  if (bodyStart >= value.length) {
    return {headline}
  }
  return {headline, body: text.clone().delete(0, toBytes(bodyStart))}
}
