import {View} from 'react-native'
import {Image} from 'expo-image'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {CardMedia} from '#/components/news/CardMedia'
import {CardSurface} from '#/components/news/CardSurface'
import {type VideoCardData} from '#/components/news/types'
import {Text} from '#/components/Typography'

/**
 * Watch's lead: one video alone on its row. Wide, the picture takes three
 * fifths and the title sits large beside it; on phones the title goes
 * under the picture. Like every video card the text stays off the picture,
 * there is no card surface, and the whole of it is one button.
 */
export function LeadVideo({video}: {video: VideoCardData}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const timeAgo = useGetTimeAgo()
  const when = video.at ? timeAgo(video.at, Date.now()) : null
  return (
    <CardSurface
      href={video.href}
      label={`${video.title} – ${video.channel.name}`}
      surface="none"
      testID="watchLeadCard">
      {({hovered}) => (
        <View
          style={[
            gtMobile ? [a.flex_row, a.align_center] : a.gap_md,
            {gap: gtMobile ? 32 : 12},
          ]}>
          <View
            style={[
              a.rounded_md,
              a.overflow_hidden,
              gtMobile ? {flex: 3} : a.w_full,
            ]}>
            {video.thumbnail && (
              <CardMedia
                uri={video.thumbnail}
                ratio={16 / 9}
                hovered={hovered}
                video
              />
            )}
          </View>
          <View style={[gtMobile ? {flex: 2} : a.w_full, a.gap_md]}>
            <Text
              emoji
              numberOfLines={4}
              style={[
                {fontWeight: '700'},
                gtMobile
                  ? {fontSize: 32, lineHeight: 38, letterSpacing: -0.6}
                  : {fontSize: 24, lineHeight: 30, letterSpacing: -0.3},
                t.atoms.text,
              ]}>
              {video.title}
            </Text>
            <View style={[a.flex_row, a.align_center, a.gap_sm]}>
              {video.channel.avatar && (
                <Image
                  source={{uri: video.channel.avatar}}
                  style={[a.rounded_full, {width: 28, height: 28}]}
                  accessibilityIgnoresInvertColors
                  accessible={false}
                />
              )}
              <Text
                emoji
                numberOfLines={1}
                style={[a.text_md, a.flex_1, t.atoms.text_contrast_medium]}>
                {[video.channel.name, ...(when ? [when] : [])].join(' · ')}
              </Text>
            </View>
          </View>
        </View>
      )}
    </CardSurface>
  )
}
