import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {SectionListPanel, useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
// HOOK(sport, EUR-775): swap the sample type for the sport-results type.
import {type SampleResult} from '../sample'

/**
 * Results in groups (your country, then international), each a white panel
 * of rows. Groups sit side by side when there is room. Sample data until
 * EUR-775.
 */
export function SportResults({
  groups,
  columns,
}: {
  groups: {title: string; results: SampleResult[]}[]
  columns: number
}) {
  const t = useTheme()
  return (
    <View
      testID="todaySportResults"
      style={[columns > 1 ? a.flex_row : a.flex_col, {gap: 20}]}>
      {groups.map(group => (
        <View key={group.title} style={[a.flex_1, a.gap_sm]}>
          <Text
            accessibilityRole="header"
            style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
            {group.title}
          </Text>
          <SectionListPanel>
            {group.results.map(result => (
              <ResultRow key={result.key} result={result} />
            ))}
          </SectionListPanel>
        </View>
      ))}
    </View>
  )
}

function ResultRow({result}: {result: SampleResult}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  const homeWon = result.homeScore > result.awayScore
  const awayWon = result.awayScore > result.homeScore
  const team = (name: string, score: number, won: boolean) => (
    <View style={[a.flex_row, a.align_center, a.gap_md]}>
      <Text
        numberOfLines={1}
        style={[
          a.flex_1,
          a.text_md,
          won ? a.font_semi_bold : null,
          t.atoms.text,
        ]}>
        {name}
      </Text>
      <Text
        style={[
          a.text_md,
          won ? a.font_bold : a.font_medium,
          t.atoms.text,
          {fontVariant: ['tabular-nums'], minWidth: 18, textAlign: 'right'},
        ]}>
        {String(score)}
      </Text>
    </View>
  )
  return (
    <View
      accessible
      accessibilityHint=""
      accessibilityLabel={`${result.competition}: ${result.home} ${result.homeScore}, ${result.away} ${result.awayScore}, ${result.status}`}
      style={[
        a.flex_row,
        a.gap_lg,
        {paddingVertical: 14, paddingHorizontal: 16},
      ]}>
      <View style={[a.flex_1, a.gap_xs]}>
        {team(result.home, result.homeScore, homeWon)}
        {team(result.away, result.awayScore, awayWon)}
      </View>
      <View
        style={[
          a.justify_center,
          a.pl_md,
          {borderLeftWidth: 1, borderLeftColor: surfaces.page, minWidth: 92},
        ]}>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {result.competition}
        </Text>
        <Text
          style={[a.text_xs, a.font_semi_bold, t.atoms.text_contrast_medium]}>
          {result.status}
        </Text>
      </View>
    </View>
  )
}
