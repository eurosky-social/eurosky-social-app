import {useRef, useState} from 'react'
import {Pressable, TextInput, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme, web} from '#/alf'
import {TimesLarge_Stroke2_Corner0_Rounded as Times} from '#/components/icons/Times'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {HoverPressable} from './parts'

/**
 * A tag input: what the reader has chosen sits inside the field as tags, and
 * typing in the same field finds more, listed under it. Arrow keys move
 * through the matches, Enter picks one, and Backspace in an empty field
 * takes the last tag away. Emoji sit on the left of a tag, its remove button
 * on the right.
 */
export function TagInput({
  tags,
  search,
  labelOf,
  iconOf,
  metaOf,
  onPick,
  onRemove,
  label,
  placeholder,
  noMatch,
  testID,
}: {
  /** The chosen ids, in order. */
  tags: readonly string[]
  /** Matches for what has been typed, chosen ones included or not. */
  search: (query: string) => string[]
  labelOf: (id: string) => string
  iconOf?: (id: string) => string | undefined
  /** Quiet text at the end of a match, such as “Country”. */
  metaOf?: (id: string) => string | undefined
  onPick: (id: string) => void
  onRemove: (id: string) => void
  /** What the field is called by assistive technology. */
  label: string
  placeholder: string
  /** Said when nothing matches. */
  noMatch: string
  testID?: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const input = useRef<React.ComponentRef<typeof TextInput>>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [focused, setFocused] = useState(false)
  const results = query.trim() ? search(query) : []
  const pick = (id: string) => {
    onPick(id)
    setQuery('')
    setActive(0)
    input.current?.focus()
  }
  return (
    <View style={[a.gap_xs]} testID={testID}>
      <Pressable
        accessible={false}
        onPress={() => input.current?.focus()}
        style={[
          a.flex_row,
          a.flex_wrap,
          a.align_center,
          a.gap_sm,
          {
            minHeight: 60,
            padding: 8,
            paddingLeft: tags.length ? 8 : 16,
            borderRadius: 16,
            borderWidth: 2,
            borderColor: focused
              ? t.palette.primary_500
              : t.palette.contrast_100,
            backgroundColor: surfaces.card,
          },
          web({cursor: 'text'}),
        ]}>
        {tags.map(id => (
          <Tag
            key={id}
            icon={iconOf?.(id)}
            label={labelOf(id)}
            removeLabel={l`Remove ${labelOf(id)}`}
            onRemove={() => onRemove(id)}
          />
        ))}
        <TextInput
          ref={input}
          value={query}
          onChangeText={text => {
            setQuery(text)
            setActive(0)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={t.palette.contrast_500}
          accessibilityLabel={label}
          accessibilityHint=""
          accessibilityRole="combobox"
          aria-expanded={results.length > 0}
          autoComplete="off"
          autoCorrect={false}
          onKeyPress={e => {
            const key = (e.nativeEvent as {key: string}).key
            if (key === 'ArrowDown' && results.length) {
              e.preventDefault?.()
              setActive((active + 1) % results.length)
            } else if (key === 'ArrowUp' && results.length) {
              e.preventDefault?.()
              setActive((active - 1 + results.length) % results.length)
            } else if (key === 'Escape') {
              setQuery('')
            } else if (key === 'Backspace' && query === '' && tags.length) {
              onRemove(tags[tags.length - 1])
            }
          }}
          onSubmitEditing={() => {
            if (results[active]) pick(results[active])
          }}
          submitBehavior="submit"
          style={[
            a.flex_1,
            a.text_md,
            t.atoms.text,
            {minWidth: 180, minHeight: 40, paddingVertical: 6},
            web({outline: 'none'}),
          ]}
        />
      </Pressable>
      {query.trim() !== '' && (
        <View
          style={[
            a.border,
            a.p_xs,
            {
              borderRadius: 16,
              borderColor: t.palette.contrast_100,
              backgroundColor: surfaces.card,
            },
          ]}>
          {results.length === 0 ? (
            <Text style={[a.p_sm, a.text_md, t.atoms.text_contrast_medium]}>
              {noMatch}
            </Text>
          ) : (
            results.map((id, i) => {
              const chosen = tags.includes(id)
              return (
                <Pressable
                  key={id}
                  role="option"
                  aria-selected={i === active}
                  accessibilityLabel={labelOf(id)}
                  accessibilityHint=""
                  accessibilityState={{selected: chosen}}
                  onPress={() => (chosen ? onRemove(id) : pick(id))}
                  onHoverIn={() => setActive(i)}
                  style={[
                    a.flex_row,
                    a.align_center,
                    a.gap_sm,
                    a.px_md,
                    {
                      minHeight: 48,
                      borderRadius: 10,
                      backgroundColor:
                        i === active ? surfaces.accent.surface : 'transparent',
                    },
                  ]}>
                  {iconOf && (
                    <Text emoji style={[{fontSize: 20, width: 26}]}>
                      {iconOf(id) ?? ''}
                    </Text>
                  )}
                  <Text style={[a.flex_1, a.text_md, t.atoms.text]}>
                    {labelOf(id)}
                  </Text>
                  <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                    {chosen
                      ? l({message: 'Added', context: 'tag input match'})
                      : (metaOf?.(id) ?? '')}
                  </Text>
                </Pressable>
              )
            })
          )}
        </View>
      )}
    </View>
  )
}

/** A chosen item inside the field: emoji on the left, remove on the right. */
function Tag({
  icon,
  label,
  removeLabel,
  onRemove,
}: {
  icon?: string
  label: string
  removeLabel: string
  onRemove: () => void
}) {
  const surfaces = useNewsSurfaces()
  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.rounded_full,
        {
          minHeight: 40,
          paddingLeft: 14,
          paddingRight: 4,
          backgroundColor: surfaces.accent.surface,
        },
      ]}>
      {icon && (
        <Text emoji style={[{fontSize: 18, lineHeight: 22}]}>
          {icon}
        </Text>
      )}
      <Text
        style={[a.text_md, a.font_semi_bold, {color: surfaces.accent.body}]}>
        {label}
      </Text>
      <HoverPressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        accessibilityHint=""
        onPress={onRemove}
        hitSlop={4}
        style={({hovered}) => [
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {
            width: 32,
            height: 32,
            backgroundColor: hovered
              ? surfaces.accent.surfaceHover
              : 'transparent',
          },
        ]}>
        <Times size="sm" fill={surfaces.accent.body} />
      </HoverPressable>
    </View>
  )
}
