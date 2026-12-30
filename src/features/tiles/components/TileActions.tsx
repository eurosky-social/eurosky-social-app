import {type StyleProp, View, type ViewStyle} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSession} from '#/state/session'
import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {AppsPlus_Stroke2_Corner0_Rounded as InstallIcon} from '#/components/icons/Apps'
import {ArrowOutOfBoxModified_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/ArrowOutOfBox'
import {ChainLink_Stroke2_Corner0_Rounded as LinkIcon} from '#/components/icons/ChainLink'
import {PaperPlane_Stroke2_Corner0_Rounded as PostIcon} from '#/components/icons/PaperPlane'
import {Trash_Stroke2_Corner0_Rounded as UninstallIcon} from '#/components/icons/Trash'
import {IS_WEB} from '#/env'
import {shareTile, useTileInstallToggle} from '../actions'
import {PinMiniButton} from './PinMiniButton'

/**
 * What can be done with a tile besides playing it, as a row of small
 * buttons that each say what they do: install it (or uninstall it), write a
 * post that carries it, pin it to the right column of a wide window, and
 * take the link to its own page, to send to someone. The same row sits in a tile's info sheet and under a tile
 * running on its own page.
 *
 * The link is copied on the web and handed to the share sheet on a phone,
 * as for a post, and the button is named for which it does.
 */
export function TileActions({
  uri,
  name,
  handle,
  available = true,
  onPost,
  onShare,
  style,
}: {
  /** The tile's at-URI. */
  uri: string
  /** The tile's name, for the labels a screen reader reads. */
  name: string
  /** The author's handle, when known: the link reads better with it. */
  handle?: string
  /**
   * Whether the tile's record could be read. One that is gone can still be
   * uninstalled, and nothing else.
   */
  available?: boolean
  onPost: () => void
  /**
   * Takes the place of sharing the link straight away. A sheet passes it on
   * native, to close itself before the share sheet opens.
   */
  onShare?: (share: () => void) => void
  style?: StyleProp<ViewStyle>
}) {
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const {installed, pending, toggle} = useTileInstallToggle(uri)
  /*
   * Signed out, nothing is known to be installed, and the button is there
   * all the same: pressing it asks to sign in, as on a post.
   */
  const canToggle = hasSession
    ? installed !== undefined && (installed || available)
    : available
  const share = () => shareTile(uri, handle)
  return (
    <View style={[a.flex_row, a.flex_wrap, a.gap_sm, style]}>
      {canToggle && (
        <Button
          testID="tileInstallToggleBtn"
          label={installed ? l`Uninstall ${name}` : l`Install ${name}`}
          size="small"
          color={installed ? 'negative_subtle' : 'primary_subtle'}
          disabled={pending}
          onPress={toggle}>
          <ButtonIcon icon={installed ? UninstallIcon : InstallIcon} />
          <ButtonText>
            {installed ? (
              <Trans context="action: remove an installed mini">
                Uninstall
              </Trans>
            ) : (
              <Trans context="action: keep a mini at hand">Install</Trans>
            )}
          </ButtonText>
        </Button>
      )}
      {available && (
        <Button
          testID="tilePostBtn"
          label={l`Write a post with ${name} in it`}
          size="small"
          color="secondary"
          onPress={onPost}>
          <ButtonIcon icon={PostIcon} />
          <ButtonText>
            <Trans context="action: write a post that carries a mini">
              Post
            </Trans>
          </ButtonText>
        </Button>
      )}
      {available && <PinMiniButton pinKey={uri} name={name} />}
      {available && (
        <Button
          testID="tileCopyLinkBtn"
          label={IS_WEB ? l`Copy the link to ${name}` : l`Share ${name}`}
          size="small"
          color="secondary"
          onPress={() => (onShare ? onShare(share) : share())}>
          <ButtonIcon icon={IS_WEB ? LinkIcon : ShareIcon} />
          <ButtonText>
            {IS_WEB ? (
              <Trans context="action: copy the link to a mini">Copy link</Trans>
            ) : (
              <Trans context="action: share the link to a mini">Share</Trans>
            )}
          </ButtonText>
        </Button>
      )}
    </View>
  )
}
