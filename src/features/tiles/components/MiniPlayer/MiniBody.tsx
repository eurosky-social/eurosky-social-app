import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {logger} from '#/logger'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {usePolicyAgreement} from '#/components/PolicyUpdateBanner/agreement'
import {Text} from '#/components/Typography'
import {AgreeFirst} from '#/features/embeddedMinis/AgreeFirst'
import {type EmbeddedMini} from '#/features/embeddedMinis/config'
import {EmbeddedFrame} from '#/features/embeddedMinis/EmbeddedFrame'
import {fetchIsTrustedTile} from '../../author'
import {TILE_POST_CHROME} from '../../constants'
import {useTilesPolicy} from '../../policy'
import {noteTileOpened} from '../../recent'
import {TileRunner} from '../TileRunner'

/** The height a web app of ours gets in the column: most of a short window. */
const EMBEDDED_HEIGHT = 'min(560px, calc(100vh - 220px))'

/**
 * A web app of ours (Journeys, Weather) playing in the column or in a
 * window: the same frame as on its own screen, after the same question about
 * the new Privacy Policy.
 */
export function EmbeddedBody({
  mini,
  title,
  fill,
}: {
  mini: EmbeddedMini
  title: string
  /** The height to fill, in a window; the column's own height without it. */
  fill?: number
}) {
  const {needed: mustAgree, agree} = usePolicyAgreement()
  if (mustAgree) {
    return (
      <View style={fill ? {height: fill, overflow: 'scroll'} : undefined}>
        <AgreeFirst name={title} onAgree={agree} />
      </View>
    )
  }
  return (
    <EmbeddedFrame
      mini={mini}
      title={title}
      height={fill ? `${fill}px` : EMBEDDED_HEIGHT}
      onLoad={() => {}}
      onError={() => {}}
    />
  )
}

/**
 * A pinned tile, playing. The same rules decide whether it runs as on its
 * own page (`screens/TileAppScreen.tsx`): not while minis are paused, and
 * only if its author is one of our verified accounts, asked afresh each
 * time it is played.
 */
export function TileBody({
  uri,
  title,
  fill,
}: {
  uri: string
  title: string
  /** The height to fill, in a window; the tile's own height without it. */
  fill?: number
}) {
  const {t: l} = useLingui()
  const appviewClient = useAppviewClient()
  const queryClient = useQueryClient()
  const policy = useTilesPolicy()
  const [error, setError] = useState(false)
  // Bumped by "Try again", so the runner mounts afresh.
  const [attempt, setAttempt] = useState(0)

  const trust = useQuery({
    queryKey: createQueryKey('tile-may-run', {uri}),
    queryFn: async () => {
      const trusted = await fetchIsTrustedTile(
        queryClient,
        appviewClient,
        uri,
        {fresh: true},
      )
      if (trusted) noteTileOpened(uri)
      return trusted
    },
    staleTime: 0,
    /*
     * Asked once for each time it is played. Coming back to the browser's
     * tab must not ask again: it would say nothing new about a mini that
     * is already running.
     */
    refetchOnWindowFocus: false,
  })
  const trusted = trust.isFetchedAfterMount ? trust.data : undefined

  if (!policy.enabled) {
    return (
      <NoticeText>
        <Trans>Minis are paused for now.</Trans>
      </NoticeText>
    )
  }
  if (error || (trust.isError && trusted === undefined)) {
    return (
      <View style={[a.align_center, a.pb_lg]}>
        <NoticeText>
          <Trans>Could not load this mini.</Trans>
        </NoticeText>
        <Button
          label={l`Try again`}
          size="tiny"
          color="secondary"
          onPress={() => {
            setError(false)
            setAttempt(n => n + 1)
            if (trust.isError) void trust.refetch()
          }}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      </View>
    )
  }
  if (trusted === undefined) {
    return (
      <View style={[a.p_xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (!trusted) {
    return (
      <NoticeText>
        <Trans>
          This mini can't be played here: its author isn't verified.
        </Trans>
      </NoticeText>
    )
  }
  return (
    <TileRunner
      key={`${uri}#${attempt}`}
      uri={uri}
      title={title}
      chrome={TILE_POST_CHROME}
      fill={fill}
      onError={message => {
        logger.warn('tiles: could not load pinned tile', {
          safeMessage: message,
          uri,
        })
        setError(true)
      }}
    />
  )
}

function NoticeText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.p_lg,
        a.text_sm,
        a.leading_snug,
        a.text_center,
        t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}
