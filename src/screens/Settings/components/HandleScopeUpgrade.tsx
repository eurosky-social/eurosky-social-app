import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {logger} from '#/logger'
import {useSession} from '#/state/session'
import {oauthUpgradeForHandle} from '#/state/session/oauth-web-client'
import {atoms as a} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'

/**
 * Handle-change errors that are normal validation failures (not a permission
 * problem). Used to decide whether a failure should offer the scope upgrade.
 */
export function isBenignHandleValidationError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const m = error.message
  return (
    m.startsWith('Handle already taken') ||
    m === 'Reserved handle' ||
    m === 'Handle too long' ||
    m === 'Input/handle must be a valid handle' ||
    m === 'Rate Limit Exceeded'
  )
}

/**
 * Re-authorization prompt shown when a handle change fails in a way that looks
 * like missing permission. Initial logins request transitional scope only (some
 * PDSes reject transitional + granular together), so updateHandle's
 * `identity:handle` grant is acquired on demand via a re-authorization step-up.
 */
export function HandleScopeUpgrade({
  marqueSpace = false,
  onCancel,
}: {
  /**
   * Also ask for the account's private Marque records, when the handle being
   * set is a Marque domain.
   */
  marqueSpace?: boolean
  /** Shows a cancel button that leaves the prompt without re-authorizing. */
  onCancel?: () => void
}) {
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [redirectFailed, setRedirectFailed] = useState(false)

  const onUpgrade = async () => {
    if (!currentAccount?.did) return
    setRedirectFailed(false)
    setIsRedirecting(true)
    try {
      /*
       * On success the page redirects away and this never resolves; it only
       * settles by rejecting when the server refuses the granular scope.
       */
      await oauthUpgradeForHandle(currentAccount.did, {marqueSpace})
    } catch (e) {
      setIsRedirecting(false)
      setRedirectFailed(true)
      logger.error('handle step-up: authorize failed', {
        safeMessage: e instanceof Error ? e.message : String(e),
      })
    }
  }

  return (
    <View style={[a.gap_md]}>
      {redirectFailed ? (
        <Admonition type="error">
          <Trans>
            Your server does not support changing your handle from this app.
          </Trans>
        </Admonition>
      ) : (
        <Admonition type="warning">
          <Trans>
            Couldn’t change your handle. Your session may need an extra
            permission from your server to do this.
          </Trans>
        </Admonition>
      )}
      <Text style={[a.text_md, a.leading_snug]}>
        <Trans>
          You’ll be sent to your server to approve the permission, then brought
          back here to try again.
        </Trans>
      </Text>
      <Button
        label={l`Continue`}
        color="primary"
        size="large"
        disabled={isRedirecting}
        onPress={() => void onUpgrade()}>
        {isRedirecting ? (
          <ButtonIcon icon={Loader} />
        ) : (
          <ButtonText>
            <Trans>Continue</Trans>
          </ButtonText>
        )}
      </Button>
      {onCancel && (
        <Button
          label={l`Cancel`}
          color="secondary"
          size="large"
          disabled={isRedirecting}
          onPress={onCancel}>
          <ButtonText>
            <Trans>Cancel</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}
