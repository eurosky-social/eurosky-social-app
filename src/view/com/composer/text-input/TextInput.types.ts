import {type TextInput} from 'react-native'
import {type RichText} from '@bsky/sdk/richtext'

export type TextInputRef = {
  focus: () => void
  blur: () => void
  /**
   * @platform web
   */
  getCursorPosition: () =>
    {left: number; right: number; top: number; bottom: number} | undefined
  /**
   * Closes the autocomplete popup if it is open.
   * Returns `true` if the popup was closed, `false` otherwise.
   *
   * @platform web
   */
  maybeClosePopup: () => boolean
}

export type TextInputProps = {
  ref: React.Ref<TextInputRef>
  richtext: RichText
  webForceMinHeight: boolean
  hasRightPadding: boolean
  isActive: boolean
  setRichText: (v: RichText) => void
  /**
   * Attaches pasted or dropped media, and on native images linked in the
   * text. Left out when the post can't take media, such as an edit.
   */
  onPhotoPasted?: (uri: string) => void
  onPressPublish: (richtext: RichText) => void
  /**
   * Suggests a link card for a link in the text. Left out when the post can't
   * take one, such as an edit.
   */
  onNewLink?: (uri: string) => void
  onError: (err: string) => void
  onFocus: () => void
} & Pick<
  React.ComponentProps<typeof TextInput>,
  | 'placeholder'
  | 'autoFocus'
  | 'style'
  | 'accessible'
  | 'accessibilityLabel'
  | 'accessibilityHint'
>
