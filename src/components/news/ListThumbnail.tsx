import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {CardMedia} from './CardMedia'
import {OutletLogo} from './OutletLogo'
import {useNewsSurfaces} from './surfaces'
import {type NewsOutlet} from './types'

/** List cards this wide or wider get the bigger thumbnail. */
const WIDE_LIST_CARD = 400

/**
 * The left-hand slot of a list card: its picture at 3:2, else the outlet's
 * logo on a quiet tile, so every row's text starts at the same edge and no
 * slot is ever empty. Nothing when there is neither.
 */
export function ListThumbnail({
  imageUrl,
  outlet,
  cardWidth,
  hovered,
  accent,
}: {
  imageUrl: string | null | undefined
  outlet: NewsOutlet | null | undefined
  cardWidth: number
  hovered: boolean
  accent: boolean
}) {
  const t = useTheme()
  const s = useNewsSurfaces()
  const width = cardWidth >= WIDE_LIST_CARD ? 112 : 80
  if (imageUrl) {
    return (
      <CardMedia
        uri={imageUrl}
        ratio={3 / 2}
        width={width}
        hovered={hovered}
        rounded
      />
    )
  }
  if (!outlet?.name) return null
  return (
    <View
      aria-hidden
      style={[
        a.align_center,
        a.justify_center,
        a.rounded_sm,
        {
          width,
          aspectRatio: 3 / 2,
          backgroundColor: accent ? s.accent.surfaceHover : s.page,
        },
        !accent && t.scheme === 'dark' && t.atoms.bg_contrast_50,
      ]}>
      <OutletLogo outlet={outlet} size={width >= 112 ? 32 : 26} />
    </View>
  )
}
