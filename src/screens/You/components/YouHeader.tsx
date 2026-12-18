import {View} from 'react-native'
import {type ModerationOpts} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {FileSliders_Stroke2_Corner0_Rounded as ProfileIcon} from '#/components/icons/FileSliders'
import {SlidersHorizontal_Stroke2_Corner0_Rounded as PreferencesIcon} from '#/components/icons/SlidersHorizontal'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as ExternalIcon} from '#/components/icons/SquareArrowTopRight'
import {UserRoundCog_Stroke2_Corner0_Rounded as AccountIcon} from '#/components/icons/User'
import {Link} from '#/components/Link'
import {pageTitleStyle, pageTopSpace} from '#/components/news/PageHeader'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {type Profile} from '../../Publisher/components/covers'
import {picturesShown} from '../data'

/** The reader's account settings, in Mu Social. */
const MU_SOCIAL_SETTINGS = 'https://mu.social/settings'

/** The reader's own profile, in Mu Social. */
const MU_SOCIAL_PROFILE = 'https://mu.social/profile/me'

/**
 * The top of You, set as every news page's header is: the reader as one
 * unit (their picture beside their name, set as a page's name, and their
 * handle under it), what they can do (their news preferences, and their
 * account and profile in Mu Social), then the page's tabs, as News has them.
 */
export function YouHeader({
  profile,
  handle,
  opts,
  tabs,
}: {
  profile?: Profile
  /** The account's handle, shown until the profile loads. */
  handle: string
  opts?: ModerationOpts
  /** The page's tabs, under the buttons. */
  tabs: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {gtMobile} = useBreakpoints()
  const openLink = useOpenLink()
  const name = sanitizeDisplayName(
    profile?.displayName?.trim() || sanitizeHandle(profile?.handle ?? handle),
  )
  const avatarSize = gtMobile ? 112 : 64

  return (
    <View testID="youHeader" style={{paddingTop: pageTopSpace(gtMobile)}}>
      <View
        style={[a.flex_row, a.align_center, gtMobile ? a.gap_xl : a.gap_md]}>
        {/* A plain disc until the picture is known, so none flashes up. */}
        {profile && opts ? (
          <UserAvatar
            type="user"
            size={avatarSize}
            avatar={picturesShown(profile, opts) ? profile.avatar : undefined}
          />
        ) : (
          <View
            style={[
              a.rounded_full,
              {
                width: avatarSize,
                height: avatarSize,
                backgroundColor: surfaces.card,
              },
            ]}
          />
        )}
        <View style={[a.flex_1, {gap: gtMobile ? 8 : 4}]}>
          <Text
            emoji
            testID="youHeader-title"
            accessibilityRole="header"
            numberOfLines={2}
            style={[t.atoms.text, pageTitleStyle(gtMobile)]}>
            {name}
          </Text>
          {/* Set as a page's description is. */}
          <Text
            numberOfLines={1}
            style={[
              gtMobile ? a.text_lg : a.text_md,
              a.leading_snug,
              t.atoms.text_contrast_medium,
            ]}>
            {sanitizeHandle(profile?.handle ?? handle, '@')}
          </Text>
        </View>
      </View>

      <View
        style={[
          gtMobile && [a.flex_row, a.flex_wrap],
          a.gap_md,
          {marginTop: gtMobile ? 32 : 24},
        ]}>
        <Link
          testID="youEditPreferences"
          to="/preferences"
          label={l`News Preferences`}
          accessibilityHint={l`Change your location, places, languages and topics`}
          color="primary"
          size="large"
          /* Links start their label at the left; buttons centre theirs. */
          style={[a.justify_center]}>
          <ButtonIcon icon={PreferencesIcon} />
          <ButtonText>
            <Trans>News Preferences</Trans>
          </ButtonText>
        </Link>
        <Button
          testID="youAccountSettings"
          label={l`Account Settings`}
          accessibilityHint={l`Opens your account settings on Mu Social, outside this app`}
          role="link"
          color="secondary"
          size="large"
          onPress={() => void openLink(MU_SOCIAL_SETTINGS)}>
          <ButtonIcon icon={AccountIcon} />
          <ButtonText>
            <Trans>Account Settings</Trans>
          </ButtonText>
          <ButtonIcon icon={ExternalIcon} position="right" />
        </Button>
        <Button
          testID="youViewProfile"
          label={l`View Profile on Mu Social`}
          accessibilityHint={l`Opens your profile on Mu Social, outside this app`}
          role="link"
          color="secondary"
          size="large"
          onPress={() => void openLink(MU_SOCIAL_PROFILE)}>
          <ButtonIcon icon={ProfileIcon} />
          <ButtonText>
            <Trans>View Profile on Mu Social</Trans>
          </ButtonText>
          <ButtonIcon icon={ExternalIcon} position="right" />
        </Button>
      </View>

      <View style={{marginTop: gtMobile ? 16 : 12}}>{tabs}</View>
    </View>
  )
}
