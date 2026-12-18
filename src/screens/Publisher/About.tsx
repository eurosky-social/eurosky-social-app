import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {type CommonNavigatorParams} from '#/lib/routes/types'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {codeToLanguageName, regionName} from '#/locale/helpers'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfilesQuery} from '#/state/queries/profile'
import {formatCount} from '#/view/com/util/numeric/format'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {InlineLinkText} from '#/components/Link'
import {countryFlag} from '#/components/news/PublicationCard'
import {SectionHeading, useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {
  useKeptWeeklyCount,
  usePublicationWeekQuery,
} from '#/features/publication/queries'
import {
  publicationTopics,
  roundCount,
  weeklyArticles,
} from '#/features/publication/rules'
import {publicationKind} from '#/features/publishers/publications'
import {PublicationActions} from './components/PublicationActions'
import {usePublicationKindName} from './components/PublicationHeader'
import {TopicChips} from './components/PublicationParts'
import {type PublicationContext, PublicationSubPage} from './SubPage'

/**
 * Everything about a publication on one page: its whole description, its
 * links, every fact Mu News has, its topics, the websites its articles come
 * from, and how Mu News gets them.
 */
export function PublicationAboutScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PublisherAbout'>) {
  const {t: l} = useLingui()
  return (
    <PublicationSubPage
      publisherRef={route.params.publisher}
      testID="publicationAboutPage"
      title={publisher => l`About ${publisher.name}`}>
      {publication => <AboutBody publication={publication} />}
    </PublicationSubPage>
  )
}

function AboutBody({publication}: {publication: PublicationContext}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtTablet} = useBreakpoints()
  const opts = useModerationOpts()
  const {publisher, profile, outlet, readable, hidden} = publication
  const description = profile?.description?.trim()
  const topics = publicationTopics(publisher.themes)
  const domains = outlet?.domains?.length
    ? outlet.domains
    : publisher.domain
      ? [publisher.domain]
      : []
  const accounts = (outlet?.sources?.accounts ?? []).filter(
    account => account !== publisher.did,
  ).length

  const main = (
    <View style={[a.gap_5xl, gtTablet && a.flex_1]}>
      {readable && description && (
        <Text
          emoji
          selectable
          style={[a.text_lg, a.leading_relaxed, t.atoms.text]}>
          {description}
        </Text>
      )}
      {readable && topics.length > 0 && (
        <View>
          <SectionHeading
            title={l({message: 'Topics', context: 'publication about page'})}
            description={l`What they cover now, with the stories they have an article in. Each opens their page for it.`}
          />
          <TopicChips
            id={publisher.id}
            name={publisher.name}
            topics={topics}
            counts
          />
        </View>
      )}
      {domains.length > 0 && (
        <View>
          <SectionHeading
            title={l({
              message: 'Where their articles come from',
              context: 'publication about page',
            })}
          />
          <View style={[a.gap_sm]}>
            {domains.map(domain => (
              <View key={domain} style={[a.flex_row]}>
                <InlineLinkText
                  to={`https://${domain}`}
                  label={l`Visit ${domain}`}
                  disableMismatchWarning
                  style={[a.text_md, a.font_semi_bold]}>
                  {domain}
                </InlineLinkText>
              </View>
            ))}
          </View>
        </View>
      )}
      <View>
        <SectionHeading
          title={l({
            message: 'How Mu News gets their articles',
            context: 'publication about page',
          })}
        />
        <View style={[a.gap_md]}>
          <Text style={[a.text_md, a.leading_relaxed, t.atoms.text]}>
            <Trans>
              Mu News reads {publisher.name}’s articles from the feeds on their
              website as they publish them, puts them with other publications’
              articles on the same story, and finds the posts on Mu Social that
              talk about them.
            </Trans>
          </Text>
          {accounts > 0 && (
            <Text style={[a.text_md, a.leading_relaxed, t.atoms.text]}>
              {plural(accounts, {
                one: 'It also follows # account of their journalists and desks.',
                other:
                  'It also follows # accounts of their journalists and desks.',
              })}
            </Text>
          )}
          <Text style={[a.text_md, a.leading_relaxed, t.atoms.text]}>
            <Trans>
              {publisher.name} doesn’t choose what shows here: the same rules
              apply to every publication.
            </Trans>
          </Text>
        </View>
      </View>
    </View>
  )

  const side = (
    <View style={[a.gap_xl, gtTablet && {width: 380}]}>
      <PublicationActions
        id={publisher.id}
        name={publisher.name}
        profile={profile}
        moderationOpts={opts}
        hidden={hidden.hidden}
        canHide={hidden.canHide}
        onHide={hidden.set}
      />
      <Facts publication={publication} />
    </View>
  )

  return gtTablet ? (
    <View style={[a.flex_row, a.align_start, {gap: 64}]}>
      {main}
      {side}
    </View>
  ) : (
    <View style={[a.gap_5xl]}>
      {side}
      {main}
    </View>
  )
}

