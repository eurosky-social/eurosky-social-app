import {type Facet, RichText, UnicodeString} from '@bsky/sdk/richtext'

import {toShortUrl} from '#/lib/strings/url-helpers'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'

// Posts can only be edited for a few minutes after going up.
export const EDIT_WINDOW_MS = 5 * 60 * 1000

// Small speed bump against throwaway accounts: must be a week old to edit.
export const MIN_ACCOUNT_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** Extra fields we write onto a post record on edit — not part of the lexicon. */
export type PostEditFields = {
  /** When the edit happened. Absent means never edited. */
  updatedAt?: string
  /** The original text, kept for history. */
  originalText?: string
}

export type EditedPostRecord = app.bsky.feed.post.Main & PostEditFields

type PostRecordForEditInfo = {
  text: string
  createdAt: string
} & PostEditFields

export function getPostEditInfo(record: PostRecordForEditInfo): {
  isEdited: boolean
  updatedAt: string | undefined
  originalText: string | undefined
} {
  const {updatedAt, originalText} = record as EditedPostRecord
  return {
    isEdited: typeof updatedAt === 'string',
    updatedAt: typeof updatedAt === 'string' ? updatedAt : undefined,
    originalText: typeof originalText === 'string' ? originalText : undefined,
  }
}

/**
 * Whether the user can edit this post right now. These are UX guardrails only -
 * nothing stops another client from writing to the repo directly. If we can't
 * work out the account's age, we fail closed.
 */
export function canEditPost({
  isAuthor,
  createdAt,
  updatedAt,
  accountCreatedAt,
  now = Date.now(),
}: {
  isAuthor: boolean
  createdAt: string
  updatedAt: unknown
  accountCreatedAt: string | undefined
  now?: number
}): boolean {
  if (!isAuthor) return false
  if (typeof updatedAt === 'string') return false

  const accountAgeMs = accountCreatedAt
    ? now - Date.parse(accountCreatedAt)
    : NaN
  if (Number.isNaN(accountAgeMs) || accountAgeMs < MIN_ACCOUNT_AGE_MS) {
    return false
  }

  const postAgeMs = now - Date.parse(createdAt)
  return postAgeMs >= 0 && postAgeMs <= EDIT_WINDOW_MS
}

/**
 * What to open the editor with when editing a post: its text, and the links
 * that text can't carry on its own.
 *
 * Posting shortens the links in the text (see `shortenLinks`), so the text no
 * longer holds their full address. A shortened link is written out in full
 * again when that detects as the same link where it stands, so it can be
 * edited like in a new post and is saved the same way. Every other link
 * (custom link text, such as a video comment's time link, or an address the
 * detection would read differently) keeps the text the post shows and is
 * returned as a facet on the new text, for the composer to carry through the
 * edit with `followTextChange`.
 *
 * Line breaks are written as "\n", as the web editor reads them.
 */
export function getEditableText({
  text,
  facets,
}: {
  text: string
  facets?: Facet[]
}): {text: string; facets: Facet[]} {
  const source = new UnicodeString(text)
  const links: EditableLink[] = []
  for (const facet of [...(facets ?? [])].sort(byStart)) {
    const uri = getLinkUri(facet)
    const previous = links.at(-1)
    if (
      !uri ||
      !isValidRange(source.utf8, facet.index) ||
      (previous && facet.index.byteStart < previous.facet.index.byteEnd)
    ) {
      continue
    }
    const label = source.slice(facet.index.byteStart, facet.index.byteEnd)
    links.push({
      facet,
      label,
      uri,
      expand: label !== uri && toShortUrl(uri) === label,
    })
  }

  /*
   * Take back each link written out in full that doesn't detect as the same
   * link. That changes the text around its neighbours, so check again; each
   * round turns off at least one link, so this ends.
   */
  let editable = writeEditableText(source, links)
  const undetected = () =>
    links.filter((link, i) => link.expand && !editable.detected[i])
  for (let off = undetected(); off.length > 0; off = undetected()) {
    for (const link of off) {
      link.expand = false
    }
    editable = writeEditableText(source, links)
  }
  return {
    text: editable.text,
    facets: editable.facets.filter((_, i) => !editable.detected[i]),
  }
}

type EditableLink = {
  facet: Facet
  label: string
  uri: string
  /** Whether to write the link out in full. */
  expand: boolean
}

/**
 * The text with each link written out in full or not, the links' facets on
 * it, and whether each one detects as the same link there.
 */
function writeEditableText(source: UnicodeString, links: EditableLink[]) {
  let text = ''
  let length = 0 // in UTF-8 bytes, like facet offsets
  const append = (part: string) => {
    const normalized = part.replace(/\r\n?/g, '\n')
    text += normalized
    length += new UnicodeString(normalized).length
  }
  let cursor = 0
  const facets: Facet[] = []
  for (const {facet, label, uri, expand} of links) {
    append(source.slice(cursor, facet.index.byteStart))
    const byteStart = length
    append(expand ? uri : label)
    facets.push({...facet, index: {byteStart, byteEnd: length}})
    cursor = facet.index.byteEnd
  }
  append(source.slice(cursor))

  const rt = new RichText({text})
  rt.detectFacetsWithoutResolution()
  const found = rt.facets ?? []
  const detected = facets.map(facet =>
    found.some(
      d =>
        d.index.byteStart === facet.index.byteStart &&
        d.index.byteEnd === facet.index.byteEnd &&
        getLinkUri(d) === getLinkUri(facet),
    ),
  )
  return {text, facets, detected}
}

