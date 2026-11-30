/*
 * Runs the emoji suggestion inside a real TipTap editor, so the trigger
 * matching, key handling and replacement are TipTap's own. Only the popup
 * (tippy) and TipTap's React renderer are replaced; the list component and
 * the emoji search are real.
 *
 * The React Native jest preset can't run in the jsdom test environment, so
 * the DOM the editor needs is installed by hand below.
 */
import {createElement as mockCreateElement, createRef} from 'react'
import {beforeEach, describe, expect, it, jest} from '@jest/globals'
import {render as mockRender, renderHook} from '@testing-library/react-native'
import {Editor} from '@tiptap/core'
import {Document} from '@tiptap/extension-document'
import Hardbreak from '@tiptap/extension-hard-break'
import {Mention} from '@tiptap/extension-mention'
import {Paragraph} from '@tiptap/extension-paragraph'
import {Text as TiptapText} from '@tiptap/extension-text'
import {JSDOM} from 'jsdom'

import {
  type AutocompleteRef,
  createEmojiSuggestion,
} from '#/view/com/composer/text-input/web/Autocomplete'
import {useEmojiSearch} from '#/components/Autocomplete/useAutocomplete/useEmojiSearch'

type ListRef = {onKeyDown: (props: {event: {key: string}}) => boolean}
type ListProps = {items: {key: string}[]}
type ListComponent = React.ComponentType<
  ListProps & {ref: (ref: ListRef | null) => void}
>

/** The lists currently on screen, most recent last. */
const mockOpenLists: {props: ListProps}[] = []

jest.mock('@tiptap/react', () => {
  /** Renders the list with React's test renderer instead of into the DOM. */
  class ReactRenderer {
    element = {}
    ref: ListRef | null = null
    props: ListProps
    component: ListComponent
    view: ReturnType<typeof mockRender>

    constructor(component: ListComponent, {props}: {props: ListProps}) {
      this.component = component
      this.props = props
      this.view = mockRender(this.createElement())
      mockOpenLists.push(this)
    }

    createElement() {
      return mockCreateElement(this.component, {
        ...this.props,
        ref: (ref: ListRef | null) => {
          this.ref = ref
        },
      })
    }

    updateProps(props: ListProps) {
      this.props = {...this.props, ...props}
      this.view.rerender(this.createElement())
    }

    destroy() {
      this.view.unmount()
      mockOpenLists.splice(mockOpenLists.indexOf(this), 1)
    }
  }

  return {ReactRenderer}
})
jest.mock('tippy.js', () => ({
  __esModule: true,
  default: () => [{destroy: () => {}, setProps: () => {}}],
}))
jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: () => ''}),
  Trans: () => null,
}))
jest.mock('#/alf', () => ({
  atoms: {},
  useTheme: () => ({atoms: {}}),
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<{Text: unknown}>('react-native').Text,
}))
jest.mock('#/components/ProfileCard', () => ({}))
jest.mock('#/state/preferences/moderation-opts', () => ({}))

/**
 * Lets the suggestion plugin's async item lookup and render settle. Not
 * wrapped in act(): the list is rendered from inside this wait, and a render
 * nested in an outer act() is not flushed until that one ends.
 */
async function settle() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

function createEditor(text: string = '') {
  const {result} = renderHook(() => useEmojiSearch())
  const element = document.createElement('div')
  document.body.appendChild(element)

  const editor = new Editor({
    element,
    extensions: [
      Document,
      Paragraph,
      TiptapText,
      Hardbreak,
      Mention.configure({
        suggestions: [
          createEmojiSuggestion({
            search: result.current,
            autocompleteRef: createRef<AutocompleteRef>(),
          }),
        ],
      }),
    ],
    content: text
      ? {
          type: 'doc',
          content: [{type: 'paragraph', content: [{type: 'text', text}]}],
        }
      : undefined,
  })

  return editor
}

/** Types one character at a time, as a keyboard would. */
async function type(editor: Editor, text: string) {
  for (const char of text) {
    editor.view.dispatch(editor.state.tr.insertText(char))
    await settle()
  }
}

/**
 * Sends a key through the editor's key handlers, including TipTap's own.
 * Returns whether one of them took the key.
 */
async function press(editor: Editor, key: string) {
  const event = new KeyboardEvent('keydown', {key})
  const handled = !!editor.view.someProp('handleKeyDown', handler =>
    handler(editor.view, event),
  )
  await settle()
  return handled
}

function isListOpen() {
  return mockOpenLists.length > 0
}

/** The editor's text, with paragraphs separated by a newline. */
function getText(editor: Editor) {
  return editor.getText({blockSeparator: '\n'})
}

const DOM_GLOBALS = [
  'document',
  'Node',
  'Element',
  'HTMLElement',
  'MutationObserver',
  'DOMParser',
  'KeyboardEvent',
  'getComputedStyle',
  'getSelection',
  'innerHeight',
  'innerWidth',
] as const

