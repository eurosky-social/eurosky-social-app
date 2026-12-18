import {moderateProfile, type ModerationOpts} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'

import {useProfileShadows} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfilesBatchQueries} from '#/state/queries/profile'
import {useTheme} from '#/alf'
import {PublicationCard} from '#/components/news/PublicationCard'
import {type CoverSize} from '#/components/news/section'
import * as Select from '#/components/Select'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {type PublicationKind} from '#/features/publishers/publications'
import {type Publisher} from '#/features/publishers/registry'
import {type app} from '#/lexicons'

export type Profile = app.bsky.actor.defs.ProfileViewDetailed

/** The value of a filter that shows everything. */
export const ALL = 'all'

/** Blocked either way, or hidden by the reader's moderation settings. */
function isHidden(profile: Profile, opts: ModerationOpts) {
  return (
    !!profile.viewer?.blocking ||
    !!profile.viewer?.blockedBy ||
    !!profile.viewer?.blockingByList ||
    moderateProfile(profile, opts).ui('profileView').filter
  )
}

/**
 * The Bluesky profiles behind publication covers, in `batches` of DIDs, and
 * what the page reads from them: who to hide, follower counts and the
 * reader's follows.
 */
export function usePublicationProfiles(
  publishers: readonly Publisher[],
  batches: string[][],
) {
  const opts = useModerationOpts()
  const {profiles, isPending, isError, updatedAt, refetch} =
    useProfilesBatchQueries({
      batches,
    })
  const profileByDid = new Map<string, Profile>(
    profiles.map(profile => [profile.did, profile]),
  )
  const visible = publishers.filter(publisher => {
    const profile = profileByDid.get(publisher.did)
    return !profile || !opts || !isHidden(profile, opts)
  })
  const followers = new Map<string, number>(
    profiles.flatMap(profile =>
      profile.followersCount != null
        ? [[profile.did, profile.followersCount] as const]
        : [],
    ),
  )
  /* Through the shadow, so a follow made on the page counts at once. */
  const shadowed = useProfileShadows(profiles)
  const followed = new Set<string>(
    shadowed.flatMap(profile =>
      profile.viewer?.following ? [profile.did] : [],
    ),
  )
  return {
    opts,
    profileByDid,
    visible,
    followers,
    followed,
    /** True while some publications' profiles, and so follows, are loading. */
    isPending,
    isError,
    updatedAt,
    refetch,
  }
}

/** A publisher as a publication cover, with its follow button. */
export function PublisherCover({
  publisher,
  size,
  profile,
  opts,
  linked = true,
}: {
  publisher: Publisher
  size: CoverSize
  profile?: Profile
  opts?: ModerationOpts
  /** Off in setup, where following is the only thing to do with a cover. */
  linked?: boolean
}) {
  const pictures =
    profile && opts && !moderateProfile(profile, opts).ui('avatar').blur
  return (
    <PublicationCard
      testID="publisherCard"
      size={size}
      linked={linked}
      publication={{
        key: publisher.id,
        href: `/publisher/${encodeURIComponent(publisher.id)}`,
        name: publisher.name,
        avatar: pictures ? profile.avatar : undefined,
        banner: pictures ? profile.banner : undefined,
        country: publisher.country,
        language: publisher.language,
        followers: profile?.followersCount,
      }}
      follow={
        profile && opts ? (
          <PublisherFollowButton
            profile={profile}
            moderationOpts={opts}
            compact={size === 'small'}
            name={publisher.name}
          />
        ) : undefined
      }
    />
  )
}

/** The name of a kind of publication, as a filter shows it. */
export function useKindLabel() {
  const {t: l} = useLingui()
  return (kind: PublicationKind) => {
    switch (kind) {
      case 'local':
        return l({
          message: 'Local and regional',
          comment: 'Kind of news publication',
        })
      case 'national':
        return l({message: 'National', comment: 'Kind of news publication'})
      case 'international':
        return l({
          message: 'International',
          comment:
            'Kind of news publication: European titles and news agencies',
        })
      case 'broadcaster':
        return l({message: 'Broadcasters', comment: 'Kind of news publication'})
      case 'investigative':
        return l({
          message: 'Investigative',
          comment: 'Kind of news publication',
        })
      case 'magazine':
        return l({
          message: 'Magazines and weeklies',
          comment: 'Kind of news publication',
        })
      case 'specialist':
        return l({
          message: 'Business, tech and sport',
          comment: 'Kind of news publication: specialist titles',
        })
    }
  }
}

type Option = {value: string; label: string}

export function FilterSelect({
  label,
  allLabel,
  items,
  value,
  onChange,
}: {
  label: string
  allLabel: string
  items: Option[]
  value: string
  onChange: (value: string) => void
}) {
  const t = useTheme()
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger label={label}>
        <Select.ValueText style={[t.atoms.text]} />
        <Select.Icon />
      </Select.Trigger>
      <Select.Content
        label={label}
        renderItem={({label: text, value: itemValue}) => (
          <Select.Item value={itemValue} label={text}>
            <Select.ItemIndicator />
            <Select.ItemText>{text}</Select.ItemText>
          </Select.Item>
        )}
        items={[{value: ALL, label: allLabel}, ...items]}
      />
    </Select.Root>
  )
}
