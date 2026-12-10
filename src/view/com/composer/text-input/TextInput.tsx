import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputSelectionChangeEvent,
  View,
} from 'react-native'
import {type PasteEventPayload, TextInputWrapper} from 'expo-paste-input'
import {RichText} from '@bsky/sdk/richtext'
import {useLingui} from '@lingui/react/macro'

import {IMAGE_SIZE_CONFIG_POSTS} from '#/lib/constants'
import {downloadAndResize} from '#/lib/media/manip'
import {isUriImage} from '#/lib/media/util'
import {
  getClosedEmojiShortcode,
  getEmojiAt,
  insertEmojiAt,
} from '#/lib/strings/emoji-manip'
import {getMentionAt, insertMentionAt} from '#/lib/strings/mention-manip'
import {useTheme} from '#/lib/ThemeContext'
import {
  type LinkFacetMatch,
  suggestLinkCardUri,
} from '#/view/com/composer/text-input/text-input-util'
import {atoms as a, useAlf} from '#/alf'
import {normalizeTextStyles} from '#/alf/typography'
import {
  type AutocompleteEmoji,
  type AutocompleteProfile,
} from '#/components/Autocomplete'
import {useEmojiSearch} from '#/components/Autocomplete/useAutocomplete/useEmojiSearch'
import {IS_ANDROID} from '#/env'
import {TILES_AVAILABLE} from '#/features/tiles/availability'
import {findTileUris, withoutTileUri} from '#/features/tiles/detect'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {type ActiveAutocomplete, Autocomplete} from './mobile/Autocomplete'
import {type TextInputProps} from './TextInput.types'

interface Selection {
  start: number
  end: number
}

