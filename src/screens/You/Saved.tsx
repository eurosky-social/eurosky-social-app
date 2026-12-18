import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {EmptyLine} from './components/parts'
import {Loading} from './components/PublicationBlocks'
import {SavedList, useSavedItems} from './components/SavedList'
import {YouFrame} from './index'

/** Saved items shown at first, and added by each Load more. */
const SAVED_PAGE = 20

/**
 * Everything the reader saved, newest first, in the list You shows, a page
 * at a time with Load more.
 */
export function YouSavedScreen({testID}: {testID: string}) {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const opts = useModerationOpts()
  const {pending: registryPending} = usePublisherRegistry()
  const [wanted, setWanted] = useState(SAVED_PAGE)
  const {items, hasMore, query} = useSavedItems(wanted)
  const shown = opts ? items.slice(0, wanted) : []
  /* Still reading on to fill the page that was asked for. */
  const filling = items.length < wanted && !!query.hasNextPage && !query.error
  useSetTitle(
    l({message: 'Saved', context: 'You page: articles saved to read later'}),
  )
  return (
    <YouFrame testID={testID} background={surfaces.page}>
      <PageHeader
        back={{
          to: '/you',
          label: l`Back to You`,
          text: l({
            message: 'You',
            context: "news app: the reader's own page",
          }),
        }}
        title={l({
          message: 'Saved',
          context: 'You page: articles saved to read later',
        })}
        description={l`Everything you saved to read later, newest first.`}
      />
      {shown.length === 0 ? (
        query.isLoading || registryPending || !opts || filling ? (
          <Loading />
        ) : query.isError ? (
          <EmptyLine
            testID="youSavedError"
            text={l`Couldn’t load what you saved.`}
            action={{
              label: l`Try loading what you saved again`,
              text: l`Try again`,
              onPress: () => void query.refetch(),
            }}
          />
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
        <View style={[a.gap_xl]}>
          <SavedList items={shown} testID="youSavedAll" />
          <LoadMore
            loading={filling}
            failed={!!query.error && items.length < wanted}
            hasMore={hasMore(wanted)}
            onLoadMore={() => setWanted(wanted + SAVED_PAGE)}
            onRetry={() => void query.fetchNextPage()}
          />
        </View>
      )}
    </YouFrame>
  )
}

/**
 * The foot of the list: Load more while there is more, a spinner while the
 * next page comes in, and a way to try again if it failed.
 */
function LoadMore({
  loading,
  failed,
  hasMore,
  onLoadMore,
  onRetry,
}: {
  loading: boolean
  failed: boolean
  hasMore: boolean
  onLoadMore: () => void
  onRetry: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  if (loading) {
    return (
      <View style={[a.py_lg, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (failed) {
    return (
      <View style={[a.align_center, a.gap_md]}>
        <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
          <Trans>Couldn’t load more.</Trans>
        </Text>
        <Button
          testID="youSavedRetry"
          label={l`Try loading more again`}
          color="secondary"
          size="large"
          onPress={onRetry}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      </View>
    )
  }
  if (!hasMore) return null
  return (
    <View style={[a.align_center]}>
      <Button
        testID="youSavedLoadMore"
        label={l`Load more saved articles`}
        color="secondary"
        size="large"
        onPress={onLoadMore}>
        <ButtonText>
          <Trans>Load more</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