/** Every fact Mu News has about them, as a list of label and value. */
function Facts({publication}: {publication: PublicationContext}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  const kindName = usePublicationKindName()
  const {publisher, profile, readable} = publication
  const week = usePublicationWeekQuery({slug: publisher.id, enabled: readable})
  const weekly = useKeptWeeklyCount(
    publisher.id,
    week.data
      ? weeklyArticles({
          articles: week.data.articles,
          complete: week.data.articlesComplete,
          now: week.data.readAt,
        })
      : undefined,
  )
  const issuers = (profile?.verification?.verifications ?? [])
    .filter(verification => verification.isValid)
    .map(verification => verification.issuer)
  const {data: verifiers} = useProfilesQuery({handles: issuers})
  const country = publisher.country?.toUpperCase()

  const rows: {label: string; value: string}[] = []
  if (country) {
    rows.push({
      label: l({message: 'Country', context: 'publication fact'}),
      value: `${countryFlag(country)} ${regionName(country, i18n.locale)}`,
    })
  }
  if (publisher.language) {
    rows.push({
      label: l({message: 'Language', context: 'publication fact'}),
      value: codeToLanguageName(publisher.language, i18n.locale),
    })
  }
  if (publisher.kind) {
    rows.push({
      label: l({message: 'Kind', context: 'publication fact'}),
      value: kindName(publicationKind(publisher)),
    })
  }
  if (weekly && weekly.count > 0) {
    const count = roundCount(weekly.count)
    rows.push({
      label: l({message: 'Publishes', context: 'publication fact'}),
      value: weekly.atLeast
        ? l`More than ${count} articles a week`
        : weekly.count < 20
          ? plural(count, {
              one: '# article a week',
              other: '# articles a week',
            })
          : l`About ${count} articles a week`,
    })
  }
  if (profile?.followersCount != null) {
    rows.push({
      label: l({message: 'Followers', context: 'publication fact'}),
      value: formatCount(i18n, profile.followersCount),
    })
  }
  if (profile?.createdAt) {
    rows.push({
      label: l({message: 'On Mu Social since', context: 'publication fact'}),
      value: i18n.date(new Date(profile.createdAt), {
        month: 'long',
        year: 'numeric',
      }),
    })
  }
  if (verifiers?.profiles.length) {
    rows.push({
      label: l({message: 'Verified by', context: 'publication fact'}),
      value: verifiers.profiles
        .map(verifier =>
          sanitizeDisplayName(verifier.displayName || verifier.handle),
        )
        .join(', '),
    })
  }
  if (profile) {
    rows.push({
      label: l({message: 'Handle', context: 'publication fact'}),
      value: sanitizeHandle(profile.handle, '@'),
    })
  }

  return (
    <View
      testID="publicationAboutFacts"
      style={[
        a.overflow_hidden,
        {borderRadius: 14, backgroundColor: surfaces.card},
      ]}>
      {rows.map((row, index) => (
        <View
          key={row.label}
          style={[
            a.flex_row,
            a.gap_md,
            a.px_lg,
            a.py_md,
            index > 0 && {
              borderTopWidth: 1,
              borderColor: t.atoms.border_contrast_low.borderColor,
            },
          ]}>
          <Text
            style={[
              a.text_sm,
              a.leading_snug,
              t.atoms.text_contrast_medium,
              {width: 132},
            ]}>
            {row.label}
          </Text>
          <Text
            emoji
            style={[a.flex_1, a.text_sm, a.leading_snug, a.font_semi_bold]}>
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  )
}
