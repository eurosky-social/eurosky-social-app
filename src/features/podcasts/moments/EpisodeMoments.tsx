import {useState} from 'react'
import {View} from 'react-native'
import {moderatePost} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {logger} from '#/logger'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useRequireAuth} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Bubble_Stroke2_Corner2_Rounded as BubbleIcon} from '#/components/icons/Bubble'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {ComposerField} from '#/features/mediaTime/components/ComposerField'
import {MomentRoom} from '#/features/mediaTime/components/MomentRoom'
import {MomentsTimeline} from '#/features/mediaTime/components/MomentsTimeline'
import {MomentStrip} from '#/features/mediaTime/components/MomentStrip'
import {isMoment, type Moment, momentAt} from '#/features/mediaTime/moments'
import {formatMediaTime} from '#/features/mediaTime/record'
import {usePauseAtMomentEnd} from '#/features/mediaTime/usePauseAtMomentEnd'
import {
  usePlaybackDuration,
  usePlaybackSecond,
} from '#/features/mediaTime/usePlaybackSecond'
import {useVideoMomentsWithStatus} from '#/features/mediaTime/useVideoMoments'
import {playingMoment} from '#/features/mediaTime/watching'
import {playTrackAt} from '../player/store'
import {MINI_PLAYER_ROOM} from '../PodcastsScreen'
import {type PodcastTrack} from '../types'
import {episodeAnchorUri} from './anchor'
import {
  type AnchorPost,
  AnchorRefusedError,
  useEnsureEpisodeAnchor,
  useEpisodeAnchorQuery,
} from './useEpisodeAnchor'

const NO_THREAD_ITEMS: never[] = []

/**
 * An episode's page with its comments: where along the episode people
 * commented, a field to add one at the second being listened to, and the
 * comments grouped into moments. The comment parts are the ones built for
 * video posts (`#/features/mediaTime`), given the episode's anchor post in
 * place of a video post and the podcast player in place of a video player.
 *
 * `header` is the episode itself, drawn by the screen. This component owns
 * the scrolling, because an open moment is a list of its own.
 */
export function EpisodeMoments({
  track,
  startSeconds,
  header,
}: {
  track: PodcastTrack
  /** The second the page was opened at, from a comment's time link. */
  startSeconds: number | undefined
  header: React.ReactNode
}) {
  const anchor = useEpisodeAnchorQuery({
    feedUrl: track.feedUrl,
    episodeId: track.id,
  })

  if (!anchor.data) {
    return (
      <Layout.Content>
        {header}
        {anchor.isLoading ? (
          <View style={[a.align_center, a.py_2xl]}>
            <Loader size="lg" />
          </View>
        ) : (
          <FirstComment track={track} startSeconds={startSeconds} />
        )}
        <View style={{height: MINI_PLAYER_ROOM}} />
      </Layout.Content>
    )
  }

  return (
    <WithAnchor
      track={track}
      anchor={anchor.data}
      startSeconds={startSeconds}
      header={header}
    />
  )
}

