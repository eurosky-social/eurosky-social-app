import {useState} from 'react'
import {type LayoutChangeEvent, View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {atoms as a} from '#/alf'
import {gridColumns} from '#/components/news/section/plan'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {isReadable} from '#/features/stories/language'
import {useYourPublications} from '../data'
import {EmptyLine, LoadMore, Rows, TabIntro} from './parts'
import {Loading, YourPublicationCard} from './YourPublicationCard'

/** Rows of covers shown at first, and added by each Load more. */
const FOLLOWING_ROWS = 4

const coverColumns = (width: number) => gridColumns('coverGrid', width, 'small')

/**
 * The Following tab: every publication the reader follows, newest follows
 * first, as covers a page at a time with Load more. One in a language the
 * reader doesn't read still shows, marked, since they chose to follow it.
 */
export function FollowingTab() {
  const {t: l} = useLingui()
  const languages = useNewsLanguages()
  const data = useYourPublications()
  const [pages, setPages] = useState(1)
  const [width, setWidth] = useState(0)
  const count = data.followed.length
  /* Whole rows a page, however many covers fit across. */
  const shown = pages * FOLLOWING_ROWS * Math.max(1, coverColumns(width))

  if (count === 0) {
    return data.isPending ? (
      <Loading />
    ) : (
      <EmptyLine
        testID="youFollowingEmpty"
        text={l`You don’t follow any publications yet.`}
        action={{
          to: '/publications',
          label: l`Find publications to follow`,
          text: l`Find publications`,
        }}
      />
    )
  }
  return (
    <View testID="youFollowing">
      <TabIntro
        text={
          /* The count waits for every profile, so it doesn't climb. */
          data.isPending
            ? l`Newest follows first.`
            : plural(count, {
                one: 'You follow # publication. Newest follows first.',
                other: 'You follow # publications. Newest follows first.',
              })
        }
      />
      <View
        style={[a.gap_xl]}
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(e.nativeEvent.layout.width)
        }>
        <Rows
          testID="youFollowingList"
          items={data.followed.slice(0, shown)}
          keyExtractor={publisher => publisher.id}
          columns={coverColumns}
          renderItem={publisher => (
            <YourPublicationCard
              publisher={publisher}
              size="small"
              profile={data.profileByDid.get(publisher.did)}
              opts={data.opts}
              note={
                publisher.language && !isReadable(publisher.language, languages)
                  ? l`Not in your languages`
                  : undefined
              }
            />
          )}
        />
        <LoadMore
          testID="youFollowingLoadMore"
          label={l`Show more of the publications you follow`}
          hasMore={count > shown}
          onLoadMore={() => setPages(pages + 1)}
        />
      </View>
    </View>
  )
}