beforeEach(() => {
  mockOpenLists.length = 0

  const dom = new JSDOM('<!doctype html><body></body>', {
    pretendToBeVisual: true,
  })
  for (const name of DOM_GLOBALS) {
    Object.defineProperty(globalThis, name, {
      value: dom.window[name],
      configurable: true,
      writable: true,
    })
  }
  /*
   * jsdom has no layout. ProseMirror only uses these to scroll the cursor
   * into view.
   */
  dom.window.Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  dom.window.Range.prototype.getBoundingClientRect = () =>
    ({left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0}) as DOMRect
  dom.window.document.elementFromPoint = () => null
})

describe('emoji suggestion in a real editor', () => {
  it.each(['hi :D', 'hi :)', 'hi :P', 'hi :/', ':3', 'at :30', 'std ::vector'])(
    'leaves "%s" alone and lets Enter make a new line',
    async text => {
      const editor = createEditor()
      await type(editor, text)

      expect(isListOpen()).toBe(false)

      await press(editor, 'Enter')

      expect(getText(editor)).toBe(`${text}\n`)
      expect(editor.state.doc.childCount).toBe(2)
    },
  )

  it.each(['hi :D', 'hi :)', ':3', 'at :30'])(
    'does not replace "%s" on Tab',
    async text => {
      const editor = createEditor()
      await type(editor, text)
      await press(editor, 'Tab')

      expect(getText(editor)).toBe(text)
    },
  )

  it.each(['Bonjour :', '::', 'a ::', ':s'])(
    'does not open for "%s"',
    async text => {
      const editor = createEditor()
      await type(editor, text)

      expect(isListOpen()).toBe(false)
    },
  )

  it.each(['Enter', 'Tab'])(
    'inserts the first match for ":smile" on %s',
    async key => {
      const editor = createEditor()
      await type(editor, 'hi :smile')

      expect(isListOpen()).toBe(true)

      await press(editor, key)

      expect(getText(editor)).toBe('hi 😄 ')
      expect(isListOpen()).toBe(false)
    },
  )

  it('opens for the thumbs shortcodes', async () => {
    const editor = createEditor()
    await type(editor, ':+1')

    expect(isListOpen()).toBe(true)

    await press(editor, 'Enter')

    expect(getText(editor)).toBe('👍 ')
  })

  it('converts an exact shortcode when the closing colon is typed', async () => {
    const editor = createEditor()
    await type(editor, 'hi :smile:')

    expect(getText(editor)).toBe('hi 😄')
    expect(isListOpen()).toBe(false)
  })

  it('shows no list and keeps the keys for a shortcode with no match', async () => {
    const editor = createEditor()
    await type(editor, 'hi :zzqqzz')

    expect(isListOpen()).toBe(false)
    expect(await press(editor, 'ArrowUp')).toBe(false)
    expect(await press(editor, 'ArrowDown')).toBe(false)

    await press(editor, 'Enter')

    expect(getText(editor)).toBe('hi :zzqqzz\n')
  })

  it('takes the arrow keys while the list is open', async () => {
    const editor = createEditor()
    await type(editor, ':smile')

    expect(await press(editor, 'ArrowDown')).toBe(true)

    await press(editor, 'Enter')

    expect(getText(editor)).not.toBe(':smile\n')
    expect(getText(editor)).not.toBe('😄 ')
  })

  it('converts an alias when the closing colon is typed', async () => {
    const editor = createEditor()
    await type(editor, ':thumbsup:')

    expect(getText(editor)).toBe('👍')
  })

  it('keeps an unknown shortcode as typed', async () => {
    const editor = createEditor()
    await type(editor, ':smil:')

    expect(getText(editor)).toBe(':smil:')
    expect(isListOpen()).toBe(false)
  })
})

describe('shortcodes that are already in the text', () => {
  it('keeps a draft ending in a shortcode when the cursor is put at the end', async () => {
    const editor = createEditor('shrug :shrug:')
    editor.commands.focus('end')
    await settle()

    expect(getText(editor)).toBe('shrug :shrug:')
    expect(isListOpen()).toBe(false)
  })

  it('keeps a shortcode when the cursor is moved to it from elsewhere', async () => {
    const editor = createEditor('a :+1:')
    editor.commands.setTextSelection(2)
    await settle()
    editor.commands.focus('end')
    await settle()

    expect(getText(editor)).toBe('a :+1:')
  })

  it('keeps a pasted shortcode', async () => {
    const editor = createEditor()
    editor.view.dispatch(editor.state.tr.insertText('I typed :smile:'))
    await settle()

    expect(getText(editor)).toBe('I typed :smile:')
    expect(isListOpen()).toBe(false)
  })

  it('keeps a shortcode when the cursor moves across its closing colon', async () => {
    const text = 'see :fire: now'
    const editor = createEditor(text)
    const beforeClosingColon = 1 + text.indexOf(':fire:') + ':fire'.length
    editor.commands.setTextSelection(beforeClosingColon)
    await settle()

    expect(isListOpen()).toBe(true)

    editor.commands.setTextSelection(beforeClosingColon + 1)
    await settle()

    expect(getText(editor)).toBe(text)
    expect(isListOpen()).toBe(false)
  })

  it('converts a shortcode that was there once its closing colon is typed', async () => {
    const editor = createEditor('see :fire')
    editor.commands.focus('end')
    await settle()
    await type(editor, ':')

    expect(getText(editor)).toBe('see 🔥')
  })
})
