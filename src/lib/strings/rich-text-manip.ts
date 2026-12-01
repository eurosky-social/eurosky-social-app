import {type Facet, type RichText, UnicodeString} from '@bsky/sdk/richtext'

import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {toShortUrl} from './url-helpers'

/**
 * Shortens the text of each link to its address without the protocol, cut
 * off after a few characters of path. Facets in `keep`, such as the links an
 * edit left alone, keep their text, but still move when links before them get
 * shorter.
 */
export function shortenLinks(rt: RichText, keep: Facet[] = []): RichText {
  if (!rt.facets?.length) {
    return rt
  }
  rt = rt.clone()
  // clone() copies the facets, so find the ones to keep by their range.
  const kept = new Set(
    rt.facets?.filter(facet =>
      keep.some(
        k =>
          k.index.byteStart === facet.index.byteStart &&
          k.index.byteEnd === facet.index.byteEnd,
      ),
    ),
  )
  // enumerate the link facets
  if (rt.facets) {
    for (const facet of rt.facets) {
      const isLink = !!facet.features.find(f =>
        bsky.isType(app.bsky.richtext.facet.link, f),
      )
      if (!isLink || kept.has(facet)) {
        continue
      }

      // extract and shorten the URL
      const {byteStart, byteEnd} = facet.index
      const url = rt.unicodeText.slice(byteStart, byteEnd)
      const shortUrl = toShortUrl(url)
      /*
       * Leave text that doesn't shorten alone, such as a link with custom
       * text kept through an edit. Replacing it anyway would move the facets
       * after it by its UTF-16 length instead of its byte length.
       */
      if (shortUrl === url) {
        continue
      }
      const shortened = new UnicodeString(shortUrl)

      // insert the shorten URL
      rt.insert(byteStart, shortened.utf16)
      // update the facet to cover the new shortened URL
      facet.index.byteStart = byteStart
      facet.index.byteEnd = byteStart + shortened.length
      // remove the old URL
      rt.delete(byteStart + shortened.length, byteEnd + shortened.length)
    }
  }
  return rt
}

// filter out any mention facets that didn't map to a user
export function stripInvalidMentions(rt: RichText): RichText {
  if (!rt.facets?.length) {
    return rt
  }
  rt = rt.clone()
  if (rt.facets) {
    rt.facets = rt.facets?.filter(facet => {
      const mention = facet.features.find(f =>
        bsky.isType(app.bsky.richtext.facet.mention, f),
      )
      if (mention && !mention.did) {
        return false
      }
      return true
    })
  }
  return rt
}
