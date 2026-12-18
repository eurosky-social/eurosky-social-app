import {View} from 'react-native'

import {BoxGrid} from '#/features/newsCards/FrontPage/BoxGrid'
import {SectionHeading} from '#/features/newsCards/FrontPage/SectionHeading'
import {useFrontPageColumns} from '#/features/newsCards/FrontPage/useFrontPageColumns'
import {NewsCard} from '#/features/newsCards/NewsCard'
import {
  cardSizeFor,
  planColumnsFor,
  type PlannedRow,
  planShapes,
  reflowRows,
  type Span,
} from '#/features/newsCards/slotting'
import {toPostArticle} from '../data/stories'
import {type ForYouSection} from '../types'

const ONE_ROW: Record<3 | 4, Span[][]> = {
  3: [[1, 1, 1]],
  4: [[1, 1, 1, 1]] as Span[][],
}

/** Row shapes per section kind, on three and four columns. */
const SHAPES: Record<ForYouSection['kind'], Record<3 | 4, Span[][]>> = {
  top: {
    3: [[3], [2, 1], [1, 1, 1]],
    4: [
      [3, 1],
      [2, 1, 1],
      [1, 1, 1, 1],
    ] as Span[][],
  },
  topic: ONE_ROW,
  place: ONE_ROW,
  follows: ONE_ROW,
  latest: {
    3: [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
    4: [
      [1, 1, 1, 1],
      [1, 1, 1, 1],
      [1, 1, 1, 1],
    ] as Span[][],
  },
}

/**
 * One “For you” section: a heading and a boxed grid of the real front-page
 * cards, laid out with the same slotting as Home.
 */
export function StorySection({
  section,
  title,
  labelLanguage,
}: {
  section: ForYouSection
  title: string
  labelLanguage: 'en' | 'de'
}) {
  const columns = useFrontPageColumns()
  const shapes = SHAPES[section.kind][planColumnsFor(columns)]
  const rows = reflowRows(
    planShapes(
      section.stories.map(story => story.hasImage),
      shapes,
    ),
    columns,
  ).filter(
    (row): row is Extract<PlannedRow, {type: 'cards'}> => row.type === 'cards',
  )
  return (
    <View testID={`forYouSection-${section.id}`}>
      <SectionHeading id={section.id} title={title} />
      <BoxGrid
        rows={rows}
        columns={columns}
        renderCell={cell => (
          <NewsCard
            article={toPostArticle(section.stories[cell.index], labelLanguage)}
            size={cardSizeFor(cell.span, columns)}
          />
        )}
      />
    </View>
  )
}
