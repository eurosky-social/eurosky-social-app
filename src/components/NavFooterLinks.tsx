import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {DotGrid3x1_Stroke2_Corner0_Rounded as EllipsisIcon} from '#/components/icons/DotGrid'
import {Message_Stroke2_Corner0_Rounded as MessageIcon} from '#/components/icons/Message'
import {InlineLinkText, Link} from '#/components/Link'
import * as Menu from '#/components/Menu'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'

/**
 * EUROSKY: Donate, Feedback, Privacy and Terms, at the foot of the side
 * menu, so that the right column is free for pinned minis. Where the menu is only a rail of icons there is no room
 * to spell them out, so they go behind one button.
 */
export function NavFooterLinks({minimal = false}: {minimal?: boolean}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const openLink = useOpenLink()

  if (minimal) {
    return (
      <View style={[a.pt_lg]}>
        <Menu.Root>
          <Menu.Trigger label={l`Donate, feedback, privacy and terms`}>
            {({props}) => (
              <Button
                {...props}
                testID="navFooterMoreBtn"
                label={props.accessibilityLabel}
                size="small"
                variant="ghost"
                color="secondary"
                shape="round">
                <ButtonIcon icon={EllipsisIcon} />
              </Button>
            )}
          </Menu.Trigger>
          <Menu.Outer>
            <Menu.Group>
              <Menu.Item
                label={l`Donate`}
                onPress={() => void openLink(BRAND.links.donate)}>
                <Menu.ItemText>
                  <Trans>Donate</Trans>
                </Menu.ItemText>
              </Menu.Item>
              {hasSession && (
                <Menu.Item
                  label={l`Send feedback`}
                  onPress={() => void openLink(BRAND.links.feedback)}>
                  <Menu.ItemText>
                    <Trans>Feedback</Trans>
                  </Menu.ItemText>
                </Menu.Item>
              )}
              <Menu.Item
                label={l`Privacy`}
                onPress={() => void openLink(BRAND.links.privacy)}>
                <Menu.ItemText>
                  <Trans>Privacy</Trans>
                </Menu.ItemText>
              </Menu.Item>
              <Menu.Item
                label={l`Terms`}
                onPress={() => void openLink(BRAND.links.tos)}>
                <Menu.ItemText>
                  <Trans>Terms</Trans>
                </Menu.ItemText>
              </Menu.Item>
            </Menu.Group>
          </Menu.Outer>
        </Menu.Root>
      </View>
    )
  }

  return (
    <View testID="navFooterLinks" style={[a.gap_md, a.pt_2xl, a.px_md]}>
      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        <Link
          to={BRAND.links.donate}
          label={l`Donate`}
          color="secondary"
          size="small"
          variant="outline"
          style={[a.bg_transparent]}>
          <ButtonText>
            <Trans>Donate</Trans>
          </ButtonText>
        </Link>
        {hasSession && (
          <Link
            to={BRAND.links.feedback}
            label={l`Send feedback`}
            color="secondary"
            size="small"
            variant="outline"
            style={[a.bg_transparent]}>
            <ButtonIcon icon={MessageIcon} position="left" />
            <ButtonText>
              <Trans>Feedback</Trans>
            </ButtonText>
          </Link>
        )}
      </View>
      <Text style={[a.leading_snug, t.atoms.text_contrast_low]}>
        <InlineLinkText
          to={BRAND.links.privacy}
          style={[t.atoms.text_contrast_medium]}
          label={l`Privacy`}>
          <Trans>Privacy</Trans>
        </InlineLinkText>
        {' ∙ '}
        <InlineLinkText
          to={BRAND.links.tos}
          style={[t.atoms.text_contrast_medium]}
          label={l`Terms`}>
          <Trans>Terms</Trans>
        </InlineLinkText>
      </Text>
    </View>
  )
}
