import {View} from 'react-native'
import {useReducedMotion} from 'react-native-reanimated'
import {Image} from 'expo-image'

import {atoms as a, useTheme, web} from '#/alf'
import {PlayButtonIcon} from '#/components/video/PlayButtonIcon'

/**
 * A card's picture at a fixed shape. Decorative: the card's label names what
 * it shows. Zooms a little while the card is hovered (web only, and not when
 * the reader asks for reduced motion).
 */
export function CardMedia({
  uri,
  ratio,
  hovered = false,
  rounded = false,
  width,
  video = false,
  fill = false,
}: {
  uri: string
  /** Width over height: 16/9 for cards, 3/2 for list thumbnails. */
  ratio: number
  hovered?: boolean
  /** Round the picture's own corners: thumbnails and video, not card tops. */
  rounded?: boolean
  /** A fixed width (thumbnails); otherwise it fills its column. */
  width?: number
  /** Marks a video with a play badge. */
  video?: boolean
  /**
   * Fill the parent instead of keeping `ratio`: a picture beside the text,
   * as tall as the text it sits beside.
   */
  fill?: boolean
}) {
  const t = useTheme()
  const reducedMotion = useReducedMotion()
  return (
    <View
      style={[
        a.overflow_hidden,
        rounded && a.rounded_sm,
        t.atoms.bg_contrast_50,
        fill
          ? [a.absolute, a.inset_0]
          : [width ? {width} : a.w_full, {aspectRatio: ratio}],
      ]}>
      <Image
        source={{uri}}
        style={[
          a.flex_1,
          web({
            transitionProperty: 'transform',
            transitionDuration: '300ms',
          }),
          hovered && !reducedMotion && web({transform: [{scale: 1.02}]}),
        ]}
        contentFit="cover"
        accessibilityIgnoresInvertColors
        accessible={false}
        aria-hidden
      />
      {video && (
        <View
          pointerEvents="none"
          style={[a.absolute, {left: 10, bottom: 10}]}
          aria-hidden>
          <PlayButtonIcon size={28} />
        </View>
      )}
    </View>
  )
}

/**
 * The picture of a large card laid out beside its text: five ninths of the
 * card, at least 16:9 tall, and as tall as the text when that runs longer.
 */
export function SideMedia({
  uri,
  cardWidth,
  hovered,
}: {
  uri: string
  cardWidth: number
  hovered: boolean
}) {
  return (
    <View style={{flex: 5, minHeight: ((cardWidth * 5) / 9) * (9 / 16)}}>
      <CardMedia uri={uri} ratio={16 / 9} hovered={hovered} fill />
    </View>
  )
}
