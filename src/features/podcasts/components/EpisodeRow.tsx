import {Pressable, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {Bubble_Stroke2_Corner2_Rounded as BubbleIcon} from '#/components/icons/Bubble'
import {Check_Stroke2_Corner0_Rounded as CheckIcon} from '#/components/icons/Check'
import {CircleCheck_Stroke2_Corner0_Rounded as CircleCheckIcon} from '#/components/icons/CircleCheck'
import {DotGrid3x1_Stroke2_Corner0_Rounded as DotsIcon} from '#/components/icons/DotGrid'
import {Pause_Filled_Corner0_Rounded as PauseIcon} from '#/components/icons/Pause'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as TimesIcon} from '#/components/icons/Times'
import * as Menu from '#/components/Menu'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {PODCAST_MOMENTS_ENABLED} from '../config'
import {fraction, wholeMinutes} from '../format'
import {markPlayed, removeRecent, useEpisodeProgress} from '../library'
import {EpisodeCommentsButton} from '../moments/EpisodeCommentsButton'
import {
  enqueue,
  playTrack,
  togglePlayback,
  usePlayerSelector,
} from '../player/store'
import {type PodcastTrack} from '../types'
import {Artwork} from './Artwork'

/**
 * One episode in a list: what it is, how much of it is left, and a button
 * that plays it from where it was left.
 */
export function EpisodeRow({
  track,
  showName = false,
  showArtwork = false,
  inHistory = false,
  countComments = true,
}: {
  track: PodcastTrack
  /** Name the show, for lists that mix shows. */
  showName?: boolean
  showArtwork?: boolean
  /** The row sits in the listening history, so its menu can take it out. */
  inHistory?: boolean
  /** Look up the number of comments; see `EpisodeCommentsButton`. */
  countComments?: boolean
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const progress = useEpisodeProgress(track.id)
  const isCurrent = usePlayerSelector(s => s.track?.id === track.id)
  const isPlaying = usePlayerSelector(
    s => s.track?.id === track.id && s.isPlaying,
  )

  const duration = progress?.duration ?? track.duration
  const played = !!progress?.played
  const started = !played && !!progress && progress.position > 5

  const onPressPlay = () => {
    if (isCurrent) {
      togglePlayback()
    } else {
      playTrack(track)
    }
  }

  const meta: string[] = []
  if (showName) meta.push(track.showTitle)
  if (track.publishedAt) {
    const date = new Date(track.publishedAt)
    meta.push(
      i18n.date(date, {
        day: 'numeric',
        month: 'short',
        year:
          date.getFullYear() === new Date().getFullYear()
            ? undefined
            : 'numeric',
      }),
    )
  }
  if (track.video) meta.push(l`Video`)
  if (played) {
    meta.push(l`Played`)
  } else if (started && duration) {
    const left = wholeMinutes(duration - progress.position)
    meta.push(l`${left} min left`)
  } else if (duration) {
    const minutes = wholeMinutes(duration)
    meta.push(l`${minutes} min`)
  }

  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.gap_md,
        a.px_lg,
        a.py_md,
        a.border_b,
        t.atoms.border_contrast_low,
      ]}>
      {showArtwork && (
        <Artwork uri={track.imageUrl || track.showImageUrl} size={48} />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isPlaying ? l`Pause ${track.title}` : l`Play ${track.title}`
        }
        accessibilityHint=""
        onPress={onPressPlay}
        style={[a.flex_1, a.gap_xs]}>
        <Text
          emoji
          numberOfLines={2}
          style={[
            a.text_md,
            a.font_semi_bold,
            a.leading_snug,
            played ? t.atoms.text_contrast_medium : t.atoms.text,
            isCurrent && {color: t.palette.primary_500},
          ]}>
          {track.title}
        </Text>
        <View style={[a.flex_row, a.align_center, a.gap_xs]}>
          {played && (
            <CheckIcon size="xs" fill={t.atoms.text_contrast_medium.color} />
          )}
          <Text
            emoji
            numberOfLines={1}
            style={[a.flex_1, a.text_sm, t.atoms.text_contrast_medium]}>
            {meta.join(' · ')}
          </Text>
        </View>
        {started && (
          <View
            style={[
              a.rounded_full,
              a.overflow_hidden,
              a.mt_2xs,
              t.atoms.bg_contrast_100,
              {height: 3, maxWidth: 160},
            ]}>
            <View
              style={[
                a.h_full,
                {
                  width: `${fraction(progress.position, duration) * 100}%`,
                  backgroundColor: t.palette.primary_500,
                },
              ]}
            />
          </View>
        )}
      </Pressable>

      <EpisodeCommentsButton track={track} count={countComments} />

      <Menu.Root>
        <Menu.Trigger label={l`More options for ${track.title}`}>
          {({props}) => (
            <Button
              {...props}
              label={props.accessibilityLabel}
              size="small"
              color="secondary"
              variant="ghost"
              shape="round">
              <ButtonIcon icon={DotsIcon} />
            </Button>
          )}
        </Menu.Trigger>
        <Menu.Outer>
          <Menu.Group>
            <Menu.Item
              label={
                PODCAST_MOMENTS_ENABLED
                  ? l`Open episode and comments`
                  : l`Open episode`
              }
              onPress={() =>
                navigation.navigate('PodcastEpisode', {
                  feed: track.feedUrl,
                  id: track.id,
                })
              }>
              <Menu.ItemText>
                {PODCAST_MOMENTS_ENABLED ? (
                  <Trans>Episode and comments</Trans>
                ) : (
                  <Trans>Episode page</Trans>
                )}
              </Menu.ItemText>
              <Menu.ItemIcon icon={BubbleIcon} />
            </Menu.Item>
            {!isCurrent && (
              <Menu.Item
                label={l`Add to queue`}
                onPress={() => {
                  enqueue(track)
                  Toast.show(l`Added to your queue`)
                }}>
                <Menu.ItemText>
                  <Trans>Add to queue</Trans>
                </Menu.ItemText>
                <Menu.ItemIcon icon={PlusIcon} />
              </Menu.Item>
            )}
            <Menu.Item
              label={played ? l`Mark as unplayed` : l`Mark as played`}
              onPress={() => markPlayed(track.id, !played)}>
              <Menu.ItemText>
                {played ? (
                  <Trans>Mark as unplayed</Trans>
                ) : (
                  <Trans>Mark as played</Trans>
                )}
              </Menu.ItemText>
              <Menu.ItemIcon icon={CircleCheckIcon} />
            </Menu.Item>
            {inHistory && (
              <Menu.Item
                label={l`Remove from history`}
                onPress={() => removeRecent(track.id)}>
                <Menu.ItemText>
                  <Trans>Remove from history</Trans>
                </Menu.ItemText>
                <Menu.ItemIcon icon={TimesIcon} />
              </Menu.Item>
            )}
          </Menu.Group>
        </Menu.Outer>
      </Menu.Root>

      <Button
        label={isPlaying ? l`Pause ${track.title}` : l`Play ${track.title}`}
        size="small"
        color={isCurrent ? 'primary' : 'secondary'}
        shape="round"
        onPress={onPressPlay}>
        <ButtonIcon icon={isPlaying ? PauseIcon : PlayIcon} />
      </Button>
    </View>
  )
}
