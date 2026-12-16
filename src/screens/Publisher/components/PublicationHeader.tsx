import {View} from 'react-native'
import {moderateProfile, type ModerationOpts} from '@bsky/sdk/moderation'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {codeToLanguageName} from '#/locale/helpers'
import {formatCount} from '#/view/com/util/numeric/format'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {AvatarStack} from '#/components/AvatarStack'
import {Button, ButtonText} from '#/components/Button'
import {InlineLinkText} from '#/components/Link'
import {PageHeader} from '#/components/news/PageHeader'
import {countryFlag, Cover} from '#/components/news/PublicationCard'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {useSimpleVerificationState} from '#/components/verification'
import {VerificationCheck} from '#/components/verification/VerificationCheck'
import {roundCount} from '#/features/publication/rules'
import {publicationHref} from '#/features/publication/usePublication'
import {
  type PublicationKind,
  publicationKind,
} from '#/features/publishers/publications'
import {type Publisher} from '#/features/publishers/registry'
import {type app} from '#/lexicons'
import {PublicationActions} from './PublicationActions'

type Profile = app.bsky.actor.defs.ProfileViewDetailed

/** The space above every main page's header, as `PageHeader` has it. */
const HEADER_TOP_SPACE = 56

/**
 * The top of a publication's page, in the shared page header: a link back to
 * Publications, the name set large, their cover beside the whole header on
 * wider screens (under the name on phones), then the facts line, the first
 * two lines of their description with “More about”, the people the reader
 * follows who follow them, and the actions.
 */
