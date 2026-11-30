import {useRef} from 'react'
import {View} from 'react-native'
import {VideoView} from 'expo-video'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {getActivePlayer} from './engine'

/**
 * The picture of the video episode that is playing: a view onto the player
 * that is already running. Taking the view away leaves the player, and so the
 * sound, as it was.
 */
export function VideoSurface() {
  const {t: l} = useLingui()
  const viewRef = useRef<VideoView>(null)
  const player = getActivePlayer()

  if (!player) return null

  return (
    <View style={[a.gap_sm, a.align_center]}>
      <View
        style={[
          a.w_full,
          a.overflow_hidden,
          a.rounded_md,
          {aspectRatio: 16 / 9, backgroundColor: '#000'},
        ]}>
        <VideoView
          ref={viewRef}
          player={player}
          style={[a.flex_1]}
          contentFit="contain"
          // The sheet has its own controls; the system's show in full screen.
          nativeControls={false}
          accessibilityLabel={l`Video`}
          accessibilityHint=""
          accessibilityIgnoresInvertColors
        />
      </View>
      <Button
        label={l`Watch full screen`}
        size="tiny"
        color="secondary"
        onPress={() => void viewRef.current?.enterFullscreen()}>
        <ButtonText>
          <Trans>Full screen</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
