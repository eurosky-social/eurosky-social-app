import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import * as Toggle from '#/components/forms/Toggle'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {PlusSmall_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import {Text} from '#/components/Typography'

/**
 * A selectable pill with the look of the news interest chips: a plus to add,
 * a contrast fill and check once added. An optional tag (“Suggested”) sits
 * inside it.
 */
export function Pill({
  name,
  label,
  selected,
  onToggle,
  tag,
  type = 'checkbox',
  testID,
}: {
  name: string
  label: string
  selected: boolean
  onToggle: (selected: boolean) => void
  tag?: string
  type?: 'checkbox' | 'radio'
  testID?: string
}) {
  return (
    <Toggle.Item
      testID={testID}
      type={type}
      name={name}
      label={tag ? `${label}, ${tag}` : label}
      value={selected}
      onChange={onToggle}>
      <PillBody label={label} tag={tag} />
    </Toggle.Item>
  )
}

function PillBody({label, tag}: {label: string; tag?: string}) {
  const t = useTheme()
  const ctx = Toggle.useItemContext()
  const interacted = ctx.hovered || ctx.focused || ctx.pressed
  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.rounded_full,
        a.py_sm,
        a.px_lg,
        {minHeight: 44},
        t.atoms.bg_contrast_50,
        interacted && t.atoms.bg_contrast_100,
        ctx.selected && t.atoms.bg_contrast_900,
        ctx.selected && interacted && t.atoms.bg_contrast_975,
      ]}>
      {/* Always an icon, so choosing never changes the pill's width. */}
      {ctx.selected ? (
        <Check size="sm" fill={t.palette.contrast_0} />
      ) : (
        <Plus size="sm" fill={t.palette.contrast_700} />
      )}
      <Text
        emoji
        selectable={false}
        style={[
          a.text_md,
          a.font_semi_bold,
          {color: t.palette.contrast_900},
          ctx.selected && t.atoms.text_inverted,
        ]}>
        {label}
      </Text>
      {tag && (
        <Text
          selectable={false}
          style={[
            a.text_xs,
            a.font_semi_bold,
            a.rounded_full,
            a.px_xs,
            {color: t.palette.primary_500},
            ctx.selected && t.atoms.text_inverted,
          ]}>
          {tag}
        </Text>
      )}
    </View>
  )
}
