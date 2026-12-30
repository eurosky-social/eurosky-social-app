import {RichText} from '@bsky/sdk/richtext'
import {act, fireEvent, render, screen} from '@testing-library/react-native'

import {downloadAndResize} from '#/lib/media/manip'
import {TextInput} from '../TextInput'

jest.mock('#/lib/media/manip', () => ({
  downloadAndResize: jest.fn(() => Promise.resolve({path: 'file:///a.png'})),
}))
jest.mock('#/lib/ThemeContext', () => ({
  useTheme: () => ({colorScheme: 'light'}),
}))
jest.mock('#/alf', () => {
  const color = {color: '#000'}
  return {
    atoms: new Proxy({}, {get: () => ({})}),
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

const IMAGE_URL = 'https://example.com/assets/2026/photo.png'
const PAGE_URL = 'https://example.com/a/page'

/** Types each text in turn, as the keyboard would report it. */
async function typeTexts(
  props: Partial<React.ComponentProps<typeof TextInput>>,
  texts: string[],
) {
  let richtext = new RichText({text: ''})
  const setRichText = jest.fn((rt: RichText) => {
    richtext = rt
  })
  const ui = (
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
      {...props}
    />
  )
  render(ui)
  for (const text of texts) {
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('composerTextInput'), text)
      // Let the input's async link handling finish.
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }
}

describe('TextInput', () => {
  beforeEach(() => {
    jest.mocked(downloadAndResize).mockClear()
  })

  it('attaches image links and suggests link cards when it can', async () => {
    const onPhotoPasted = jest.fn()
    const onNewLink = jest.fn()
    await typeTexts({onPhotoPasted, onNewLink}, [
      `${IMAGE_URL} ${PAGE_URL}`,
      `x ${IMAGE_URL} ${PAGE_URL}`,
    ])
    // once per change
    expect(downloadAndResize).toHaveBeenCalledTimes(2)
    expect(onPhotoPasted).toHaveBeenCalledWith('file:///a.png')
    expect(onNewLink).toHaveBeenCalledWith(PAGE_URL)
  })

  it('leaves links in the text alone without embed handlers', async () => {
    await typeTexts({}, [
      `${IMAGE_URL} ${PAGE_URL}`,
      `x ${IMAGE_URL} ${PAGE_URL}`,
    ])
    expect(downloadAndResize).not.toHaveBeenCalled()
  })
})
