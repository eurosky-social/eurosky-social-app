import {useState} from 'react'
import {RichText} from '@bsky/sdk/richtext'
import {act, fireEvent, render, screen} from '@testing-library/react-native'

import {type ActiveAutocomplete} from '../mobile/Autocomplete'
import {TextInput} from '../TextInput'

/** What the input last asked the suggestion list to show. */
let mockActive: ActiveAutocomplete | null = null

jest.mock('#/lib/media/manip', () => ({downloadAndResize: jest.fn()}))
jest.mock('#/lib/ThemeContext', () => ({
  useTheme: () => ({colorScheme: 'light'}),
}))
jest.mock('#/alf', () => {
  const color = {color: '#000'}
  return {
    atoms: new Proxy({}, {get: (_, name) => ({[name]: true})}),
    useAlf: () => ({
      theme: {
        atoms: {text: color, text_link: color, text_contrast_low: color},
      },
      fonts: {family: 'system', scaleMultiplier: 1},
    }),
  }
})
jest.mock('#/alf/typography', () => ({
  normalizeTextStyles: (style: unknown) =>
    Object.assign({}, ...[style].flat(Infinity)),
}))
jest.mock('expo-paste-input', () => ({
  TextInputWrapper: ({children}: {children: React.ReactNode}) => children,
}))
jest.mock('../mobile/Autocomplete', () => ({
  Autocomplete: ({active}: {active: ActiveAutocomplete | null}) => {
    mockActive = active
    return null
  },
}))
jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: (value: {message: string}) => value.message}),
}))

let currentText = ''

function Harness({initialText}: {initialText: string}) {
  const [richtext, setRichText] = useState(
    () => new RichText({text: initialText}),
  )
  currentText = richtext.text

  return (
    <TextInput
      ref={null}
      richtext={richtext}
      webForceMinHeight={false}
      hasRightPadding={false}
      isActive
      setRichText={setRichText}
      onPressPublish={jest.fn()}
      onError={jest.fn()}
      onFocus={jest.fn()}
      accessibilityLabel="Post text"
      accessibilityHint=""
    />
  )
}

function getInput() {
  return screen.getByTestId('composerTextInput')
}

/** Reports a change of the whole text, as the keyboard or a paste would. */
async function changeText(text: string) {
  await act(async () => {
    fireEvent.changeText(getInput(), text)
    // Let the emoji lookup finish.
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

/** Types one character at a time onto the end of the text. */
async function type(text: string) {
  for (const char of text) {
    act(() => {
      fireEvent(getInput(), 'selectionChange', {
        nativeEvent: {
          selection: {start: currentText.length, end: currentText.length},
        },
      })
    })
    await changeText(currentText + char)
  }
}

function setup(initialText: string = '') {
  mockActive = null
  render(<Harness initialText={initialText} />)
}

describe('emoji shortcodes in the native composer input', () => {
  it.each(['hi :D', 'hi :P', ':3', 'at :30', 'hi :)', 'Bonjour :', 'a ::'])(
    'does not open the list for "%s"',
    async text => {
      setup()
      await type(text)

      expect(mockActive).toBeNull()
      expect(currentText).toBe(text)
    },
  )

  it('opens the list for a shortcode query', async () => {
    setup()
    await type('hi :smi')

    expect(mockActive).toEqual({type: 'emoji', query: 'smi'})
  })

  it('converts an exact shortcode when the closing colon is typed', async () => {
    setup()
    await type('hi :smile:')

    expect(currentText).toBe('hi 😄')
    expect(mockActive).toBeNull()
  })

  it('converts an alias', async () => {
    setup()
    await type(':thumbsup:')

    expect(currentText).toBe('👍')
  })

  it('converts in the middle of the text', async () => {
    setup('see :fire now')
    await changeText('see :fire: now')

    expect(currentText).toBe('see 🔥 now')
  })

  it('keeps an unknown shortcode as typed', async () => {
    setup()
    await type(':smil:')

    expect(currentText).toBe(':smil:')
  })

  it('keeps a shortcode that was already in the text', async () => {
    setup('shrug :shrug:')
    await type(' ok')

    expect(currentText).toBe('shrug :shrug: ok')
  })

  it('keeps a pasted shortcode', async () => {
    setup('I typed ')
    await changeText('I typed :smile:')

    expect(currentText).toBe('I typed :smile:')
  })

  it('keeps a time and a URL port', async () => {
    setup()
    await type('at 10:30 on https://example.com:8080')

    expect(currentText).toBe('at 10:30 on https://example.com:8080')
    expect(mockActive).toBeNull()
  })
})

describe('input height', () => {
  /*
   * The input gives up its full height while a list is open so the list sits
   * right under the text. That is only meant to happen for a real query.
   */
  const fullHeight = expect.arrayContaining([{h_full: true}])

  it('keeps its full height after an emoticon', async () => {
    setup()
    await type('hello :D')

    expect(getInput().props.style).toEqual(fullHeight)
  })

  it('makes room for the list for a shortcode query', async () => {
    setup()
    await type('hello :smi')

    expect(getInput().props.style).not.toEqual(fullHeight)
  })
})
