import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {type TimelineDay} from '../storyPage'

/** Height of the tallest bar. */
const CHART_HEIGHT = 64

/**
 * The story's articles day by day, as a row of bars on one baseline, with
 * its busiest day read out above. A static picture: nothing depends on hover
 * or a press, so it reads the same on every device.
 */
export function StoryTimeline({days}: {days: TimelineDay[]}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  if (days.length < 2) return null

  const max = Math.max(1, ...days.map(day => day.articles))
  const busiest = days.reduce(
    (best, day, index) => (day.articles > days[best].articles ? index : best),
    0,
  )
  const formatDay = (day: string) =>
    i18n.date(new Date(`${day}T12:00:00Z`), {day: 'numeric', month: 'short'})
  const articles = (count: number) =>
    l`${plural(count, {one: '# article', other: '# articles'})}`
  const busiestDay = formatDay(days[busiest].day)
  const busiestArticles = articles(days[busiest].articles)

  return (
    <View
      testID="storyTimeline"
      style={[a.gap_xs]}
      accessible
      accessibilityLabel={l({
        message: `Articles per day from ${formatDay(days[0].day)} to ${formatDay(days[days.length - 1].day)}. Busiest day ${busiestDay}, ${busiestArticles}.`,
        comment: 'Screen reader summary of a story’s day-by-day timeline chart',
      })}
      accessibilityHint="">
      <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
        {l({
          message: `Busiest day ${busiestDay}`,
          comment: 'Above a story’s day-by-day chart, e.g. Busiest day 10 Dec',
        })}
        {' · '}
        <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
          {busiestArticles}
        </Text>
      </Text>
      <View
        style={[
          a.flex_row,
          a.align_end,
          a.border_b,
          t.atoms.border_contrast_medium,
          {height: CHART_HEIGHT, gap: 2},
        ]}>
        {days.map((day, index) => (
          <View key={day.day} style={[a.flex_1, a.h_full, a.justify_end]}>
            {day.articles > 0 && (
              <View
                style={[
                  {
                    height: Math.max(4, (day.articles / max) * CHART_HEIGHT),
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor:
                      index === busiest
                        ? t.palette.primary_600
                        : t.palette.primary_400,
                  },
                ]}
              />
            )}
          </View>
        ))}
      </View>
      <View style={[a.flex_row, a.justify_between]}>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {formatDay(days[0].day)}
        </Text>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {formatDay(days[days.length - 1].day)}
        </Text>
      </View>
    </View>
  )
}