function WithAnchor({
  track,
  anchor,
  startSeconds,
  header,
}: {
  track: PodcastTrack
  anchor: AnchorPost
  startSeconds: number | undefined
  header: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const moderationOpts = useModerationOpts()
  const playing = usePlaybackSecond(anchor.uri)
  const duration = usePlaybackDuration(anchor.uri) ?? track.duration
  const {moments, loading} = useVideoMomentsWithStatus({
    videoPostUri: anchor.uri,
    threadItems: NO_THREAD_ITEMS,
  })
  // Kept by the second it was opened at: moments move as comments come in.
  const [roomSeconds, setRoomSeconds] = useState<number | undefined>()
  const room =
    roomSeconds !== undefined ? momentAt(moments, roomSeconds) : undefined
  usePauseAtMomentEnd(anchor.uri, room)
  const now = playingMoment(moments, playing)

  const play = (seconds: number) => playTrackAt(track, seconds)
  const openRoom = (moment: Moment) => {
    setRoomSeconds(moment.startSeconds)
    play(moment.startSeconds)
  }
  const onPressSecond = (pressed: number) => {
    const target = momentAt(moments, pressed)
    if (roomSeconds !== undefined && target) {
      openRoom(target)
    } else {
      play(pressed)
    }
  }

  const strip = (
    <View style={[a.px_lg, a.pb_md]}>
      <MomentStrip
        moments={moments}
        current={room ?? now}
        duration={duration}
        playing={playing}
        onPressSecond={onPressSecond}
      />
    </View>
  )

  if (!moderationOpts) {
    return <Layout.Content>{header}</Layout.Content>
  }
  const moderation = moderatePost(anchor, moderationOpts)

  if (roomSeconds !== undefined) {
    return (
      <MomentRoom
        layout="page"
        videoPost={anchor}
        videoModeration={moderation}
        moment={room}
        moments={moments}
        seconds={roomSeconds}
        loading={loading}
        bottomInset={MINI_PLAYER_ROOM}
        header={
          <>
            {header}
            {strip}
            <View style={[a.flex_row, a.px_md, a.pb_sm]}>
              <Button
                label={l`Back to all comments on this episode`}
                size="small"
                variant="ghost"
                color="secondary"
                onPress={() => setRoomSeconds(undefined)}>
                <ButtonText>
                  <Trans>All comments</Trans>
                </ButtonText>
              </Button>
            </View>
          </>
        }
      />
    )
  }

  return (
    <Layout.Content>
      {header}
      {strip}
      <View
        style={[
          a.px_lg,
          a.py_md,
          a.border_t,
          a.border_b,
          t.atoms.border_contrast_low,
        ]}>
        <ComposerField
          videoPost={anchor}
          videoModeration={moderation}
          fallbackSeconds={startSeconds ?? 0}
          placeholder={
            moments.some(isMoment) ? l`Add a comment…` : l`Be one of the first…`
          }
        />
      </View>
      <MomentsTimeline
        videoPost={anchor}
        moments={moments}
        loading={loading}
        playing={playing}
        onOpenMoment={openRoom}
        onPlaySecond={play}
      />
      <View style={{height: MINI_PLAYER_ROOM}} />
    </Layout.Content>
  )
}

/**
 * Before anyone has commented, the episode has no post to reply to. The
 * first comment asks the service to write it, then opens the composer.
 */
function FirstComment({
  track,
  startSeconds,
}: {
  track: PodcastTrack
  startSeconds: number | undefined
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const requireAuth = useRequireAuth()
  const {openComposer} = useOpenComposer()
  const moderationOpts = useModerationOpts()
  const ensureAnchor = useEnsureEpisodeAnchor()
  const [busy, setBusy] = useState(false)
  // The player reports under the anchor's address before the post exists.
  const uri = episodeAnchorUri(track.feedUrl, track.id) ?? ''
  const playing = usePlaybackSecond(uri)
  const seconds = playing ?? startSeconds ?? 0
  const time = formatMediaTime(seconds)

  const onPress = () =>
    requireAuth(() => {
      if (busy || !moderationOpts) return
      setBusy(true)
      ensureAnchor({feedUrl: track.feedUrl, episodeId: track.id})
        .then(anchor => {
          openComposer({
            replyTo: {
              uri: anchor.uri,
              cid: anchor.cid,
              text: anchor.record.text,
              author: anchor.author,
              embed: anchor.embed,
              langs: anchor.record.langs,
              moderation: moderatePost(anchor, moderationOpts),
            },
            mediaTime: seconds,
            logContext: 'PostReply',
          })
        })
        .catch((error: unknown) => {
          if (error instanceof AnchorRefusedError) {
            Toast.show(l`Comments are not available for this show.`, {
              type: 'error',
            })
            return
          }
          logger.error('podcasts: could not prepare episode comments', {
            safeMessage: error,
          })
          Toast.show(l`Comments could not be opened. Try again in a moment.`, {
            type: 'error',
          })
        })
        .finally(() => setBusy(false))
    })

  return (
    <View
      style={[
        a.gap_md,
        a.px_lg,
        a.py_xl,
        a.border_t,
        a.align_start,
        t.atoms.border_contrast_low,
      ]}>
      <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
        <Trans>
          Nobody has commented on this episode yet. A comment is a public post
          from your account, linked to the second you are listening to.
        </Trans>
      </Text>
      <Button
        label={l`Comment on this episode at ${time}`}
        size="small"
        color="primary"
        disabled={busy}
        onPress={onPress}>
        <ButtonIcon icon={busy ? Loader : BubbleIcon} />
        <ButtonText>
          <Trans>Comment at {time}</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
