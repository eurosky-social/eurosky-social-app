import {type StyleProp, View, type ViewStyle} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {dateDiff, useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {useTickEveryMinute} from '#/state/shell/tick-every-minute'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Text} from '#/components/Typography'

/**
 * The top of every main news page (Today, Stories, Watch, Publications,
 * Saved), like a newspaper's section front: a date line, the page name set
 * large, and a sentence on what the page holds. Pages add only what they
 * need through the slots: an edition or other note on the date line, an
 * action beside it, an aside beside the page name (under it on phones) and
 * something below, such as a search box. It scrolls away with the page.
 *
 * Pages one level down keep the slim back bar instead.
 */
export function PageHeader({
  title,
  description,
  dateNote,
  updatedAt,
  action,
  aside,
  children,
  now,
  topSpace = true,
  testID = 'newsPageHeader',
  style,
}: {
  /** The page name, or on Today the greeting that stands in for it. */
  title: string
  /** One sentence on what the page holds. */
  description?: string
  /** Follows the date on the date line, such as “Morning edition”. */
  dateNote?: string
  /**
   * When the page's content last loaded, shown as “Updated 4 minutes ago”
   * on the date line. Left out until the first load.
   */
  updatedAt?: number
  /** Beside the date line, such as Today's Edit button. */
  action?: React.ReactNode
  /** Beside the page name on wider screens and under it on phones. */
  aside?: React.ReactNode
  /** Under the description, such as a search box. */
  children?: React.ReactNode
  /** The date to show. Defaults to the current time. */
  now?: Date
  /**
   * The space above the header that every main page opens with. Off where
   * the page's own container already provides it.
   */
  topSpace?: boolean
  testID?: string
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {gtMobile} = useBreakpoints()
  const tick = useTickEveryMinute(updatedAt !== undefined)
  const timeAgo = useGetTimeAgo()
  const today = now ?? new Date(tick || Date.now())
  const date = i18n.date(today, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const updated =
    updatedAt === undefined
      ? undefined
      : isRecent(updatedAt, today)
        ? l({message: 'Updated just now', context: 'news page header'})
        : l({
            message: `Updated ${timeAgo(updatedAt, today, {format: 'long'})} ago`,
            context: 'news page header, e.g. Updated 4 minutes ago',
          })
  const dateLine = [date, dateNote, updated].filter(Boolean).join(' · ')

  return (
    <View
      testID={testID}
      style={[
        {gap: gtMobile ? 14 : 10},
        topSpace && {paddingTop: gtMobile ? 56 : 32},
        style,
      ]}>
      <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_xs]}>
        <Text
          testID={`${testID}-date`}
          style={[
            a.text_md,
            a.font_medium,
            t.atoms.text_contrast_medium,
            {letterSpacing: 0.1},
          ]}>
          {dateLine}
        </Text>
        {action}
      </View>
      <View
        style={[
          gtMobile && [a.flex_row, a.align_center, a.justify_between],
          {gap: gtMobile ? 32 : 20},
        ]}>
        <Text
          emoji
          testID={`${testID}-title`}
          accessibilityRole="header"
          style={[
            gtMobile && a.flex_1,
            t.atoms.text,
            {fontWeight: '800'},
            gtMobile
              ? {fontSize: 56, lineHeight: 60, letterSpacing: -1.6}
              : {fontSize: 38, lineHeight: 42, letterSpacing: -1},
          ]}>
          {title}
        </Text>
        {aside && (
          <View style={[gtMobile ? a.flex_shrink_0 : a.pt_xs]}>{aside}</View>
        )}
      </View>
      {description && (
        <Text
          testID={`${testID}-description`}
          style={[
            gtMobile ? a.text_lg : a.text_md,
            a.leading_snug,
            t.atoms.text_contrast_medium,
          ]}>
          {description}
        </Text>
      )}
      {children && <View style={[a.pt_sm]}>{children}</View>}
    </View>
  )
}

/** Under a minute ago, or a clock a little ahead of the server's. */
function isRecent(updatedAt: number, now: Date) {
  const unit = dateDiff(updatedAt, now).unit
  return unit === 'now' || unit === 'second'
}
