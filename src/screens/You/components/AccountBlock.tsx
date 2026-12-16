import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useSessionApi} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import {SwitchAccountDialog} from '#/components/dialogs/SwitchAccount'
import {ArrowBoxLeft_Stroke2_Corner0_Rounded as LeaveIcon} from '#/components/icons/Arrow'
import {ArrowRotateCounterClockwise_Stroke2_Corner0_Rounded as SwitchIcon} from '#/components/icons/ArrowRotate'
import {ChevronRight_Stroke2_Corner0_Rounded as ChevronIcon} from '#/components/icons/Chevron'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {SettingsGear2_Stroke2_Corner0_Rounded as SettingsIcon} from '#/components/icons/SettingsGear2'
import {Link} from '#/components/Link'
import {SectionListPanel} from '#/components/news/section'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {Block} from './parts'

/**
 * The reader's account: Settings, switching to another account, and signing
 * out, the last after a prompt, as in the sidebar's account menu.
 */
export function AccountBlock() {
  const {t: l} = useLingui()
  const {logoutEveryAccount} = useSessionApi()
  const switchControl = useDialogControl()
  const signOutControl = Prompt.usePromptControl()
  return (
    <Block testID="youAccount" title={l`Account`}>
      <SectionListPanel>
        <Link
          testID="youSettings"
          to="/settings"
          label={l`Settings`}
          style={[a.w_full]}>
          {({hovered, pressed}) => (
            <RowContent
              icon={SettingsIcon}
              text={l`Settings`}
              active={hovered || pressed}
            />
          )}
        </Link>
        <Button
          testID="youSwitchAccount"
          label={l`Switch account`}
          style={[a.w_full]}
          onPress={() => switchControl.open()}>
          {({hovered, pressed}) => (
            <RowContent
              icon={SwitchIcon}
              text={l`Switch account`}
              active={hovered || pressed}
            />
          )}
        </Button>
        <Button
          testID="youSignOut"
          label={l`Sign out`}
          style={[a.w_full]}
          onPress={() => signOutControl.open()}>
          {({hovered, pressed}) => (
            <RowContent
              icon={LeaveIcon}
              text={l`Sign out`}
              active={hovered || pressed}
              last
            />
          )}
        </Button>
      </SectionListPanel>
      <SwitchAccountDialog control={switchControl} />
      <Prompt.Basic
        control={signOutControl}
        title={l`Sign out?`}
        description={l`You will be signed out of all your accounts.`}
        onConfirm={() => logoutEveryAccount('Settings')}
        confirmButtonCta={l`Sign out`}
        cancelButtonCta={l`Cancel`}
        confirmButtonColor="negative"
      />
    </Block>
  )
}

function RowContent({
  icon: Icon,
  text,
  active,
  last = false,
}: {
  icon: React.ComponentType<SVGIconProps>
  text: string
  active: boolean
  /** Signing out goes nowhere, so it has no chevron. */
  last?: boolean
}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.w_full,
        a.flex_row,
        a.align_center,
        a.gap_md,
        a.px_lg,
        {minHeight: 56},
        web({cursor: 'pointer'}),
        active && {opacity: 0.75},
      ]}>
      <Icon size="md" style={t.atoms.text_contrast_medium} />
      <Text style={[a.flex_1, a.text_md, a.font_medium, t.atoms.text]}>
        {text}
      </Text>
      {!last && <ChevronIcon size="sm" style={t.atoms.text_contrast_low} />}
    </View>
  )
}
