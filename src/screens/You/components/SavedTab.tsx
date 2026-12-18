import {useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {atoms as a} from '#/alf'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {EmptyLine, LoadMore, TabIntro} from './parts'
import {SavedList, useSavedItems} from './SavedList'
import {Loading} from './YourPublicationCard'

/** Saved items shown at first, and added by each Load more. */
const SAVED_PAGE = 20

/**
 * The Saved tab: everything the reader saved, newest first, as a list, a
 * page at a time with Load more. Each row's save button removes it, with an
 * undo.
 */
export function SavedTab() {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  const {pending: registryPending} = usePublisherRegistry()
  const [wanted, setWanted] = useState(SAVED_PAGE)
  const {items, hasMore, query} = useSavedItems(wanted)
  const shown = opts ? items.slice(0, wanted) : []
  /* Still reading on to fill the page that was asked for. */
  const filling = items.length < wanted && !!query.hasNextPage && !query.error

  if (shown.length === 0) {
    if (query.isLoading || registryPending || !opts || filling) {
      return <Loading />
    }
    if (query.isError) {
      return (
        <EmptyLine
          testID="youSavedError"
          text={l`Couldn’t load what you saved.`}
          action={{
            label: l`Try loading what you saved again`,
            text: l`Try again`,
            onPress: () => void query.refetch(),
          }}
        />
      )
    }
    return (
      <EmptyLine
        testID="youSavedEmpty"
        text={l`Nothing saved yet. Save an article to come back to it later.`}
        action={{
          to: '/',
          label: l`Go to Today`,
          text: l({message: 'Go to Today', context: 'You page'}),
        }}
      />
    )
  }
  return (
    <View testID="youSaved">
      <TabIntro text={l`Everything you saved to read later, newest first.`} />
      <View style={[a.gap_xl]}>
        <SavedList items={shown} testID="youSavedList" />
        <LoadMore
          testID="youSavedLoadMore"
          label={l`Load more saved articles`}
          loading={filling}
          failed={!!query.error && items.length < wanted}
          hasMore={hasMore(wanted)}
          onLoadMore={() => setWanted(wanted + SAVED_PAGE)}
          onRetry={() => void query.fetchNextPage()}
        />
      </View>
    </View>
  )
}
