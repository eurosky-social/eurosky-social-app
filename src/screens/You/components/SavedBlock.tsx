import {useLingui} from '@lingui/react/macro'

import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {Block, EmptyLine} from './parts'
import {Loading} from './PublicationBlocks'
import {SavedList, useSavedItems} from './SavedList'

/** Saved articles listed on You before See all. */
const SAVED_SHOWN = 10

/**
 * What the reader saved, newest first, as a list: one row each, as the
 * story page lists coverage, up to ten, then See all on the Saved page.
 * Each row's save button removes it, with an undo.
 */
export function SavedBlock() {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  const {pending: registryPending} = usePublisherRegistry()
  /* One more than is shown, which says whether See all is needed. */
  const {items, hasMore, query} = useSavedItems(SAVED_SHOWN + 1)
  const shown = opts ? items.slice(0, SAVED_SHOWN) : []
  return (
    <Block
      testID="youSaved"
      title={l({
        message: 'Saved',
        context: 'You page: articles saved to read later',
      })}
      actions={
        hasMore(SAVED_SHOWN)
          ? [
              {
                to: '/saved',
                label: l`See everything you saved`,
                text: query.hasNextPage
                  ? l`See all saved`
                  : l`See all ${items.length}`,
              },
            ]
          : []
      }>
      {shown.length === 0 ? (
        query.isLoading || registryPending || !opts ? (
          <Loading />
        ) : (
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
      ) : (
        <SavedList items={shown} testID="youSavedList" />
      )}
    </Block>
  )
}
