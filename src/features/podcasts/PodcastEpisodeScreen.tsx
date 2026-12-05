import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Pause_Filled_Corner0_Rounded as PauseIcon} from '#/components/icons/Pause'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import * as Layout from '#/components/Layout'
import {InlineLinkText} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {formatMediaTime, parseMediaTimeParam} from '#/features/mediaTime/record'
import {Artwork} from './components/Artwork'
import {ConsentGate} from './components/ConsentGate'
import {PODCAST_MOMENTS_ENABLED} from './config'
import {wholeMinutes} from './format'
import {EpisodeComments} from './moments/EpisodeComments'
import {canComment, isEpisode, parseEpisodeUrl} from './moments/episodeLink'
import {normalizeFeedUrl} from './parse'
import {
  playTrack,
  playTrackAt,
  togglePlayback,
  usePlayerSelector,
} from './player/store'
import {MINI_PLAYER_ROOM, showHref} from './PodcastsScreen'
import {ShowNotListedError, toTrack, usePodcastFeedQuery} from './queries'
import {type PodcastTrack} from './types'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'PodcastEpisode'>

/** The address of an episode's page, optionally at a second of it. */
export function episodeHref(
  feedUrl: string,
  episodeId: string,
  seconds?: number,
): string {
  const at = seconds === undefined ? '' : `&t=${Math.floor(seconds)}`
  return `/podcasts/episode?feed=${encodeURIComponent(
    feedUrl,
  )}&id=${encodeURIComponent(episodeId)}${at}`
}

/**
 * One episode: what it is, a play button, and the comments people linked to
 * moments in it. The page is named by the show's feed address and the
 * episode's id, so a link to it works for anyone. That address, to the
 * letter, is also what an episode's comments link to (`moments/episodeLink`).
 */
export function PodcastEpisodeScreen({route}: Props) {
  const {feed, id, t} = route.params ?? {}
  return (
    <ConsentGate>
      <Episode
        key={`${feed}|${id}`}
        feedParam={feed}
        idParam={id}
        startSeconds={parseMediaTimeParam(t) ?? timeFromAddress()}
      />
    </ConsentGate>
  )
}

/**
 * A comment's link puts the second after a `#`, which the router does not
 * pass on. Read from the browser's address; elsewhere there is none.
 */
function timeFromAddress(): number | undefined {
  if (!IS_WEB || typeof window === 'undefined') return undefined
  return parseEpisodeUrl(window.location.href.replace(/^http:/, 'https:'))
    ?.seconds
}

