import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSession} from '#/state/session'
import {
  HandleScopeUpgrade,
  isBenignHandleValidationError,
} from '#/screens/Settings/components/HandleScopeUpgrade'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import {At_Stroke2_Corner0_Rounded as AtIcon} from '#/components/icons/At'
import {Text} from '#/components/Typography'
import {composeHandle, isValidSubdomain} from '../handle'
import {
  type HandleSetupStage,
  MarqueHandleError,
  useSetMarqueHandleMutation,
} from '../queries'
import {ProgressSteps} from './ProgressSteps'
import {SpaceAccessPrompt, useCanRequestSpaceAccess} from './SpaceAccessPrompt'

const STAGES: HandleSetupStage[] = ['dns', 'propagation', 'handle']

/**
 * Sets a Marque domain, or a name under it, as the account's handle. The DNS
 * record is added for the user, so there is nothing to copy or verify by hand.
 *
 * Must be rendered inside a dialog.
 */
export function SetHandleForm({
  domain,
  onSuccess,
}: {
  domain: string
  onSuccess: (handle: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const canRequestSpaceAccess = useCanRequestSpaceAccess()
  const [subdomain, setSubdomain] = useState('')
  const {
    mutate: setHandle,
    isPending,
    error,
    reset,
    stage,
  } = useSetMarqueHandleMutation({onSuccess})

  const handle = composeHandle(subdomain, domain)
  const isValid = isValidSubdomain(subdomain, domain)
  const zoneError = error instanceof MarqueHandleError ? error : undefined

  /*
   * A refusal from the server that is not about the handle itself looks like
   * missing permission, and retrying the form would only fail the same way.
   */
  if (
    error &&
    !zoneError &&
    currentAccount?.isOauthSession &&
    !isBenignHandleValidationError(error)
  ) {
    return <HandleScopeUpgrade marqueSpace onCancel={reset} />
  }

  if (isPending) {
    return (
      <ProgressSteps
        active={STAGES.indexOf(stage)}
        steps={[
          {label: l`Adding the DNS record to ${domain}`},
          {
            label: l`Waiting for DNS to update`,
            hint: l`This can take a couple of minutes.`,
          },
          {label: l`Switching your handle to @${handle}`},
        ]}
      />
    )
  }

  return (
    <View style={[a.w_full, a.gap_md]}>
      <View>
        <TextField.LabelText>
          <Trans>Subdomain (optional)</Trans>
        </TextField.LabelText>
        <TextField.Root isInvalid={!isValid}>
          <TextField.Icon icon={AtIcon} />
          <Dialog.Input
            label={l`Subdomain`}
            placeholder={l`Leave empty to use ${domain}`}
            defaultValue={subdomain}
            onChangeText={text => {
              setSubdomain(text)
              reset()
            }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
          />
          <TextField.SuffixText
            label={`.${domain}`}
            style={[{maxWidth: '50%'}]}>
            .{domain}
          </TextField.SuffixText>
        </TextField.Root>
      </View>

      {isValid ? (
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Your handle will be{' '}
            <Text style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
              @{handle}
            </Text>
          </Trans>
        </Text>
      ) : (
        <Text
          style={[a.text_sm, a.leading_snug, {color: t.palette.negative_500}]}>
          <Trans>
            Use letters, numbers, and hyphens. A name can’t start or end with a
            hyphen.
          </Trans>
        </Text>
      )}

      {zoneError?.code === 'dns-pending' &&
      zoneError.spaceAccess === 'denied' &&
      canRequestSpaceAccess ? (
        <SpaceAccessPrompt
          message={l`The DNS record isn’t showing up. If your Marque records are private, this app needs your permission to update them.`}
        />
      ) : error ? (
        <Admonition type="error">
          <HandleErrorMessage error={error} domain={domain} />
        </Admonition>
      ) : null}

      <Button
        label={l`Use @${handle} as my handle`}
        color="primary"
        size="large"
        disabled={!isValid}
        onPress={() => setHandle(handle)}>
        <ButtonText>
          {error ? <Trans>Try again</Trans> : <Trans>Set as my handle</Trans>}
        </ButtonText>
      </Button>
    </View>
  )
}

function HandleErrorMessage({error, domain}: {error: Error; domain: string}) {
  if (error instanceof MarqueHandleError) {
    switch (error.code) {
      case 'dns-conflict':
        return (
          <Trans>
            This name already has a DNS record that points it at a different
            account. Remove that record in Marque, then try again.
          </Trans>
        )
      case 'dns-pending':
        return (
          <Trans>
            The DNS record was added, but it isn’t visible yet. Give it a few
            minutes, then try again.
          </Trans>
        )
      case 'not-owned':
        return (
          <Trans>
            {domain} isn’t active in your Marque account yet. Try again in a
            moment.
          </Trans>
        )
    }
  }
  if (error.message.startsWith('Handle already taken')) {
    return <Trans>Handle already taken. Please try a different one.</Trans>
  }
  if (error.message === 'Rate Limit Exceeded') {
    return (
      <Trans>
        You’ve changed your handle too many times in a short period. Please wait
        a minute before trying again.
      </Trans>
    )
  }
  return <Trans>Failed to change handle. Please try again.</Trans>
}
