import {useState} from 'react'
import {Pressable, type PressableProps, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {PlusSmall_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as Times} from '#/components/icons/Times'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {InTodayBadge} from './InTodayBadge'

/**
 * One question on a white card: the question, what the answer changes in
 * Today, and a mark once it is answered.
 */
export function QuestionCard({
  testID,
  title,
  hint,
  answered = false,
  optional = false,
  bare = false,
  plain = false,
  children,
}: {
  testID?: string
  title: string
  hint: string
  answered?: boolean
  optional?: boolean
  /** Only the answers, for a page that shows the question itself. */
  bare?: boolean
  /** No card around it, for a form that lists questions close together. */
  plain?: boolean
  children: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {gtMobile} = useBreakpoints()
  if (bare) {
    return (
      <View testID={testID} role="group" aria-label={title} style={[a.gap_lg]}>
        {children}
      </View>
    )
  }
  return (
    <View
      testID={testID}
      role="group"
      aria-label={title}
      style={
        plain
          ? [a.gap_md]
          : [
              a.rounded_lg,
              gtMobile ? a.p_2xl : a.p_xl,
              a.gap_lg,
              {backgroundColor: surfaces.card, borderRadius: 22},
            ]
      }>
      <View style={[a.flex_row, a.align_start, a.justify_between, a.gap_md]}>
        <View style={[a.flex_1, a.gap_xs]}>
          <Text
            accessibilityRole="header"
            style={[
              a.text_xl,
              a.font_bold,
              a.leading_tight,
              t.atoms.text,
              {letterSpacing: -0.2},
            ]}>
            {title}
          </Text>
          <Text
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {hint}
          </Text>
        </View>
        {!answered && optional ? (
          <Text
            style={[
              a.text_sm,
              a.font_medium,
              a.pt_2xs,
              t.atoms.text_contrast_medium,
            ]}>
            {l({message: 'Optional', context: 'onboarding question'})}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** A small label above a group inside a question, such as Suggested. */
export function SubLabelText({children}: {children: string}) {
  const t = useTheme()
  return (
    <Text style={[a.text_md, a.font_semi_bold, t.atoms.text_contrast_high]}>
      {children}
    </Text>
  )
}

/** A chosen place or language, with a button to remove it. */
export function Pill({
  icon,
  label,
  detail,
  removeLabel,
  onRemove,
  testID,
}: {
  icon?: string
  label: string
  /** Quieter text after the label, such as a language's English name. */
  detail?: string
  removeLabel: string
  onRemove: () => void
  testID?: string
}) {
  const surfaces = useNewsSurfaces()
  return (
    <View
      testID={testID}
      style={[
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.rounded_full,
        {
          minHeight: 48,
          paddingLeft: 16,
          paddingRight: 6,
          backgroundColor: surfaces.accent.surface,
        },
      ]}>
      {icon && (
        <Text emoji style={[{fontSize: 20, lineHeight: 24}]}>
          {icon}
        </Text>
      )}
      <Text
        style={[a.text_md, a.font_semi_bold, {color: surfaces.accent.body}]}>
        {label}
        {detail ? (
          <Text
            style={[a.text_sm, a.font_medium, {color: surfaces.accent.meta}]}>
            {`  ${detail}`}
          </Text>
        ) : null}
      </Text>
      <HoverPressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        accessibilityHint=""
        onPress={onRemove}
        hitSlop={6}
        style={({hovered}) => [
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {
            width: 36,
            height: 36,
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

/** A suggestion to add with one tap. */
export function SuggestChip({
  icon,
  label,
  detail,
  onPress,
  testID,
  spokenLabel,
}: {
  icon?: string
  label: string
  detail?: string
  onPress: () => void
  testID?: string
  /** Read out in place of the label, such as “Add Germany”. */
  spokenLabel: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <HoverPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      accessibilityHint=""
      onPress={onPress}
      style={({hovered, pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.rounded_full,
        a.border,
        {
          minHeight: 48,
          paddingLeft: 18,
          paddingRight: 14,
          borderColor: t.palette.contrast_100,
          backgroundColor: pressed
            ? surfaces.cardPressed
            : hovered
              ? surfaces.rowHover
              : surfaces.card,
        },
      ]}>
      {icon && (
        <Text emoji style={[{fontSize: 20, lineHeight: 24}]}>
          {icon}
        </Text>
      )}
      <Text style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
        {label}
        {detail ? (
          <Text
            style={[a.text_sm, a.font_medium, t.atoms.text_contrast_medium]}>
            {`  ${detail}`}
          </Text>
        ) : null}
      </Text>
      <Plus size="sm" fill={t.palette.primary_500} />
    </HoverPressable>
  )
}

/**
 * A choice that is on or off, shaped like the suggested places and
 * languages: an icon, the name, and a plus to add or a check once added.
 */
export function ToggleChip({
  icon: Icon,
  label,
  selected,
  onPress,
  hint,
  testID,
}: {
  icon: React.ComponentType<SVGIconProps>
  label: string
  selected: boolean
  onPress: () => void
  /** What a tap will do, read out after the label. */
  hint: string
  testID?: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  const ink = selected ? surfaces.accent.body : t.palette.primary_500
  return (
    <HoverPressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{checked: selected}}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({hovered, pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.rounded_full,
        a.border,
        {
          minHeight: 48,
          paddingLeft: 16,
          paddingRight: 14,
          borderColor: selected ? 'transparent' : t.palette.contrast_100,
          backgroundColor: selected
            ? hovered || pressed
              ? surfaces.accent.surfaceHover
              : surfaces.accent.surface
            : pressed
              ? surfaces.cardPressed
              : hovered
                ? surfaces.rowHover
                : surfaces.card,
        },
        web({transition: 'background-color 0.15s ease'}),
      ]}>
      <Icon size="md" fill={ink} />
      <Text
        style={[
          a.text_md,
          a.font_semi_bold,
          {color: selected ? surfaces.accent.body : t.atoms.text.color},
        ]}>
        {label}
      </Text>
      {selected ? (
        <Check size="sm" fill={ink} />
      ) : (
        <Plus size="sm" fill={ink} />
      )}
    </HoverPressable>
  )
}

/** A big tappable choice in a grid: a country or a topic. */
export function Tile({
  icon,
  label,
  detail,
  selected,
  onPress,
  role = 'checkbox',
  testID,
}: {
  icon?: string
  label: string
  detail?: string
  selected: boolean
  onPress: () => void
  role?: 'checkbox' | 'radio'
  testID?: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <HoverPressable
      testID={testID}
      accessibilityRole={role}
      accessibilityState={{checked: selected}}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityHint=""
      onPress={onPress}
      style={({hovered, pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.border,
        {
          minHeight: 60,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 16,
          flexBasis: 150,
          flexGrow: 1,
          borderColor: selected ? 'transparent' : t.palette.contrast_100,
          backgroundColor: selected
            ? pressed
              ? surfaces.accent.surfaceHover
              : surfaces.accent.surface
            : pressed
              ? surfaces.cardPressed
              : hovered
                ? surfaces.rowHover
                : surfaces.card,
        },
        web({transition: 'background-color 0.15s ease'}),
      ]}>
      {icon && (
        <Text emoji style={[{fontSize: 22, lineHeight: 26}]}>
          {icon}
        </Text>
      )}
      <View style={[a.flex_1]}>
        <Text
          style={[
            a.text_md,
            a.font_bold,
            a.leading_tight,
            {color: selected ? surfaces.accent.headline : t.atoms.text.color},
          ]}>
          {label}
        </Text>
        {detail && (
          <Text
            style={[
              a.text_sm,
              a.font_medium,
              {
                color: selected
                  ? surfaces.accent.meta
                  : t.atoms.text_contrast_medium.color,
              },
            ]}>
            {detail}
          </Text>
        )}
      </View>
      {selected && <InTodayBadge size="small" />}
    </HoverPressable>
  )
}

/** A full-width row that opens a picker, such as “Another country”. */
export function OpenRow({
  label,
  onPress,
  icon: Icon,
  testID,
}: {
  label: string
  onPress: () => void
  icon: React.ComponentType<{size?: 'sm'; fill?: string}>
  testID?: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint=""
      onPress={onPress}
      style={({pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.border,
        a.px_lg,
        {
          minHeight: 52,
          borderRadius: 14,
          borderColor: t.palette.contrast_100,
          backgroundColor: pressed ? surfaces.cardPressed : surfaces.card,
        },
      ]}>
      <Icon size="sm" fill={surfaces.accent.body} />
      <Text
        style={[a.text_md, a.font_semi_bold, {color: surfaces.accent.body}]}>
        {label}
      </Text>
    </Pressable>
  )
}

/**
 * A Pressable whose style also knows when the pointer is over it, which the
 * native type of Pressable does not carry.
 */
export function HoverPressable({
  style,
  ...props
}: Omit<PressableProps, 'style'> & {
  style: (state: {
    hovered: boolean
    pressed: boolean
  }) => React.ComponentProps<typeof View>['style']
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <Pressable
      {...props}
      onHoverIn={e => {
        setHovered(true)
        props.onHoverIn?.(e)
      }}
      onHoverOut={e => {
        setHovered(false)
        props.onHoverOut?.(e)
      }}
      style={({pressed}) => style({hovered, pressed})}
    />
  )
}
