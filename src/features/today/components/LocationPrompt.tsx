import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {PinLocation_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/PinLocation'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'

/**
 * Offers local news and weather for where the reader is. Pressing the button
 * is the only thing that makes the browser or OS ask for the location.
 */
export function LocationPrompt({
  onAsk,
  asking = false,
}: {
  onAsk: () => void
  /** While the browser or OS is asking, or the position is being found. */
  asking?: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {gtMobile} = useBreakpoints()
  return (
    <View
      testID="todayLocationPrompt"
      style={[
        a.flex_row,
        a.flex_wrap,
        a.align_center,
        a.justify_between,
        a.gap_md,
        gtMobile
          ? {
              paddingVertical: 12,
              paddingHorizontal: 18,
              borderRadius: 18,
              maxWidth: 420,
            }
          : {padding: 18, borderRadius: 20},
        {backgroundColor: surfaces.card},
      ]}>
      <View style={[a.flex_1, a.gap_2xs, {minWidth: 200}]}>
        <Text style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
          {l`Local news and weather`}
        </Text>
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {gtMobile
            ? l`From where you are. Your location stays on your device.`
            : l`Use your location to see news and weather from where you are. It stays on your device.`}
        </Text>
      </View>
      <Button
        testID="todayLocationPromptButton"
        label={l`Use my location`}
        color="primary_subtle"
        size="small"
        disabled={asking}
        onPress={onAsk}>
        <ButtonIcon icon={PinIcon} />
        <ButtonText>{asking ? l`Finding you…` : l`Use my location`}</ButtonText>
      </Button>
    </View>
  )
}
