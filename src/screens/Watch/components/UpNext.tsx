import {View} from 'react-native'
import {Image} from 'expo-image'
import {useLingui} from '@lingui/react/macro'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {CardMedia} from '#/components/news/CardMedia'
import {CardSurface} from '#/components/news/CardSurface'
import {SectionHeading} from '#/components/news/section'
import {type VideoCardData} from '#/components/news/types'
import {Text} from '#/components/Typography'

/**
 * What to watch next, as YouTube lists it beside the player: a column of
 * rows, the picture on the left and the title, publication and age beside
 * it. Each row is one button.
 */
export function UpNext({videos}: {videos: VideoCardData[]}) {
  const {t: l} = useLingui()
  if (videos.length === 0) return null
  return (
    <View testID="watchUpNext" style={[a.gap_lg]}>
      <SectionHeading
        title={l({message: 'Up next', context: 'video page: related videos'})}
        titleSize="label"
      />
      <View style={[a.gap_md]}>
        {videos.map(video => (
          <UpNextRow key={video.key} video={video} />
        ))}
      </View>
    </View>
  )
}

function UpNextRow({video}: {video: VideoCardData}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const timeAgo = useGetTimeAgo()
  const when = video.at ? timeAgo(video.at, Date.now()) : null
  return (
    <CardSurface
      href={video.href}
      label={`${video.title} – ${video.channel.name}`}
      surface="none"
      testID="watchUpNextRow">
      {({hovered}) => (
        <View style={[a.flex_row, a.align_start, a.gap_md]}>
          {video.thumbnail && (
            <View style={[a.rounded_sm, a.overflow_hidden]}>
              <CardMedia
                uri={video.thumbnail}
                ratio={16 / 9}
                width={gtMobile ? 168 : 144}
                hovered={hovered}
              />
            </View>
          )}
          <View style={[a.flex_1, a.gap_xs]}>
            <Text
              emoji
              numberOfLines={3}
              style={[a.text_sm, a.font_bold, a.leading_snug, t.atoms.text]}>
              {video.title}
            </Text>
            <View style={[a.flex_row, a.align_center, a.gap_xs]}>
              {video.channel.avatar && (
                <Image
                  source={{uri: video.channel.avatar}}
                  style={[a.rounded_full, {width: 16, height: 16}]}
                  accessibilityIgnoresInvertColors
                  accessible={false}
                />
              )}
              <Text
                emoji
                numberOfLines={1}
                style={[a.flex_1, a.text_xs, t.atoms.text_contrast_medium]}>
                {[video.channel.name, ...(when ? [when] : [])].join(' · ')}
              </Text>
            </View>
          </View>
        </View>
      )}
    </CardSurface>
  )
}