export function PublicationHeader({
  publisher,
  profile,
  moderationOpts,
  domain,
  weekly,
  readable,
  hidden,
  canHide,
  onHide,
  children,
}: {
  publisher: Publisher
  profile?: Profile
  moderationOpts?: ModerationOpts
  /** Their website, as the news service has it. */
  domain?: string
  /** Articles in the last 7 days, once counted. */
  weekly?: {count: number; atLeast: boolean}
  /** The reader reads their language. Otherwise no description. */
  readable: boolean
  hidden: boolean
  canHide: boolean
  onHide: (hide: boolean) => void
  /** Under the actions, such as the row of their topics. */
  children?: React.ReactNode
}) {
  const {t: l} = useLingui()
  const {gtMobile, gtTablet} = useBreakpoints()
  const live = profile
  const pictures =
    !!live &&
    !!moderationOpts &&
    !moderateProfile(live, moderationOpts).ui('avatar').blur
  const cover = (width: number) => (
    <View style={{width}}>
      <Cover
        publication={{
          key: publisher.id,
          href: publicationHref(publisher.id),
          name: publisher.name,
          avatar: pictures ? live?.avatar : undefined,
          banner: pictures ? live?.banner : undefined,
        }}
        width={width}
        lifted={false}
      />
    </View>
  )
  const description = live?.description?.trim()
  const header = (
    <PageHeader
      testID="publicationHeader"
      style={gtMobile ? [a.flex_1] : undefined}
      back={{
        to: '/publications',
        label: l`Back to Publications`,
        text: l({message: 'Publications', context: 'news app navigation'}),
      }}
      title={publisher.name}
      aside={gtMobile ? undefined : cover(112)}>
      <View style={[a.gap_md]}>
        <FactsLine
          publisher={publisher}
          profile={live}
          domain={domain}
          weekly={weekly}
        />
        {readable && description && (
          <View style={[a.gap_xs]}>
            <Text
              emoji
              numberOfLines={2}
              style={[gtMobile ? a.text_lg : a.text_md, a.leading_snug]}>
              {description}
            </Text>
            <View style={[a.flex_row]}>
              <InlineLinkText
                to={publicationHref(publisher.id, 'about')}
                label={l`More about ${publisher.name}`}
                style={[a.text_md, a.font_semi_bold]}>
                <Trans>More about {publisher.name}</Trans>
              </InlineLinkText>
            </View>
          </View>
        )}
        {live && <FollowedBy profile={live} />}
        <PublicationActions
          id={publisher.id}
          name={publisher.name}
          profile={profile}
          moderationOpts={moderationOpts}
          hidden={hidden}
          canHide={canHide}
          onHide={onHide}
        />
        {hidden && <HiddenNotice onShow={() => onHide(false)} />}
        {children}
      </View>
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

/**
 * Who they are, in one line that wraps: a tick where Bluesky shows one, the
 * flag and country code, language, kind, how much they publish, followers,
 * their website as a link, and their handle. Unknown facts are left out.
 */
function FactsLine({
  publisher,
  profile,
  domain,
  weekly,
}: {
  publisher: Publisher
  profile?: Profile
  domain?: string
  weekly?: {count: number; atLeast: boolean}
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {gtMobile} = useBreakpoints()
  const kindName = usePublicationKindName()
  const verification = useSimpleVerificationState({profile})
  const country = publisher.country?.toUpperCase()
  const website = domain ?? publisher.domain
  const facts: {key: string; text: string}[] = []
  if (country) {
    /* The flag reads as the country's name, so the code is for the eye. */
    facts.push({key: 'country', text: `${countryFlag(country)} ${country}`})
  }
  if (publisher.language) {
    facts.push({
      key: 'language',
      text: codeToLanguageName(publisher.language, i18n.locale),
    })
  }
  if (publisher.kind) {
    /* HOOK(outlets, EUR-868): kinds are guessed from the service's free text. */
    facts.push({key: 'kind', text: kindName(publicationKind(publisher))})
  }
  if (weekly && weekly.count > 0) {
    const count = roundCount(weekly.count)
    facts.push({
      key: 'weekly',
      text: weekly.atLeast
        ? l({
            message: `More than ${count} articles a week`,
            comment: 'How much a publication publishes, counted over 7 days',
          })
        : weekly.count < 20
          ? plural(count, {
              one: '# article a week',
              other: '# articles a week',
            })
          : l({
              message: `About ${count} articles a week`,
              comment: 'How much a publication publishes, rounded',
            }),
    })
  }
  if (profile?.followersCount != null) {
    facts.push({
      key: 'followers',
      text: `${formatCount(i18n, profile.followersCount)} ${plural(
        profile.followersCount,
        {one: 'follower', other: 'followers'},
      )}`,
    })
  }
  const textStyle = [
    gtMobile ? a.text_md : a.text_sm,
    a.leading_snug,
    t.atoms.text_contrast_medium,
  ]
  const separator = (
    <Text aria-hidden style={textStyle}>
      {'  ·  '}
    </Text>
  )
  return (
    <View
      testID="publicationFacts"
      style={[a.flex_row, a.flex_wrap, a.align_center, {rowGap: 4}]}>
      {verification.showBadge && (
        <View style={[a.flex_row, a.align_center, a.gap_xs]}>
          <VerificationCheck
            width={16}
            verifier={verification.role === 'verifier'}
          />
          <Text style={[textStyle, a.font_semi_bold]}>
            <Trans>Verified</Trans>
          </Text>
          {separator}
        </View>
      )}
      {facts.map(fact => (
        <View key={fact.key} style={[a.flex_row, a.align_center]}>
          <Text emoji={fact.key === 'country'} style={textStyle}>
            {fact.text}
          </Text>
          {separator}
        </View>
      ))}
      {website && (
        <View style={[a.flex_row, a.align_center]}>
          <InlineLinkText
            to={`https://${website}`}
            label={l`Visit ${publisher.name}’s website`}
            disableMismatchWarning
            style={[textStyle, a.font_semi_bold, t.atoms.text]}>
            {website}
          </InlineLinkText>
          {profile && separator}
        </View>
      )}
      {profile && (
        <Text style={textStyle}>{sanitizeHandle(profile.handle, '@')}</Text>
      )}
    </View>
  )
}

/** A kind of publication, as one title's facts say it. */
export function usePublicationKindName() {
  const {t: l} = useLingui()
  return (kind: PublicationKind) => {
    switch (kind) {
      case 'local':
        return l({message: 'Regional', comment: 'Kind of one publication'})
      case 'national':
        return l({message: 'National', comment: 'Kind of one publication'})
      case 'international':
        return l({
          message: 'International',
          comment: 'Kind of one publication',
        })
      case 'broadcaster':
        return l({message: 'Broadcaster', comment: 'Kind of one publication'})
      case 'investigative':
        return l({
          message: 'Investigative',
          comment: 'Kind of one publication',
        })
      case 'magazine':
        return l({message: 'Magazine', comment: 'Kind of one publication'})
      case 'specialist':
        return l({message: 'Specialist', comment: 'Kind of one publication'})
    }
  }
}

/** Faces shown before the rest are counted. */
const SHOWN_FACES = 3

/**
 * People the reader follows who follow the publication, as Bluesky knows
 * them: up to three faces and their names. Nothing when there are none.
 */
function FollowedBy({profile}: {profile: Profile}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const known = profile.viewer?.knownFollowers
  const people = known?.followers ?? []
  if (!known || people.length === 0) return null
  const names = people
    .slice(0, 2)
    .map(person => sanitizeDisplayName(person.displayName || person.handle))
  const others = Math.max(0, known.count - names.length)
  const [first, second] = names
  const line =
    names.length === 1 && others === 0
      ? l`Followed by ${first}`
      : others === 0
        ? l`Followed by ${first} and ${second}`
        : names.length === 1
          ? plural(others, {
              one: `Followed by ${first} and # other you follow`,
              other: `Followed by ${first} and # others you follow`,
            })
          : plural(others, {
              one: `Followed by ${first}, ${second} and # other you follow`,
              other: `Followed by ${first}, ${second} and # others you follow`,
            })
  return (
    <View
      testID="publicationFollowedBy"
      style={[a.flex_row, a.align_center, a.gap_sm]}>
      <AvatarStack profiles={people.slice(0, SHOWN_FACES)} size={24} />
      <Text emoji style={[a.flex_1, a.text_sm, a.leading_snug, t.atoms.text]}>
        {line}
      </Text>
    </View>
  )
}

/** On the page of a publication the reader hid, with the way back. */
function HiddenNotice({onShow}: {onShow: () => void}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  return (
    <View
      testID="publicationHidden"
      style={[
        a.flex_row,
        a.flex_wrap,
        a.align_center,
        a.justify_between,
        a.gap_md,
        a.p_lg,
        a.rounded_md,
        {backgroundColor: surfaces.card},
      ]}>
      <View style={[a.flex_1, a.gap_2xs, {minWidth: 220}]}>
        <Text style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
          <Trans>Hidden from your news</Trans>
        </Text>
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Their stories don’t show on Today, Watch, Latest or Publications.
          </Trans>
        </Text>
      </View>
      <Button
        testID="publicationShowAgain"
        label={l`Show this publication in your news again`}
        color="secondary"
        size="small"
        onPress={onShow}>
        <ButtonText>
          <Trans>Show again</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
