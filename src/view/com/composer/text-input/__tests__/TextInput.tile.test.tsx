import {useState} from 'react'
import {RichText} from '@bsky/sdk/richtext'
import {act, fireEvent, render, screen} from '@testing-library/react-native'

import {TextInput} from '../TextInput'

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
jest.mock('../mobile/Autocomplete', () => ({Autocomplete: () => null}))
jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: (value: {message: string}) => value.message}),
}))
// The suite runs as iOS; behave as a build with tiles does.
jest.mock('#/features/tiles/availability', () => ({TILES_AVAILABLE: true}))

const TILE = 'at://did:plc:author/ing.dasl.masl/advent'

let currentText = ''
const onNewLink = jest.fn<void, [string]>()

function Harness() {
  const [richtext, setRichText] = useState(() => new RichText({text: ''}))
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
      onNewLink={onNewLink}
      onError={jest.fn()}
      onFocus={jest.fn()}
      accessibilityLabel="Post text"
      accessibilityHint=""
    />
  )
}

/** Reports a change of the whole text, as the keyboard or a paste would. */
async function changeText(text: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId('composerTextInput'), text)
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

beforeEach(() => {
  onNewLink.mockClear()
  render(<Harness />)
})

describe('a tile address in the native composer input', () => {
  it('attaches a tile pasted alone and keeps it out of the text', async () => {
    await changeText(TILE)

    expect(onNewLink).toHaveBeenCalledWith(TILE)
    expect(currentText).toBe('')
  })

  it('attaches a tile pasted with words and keeps only the words', async () => {
    await changeText(`Where would you send it? #mucat ${TILE}`)

    expect(onNewLink).toHaveBeenCalledTimes(1)
    expect(onNewLink).toHaveBeenCalledWith(TILE)
    expect(currentText).toBe('Where would you send it? #mucat')
  })

  it('takes the address out of words that were already there', async () => {
    await changeText('Play this')
    await changeText(`Play this ${TILE} with me`)

    expect(onNewLink).toHaveBeenCalledWith(TILE)
    expect(currentText).toBe('Play this with me')
  })

  it('can attach the same tile again once its address has left the text', async () => {
    await changeText(`One ${TILE}`)
    await changeText(`One two ${TILE}`)

    expect(onNewLink).toHaveBeenCalledTimes(2)
    expect(currentText).toBe('One two')
  })
})
