import {type StyleProp, View, type ViewStyle} from 'react-native'

import {atoms as a, useTheme, web} from '#/alf'
import {type Props as IconProps} from '#/components/icons/common'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'

export type PageTab<Id extends string> = {
  id: Id
  /** The tab's own address, so a tab can be shared or opened on its own. */
  to: string
  label: string
  icon: React.ComponentType<IconProps>
  testID?: string
}

/**
 * A news page's tabs, as News and You have them: an icon and a name each,
 * the current one underlined. Each tab is a page of its own, so these are
 * links rather than a pager.
 */
export function PageTabs<Id extends string>({
  tabs,
  active,
  testID,
  style,
}: {
  tabs: PageTab<Id>[]
  active: Id
  testID?: string
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View
      accessibilityRole="tablist"
      testID={testID}
      style={[a.flex_row, a.flex_wrap, a.gap_xl, a.pt_lg, style]}>
      {tabs.map(tab => (
        <Tab
          key={tab.id}
          to={tab.to}
          label={tab.label}
          icon={tab.icon}
          selected={tab.id === active}
          testID={tab.testID ?? `${testID ?? 'pageTab'}-${tab.id}`}
        />
      ))}
    </View>
  )
}

function Tab({
  to,
  label,
  icon: Icon,
  selected,
  testID,
}: {
  to: string
  label: string
  icon: React.ComponentType<IconProps>
  selected: boolean
  testID: string
}) {
  const t = useTheme()
  return (
    <Link
      testID={testID}
      to={to}
      label={label}
      /* The current tab stays where it is rather than stacking itself. */
      action={selected ? 'replace' : 'navigate'}
      accessibilityState={{selected}}
      style={[a.rounded_0, a.px_0, web({cursor: 'pointer'})]}>
      {({hovered, pressed}) => (
        <View
          style={[
            a.flex_row,
            a.align_center,
            a.gap_xs,
            a.pb_xs,
            {
              borderBottomWidth: 3,
              borderBottomColor: selected
                ? t.atoms.text.color
                : hovered || pressed
                  ? t.palette.contrast_200
                  : 'transparent',
            },
          ]}>
          <Icon
            size="md"
            style={
              selected || hovered || pressed
                ? t.atoms.text
                : t.atoms.text_contrast_medium
            }
          />
          <Text
            style={[
              a.text_lg,
              selected ? a.font_bold : a.font_medium,
              selected || hovered || pressed
                ? t.atoms.text
                : t.atoms.text_contrast_medium,
            ]}>
            {label}
          </Text>
        </View>
      )}
    </Link>
  )
}
