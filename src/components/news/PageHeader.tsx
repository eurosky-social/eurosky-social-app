import {type StyleProp, View, type ViewStyle} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {dateDiff, useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {useTickEveryMinute} from '#/state/shell/tick-every-minute'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {BackButton} from '#/components/news/BackButton'
import {Text} from '#/components/Typography'

/**
 * The top of every main news page (Today, Stories, Watch, Publications,
 * Following, Saved, Latest), like a newspaper's section front: a date line,
 * the page name set large, and a sentence on what the page holds. Pages add
 * only what they need through the slots: an edition or other note on the
 * date line, an action beside it, an aside and something below, such as a
 * search box. It scrolls away with the page.
 *
 * On wider screens the date line and the page name make the left column and
 * the aside the right one, centred on both, so it uses the room beside the
 * date line too. Where that would leave the page name too little room, and
 * on phones, the aside goes under the page name.
 *
 * Every page's header is the same size and sits at the same height, so the
 * page name never jumps when moving between pages: the date line is always
 * one line, and an action on it never makes it taller.
 *
 * A page one level down passes `back`, a secondary button to the page
 * above that takes the date line's place. Reading pages (a story, an
 * article, a video) have no header and show only `BackBar`'s button.
 */
export function PageHeader({
  title,
  description,
  dateNote,
  updatedAt,
  action,
  aside,
  back,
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
   * on the date line from tablet width up. Left out until the first load,
   * and on phones, where it would push the date line onto a second line.
   */
  updatedAt?: number
  /** Beside the date line, such as Today's Edit button. */
  action?: React.ReactNode
  /**
   * Beside the date line and page name on wider screens, under them on
   * phones. Keep it no taller than the two together (about 96px), so the
   * header stays the size of every other page's.
   */
  aside?: React.ReactNode
  /** A button back to the page above, in place of the date line. */
  back?: {to: string; label: string; text: string}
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
  /* Short on phones, so the date line and an action fit on one line. */
  const date = i18n.date(
    today,
    gtMobile
      ? {weekday: 'long', day: 'numeric', month: 'long'}
      : {weekday: 'short', day: 'numeric', month: 'short'},
  )
  const updated =
    updatedAt === undefined || !gtMobile
      ? undefined
      : isRecent(updatedAt, today)
        ? l({message: 'Updated just now', context: 'news page header'})
        : l({
            message: `Updated ${timeAgo(updatedAt, today, {format: 'long'})} ago`,
            context: 'news page header, e.g. Updated 4 minutes ago',
          })
  const dateLine = [date, dateNote, updated].filter(Boolean).join(' · ')
  const lineStyle = [
    a.text_md,
    a.leading_snug,
    a.font_medium,
    t.atoms.text_contrast_medium,
    {letterSpacing: 0.1},
  ]

  const dateRow = (
    <View style={[a.flex_row, a.align_center, a.gap_xs]}>
      {back ? (
        /*
         * The button is taller than the date line it stands in for, so it
         * is centred on a line of the date line's height and reaches past
         * it: the page name below starts where it does on every other page.
         */
        <View style={[a.justify_center, {height: DATE_LINE_HEIGHT}]}>
          <BackButton
            testID={`${testID}-back`}
            to={back.to}
            label={back.label}
            text={back.text}
          />
        </View>
      ) : (
        <Text
          testID={`${testID}-date`}
          numberOfLines={1}
          style={[a.flex_shrink, lineStyle]}>
          {dateLine}
        </Text>
      )}
      {action && (
        /*
         * No height of its own: the action is centred on the date line and
         * its touch target reaches past it, so the page name below starts
         * where it does on every other page.
         */
        <View style={[a.justify_center, {height: 0}]}>{action}</View>
      )}
    </View>
  )
  const titleText = (
    <Text
      emoji
      testID={`${testID}-title`}
      accessibilityRole="header"
      style={[t.atoms.text, pageTitleStyle(gtMobile)]}>
      {title}
    </Text>
  )
  const gap = gtMobile ? 14 : 10

  return (
    <View
      testID={testID}
      style={[{gap}, topSpace && {paddingTop: pageTopSpace(gtMobile)}, style]}>
      {aside && gtMobile ? (
        <View
          style={[
            a.flex_row,
            a.flex_wrap,
            a.align_center,
            {columnGap: 32, rowGap: 20},
          ]}>
          <View
            style={[
              {gap},
              {flexGrow: 1, flexShrink: 1, flexBasis: TITLE_MIN_WIDTH},
            ]}>
            {dateRow}
            {titleText}
          </View>
          <View style={[a.flex_shrink_0]}>{aside}</View>
        </View>
      ) : (
        <>
          {dateRow}
          {titleText}
          {aside && <View style={{paddingTop: 10}}>{aside}</View>}
        </>
      )}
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

/**
 * The room the page name keeps beside an aside before the aside moves under
 * it: enough for a greeting with a short name on one line.
 */
const TITLE_MIN_WIDTH = 600

/** A page's name as every news page sets it, large and heavy. */
export function pageTitleStyle(gtMobile: boolean) {
  return gtMobile
    ? {
        fontWeight: '800' as const,
        fontSize: 56,
        lineHeight: 60,
        letterSpacing: -1.6,
      }
    : {
        fontWeight: '800' as const,
        fontSize: 38,
        lineHeight: 42,
        letterSpacing: -1,
      }
}

/** The space above every main page's header, and above a reading page's back button. */
export function pageTopSpace(gtMobile: boolean) {
  return gtMobile ? 56 : 32
}

/** The date line's height: `text_md` set `leading_snug`, as `Text` sets it. */
export const DATE_LINE_HEIGHT = Math.round(
  a.text_md.fontSize * a.leading_snug.lineHeight,
)

/** Under a minute ago, or a clock a little ahead of the server's. */
function isRecent(updatedAt: number, now: Date) {
  const unit = dateDiff(updatedAt, now).unit
  return unit === 'now' || unit === 'second'
}
