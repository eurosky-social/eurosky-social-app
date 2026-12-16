import {View} from 'react-native'
import {type ModerationOpts} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {makeProfileLink} from '#/lib/routes/links'
import {shareUrl} from '#/lib/sharing'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {logger} from '#/logger'
import {useProfileShadow} from '#/state/cache/profile-shadow'
import {
  useProfileBlockMutationQueue,
  useProfileMuteMutationQueue,
} from '#/state/queries/profile'
import {useSession} from '#/state/session'
import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowShareRight_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/ArrowShareRight'
import {DotGrid3x1_Stroke2_Corner0_Rounded as EllipsisIcon} from '#/components/icons/DotGrid'
import {
  Eye_Stroke2_Corner0_Rounded as EyeIcon,
  EyeSlash_Stroke2_Corner0_Rounded as EyeSlashIcon,
} from '#/components/icons/Eye'
import {Flag_Stroke2_Corner0_Rounded as FlagIcon} from '#/components/icons/Flag'
import {Mute_Stroke2_Corner0_Rounded as MuteIcon} from '#/components/icons/Mute'
import {
  PersonCheck_Stroke2_Corner0_Rounded as PersonCheckIcon,
  PersonX_Stroke2_Corner0_Rounded as PersonXIcon,
} from '#/components/icons/Person'
import {SpeakerVolumeFull_Stroke2_Corner0_Rounded as UnmuteIcon} from '#/components/icons/Speaker'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as ExternalIcon} from '#/components/icons/SquareArrowTopRight'
import * as Menu from '#/components/Menu'
import {BlockDialog} from '#/components/moderation/BlockDialog'
import {
  ReportDialog,
  useReportDialogControl,
} from '#/components/moderation/ReportDialog'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {IS_WEB} from '#/env'
import {publicationHref} from '#/features/publication/usePublication'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {shareableUrl} from '#/features/stories/links'
import {type app} from '#/lexicons'

type Profile = app.bsky.actor.defs.ProfileViewDetailed

/** A Bluesky account's profile on Mu Social, which opens outside the app. */
export function muSocialProfileUrl(profile: {did: string; handle: string}) {
  return toShareUrl(makeProfileLink(profile))
}

/**
 * What a reader can do with a publication: Follow and “Open in Mu Social” as
 * buttons, then Share and More as round icons. More holds Hide from my news,
 * Mute, Block and Report. Without a Bluesky profile (not loaded, or none),
 * only Share.
 */
export function PublicationActions({
  id,
  name,
  profile,
  moderationOpts,
  hidden,
  canHide,
  onHide,
  more = true,
}: {
  /** The publication's slug, for its page's address. */
  id: string
  name: string
  profile?: Profile
  moderationOpts?: ModerationOpts
  hidden: boolean
  canHide: boolean
  onHide: (hide: boolean) => void
  /** Off where the actions are repeated, as in the closing panel. */
  more?: boolean
}) {
  const {t: l} = useLingui()
  const openLink = useOpenLink()
  return (
    <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
      {profile && moderationOpts && (
        <PublisherFollowButton
          profile={profile}
          moderationOpts={moderationOpts}
          name={name}
        />
      )}
      {profile && (
        <Button
          testID="publicationOpenInMuSocial"
          label={l`Open ${name} in Mu Social`}
          accessibilityHint={l`Opens their profile on Mu Social, outside this app`}
          role="link"
          color="secondary"
          size="small"
          onPress={() => void openLink(muSocialProfileUrl(profile))}>
          <ButtonText>
            <Trans>Open in Mu Social</Trans>
          </ButtonText>
          <ButtonIcon icon={ExternalIcon} position="right" />
        </Button>
      )}
      <Button
        testID="publicationShare"
        label={l`Share ${name}’s page`}
        color="secondary"
        size="small"
        shape="round"
        onPress={() => void shareLink(shareableUrl(publicationHref(id)), name)}>
        <ButtonIcon icon={ShareIcon} />
      </Button>
      {more && profile && (
        <MoreMenu
          profile={profile}
          name={name}
          hidden={hidden}
          canHide={canHide}
          onHide={onHide}
        />
      )}
    </View>
  )
}

/**
 * Hands the link to the system share sheet where there is one, else copies
 * it, as story pages do.
 */
async function shareLink(url: string, title: string) {
  if (IS_WEB && typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({url, title})
      return
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
    }
  }
  await shareUrl(url)
}

