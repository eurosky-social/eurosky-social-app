import {useState} from 'react'
import {type ModerationOpts} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'

import {useProfileShadow} from '#/state/cache/profile-shadow'
import * as ProfileCard from '#/components/ProfileCard'
import {LanguageOffer} from '#/features/publishers/LanguageOffer'
import type * as bsky from '#/types/bsky'

/**
 * Keep publisher controls on the shared follow queue and its normal
 * copy/permissions. Following one in a language the reader doesn't read news
 * in offers to add that language (`LanguageOffer`).
 */
export function PublisherFollowButton({
  profile,
  moderationOpts,
  compact = false,
  name,
}: {
  profile: bsky.profile.AnyProfileView
  moderationOpts: ModerationOpts
  /**
   * A round button with its icon alone, for a card too narrow for the words.
   * Assistive technology still hears what it does and to whom.
   */
  compact?: boolean
  /** Who a compact button follows, for its label. */
  name?: string
}) {
  const {t: l} = useLingui()
  const shadow = useProfileShadow(profile)
  const who = name || shadow.displayName || shadow.handle
  const [followed, setFollowed] = useState(false)
  return (
    <>
      <ProfileCard.FollowButton
        profile={profile}
        moderationOpts={moderationOpts}
        logContext="ProfileHeader"
        size="small"
        onFollow={() => setFollowed(true)}
        {...(compact
          ? {
              shape: 'round' as const,
              label: shadow.viewer?.following
                ? l({
                    message: `Following ${who}`,
                    comment: 'Compact follow button, pressing it unfollows',
                  })
                : l({
                    message: `Follow ${who}`,
                    comment: 'Compact follow button, pressing it follows',
                  }),
            }
          : {})}
      />
      {followed && (
        <LanguageOffer
          did={profile.did}
          name={who}
          onDone={() => setFollowed(false)}
        />
      )}
    </>
  )
}
