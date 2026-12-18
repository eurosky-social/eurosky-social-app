import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as ExternalIcon} from '#/components/icons/SquareArrowTopRight'
import {QuestionCard} from './parts'

/** The accounts the reader muted, in Mu Social. */
const MUTED_ACCOUNTS = 'https://mu.social/moderation/muted-accounts'

/** The accounts the reader blocked, in Mu Social. */
const BLOCKED_ACCOUNTS = 'https://mu.social/moderation/blocked-accounts'

/**
 * Moderation on Edit News Preferences: the reader's muted and blocked
 * accounts, which they manage in Mu Social. In place of the list of
 * publications hidden from their news, which mute and block are to replace
 * (EUR-870).
 */
export function ModerationQuestion({plain = false}: {plain?: boolean}) {
  const {t: l} = useLingui()
  const openLink = useOpenLink()
  return (
    <QuestionCard
      testID="newsPrefs-moderation"
      title={l({message: 'Moderation', context: 'news preferences section'})}
      hint={l`See and change the accounts you muted or blocked, in Mu Social.`}
      plain={plain}>
      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        <Button
          testID="newsPrefs-mutedAccounts"
          label={l`Muted accounts`}
          accessibilityHint={l`Opens your muted accounts on Mu Social, outside this app`}
          role="link"
          color="secondary"
          size="small"
          onPress={() => void openLink(MUTED_ACCOUNTS)}>
          <ButtonText>
            <Trans>Muted accounts</Trans>
          </ButtonText>
          <ButtonIcon icon={ExternalIcon} position="right" />
        </Button>
        <Button
          testID="newsPrefs-blockedAccounts"
          label={l`Blocked accounts`}
          accessibilityHint={l`Opens your blocked accounts on Mu Social, outside this app`}
          role="link"
          color="secondary"
          size="small"
          onPress={() => void openLink(BLOCKED_ACCOUNTS)}>
          <ButtonText>
            <Trans>Blocked accounts</Trans>
          </ButtonText>
          <ButtonIcon icon={ExternalIcon} position="right" />
        </Button>
      </View>
    </QuestionCard>
  )
}