function MoreMenu({
  profile: unshadowed,
  name,
  hidden,
  canHide,
  onHide,
}: {
  profile: Profile
  name: string
  hidden: boolean
  canHide: boolean
  onHide: (hide: boolean) => void
}) {
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const profile = useProfileShadow(unshadowed)
  const [queueMute, queueUnmute] = useProfileMuteMutationQueue(profile)
  const [queueBlock, queueUnblock] = useProfileBlockMutationQueue(profile)
  const blockPromptControl = Prompt.usePromptControl()
  const reportDialogControl = useReportDialogControl()
  const muted = !!profile.viewer?.muted
  const blocking = !!profile.viewer?.blocking

  const run = async (
    action: () => Promise<unknown>,
    done: string,
    failed: string,
  ) => {
    try {
      await action()
      Toast.show(done)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      logger.error(failed, {safeMessage: error})
      Toast.show(l`Something went wrong. Please try again.`, {type: 'error'})
    }
  }

  const toggleMute = () =>
    void run(
      muted ? queueUnmute : queueMute,
      muted
        ? l({message: 'Account unmuted', context: 'toast'})
        : l({message: 'Account muted', context: 'toast'}),
      muted ? 'publication: failed to unmute' : 'publication: failed to mute',
    )
  const toggleBlock = () =>
    run(
      blocking ? queueUnblock : queueBlock,
      blocking
        ? l({message: 'Account unblocked', context: 'toast'})
        : l({message: 'Account blocked', context: 'toast'}),
      blocking
        ? 'publication: failed to unblock'
        : 'publication: failed to block',
    )

  return (
    <>
      <Menu.Root>
        <Menu.Trigger label={l`More options for ${name}`}>
          {({props}) => (
            <Button
              {...props}
              testID="publicationMore"
              label={l`More options for ${name}`}
              color="secondary"
              size="small"
              shape="round">
              <ButtonIcon icon={EllipsisIcon} />
            </Button>
          )}
        </Menu.Trigger>
        <Menu.Outer style={{minWidth: 200}}>
          {canHide && (
            <Menu.Group>
              <Menu.Item
                testID="publicationHide"
                label={hidden ? l`Show in my news` : l`Hide from my news`}
                onPress={() => onHide(!hidden)}>
                <Menu.ItemText>
                  {hidden ? (
                    <Trans>Show in my news</Trans>
                  ) : (
                    <Trans>Hide from my news</Trans>
                  )}
                </Menu.ItemText>
                <Menu.ItemIcon icon={hidden ? EyeIcon : EyeSlashIcon} />
              </Menu.Item>
            </Menu.Group>
          )}
          {hasSession && (
            <>
              {canHide && <Menu.Divider />}
              <Menu.Group>
                {!blocking && (
                  <Menu.Item
                    testID="publicationMute"
                    label={muted ? l`Unmute account` : l`Mute account`}
                    onPress={toggleMute}>
                    <Menu.ItemText>
                      {muted ? (
                        <Trans>Unmute account</Trans>
                      ) : (
                        <Trans>Mute account</Trans>
                      )}
                    </Menu.ItemText>
                    <Menu.ItemIcon icon={muted ? UnmuteIcon : MuteIcon} />
                  </Menu.Item>
                )}
                {!profile.viewer?.blockingByList && (
                  <Menu.Item
                    testID="publicationBlock"
                    label={blocking ? l`Unblock account` : l`Block account`}
                    onPress={() => blockPromptControl.open()}>
                    <Menu.ItemText>
                      {blocking ? (
                        <Trans>Unblock account</Trans>
                      ) : (
                        <Trans>Block account</Trans>
                      )}
                    </Menu.ItemText>
                    <Menu.ItemIcon
                      icon={blocking ? PersonCheckIcon : PersonXIcon}
                    />
                  </Menu.Item>
                )}
                <Menu.Item
                  testID="publicationReport"
                  label={l`Report account`}
                  onPress={() => reportDialogControl.open()}>
                  <Menu.ItemText>
                    <Trans>Report account</Trans>
                  </Menu.ItemText>
                  <Menu.ItemIcon icon={FlagIcon} />
                </Menu.Item>
              </Menu.Group>
            </>
          )}
        </Menu.Outer>
      </Menu.Root>
      <ReportDialog
        control={reportDialogControl}
        subject={{
          ...profile,
          $type: 'app.bsky.actor.defs#profileViewDetailed',
        }}
      />
      <BlockDialog
        control={blockPromptControl}
        profile={profile}
        onBlock={toggleBlock}
      />
    </>
  )
}
