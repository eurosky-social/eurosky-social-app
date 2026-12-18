import {View} from 'react-native'
import {Image} from 'expo-image'
import {LinearGradient} from 'expo-linear-gradient'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {CardMedia} from './CardMedia'
import {CardSurface} from './CardSurface'
import {type VideoCardData} from './types'

/**
 * A video, a short or a live stream, as one button. Video is its own
 * family: no card surface, the picture carries it and the text sits on the
 * page underneath, like a video site. A short is vertical with its title
 * over the picture; a live stream says so in red. Length and viewer counts
 * show only when known.
 */
export function VideoCard({
  video,
  testID,
}: {
  video: VideoCardData
  testID?: string
}) {
  return (
    <CardSurface
      href={video.href}
      label={`${video.title} – ${video.channel.name}`}
      surface="none"
      testID={testID ?? `videoCard-${video.kind}-${video.key}`}>
      {({hovered}) =>
        video.kind === 'short' ? (
          <ShortVideo video={video} hovered={hovered} />
        ) : (
          <WideVideo video={video} hovered={hovered} />
        )
      }
    </CardSurface>
  )
}

function Badge({
  text,
  live = false,
  place,
}: {
  text: string
  live?: boolean
  place: 'topLeft' | 'bottomLeft' | 'bottomRight'
}) {
  const t = useTheme()
  return (
    <View
      pointerEvents="none"
      style={[
        a.absolute,
        a.px_xs,
        a.rounded_xs,
        {
          paddingVertical: 2,
          backgroundColor: live ? t.palette.negative_500 : 'rgba(0,0,0,0.72)',
        },
        place === 'topLeft' && {top: 8, left: 8},
        place === 'bottomLeft' && {bottom: 8, left: 8},
        place === 'bottomRight' && {bottom: 8, right: 8},
      ]}>
      <Text style={[a.text_xs, a.font_bold, {color: t.palette.white}]}>
        {text}
      </Text>
    </View>
  )
}

function duration(seconds: number) {
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`
}

function WideVideo({video, hovered}: {video: VideoCardData; hovered: boolean}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const timeAgo = useGetTimeAgo()
  const live = video.kind === 'live'
  const when = video.at ? timeAgo(video.at, Date.now()) : null
  const meta = [
    video.channel.name,
    ...(when
      ? [
          live
            ? l({
                message: `started ${when} ago`,
                comment: 'When a live stream began, e.g. started 40m ago',
              })
            : when,
        ]
      : []),
  ].join(' · ')
  return (
    <View style={[a.gap_sm]}>
      <View style={[a.rounded_md, a.overflow_hidden]}>
        {video.thumbnail ? (
          <CardMedia uri={video.thumbnail} ratio={16 / 9} hovered={hovered} />
        ) : (
          <View
            style={[
              a.w_full,
              {aspectRatio: 16 / 9},
              {backgroundColor: t.palette.black},
            ]}
          />
        )}
        {live && (
          <Badge
            live
            place="topLeft"
            text={l({message: '● LIVE', context: 'badge on a live stream'})}
          />
        )}
        {live && video.viewers != null && (
          <Badge
            place="bottomLeft"
            text={l`${plural(video.viewers, {one: '# watching', other: '# watching'})}`}
          />
        )}
        {!live && video.durationSeconds != null && (
          <Badge place="bottomRight" text={duration(video.durationSeconds)} />
        )}
      </View>
      <View style={[a.flex_row, a.align_start, a.gap_sm]}>
        <ChannelAvatar video={video} />
        <View style={[a.flex_1, a.gap_2xs]}>
          <Text
            emoji
            numberOfLines={2}
            style={[a.text_md, a.font_semi_bold, a.leading_snug, t.atoms.text]}>
            {video.title}
          </Text>
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {meta}
          </Text>
        </View>
      </View>
    </View>
  )
}

/** The channel's avatar; a red ring while live. */
function ChannelAvatar({video}: {video: VideoCardData}) {
  const t = useTheme()
  const live = video.kind === 'live'
  const size = 32
  return (
    <View
      aria-hidden
      style={[
        a.rounded_full,
        live && {
          padding: 2,
          borderWidth: 2,
          borderColor: t.palette.negative_500,
        },
      ]}>
      <View
        style={[
          a.rounded_full,
          a.overflow_hidden,
          a.align_center,
          a.justify_center,
          t.atoms.bg_contrast_100,
          {width: size, height: size},
        ]}>
        {video.channel.avatar ? (
          <Image
            source={{uri: video.channel.avatar}}
            style={[a.w_full, a.h_full]}
            accessibilityIgnoresInvertColors
            accessible={false}
          />
        ) : (
          <Text style={[a.text_sm, a.font_bold, t.atoms.text_contrast_medium]}>
            {video.channel.name.trim().charAt(0).toUpperCase()}
          </Text>
        )}
      </View>
    </View>
  )
}

function ShortVideo({
  video,
  hovered,
}: {
  video: VideoCardData
  hovered: boolean
}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.rounded_md,
        a.overflow_hidden,
        {backgroundColor: t.palette.black},
        {aspectRatio: 9 / 16},
      ]}>
      {video.thumbnail && (
        <View style={[a.absolute, a.inset_0]}>
          <CardMedia uri={video.thumbnail} ratio={9 / 16} hovered={hovered} />
        </View>
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']}
        style={[a.absolute, a.inset_0, {top: '45%'}]}
        pointerEvents="none"
      />
      <View style={[a.absolute, a.gap_2xs, {left: 10, right: 10, bottom: 10}]}>
        <Text
          emoji
          numberOfLines={2}
          style={[
            a.text_sm,
            a.font_bold,
            a.leading_snug,
            {color: t.palette.white},
          ]}>
          {video.title}
        </Text>
        <Text
          emoji
          numberOfLines={1}
          style={[a.text_xs, {color: 'rgba(255,255,255,0.85)'}]}>
          {video.channel.name}
        </Text>
      </View>
    </View>
  )
}
