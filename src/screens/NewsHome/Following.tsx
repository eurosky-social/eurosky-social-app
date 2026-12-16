import {View} from 'react-native'
import {moderateProfile} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useProfileShadows} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfilesBatchQueries} from '#/state/queries/profile'
import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {SectionColumn} from '#/components/news/section'
import * as ProfileCard from '#/components/ProfileCard'
import {Text} from '#/components/Typography'
import {discoverPublisherDids} from '#/features/publishers/discover'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {followedPublisherDids} from '#/features/publishers/following'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {NewsStories} from './Stories'

/**
 * Every registry publisher's follow state, a batch of profiles at a time, so
 * following any of them works. Waits for the registry and for every batch:
 * the selection is the feed's identity, and must not grow as answers arrive.
 */
export function FollowingNews({
  header,
}: {
  /** The page's name and what it holds, for the shared news page header. */
  header?: {title: string; description?: string}
}) {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  const registry = usePublisherRegistry()
  const query = useProfilesBatchQueries({
    batches: registry.pending ? [] : publisherProfileBatches(registry),
  })
  const profiles = useProfileShadows(query.profiles)
  const isPending = registry.pending || query.isPending
  /* Nor a selection missing a batch that failed: it would be cached as the feed. */
  const followed =
    isPending || query.isError ? [] : followedPublisherDids(profiles, registry)
  if (followed.length)
    return (
      <NewsStories
        key={followed.join(',')}
        publisherDids={followed}
        header={header}
      />
    )
  const featured = discoverPublisherDids(registry)
  const suggestions = opts
    ? profiles
        .filter(
          profile =>
            featured.includes(profile.did) &&
            !profile.viewer?.blocking &&
            !profile.viewer?.blockedBy &&
            !profile.viewer?.blockingByList &&
            !moderateProfile(profile, opts).ui('profileView').filter,
        )
        .slice(0, 3)
    : []
  return (
    <Layout.Content webPageScroll contentContainerStyle={[a.pb_4xl]}>
      {header && (
        <SectionColumn spaced>
          <PageHeader title={header.title} description={header.description} />
        </SectionColumn>
      )}
      <SectionColumn>
        <View testID="followingPublishersEmpty" style={[a.gap_lg]}>
          {isPending || !opts ? (
            <Loader size="lg" />
          ) : query.isError ? (
            <>
              <Text>
                <Trans>Couldn’t load publishers.</Trans>
              </Text>
              <Button
                label={l`Try again`}
                color="secondary"
                size="small"
                onPress={() => void query.refetch()}>
                <ButtonText>
                  <Trans>Try again</Trans>
                </ButtonText>
              </Button>
            </>
          ) : (
            <>
              <Text>
                <Trans>Follow publishers to see their stories here.</Trans>
              </Text>
              {suggestions.map(profile => (
                <ProfileCard.Header key={profile.did}>
                  <ProfileCard.Avatar
                    profile={profile}
                    moderationOpts={opts}
                    disabledPreview
                  />
                  <ProfileCard.NameAndHandle
                    profile={profile}
                    moderationOpts={opts}
                  />
                  <PublisherFollowButton
                    profile={profile}
                    moderationOpts={opts}
                  />
                </ProfileCard.Header>
              ))}
              <Link
                to={{screen: 'PublisherDirectory'}}
                label={l`See all`}
                style={[a.self_start, a.py_sm]}>
                <Text style={[a.text_sm, a.font_semi_bold]}>
                  <Trans>See all</Trans>
                </Text>
              </Link>
            </>
          )}
        </View>
      </SectionColumn>
    </Layout.Content>
  )
}