function Episode({
  feedParam,
  idParam,
  startSeconds,
}: {
  feedParam: string | undefined
  idParam: string | undefined
  startSeconds: number | undefined
}) {
  const feedUrl = normalizeFeedUrl(feedParam ?? '') ?? ''
  const feed = usePodcastFeedQuery({
    feedUrl,
    enabled: !!feedUrl && !!idParam,
  })
  const episode = idParam
    ? feed.data?.episodes.find(e => isEpisode(e.id, idParam))
    : undefined
  const track = episode && feed.data ? toTrack(episode, feed.data) : undefined
  const loading = feed.isLoading

  return (
    <Layout.Screen testID="podcastEpisodeScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            {track?.showTitle ?? <Trans>Episode</Trans>}
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>

      <Layout.Content>
        {track ? (
          <>
            <EpisodeHeader track={track} startSeconds={startSeconds} />
            {PODCAST_MOMENTS_ENABLED && canComment(track.feedUrl, track.id) && (
              <EpisodeComments track={track} startSeconds={startSeconds} />
            )}
            <View style={{height: MINI_PLAYER_ROOM}} />
          </>
        ) : (
          <>
            {loading ? (
              <View style={[a.align_center, a.py_5xl]}>
                <Loader size="xl" />
              </View>
            ) : (
              <Missing
                found={!!feed.data}
                unlisted={feed.error instanceof ShowNotListedError}
                feedUrl={feedUrl}
              />
            )}
          </>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}

function Missing({
  found,
  unlisted,
  feedUrl,
}: {
  found: boolean
  /** The show is not one Apple Podcasts lists, so it is not shown. */
  unlisted: boolean
  feedUrl: string | undefined
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View style={[a.align_center, a.gap_md, a.px_xl, a.py_2xl]}>
      <Text
        style={[
          a.text_md,
          a.leading_snug,
          a.text_center,
          t.atoms.text_contrast_medium,
        ]}>
        {unlisted ? (
          <Trans>
            mu shows podcasts that are listed on Apple Podcasts, and this
            episode’s show is not, or could not be matched to its listing.
          </Trans>
        ) : found ? (
          <Trans>
            This episode is not among the show’s newest. It may be too old to
            show here, or its publisher may have withdrawn it.
          </Trans>
        ) : (
          <Trans>
            This episode could not be found. The link may be incomplete, or the
            show’s feed could not be reached.
          </Trans>
        )}
      </Text>
      {found && feedUrl ? (
        <InlineLinkText
          to={showHref(feedUrl)}
          label={l`Go to the show`}
          style={[a.text_md]}>
          <Trans>Go to the show</Trans>
        </InlineLinkText>
      ) : null}
    </View>
  )
}

function EpisodeHeader({
  track,
  startSeconds,
}: {
  track: PodcastTrack
  startSeconds: number | undefined
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const [expanded, setExpanded] = useState(false)
  const isCurrent = usePlayerSelector(
    s => s.track?.id === track.id && !s.unloaded,
  )
  const isPlaying = usePlayerSelector(
    s => s.track?.id === track.id && s.isPlaying,
  )
  // Offered until the episode is playing: afterwards the button is pause.
  const fromLink = startSeconds !== undefined && !isCurrent
  const time = formatMediaTime(startSeconds ?? 0)
  const meta = [
    track.publishedAt
      ? i18n.date(new Date(track.publishedAt), {dateStyle: 'medium'})
      : undefined,
    track.duration ? l`${wholeMinutes(track.duration)} min` : undefined,
    track.video ? l`Video` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

  const onPress = () => {
    if (fromLink) {
      playTrackAt(track, startSeconds)
    } else if (isCurrent) {
      togglePlayback()
    } else {
      playTrack(track)
    }
  }

  return (
    <View style={[a.gap_md, a.px_lg, a.py_lg]}>
      <View style={[a.flex_row, a.gap_md]}>
        <Artwork
          uri={track.imageUrl ?? track.showImageUrl}
          size={96}
          radius={10}
        />
        <View style={[a.flex_1, a.gap_xs, a.justify_center]}>
          <Text emoji style={[a.text_lg, a.font_bold, a.leading_snug]}>
            {track.title}
          </Text>
          <InlineLinkText
            to={showHref(track.feedUrl)}
            label={l`Go to ${track.showTitle}`}
            style={[a.text_md]}>
            {track.showTitle}
          </InlineLinkText>
          {meta ? (
            <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
              {meta}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={[a.flex_row]}>
        <Button
          label={
            fromLink
              ? l`Play ${track.title} from ${time}`
              : isPlaying
                ? l`Pause`
                : l`Play ${track.title}`
          }
          size="small"
          color="primary"
          onPress={onPress}>
          <ButtonIcon icon={isPlaying ? PauseIcon : PlayIcon} />
          <ButtonText>
            {fromLink ? (
              <Trans>Play from {time}</Trans>
            ) : isPlaying ? (
              <Trans>Pause</Trans>
            ) : (
              <Trans>Play</Trans>
            )}
          </ButtonText>
        </Button>
      </View>

      {track.description ? (
        <Text
          emoji
          numberOfLines={expanded ? undefined : 3}
          onPress={() => setExpanded(e => !e)}
          style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
          {track.description}
        </Text>
      ) : null}
    </View>
  )
}
