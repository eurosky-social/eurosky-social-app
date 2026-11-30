import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'

import {atoms as a, useTheme} from '#/alf'
import {Headphones_Stroke2_Corner0_Rounded as HeadphonesIcon} from '#/components/icons/Headphones'
import {coverUrl} from '../cover'

/**
 * A show's or an episode's cover, square. Without one, or when it fails to
 * load, a plain tile with the headphones mark stands in.
 */
export function Artwork({
  uri,
  size,
  radius = 8,
}: {
  uri?: string
  size: number
  radius?: number
}) {
  const t = useTheme()
  const [failedUri, setFailedUri] = useState<string>()
  const source = coverUrl(uri, size)
  const showImage = !!source && failedUri !== source

  return (
    <View
      style={[
        a.align_center,
        a.justify_center,
        a.overflow_hidden,
        t.atoms.bg_contrast_50,
        {width: size, height: size, borderRadius: radius},
      ]}>
      {showImage ? (
        <Image
          source={{uri: source}}
          style={{width: size, height: size}}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          onError={() => setFailedUri(source)}
        />
      ) : (
        <HeadphonesIcon
          width={Math.round(size * 0.45)}
          fill={t.atoms.text_contrast_low.color}
        />
      )}
    </View>
  )
}