export function TextInput({
  ref,
  richtext,
  placeholder,
  hasRightPadding,
  setRichText,
  onPhotoPasted,
  onNewLink,
  onError,
  ...props
}: TextInputProps) {
  const {t: l} = useLingui()
  const {theme: t, fonts} = useAlf()
  const textInput = useRef<React.ComponentRef<typeof RNTextInput>>(null)
  const textInputSelection = useRef<Selection>({start: 0, end: 0})
  const theme = useTheme()
  const [activeAutocomplete, setActiveAutocomplete] =
    useState<ActiveAutocomplete | null>(null)
  const prevLength = useRef(richtext.length)
  const emojiSearch = useEmojiSearch()
  /** The text as of the latest change, to tell what an edit added. */
  const latestText = useRef(richtext.text)
  useEffect(() => {
    // Also follows text set from outside, such as a restored draft.
    latestText.current = richtext.text
  }, [richtext.text])

  useImperativeHandle(ref, () => ({
    focus: () => textInput.current?.focus(),
    blur: () => {
      textInput.current?.blur()
    },
    getCursorPosition: () => undefined, // Not implemented on native
    maybeClosePopup: () => false, // Not needed on native
  }))

  const pastSuggestedUris = useRef(new Set<string>())
  const prevDetectedUris = useRef(new Map<string, LinkFacetMatch>())
  const seenTileUris = useRef(new Set<string>())
  const onChangeText = useCallback(
    async (newText: string) => {
      const mayBePaste = newText.length > prevLength.current + 1
      const closedEmoji = getClosedEmojiShortcode(latestText.current, newText)
      latestText.current = newText

      const newRt = new RichText({text: newText})
      newRt.detectFacetsWithoutResolution()
      setRichText(newRt)

      /*
       * EUROSKY: a tile at-URI in the text (pasted, in all likelihood)
       * attaches the tile as the embed; facet detection never sees at-URIs.
       * A pasted URI stays out of the text, as on web: the card says what
       * it would. A URI that leaves the text may be attached again later.
       */
      for (const seen of seenTileUris.current) {
        if (!newText.includes(seen)) seenTileUris.current.delete(seen)
      }
      for (const tileUri of TILES_AVAILABLE ? findTileUris(newText) : []) {
        if (seenTileUris.current.has(tileUri)) continue
        seenTileUris.current.add(tileUri)
        onNewLink?.(tileUri)
        if (newText.trim() === tileUri) {
          setRichText(new RichText({text: ''}))
          prevLength.current = 0
          return
        }
        if (mayBePaste) {
          // Start over with the text as it is without the address.
          void onChangeTextRef.current(withoutTileUri(newText, tileUri))
          return
        }
      }

      // NOTE: BinaryFiddler
      // onChangeText happens before onSelectionChange, cursorPos is out of bound if the user deletes characters,
      const cursorPos = textInputSelection.current?.start ?? 0
      const safeCursorPos = Math.min(cursorPos, newText.length)
      const mention = getMentionAt(newText, safeCursorPos)
      const emoji = getEmojiAt(newText, safeCursorPos)

      if (mention?.value) {
        setActiveAutocomplete({type: 'profile', query: mention.value})
      } else if (emoji?.value) {
        setActiveAutocomplete({type: 'emoji', query: emoji.value})
      } else if (activeAutocomplete) {
        setActiveAutocomplete(null)
      }

      // Typing the closing colon of an exact shortcode converts it, as on web.
      if (closedEmoji) {
        void emojiSearch(closedEmoji.value, 1, true).then(([exactItem]) => {
          // Skip if more was typed while the emoji was looked up.
          if (!exactItem || latestText.current !== newText) return
          void onChangeTextRef.current(
            newText.slice(0, closedEmoji.index) +
              exactItem.value +
              newText.slice(closedEmoji.end),
          )
        })
      }

      const nextDetectedUris = new Map<string, LinkFacetMatch>()
      if (newRt.facets) {
        for (const facet of newRt.facets) {
          for (const feature of facet.features) {
            if (bsky.isType(app.bsky.richtext.facet.link, feature)) {
              if (isUriImage(feature.uri)) {
                if (!onPhotoPasted) {
                  continue
                }
                const res = await downloadAndResize({
                  uri: feature.uri,
                  ...IMAGE_SIZE_CONFIG_POSTS,
                  timeout: 15e3,
                })

                if (res !== undefined) {
                  onPhotoPasted(res.path)
                }
              } else {
                nextDetectedUris.set(feature.uri, {facet, rt: newRt})
              }
            }
          }
        }
      }
      const suggestedUri = suggestLinkCardUri(
        mayBePaste,
        nextDetectedUris,
        prevDetectedUris.current,
        pastSuggestedUris.current,
      )
      prevDetectedUris.current = nextDetectedUris
      if (suggestedUri) {
        onNewLink?.(suggestedUri)
      }
      prevLength.current = newText.length
    },
    [setRichText, activeAutocomplete, onPhotoPasted, onNewLink, emojiSearch],
  )
  const onChangeTextRef = useRef(onChangeText)
  useEffect(() => {
    onChangeTextRef.current = onChangeText
  }, [onChangeText])

  const onPaste = useCallback(
    (payload: PasteEventPayload) => {
      if (payload.type === 'unsupported') {
        onError(l`Unsupported clipboard content`)
        return
      }

      if (payload.type === 'images' && onPhotoPasted) {
        for (const uri of payload.uris) {
          if (isUriImage(uri)) {
            onPhotoPasted(uri)
          }
        }
      }
    },
    [l, onError, onPhotoPasted],
  )

  const onSelectionChange = useCallback(
    (evt: TextInputSelectionChangeEvent) => {
      // NOTE we track the input selection using a ref to avoid excessive renders -prf
      textInputSelection.current = evt.nativeEvent.selection
    },
    [textInputSelection],
  )

  const onSelectAutocompleteItem = useCallback(
    (item: AutocompleteProfile | AutocompleteEmoji) => {
      const cursorPos = textInputSelection.current?.start || 0
      const newText =
        item.type === 'profile'
          ? insertMentionAt(richtext.text, cursorPos, item.value.slice(1))
          : insertEmojiAt(richtext.text, cursorPos, item.value)

      void onChangeText(newText)
      setActiveAutocomplete(null)
    },
    [onChangeText, richtext],
  )

  const inputTextStyle = useMemo(() => {
    const style = normalizeTextStyles(
      [a.text_lg, a.leading_snug, t.atoms.text],
      {
        fontScale: fonts.scaleMultiplier,
        fontFamily: fonts.family,
        flags: {},
      },
    )

    /*
     * Android impl of `PasteInput` doesn't support the array syntax for `fontVariant`
     */
    if (IS_ANDROID) {
      style.fontVariant =
        typeof style.fontVariant === 'string'
          ? style.fontVariant
          : style.fontVariant?.join(' ')
    }
    return style
  }, [t, fonts])

  const textDecorated = useMemo(() => {
    return Array.from(richtext.segments()).map((segment, i) => {
      return (
        <RNText
          key={i}
          style={[
            inputTextStyle,
            {
              color: segment.facet
                ? t.atoms.text_link.color
                : t.atoms.text.color,
              marginTop: -1,
            },
          ]}>
          {segment.text}
        </RNText>
      )
    })
  }, [t, richtext, inputTextStyle])

  return (
    <View style={[a.flex_1, a.pl_md, hasRightPadding && a.pr_4xl]}>
      <TextInputWrapper onPaste={onPaste}>
        <RNTextInput
          testID="composerTextInput"
          ref={textInput}
          onChangeText={(newText: string) => void onChangeText(newText)}
          onSelectionChange={onSelectionChange}
          placeholder={placeholder}
          placeholderTextColor={t.atoms.text_contrast_low.color}
          keyboardAppearance={theme.colorScheme}
          autoFocus={props.autoFocus !== undefined ? props.autoFocus : true}
          allowFontScaling
          multiline
          scrollEnabled={false}
          // Note: should be the default value, but as of v1.104
          // it switched to "none" on Android
          autoCapitalize="sentences"
          {...props}
          style={[
            inputTextStyle,
            a.w_full,
            !activeAutocomplete && a.h_full,
            {
              textAlignVertical: 'top',
              minHeight: 60,
              includeFontPadding: false,
            },
            {
              borderWidth: 1,
              borderColor: 'transparent',
            },
            props.style,
          ]}>
          {textDecorated}
        </RNTextInput>
      </TextInputWrapper>
      <Autocomplete
        active={activeAutocomplete}
        onSelect={onSelectAutocompleteItem}
      />
    </View>
  )
}
