import {useState} from 'react'
import {Trans, useLingui} from '@lingui/react/macro'

import {logger} from '#/logger'
import {useSession} from '#/state/session'
import {oauthUpgradeForHandle} from '#/state/session/oauth-web-client'
import * as Admonition from '#/components/Admonition'
import {ButtonIcon, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {IS_WEB} from '#/env'

/**
 * Whether this session can be sent to its server to approve access to the
 * account's private Marque records. Only web OAuth sessions can re-authorize.
 */
export function useCanRequestSpaceAccess() {
  const {currentAccount} = useSession()
  return IS_WEB && !!currentAccount?.isOauthSession
}

/**
 * Shown when the user's server keeps Marque records private and this session
 * may not read them. Offers the permission step that grants access.
 */
export function SpaceAccessPrompt({message}: {message: string}) {
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [redirectFailed, setRedirectFailed] = useState(false)

  const onGrant = async () => {
    if (!currentAccount) return
    setRedirectFailed(false)
    setIsRedirecting(true)
    try {
      // Redirects away on success, so this only ever settles by rejecting.
      await oauthUpgradeForHandle(currentAccount.did, {
        marqueSpace: true,
        requireMarqueSpace: true,
      })
    } catch (e) {
      setIsRedirecting(false)
      setRedirectFailed(true)
      logger.error('marque: space access step-up failed', {safeMessage: e})
    }
  }

  if (redirectFailed) {
    return (
      <Admonition.Admonition type="error">
        <Trans>
          Your server didn’t accept the request. You can still manage this
          domain in Marque.
        </Trans>
      </Admonition.Admonition>
    )
  }

  return (
    <Admonition.Outer type="info">
      <Admonition.Row>
        <Admonition.Icon />
        <Admonition.Content>
          <Admonition.Text>{message}</Admonition.Text>
        </Admonition.Content>
        <Admonition.Button
          label={l`Allow access to your Marque records`}
          color="primary_subtle"
          disabled={isRedirecting}
          onPress={() => void onGrant()}>
          {isRedirecting ? (
            <ButtonIcon icon={Loader} />
          ) : (
            <ButtonText>
              <Trans>Allow access</Trans>
            </ButtonText>
          )}
        </Admonition.Button>
      </Admonition.Row>
    </Admonition.Outer>
  )
}
