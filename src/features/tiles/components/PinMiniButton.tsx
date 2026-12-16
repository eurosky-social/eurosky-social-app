import {Trans, useLingui} from '@lingui/react/macro'

import {useSession} from '#/state/session'
import {useLayoutBreakpoints} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Pin_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/Pin'
import * as Toast from '#/components/Toast'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {MAX_PINNED, pinTile, unpinTile, usePinnedTiles} from '../pinned'
import {stopMini} from '../player'

/**
 * Pins a mini to the right column, or unpins it. Only there in the
 * experimental web build (`#/features/experimentalWeb`), in a window wide
 * enough to have that column.
 */
export function PinMiniButton({
  pinKey,
  name,
}: {
  /** What it is kept as among the pins: an at-URI, or `officialPinKey`. */
  pinKey: string
  name: string
}) {
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const {rightNavVisible} = useLayoutBreakpoints()
  const pinned = usePinnedTiles().includes(pinKey)
  if (!EXPERIMENTAL_WEB_ENABLED || !hasSession || !rightNavVisible) return null

  const onPress = () => {
    if (pinned) {
      stopMini(pinKey)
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
