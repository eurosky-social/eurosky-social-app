import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {useTickEveryMinute} from '#/state/shell/tick-every-minute'
import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {CardSurface} from '#/components/news/CardSurface'
import {ListThumbnail} from '#/components/news/ListThumbnail'
import {useCardInk} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {type RecentRead, useRecentlyRead} from '#/features/recentlyRead'
import {EmptyLine, ListColumns, LoadMore, TabIntro} from './parts'

/** Reads shown at first, and added by each Load more. */
const READS_PAGE = 10

/**
 * The Recent tab: the last 20 articles, stories and videos the reader
 * opened, on this device only, newest first, in columns like Saved, a page
 * at a time with Load more. Clear forgets them.
 */
export function RecentTab() {
  const {t: l} = useLingui()
  const {reads, clear} = useRecentlyRead()
  const [shown, setShown] = useState(READS_PAGE)

  if (reads.length === 0) {
    return (
      <EmptyLine
        testID="youRecentEmpty"
        text={l`Articles, stories and videos you open will show here.`}
        action={{
          to: '/news',
          label: l`Go to News`,
          text: l({message: 'Go to News', context: 'You page'}),
        }}
      />
    )
  }
  return (
    <View testID="youRecent">
      <TabIntro
        text={l`What you opened last on this device, newest first. It isn’t saved anywhere else.`}
        trailing={
          <Button
            testID="youRecentClear"
            label={l`Clear what you recently read`}
            color="secondary"
            size="small"
            onPress={clear}>
            <ButtonText>
              <Trans context="clear a list">Clear</Trans>
            </ButtonText>
          </Button>
        }
      />
      <View style={[a.gap_xl]}>
        <ListColumns
          testID="youRecentList"
          items={reads.slice(0, shown)}
          keyExtractor={read => read.href}
          renderRow={read => <ReadRow key={read.href} read={read} />}
        />
        <LoadMore
          testID="youRecentLoadMore"
          label={l`Show more of what you read`}
          hasMore={reads.length > shown}
          onLoadMore={() => setShown(shown + READS_PAGE)}
        />
      </View>
    </View>
  )
}

/**
 * One read as a list row, laid out as Saved's rows: its picture (else the
 * publication's initial, never an empty box), its title, then where it came
 * from, what it is and when it was opened.
 */
function ReadRow({read}: {read: RecentRead}) {
  const {t: l} = useLingui()
  const ink = useCardInk(false)
  const tick = useTickEveryMinute()
  const timeAgo = useGetTimeAgo()
  const kind =
    read.kind === 'story'
      ? l({message: 'Story', context: 'kind of page read'})
      : read.kind === 'video'
        ? l({message: 'Video', context: 'kind of page read'})
        : l({message: 'Article', context: 'kind of page read'})
  const now = Math.max(tick, Date.now())
  const when =
    now - read.at < 60_000
      ? l({message: 'Just now', context: 'when a page was read'})
      : l({
          message: `${timeAgo(read.at, now, {format: 'long'})} ago`,
          context: 'when a page was read, e.g. 4 minutes ago',
        })
  const detail = [kind, when].join(' · ')
  return (
    <CardSurface
      href={read.href}
      label={read.source ? `${read.title} – ${read.source}` : read.title}
      surface="row"
      testID={`youRead-${read.href}`}>
      {({width, hovered}) => (
        <View style={[a.flex_row, a.align_start, a.gap_md, a.py_md, a.px_lg]}>
          <ListThumbnail
            imageUrl={read.image}
            outlet={read.source ? {name: read.source} : null}
            cardWidth={width}
            hovered={hovered}
            accent={false}
          />
          <View style={[a.flex_1, a.gap_xs]}>
            <Text
              emoji
              numberOfLines={3}
              style={[
                a.text_md,
                a.font_bold,
                a.leading_tight,
                {color: ink.headline},
              ]}>
              {read.title}
            </Text>
            <Text
              emoji
              numberOfLines={1}
              style={[a.text_xs, a.leading_snug, {color: ink.meta}]}>
              {read.source && (
                <Text
                  emoji
                  style={[a.text_xs, a.font_semi_bold, {color: ink.headline}]}>
                  {read.source}
                </Text>
              )}
              {read.source ? ' · ' : ''}
              {detail}
            </Text>
          </View>
        </View>
      )}
    </CardSurface>
  )
}
