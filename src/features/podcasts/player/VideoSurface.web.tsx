import {useEffect, useRef} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {enterVideoFullscreen, showVideoIn} from './engine.web'

/**
 * The picture of the video episode that is playing. It borrows the player's
 * one media element for as long as it is on screen and hands it back after,
 * so the sound carries on when the full player closes.
 */
export function VideoSurface() {
  const {t: l} = useLingui()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!boxRef.current) return
    return showVideoIn(boxRef.current)
  }, [])

  return (
    <View style={[a.gap_sm, a.align_center]}>
      <View
        style={[
          a.w_full,
          a.overflow_hidden,
          a.rounded_md,
          {aspectRatio: 16 / 9, backgroundColor: '#000'},
        ]}>
        <div ref={boxRef} style={{width: '100%', height: '100%'}} />
      </View>
      <Button
        label={l`Watch full screen`}
        size="tiny"
        color="secondary"
        onPress={enterVideoFullscreen}>
        <ButtonText>
          <Trans>Full screen</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
