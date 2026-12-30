import {Trans, useLingui} from '@lingui/react/macro'

import {useSession} from '#/state/session'
import {useLayoutBreakpoints} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Pin_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/Pin'
import * as Toast from '#/components/Toast'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {MAX_PINNED, pinTile, unpinTile, usePinnedTiles} from '../pinned'

type PinMiniButtonProps = {
  /** What it is kept as among the pins: an at-URI, or `officialPinKey`. */
  pinKey: string
  name: string
}

/**
 * Pins a mini to the right column, or unpins it. Only there in the
 * experimental web build (`#/features/experimentalWeb`), in a window wide
 * enough to have that column.
 */
export const PinMiniButton: (props: PinMiniButtonProps) => React.ReactNode =
  /*
   * Outside the experimental web build there is nothing to pin to: the
   * button is not there, and the pins are neither read nor subscribed to.
   */
  EXPERIMENTAL_WEB_ENABLED ? PinMiniButtonInner : () => null

function PinMiniButtonInner({pinKey, name}: PinMiniButtonProps) {
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const {rightNavVisible} = useLayoutBreakpoints()
  const pinned = usePinnedTiles().includes(pinKey)
  if (!hasSession || !rightNavVisible) return null

  const onPress = () => {
    if (pinned) {
      unpinTile(pinKey)
    } else if (!pinTile(pinKey)) {
      Toast.show(
        l`You can pin up to ${MAX_PINNED} minis. Unpin one to make room.`,
        {type: 'warning'},
      )
    }
  }

  return (
    <Button
      testID="pinMiniBtn"
      label={
        pinned
          ? l`Unpin ${name} from the right column`
          : l`Pin ${name} to the right column`
      }
      size="small"
      color="secondary"
      onPress={onPress}>
      <ButtonIcon icon={PinIcon} />
      <ButtonText>
        {pinned ? (
          <Trans context="action: take a mini out of the right column">
            Unpin
          </Trans>
        ) : (
          <Trans context="action: keep a mini in the right column">Pin</Trans>
        )}
      </ButtonText>
    </Button>
  )
}
