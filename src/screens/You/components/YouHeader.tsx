import {View} from 'react-native'
import {type ModerationOpts} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {EditProfileDialog} from '#/screens/Profile/Header/EditProfileDialog'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import {PencilLine_Stroke2_Corner0_Rounded as PencilIcon} from '#/components/icons/Pencil'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as ExternalIcon} from '#/components/icons/SquareArrowTopRight'
import {PageHeader} from '#/components/news/PageHeader'
import {Cover} from '#/components/news/PublicationCard'
import {Text} from '#/components/Typography'
import {type Profile} from '../../Publisher/components/covers'
import {muSocialProfileUrl} from '../../Publisher/components/PublicationActions'
import {picturesShown} from '../data'

/** The space above every main page's header, as `PageHeader` has it. */
const HEADER_TOP_SPACE = 56

/** The card's width beside the handle on phones. */
const PHONE_COVER_WIDTH = 96

/**
 * The top of You, in the shared page header: the reader's name set large,
 * their handle, and the two things they can do with their profile. Their
 * card (Bluesky banner and picture, as a publication's cover) sits beside
 * the header on wider screens, and beside the handle on phones so the handle
 * stays with the name.
 */
export function YouHeader({
  profile,
  handle,
  opts,
}: {
  profile?: Profile
  /** The account's handle, shown until the profile loads. */
  handle: string
  opts?: ModerationOpts
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile, gtTablet} = useBreakpoints()
  const editControl = useDialogControl()
  const openLink = useOpenLink()
  const name = sanitizeDisplayName(
    profile?.displayName?.trim() || sanitizeHandle(profile?.handle ?? handle),
  )
  const pictures = picturesShown(profile, opts)

  const cover = (width: number) => (
    <View style={{width}}>
      <Cover
        publication={{
          key: 'you',
          href: '/you',
          name,
          avatar: pictures ? profile.avatar : undefined,
          banner: pictures ? profile.banner : undefined,
        }}
        width={width}
        lifted={false}
      />
    </View>
  )

  const header = (
    <PageHeader
      testID="youHeader"
      style={gtMobile ? [a.flex_1] : undefined}
      title={name}>
      <View style={[a.flex_row, a.align_start, a.gap_lg]}>
        <View style={[a.flex_1, a.gap_md]}>
          <Text
            numberOfLines={1}
            style={[
              gtMobile ? a.text_lg : a.text_md,
              a.leading_snug,
              t.atoms.text_contrast_medium,
            ]}>
            {sanitizeHandle(profile?.handle ?? handle, '@')}
          </Text>
          {profile && (
            <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
              <Button
                testID="youEditProfile"
                label={l`Edit your profile`}
                accessibilityHint={l`Change your picture, name and banner`}
                color="secondary"
                size="small"
                onPress={() => editControl.open()}>
                <ButtonIcon icon={PencilIcon} />
                <ButtonText>
                  <Trans>Edit profile</Trans>
                </ButtonText>
              </Button>
              <Button
                testID="youOpenInMuSocial"
                label={l`Open your profile in Mu Social`}
                accessibilityHint={l`Opens your profile on Mu Social, outside this app`}
                role="link"
                color="secondary"
                size="small"
                onPress={() => void openLink(muSocialProfileUrl(profile))}>
                <ButtonText>
                  <Trans>Open in Mu Social</Trans>
                </ButtonText>
                <ButtonIcon icon={ExternalIcon} position="right" />
              </Button>
            </View>
          )}
        </View>
        {!gtMobile && cover(PHONE_COVER_WIDTH)}
      </View>
      {profile && <EditProfileDialog profile={profile} control={editControl} />}
    </PageHeader>
  )
  if (!gtMobile) return header
  return (
    <View style={[a.flex_row, a.align_start, {gap: gtTablet ? 48 : 32}]}>
      {header}
      <View style={{paddingTop: HEADER_TOP_SPACE}}>
        {cover(gtTablet ? 220 : 168)}
      </View>
    </View>
  )
}
