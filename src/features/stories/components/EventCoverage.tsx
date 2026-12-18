import {useState} from 'react'
import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {LinkCard} from '#/components/news/LinkCard'
import {LinkSource} from '#/components/news/LinkSource'
import {SectionListPanel} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {type DutchEvent} from '#/features/news/dutch/types'
import {toLinkCardData} from '../card'
import {
  type CoverageFilter,
  groupByOutlet,
  matchesFilter,
  type OutletGroup,
} from '../coverage'
import {eventArticles} from '../storyPage'

/** Outlets an event lists before "Show more". */
const OUTLETS_SHOWN = 8

/**
 * An outlet's rows in the coverage panel. One article: a plain list card.
 * Several: the outlet's byline once, then each piece without it, with no
 * lines between them so they read as one group.
 */
function outletGroupRows(group: OutletGroup) {
  if (group.articles.length === 1) {
    const article = group.articles[0]
    return [
      <LinkCard
        key={article.uri}
        article={toLinkCardData(article)}
        size="list"
      />,
    ]
  }
  return [
    <View key={`${group.key}-source`} style={[a.px_lg, a.pt_md]}>
      <LinkSource article={group.articles[0]} when={false} />
    </View>,
    ...group.articles.map(article => (
      <SectionListPanel.Plain key={article.uri}>
        <LinkCard
          article={toLinkCardData(article)}
          size="list"
          source={false}
        />
      </SectionListPanel.Plain>
    )),
  ]
}

/**
 * One event of a story: its day and counts, its main article as a large
 * link card (medium on phones), then the other outlets in a list panel,
 * each once, the first eight until "Show more". With a filter, only the matching articles; nothing
 * when none match.
 */
export function EventCoverage({
  event,
  filter = null,
}: {
  event: DutchEvent
  filter?: CoverageFilter | null
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {gtMobile} = useBreakpoints()
  const [expanded, setExpanded] = useState(false)
  const articles = eventArticles(event).filter(article =>
    matchesFilter(article, filter),
  )
  if (articles.length === 0) return null
  const [lead, ...rest] = articles
  const groups = groupByOutlet(rest)
  const shown = expanded ? groups : groups.slice(0, OUTLETS_SHOWN)
  const articleCount = filter
    ? articles.length
    : (event.counts?.articles ?? articles.length)
  const outletCount = filter
    ? groupByOutlet(articles).length
    : (event.counts?.outlets ?? groupByOutlet(articles).length)
  const day = i18n.date(new Date(`${event.day}T12:00:00Z`), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const headline = event.headline || lead.title
  return (
    <View testID={`storyEvent-${event.key}`} style={[a.gap_md]}>
      <View style={[a.gap_2xs]}>
        <Text
          style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
          {day}
          {' · '}
          {l`${plural(articleCount, {one: '# article', other: '# articles'})}`}
          {' · '}
          {l`${plural(outletCount, {one: '# outlet', other: '# outlets'})}`}
        </Text>
        {headline && headline !== lead.title && (
          <Text
            emoji
            style={[a.text_lg, a.font_bold, a.leading_snug, t.atoms.text]}>
            {headline}
          </Text>
        )}
      </View>
      <LinkCard
        article={toLinkCardData(lead)}
        size={gtMobile ? 'large' : 'medium'}
      />
      {shown.length > 0 && (
        <SectionListPanel>{shown.flatMap(outletGroupRows)}</SectionListPanel>
      )}
      {!expanded && groups.length > OUTLETS_SHOWN && (
        <Button
          label={l`Show all ${groups.length} outlets`}
          color="secondary"
          size="small"
          style={[a.self_start]}
          onPress={() => setExpanded(true)}>
          <ButtonText>
            <Trans>Show more</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}
