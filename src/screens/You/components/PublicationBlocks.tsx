import {View} from 'react-native'
import {type ModerationOpts} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {PublicationCard} from '#/components/news/PublicationCard'
import {type CoverSize} from '#/components/news/section'
import {gridColumns} from '#/components/news/section/plan'
import * as toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {
  publicationHref,
  useHiddenPublication,
} from '#/features/publication/usePublication'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {type Publisher} from '#/features/publishers/registry'
import {isReadable} from '#/features/stories/language'
import {type Profile} from '../../Publisher/components/covers'
import {picturesShown, type useYourPublications} from '../data'
import {EmptyLine, GridBlock} from './parts'

type YourPublications = ReturnType<typeof useYourPublications>

const smallColumns = (width: number) => gridColumns('coverGrid', width, 'small')

/** Where to find publications to follow. */
function useFindPublications() {
  const {t: l} = useLingui()
  return {
    to: '/publications',
    label: l`Find publications to follow`,
    text: l`Find publications`,
  }
}

/**
 * The publications the reader follows, newest follows first, as covers in
 * up to three rows, then See all. One in a language the reader doesn't read
 * still shows, marked, since they chose to follow it.
 */
export function FollowedPublications({data}: {data: YourPublications}) {
  const {t: l} = useLingui()
  const languages = useNewsLanguages()
  const find = useFindPublications()
  return (
    <GridBlock
      testID="youPublications"
      title={l`Publications you follow`}
      items={data.followed}
      keyExtractor={publisher => publisher.id}
      columns={smallColumns}
      renderItem={publisher => (
        <YourPublicationCard
          publisher={publisher}
          size="small"
          profile={data.profileByDid.get(publisher.did)}
          opts={data.opts}
          note={
            publisher.language && !isReadable(publisher.language, languages)
              ? l`Not in your languages`
              : undefined
          }
        />
      )}
      seeAll={{
        to: '/you/publications',
        label: l`See all the publications you follow`,
        text: count => (count === undefined ? l`See all` : l`See all ${count}`),
      }}
      actions={[find]}
      empty={
        data.isPending ? (
          <Loading />
        ) : (
          <EmptyLine
            testID="youPublicationsEmpty"
            text={l`You don’t follow any publications yet.`}
            action={find}
          />
        )
      }
    />
  )
}

/**
 * The publications the reader hid from their news (unticked in Mu Social's
 * news tab, or hidden from a publication's page), each with Show again.
 */
export function HiddenPublications({data}: {data: YourPublications}) {
  const {t: l} = useLingui()
  return (
    <GridBlock
      testID="youHidden"
      title={l`Hidden from your news`}
      description={l`Left out of Today, Videos and Latest. They still show in News and in search.`}
      items={data.hidden}
      keyExtractor={publisher => publisher.id}
      columns={smallColumns}
      maxRows={Infinity}
      renderItem={publisher => (
        <YourPublicationCard
          publisher={publisher}
          size="small"
          profile={data.profileByDid.get(publisher.did)}
          opts={data.opts}
          action={<ShowAgainButton publisher={publisher} />}
        />
      )}
      empty={
        <EmptyLine
          testID="youHiddenEmpty"
          text={l`Nothing hidden. You can hide a publication from its page.`}
        />
      }
    />
  )
}

/**
 * A publication's cover on You: the card from Publications, with a note
 * above its button where there is one, and its Follow button unless another
 * action is given.
 */
export function YourPublicationCard({
  publisher,
  size,
  profile,
  opts,
  note,
  action,
}: {
  publisher: Publisher
  size: CoverSize
  profile?: Profile
  opts?: ModerationOpts
  /** A short line under the facts, such as Not in your languages. */
  note?: string
  /** In place of the Follow button. */
  action?: React.ReactNode
}) {
  const t = useTheme()
  const pictures = picturesShown(profile, opts)
  const button =
    action ??
    (profile && opts ? (
      <PublisherFollowButton
        profile={profile}
        moderationOpts={opts}
        compact={size === 'small'}
        name={publisher.name}
      />
    ) : null)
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

function ShowAgainButton({publisher}: {publisher: Publisher}) {
  const {t: l} = useLingui()
  const {set} = useHiddenPublication(publisher.did)
  return (
    <Button
      testID="youShowAgain"
      label={l`Show ${publisher.name} in your news again`}
      color="secondary"
      size="tiny"
      onPress={() => {
        set(false)
        toast.show(l`${publisher.name} is back in your news`, {
          type: 'success',
        })
      }}>
      <ButtonText>
        <Trans>Show again</Trans>
      </ButtonText>
    </Button>
  )
}

export function Loading() {
  return (
    <View style={[a.py_2xl, a.align_center]}>
      <Loader size="lg" />
    </View>
  )
}
