import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Bubble_Stroke2_Corner2_Rounded as BubbleIcon} from '#/components/icons/Bubble'
import {Pause_Filled_Corner0_Rounded as PauseIcon} from '#/components/icons/Pause'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {TimesLarge_Stroke2_Corner0_Rounded as TimesIcon} from '#/components/icons/Times'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {
  PLAYBACK_RATES,
  PODCAST_MOMENTS_ENABLED,
  SLEEP_TIMER_OPTIONS,
} from '../config'
import {formatRate, wholeMinutes} from '../format'
import {usePodcastQueue, usePodcastSettings} from '../library'
import {
  closePlayer,
  playTrack,
  removeFromQueue,
  seekTo,
  setPlaybackRate,
  setSleepTimer,
  skipBack,
  skipForward,
  togglePlayback,
  usePlayer,
} from '../player/store'
import {VideoSurface} from '../player/VideoSurface'
import {Artwork} from './Artwork'
import {Scrubber} from './Scrubber'

/**
 * The full player: the episode, its timeline, speed, the sleep timer and the
 * queue. Opened from the mini-player.
 */
export function NowPlayingDialog({
  control,
}: {
  control: Dialog.DialogControlProps
}) {
  return (
    <Dialog.Outer control={control}>
      <Dialog.Handle />
      <Inner />
    </Dialog.Outer>
  )
}