/**
 * Moves facets along with one change to the text, such as typing or pasting,
 * and drops the ones the change touched. A facet that is kept always covers
 * the same text as before.
 *
 * The change is found from the start and end both texts share, on whole
 * characters. That is exact for a single change; for several at once it can
 * only drop more facets than needed. When text was only added or only
 * removed, the change could sit anywhere the shared start and end overlap
 * (typing "c" before "click" also reads as "c" + "c" + "lick"), so each facet
 * is placed outside it if any such reading allows.
 */
export function followTextChange(
  facets: Facet[],
  prevText: string,
  nextText: string,
): Facet[] {
  if (!facets.length || prevText === nextText) return facets
  const prev = new UnicodeString(prevText).utf8
  const next = new UnicodeString(nextText).utf8
  const shorter = Math.min(prev.length, next.length)
  let sameStart = 0
  while (sameStart < shorter && prev[sameStart] === next[sameStart]) {
    sameStart++
  }
  while (!isCharStart(prev, sameStart)) sameStart--
  let sameEnd = 0
  while (
    sameEnd < shorter &&
    prev[prev.length - 1 - sameEnd] === next[next.length - 1 - sameEnd]
  ) {
    sameEnd++
  }
  while (!isCharStart(prev, prev.length - sameEnd)) sameEnd--

  const shift = next.length - prev.length
  const stayed: Facet[] = []
  const moved: Facet[] = []
  for (const facet of facets) {
    const {byteStart, byteEnd} = facet.index
    if (byteEnd <= sameStart) {
      stayed.push(facet)
    } else if (byteStart >= prev.length - sameEnd) {
      moved.push({
        ...facet,
        index: {byteStart: byteStart + shift, byteEnd: byteEnd + shift},
      })
    }
  }
  // After a removal, two readings can put facets on the same text.
  return [
    ...stayed,
    ...moved.filter(m => !stayed.some(s => overlaps(s.index, m.index))),
  ]
}

/** How many recent texts of the editor to remember kept facets for. */
const KEPT_HISTORY_SIZE = 100

/** Recent texts of the editor with their kept facets, oldest first. */
export type KeptFacetsHistory = {text: string; facets: Facet[]}[]

/**
 * Follows one change to the editor's text with the kept facets (see
 * `followTextChange`). Going back to a recent text, as undo does, brings back
 * the facets it had, so undoing an edit that broke a link brings the link back
 * too. The history always keeps the text the editor opened with.
 */
export function followEditorChange(
  {
    keptFacets,
    keptHistory,
  }: {keptFacets: Facet[]; keptHistory: KeptFacetsHistory},
  prevText: string,
  nextText: string,
): {keptFacets: Facet[]; keptHistory: KeptFacetsHistory} {
  const followed = followTextChange(keptFacets, prevText, nextText)
  const seen = keptHistory.find(entry => entry.text === nextText)
  if (seen) {
    return {keptFacets: mergeKeptFacets(followed, seen.facets), keptHistory}
  }
  if (!followed.length) {
    return {keptFacets: followed, keptHistory}
  }
  return {
    keptFacets: followed,
    keptHistory: [
      ...keptHistory.slice(0, 1),
      ...keptHistory.slice(1).slice(-(KEPT_HISTORY_SIZE - 2)),
      {text: nextText, facets: followed},
    ],
  }
}

/**
 * The facets to save an edit with: the kept ones from `followTextChange`, and
 * the ones detected from the text that don't overlap them. A kept facet wins
 * because it has the post's address, while a detected one only has what the
 * text shows.
 */
export function mergeKeptFacets(
  kept: Facet[],
  detected: Facet[] = [],
): Facet[] {
  return [
    ...kept,
    ...detected.filter(
      facet => !kept.some(k => overlaps(k.index, facet.index)),
    ),
  ].sort(byStart)
}

function byStart(a: Facet, b: Facet): number {
  return a.index.byteStart - b.index.byteStart
}

function overlaps(a: Facet['index'], b: Facet['index']): boolean {
  return a.byteStart < b.byteEnd && b.byteStart < a.byteEnd
}

function getLinkUri(facet: Facet): string | undefined {
  for (const feature of facet.features) {
    if (bsky.isType(app.bsky.richtext.facet.link, feature)) {
      return feature.uri
    }
  }
}

/**
 * Whether a facet's range is non-empty, inside the text, and starts and ends
 * on whole characters, so slicing the text with it is safe.
 */
function isValidRange(
  utf8: Uint8Array,
  {byteStart, byteEnd}: Facet['index'],
): boolean {
  return (
    Number.isInteger(byteStart) &&
    Number.isInteger(byteEnd) &&
    byteStart >= 0 &&
    byteStart < byteEnd &&
    byteEnd <= utf8.length &&
    isCharStart(utf8, byteStart) &&
    isCharStart(utf8, byteEnd)
  )
}

/** UTF-8 continuation bytes are 0b10xxxxxx; a character never starts on one. */
function isCharStart(utf8: Uint8Array, i: number): boolean {
  return i === utf8.length || (utf8[i] & 0xc0) !== 0x80
}
