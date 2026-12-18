import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme, web} from '#/alf'
import {Button} from '#/components/Button'
import {Text} from '#/components/Typography'
import {type ConversationTab} from './conversation'

/**
 * Switches the conversation below a publisher post between its replies, the
 * posts quoting it and the posts sharing its article. Flat, square tabs on the
 * column's hairline, like the rest of news; reply order lives in the post
 * page's header menu.
 */
export function ConversationTabs({
  tab,
  onTabChange,
  replyCount,
  quoteCount,
  showShares,
}: {
  tab: ConversationTab
  onTabChange: (tab: ConversationTab) => void
  replyCount: number
  quoteCount: number
  /** Shares need search, which is only available to signed-in readers. */
  showShares: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const tabs: {value: ConversationTab; label: string}[] = [
    {
      value: 'replies',
      label: replyCount ? l`Replies ${replyCount}` : l`Replies`,
    },
    {value: 'quotes', label: quoteCount ? l`Quotes ${quoteCount}` : l`Quotes`},
    ...(showShares ? [{value: 'shares' as const, label: l`Shares`}] : []),
  ]

  return (
    <View
      testID="conversationTabs"
      role="tablist"
      style={[a.flex_row, a.border_b, t.atoms.border_contrast_low]}>
      {tabs.map(item => {
        const selected = item.value === tab
        return (
          <Button
            key={item.value}
            testID={`tab-${item.value}`}
            label={item.label}
            role="tab"
            accessibilityState={{selected}}
            onPress={() => onTabChange(item.value)}
            style={[a.flex_1, a.rounded_0, a.px_0, web({cursor: 'pointer'})]}>
            {({hovered, pressed}) => (
              <View
                style={[
                  a.flex_1,
                  a.align_center,
                  a.py_md,
                  {
                    borderBottomWidth: 2,
                    borderBottomColor: selected
                      ? t.palette.primary_500
                      : 'transparent',
                  },
                ]}>
                <Text
                  style={[
                    a.text_md,
                    selected ? a.font_semi_bold : a.font_medium,
                    selected || hovered || pressed
                      ? t.atoms.text
                      : t.atoms.text_contrast_medium,
                  ]}>
                  {item.label}
                </Text>
              </View>
            )}
          </Button>
        )
      })}
    </View>
  )
}
