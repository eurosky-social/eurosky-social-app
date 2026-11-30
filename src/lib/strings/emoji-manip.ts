type FoundEmoji = {
  value: string
  index: number
}

const SHORTCODE_QUERY_RE = /^[a-z0-9][a-z0-9_+-]+$/i
const THUMBS_QUERY_RE = /^[+-]1$/

/**
 * Whether the text typed after a colon looks like the start of an emoji
 * shortcode, as opposed to an emoticon (":D", ":-)", ":3"), a time (":30") or
 * other punctuation ("::"). Requires two characters and a letter, with "+1"
 * and "-1" as the only exceptions.
 */
export function isEmojiShortcodeQuery(query: string): boolean {
  if (THUMBS_QUERY_RE.test(query)) return true
  return SHORTCODE_QUERY_RE.test(query) && /[a-z]/i.test(query)
}

/**
 * Finds an emoji shortcode query at the cursor. Shortcodes only start at the
 * beginning of the text or after whitespace, which avoids matching URL ports
 * and ordinary punctuation, and the query has to look like a shortcode (see
 * isEmojiShortcodeQuery), which avoids emoticons and times.
 */
export function getEmojiAt(
  text: string,
  cursorPos: number,
): FoundEmoji | undefined {
  const re = /(^|\s):([a-z0-9_+-]*)/gi
  let match

  while ((match = re.exec(text))) {
    const whitespaceOffset = match[1].length
    const index = match.index + whitespaceOffset
    const matchLength = match[0].length - whitespaceOffset
    const matchEnd = index + matchLength

    /*
     * onChangeText fires before onSelectionChange on native. Check the text,
     * rather than the cursor, so a newly typed closing colon always dismisses
     * the active autocomplete.
     */
    if (text[matchEnd] === ':') continue
    if (!isEmojiShortcodeQuery(match[2])) continue

    if (cursorPos >= index && cursorPos <= matchEnd) {
      return {value: match[2], index}
    }
  }

  return undefined
}

/** Replaces the emoji shortcode query at the cursor with a Unicode emoji. */
export function insertEmojiAt(
  text: string,
  cursorPos: number,
  emoji: string,
): string {
  const target = getEmojiAt(text, cursorPos)
  if (!target) return text

  const targetEnd = target.index + target.value.length + 1
  const suffix = text.slice(targetEnd)
  const trailingSpace = suffix.length === 0 || !/^\s/.test(suffix) ? ' ' : ''

  return `${text.slice(0, target.index)}${emoji}${trailingSpace}${suffix}`
}

type ClosedEmojiShortcode = {
  /** The shortcode without its colons. */
  value: string
  /** Where the opening colon is. */
  index: number
  /** Just past the closing colon. */
  end: number
}

/**
 * Finds a shortcode that the latest edit completed: the only change from
 * prevText to text is one typed colon, and it closes a shortcode query.
 * Completed shortcodes that were already in the text, or that arrive whole
 * in a paste, are not reported.
 */
export function getClosedEmojiShortcode(
  prevText: string,
  text: string,
): ClosedEmojiShortcode | undefined {
  if (text.length !== prevText.length + 1) return undefined

  let colonPos = 0
  while (colonPos < prevText.length && prevText[colonPos] === text[colonPos]) {
    colonPos++
  }
  if (text[colonPos] !== ':') return undefined
  if (text.slice(colonPos + 1) !== prevText.slice(colonPos)) return undefined
  // Typing a colon in front of an existing one, as in "::".
  if (text[colonPos + 1] === ':') return undefined

  const match = /(?:^|\s):([a-z0-9_+-]+)$/i.exec(text.slice(0, colonPos))
  if (!match || !isEmojiShortcodeQuery(match[1])) return undefined

  return {
    value: match[1],
    index: colonPos - match[1].length - 1,
    end: colonPos + 1,
  }
}
