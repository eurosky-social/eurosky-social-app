import {View} from 'react-native'
import {type ModerationOpts} from '@bsky/sdk/moderation'

import {atoms as a, useTheme} from '#/alf'
import {Loader} from '#/components/Loader'
import {PublicationCard} from '#/components/news/PublicationCard'
import {type CoverSize} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {publicationHref} from '#/features/publication/usePublication'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {type Publisher} from '#/features/publishers/registry'
import {type Profile} from '../../Publisher/components/covers'
import {picturesShown} from '../data'

/**
 * A publication's cover on You: the card from Publications, with a note
 * above its Follow button where there is one.
 */
export function YourPublicationCard({
  publisher,
  size,
  profile,
  opts,
  note,
}: {
  publisher: Publisher
  size: CoverSize
  profile?: Profile
  opts?: ModerationOpts
  /** A short line under the facts, such as Not in your languages. */
  note?: string
}) {
  const t = useTheme()
  const pictures = picturesShown(profile, opts)
  const button =
    profile && opts ? (
      <PublisherFollowButton
        profile={profile}
        moderationOpts={opts}
        compact={size === 'small'}
        name={publisher.name}
      />
    ) : null
  return (
    <PublicationCard
      testID="youPublicationCard"
      size={size}
      publication={{
        key: publisher.id,
        href: publicationHref(publisher.id),
        name: publisher.name,
        avatar: pictures ? profile.avatar : undefined,
        banner: pictures ? profile.banner : undefined,
        country: publisher.country,
        language: publisher.language,
        followers: profile?.followersCount,
      }}
      follow={
        note || button ? (
          <View style={[a.flex_1, a.gap_sm]}>
            {note && (
              <Text
                numberOfLines={1}
                style={[
                  a.text_xs,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                {note}
              </Text>
            )}
            {button && <View style={[a.flex_row]}>{button}</View>}
          </View>
        ) : undefined
      }
    />
  )
}

/** A spinner while a tab's items load. */
export function Loading() {
  return (
    <View style={[a.py_2xl, a.align_center]}>
      <Loader size="lg" />
    </View>
  )
}