function Inner() {
  const t = useTheme()
  const {t: l} = useLingui()
  const control = Dialog.useDialogContext()
  const navigation = useNavigation<NavigationProp>()
  const player = usePlayer()
  const settings = usePodcastSettings()
  const queue = usePodcastQueue()
  const {track} = player

  if (!track) {
    return (
      <Dialog.ScrollableInner label={l`Podcast player`}>
        <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
          <Trans>Nothing is playing.</Trans>
        </Text>
        <Dialog.Close />
      </Dialog.ScrollableInner>
    )
  }

  const duration = player.duration || track.duration || 0
  const busy = player.status === 'loading'

  return (
    <Dialog.ScrollableInner
      label={l`Podcast player`}
      style={web({maxWidth: 480})}>
      <View style={[a.gap_xl]}>
        <View style={[a.align_center, a.gap_md, a.pt_md]}>
          {track.video && !player.unloaded ? (
            <View style={[a.w_full]}>
              {/* Keyed by episode, so the view lets go of the last one's picture. */}
              <VideoSurface key={track.id} />
            </View>
          ) : (
            <Artwork
              uri={track.imageUrl || track.showImageUrl}
              size={180}
              radius={12}
            />
          )}
          <View style={[a.align_center, a.gap_xs, a.px_md]}>
            <Text
              emoji
              numberOfLines={3}
              style={[a.text_lg, a.font_bold, a.text_center, a.leading_snug]}>
              {track.title}
            </Text>
            <Button
              label={l`Go to ${track.showTitle}`}
              size="tiny"
              variant="ghost"
              color="secondary"
              onPress={() =>
                control.close(() =>
                  navigation.navigate('PodcastShow', {feed: track.feedUrl}),
                )
              }>
              <ButtonText emoji>{track.showTitle}</ButtonText>
            </Button>
            {PODCAST_MOMENTS_ENABLED && (
              <Button
                label={l`Open this episode’s comments`}
                size="small"
                color="secondary"
                onPress={() =>
                  control.close(() =>
                    navigation.navigate('PodcastEpisode', {
                      feed: track.feedUrl,
                      id: track.id,
                    }),
                  )
                }>
                <ButtonIcon icon={BubbleIcon} />
                <ButtonText>
                  <Trans>Comments</Trans>
                </ButtonText>
              </Button>
            )}
          </View>
        </View>

        {player.status === 'error' ? (
          <Text
            style={[a.text_md, a.text_center, {color: t.palette.negative_500}]}>
            <Trans>
              This episode could not be played. Its publisher may have moved or
              removed the audio.
            </Trans>
          </Text>
        ) : (
          <Scrubber
            position={player.position}
            duration={duration}
            onSeek={seekTo}
            step={settings.skipBackSeconds}
          />
        )}

        <View style={[a.flex_row, a.align_center, a.justify_center, a.gap_xl]}>
          <Button
            label={l`Back ${settings.skipBackSeconds} seconds`}
            size="large"
            color="secondary"
            variant="ghost"
            onPress={skipBack}>
            <ButtonText>{`−${settings.skipBackSeconds}`}</ButtonText>
          </Button>
          <Button
            label={player.isPlaying ? l`Pause` : l`Play`}
            size="large"
            color="primary"
            shape="round"
            onPress={togglePlayback}
            style={[{width: 64, height: 64}]}>
            {busy && !player.isPlaying ? (
              <Loader size="lg" fill={t.palette.white} />
            ) : (
              <ButtonIcon
                icon={player.isPlaying ? PauseIcon : PlayIcon}
                size="lg"
              />
            )}
          </Button>
          <Button
            label={l`Forward ${settings.skipForwardSeconds} seconds`}
            size="large"
            color="secondary"
            variant="ghost"
            onPress={skipForward}>
            <ButtonText>{`+${settings.skipForwardSeconds}`}</ButtonText>
          </Button>
        </View>

        <Section title={l`Speed`}>
          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            {PLAYBACK_RATES.map(rate => (
              <Chip
                key={rate}
                label={l`Play at ${formatRate(rate)} speed`}
                text={formatRate(rate)}
                selected={player.rate === rate}
                onPress={() => setPlaybackRate(rate)}
              />
            ))}
          </View>
        </Section>

        <Section title={l`Sleep timer`}>
          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            <Chip
              label={l`Turn the sleep timer off`}
              text={l`Off`}
              selected={!player.sleep}
              onPress={() => setSleepTimer(null)}
            />
            {SLEEP_TIMER_OPTIONS.map(minutes => (
              <Chip
                key={minutes}
                label={l`Pause after ${minutes} minutes`}
                text={l`${minutes} min`}
                selected={
                  player.sleep?.kind === 'until' &&
                  player.sleep.minutes === minutes
                }
                onPress={() => setSleepTimer(minutes)}
              />
            ))}
            <Chip
              label={l`Pause at the end of this episode`}
              text={l`End of episode`}
              selected={player.sleep?.kind === 'episode'}
              onPress={() => setSleepTimer('episode')}
            />
          </View>
          {player.sleep?.kind === 'until' && (
            <SleepCountdown at={player.sleep.at} />
          )}
        </Section>

        {queue.length > 0 && (
          <Section title={l`Up next`}>
            <View style={[a.gap_sm]}>
              {queue.map(queued => (
                <View
                  key={queued.id}
                  style={[a.flex_row, a.align_center, a.gap_sm]}>
                  <Artwork
                    uri={queued.imageUrl || queued.showImageUrl}
                    size={36}
                    radius={6}
                  />
                  <View style={[a.flex_1]}>
                    <Text
                      emoji
                      numberOfLines={1}
                      style={[a.text_sm, a.font_semi_bold]}>
                      {queued.title}
                    </Text>
                    <Text
                      emoji
                      numberOfLines={1}
                      style={[a.text_xs, t.atoms.text_contrast_medium]}>
                      {queued.showTitle}
                    </Text>
                  </View>
                  <Button
                    label={l`Play ${queued.title} now`}
                    size="tiny"
                    color="secondary"
                    shape="round"
                    onPress={() => playTrack(queued)}>
                    <ButtonIcon icon={PlayIcon} />
                  </Button>
                  <Button
                    label={l`Remove ${queued.title} from the queue`}
                    size="tiny"
                    color="secondary"
                    variant="ghost"
                    shape="round"
                    onPress={() => removeFromQueue(queued.id)}>
                    <ButtonIcon icon={TimesIcon} />
                  </Button>
                </View>
              ))}
            </View>
          </Section>
        )}

        <Button
          label={l`Stop and close the player`}
          size="large"
          color="secondary"
          onPress={() => control.close(() => closePlayer())}>
          <ButtonText>
            <Trans>Stop and close</Trans>
          </ButtonText>
        </Button>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.gap_sm]}>
      <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
        {title}
      </Text>
      {children}
    </View>
  )
}

function Chip({
  label,
  text,
  selected,
  onPress,
}: {
  label: string
  text: string
  selected: boolean
  onPress: () => void
}) {
  return (
    <Button
      label={label}
      size="small"
      color={selected ? 'primary' : 'secondary'}
      accessibilityState={{selected}}
      onPress={onPress}>
      <ButtonText>{text}</ButtonText>
    </Button>
  )
}

/** The minutes left on the sleep timer, kept current while the sheet is open. */
function SleepCountdown({at}: {at: number}) {
  const t = useTheme()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(interval)
  }, [])
  const minutes = wholeMinutes(Math.max(0, at - now) / 1000)
  return (
    <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
      <Trans>Pausing in {minutes} min</Trans>
    </Text>
  )
}
