import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {NoticePanel} from '#/screens/Publisher/components/PublicationParts'
import {useYourPublications} from '#/screens/You/data'
import {atoms as a, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {SectionStack, useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {useNewsPreferences} from '#/features/newsPreferences'
import {
  useExcludedPublications,
  useExcludedPublicationsLoading,
} from '#/features/newsPreferences/excluded'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {publicationHref} from '#/features/publication/usePublication'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {regionName} from '#/features/stories/components/StoryStats'
import {localPlaces, placePublishers} from './latest'
import {LatestSection} from './LatestSection'
import {type NewsTab, NewsTabs} from './Tabs'

/**
 * Local: the newest articles and videos from publications in the reader's
 * places, a section a place, their home first. Not ranked: newest first.
 */
export function NewsLocalScreen() {
  const {t: l, i18n} = useLingui()
  const {preferences} = useNewsPreferences()
  const languages = useNewsLanguages()
  const registry = usePublisherRegistry()
  /* Publications unticked in Mu Social stay off Local, as off Latest. */
  const excluded = useExcludedPublications()
  const excludedLoading = useExcludedPublicationsLoading()
  useSetTitle(l({message: 'Local news', context: 'news page tab title'}))

  const places = localPlaces(preferences).map(country => ({
    country,
    name: regionName(country, i18n.locale),
    dids: placePublishers(
      registry.publishers,
      country,
      languages,
      excluded,
    ).map(publisher => publisher.did),
  }))
  const unreadable = places.filter(place => place.dids.length === 0)
  const unreadableNames = unreadable.map(place => place.name).join(', ')

  return (
    <NewsFrame
      tab="local"
      testID="newsLocalScreen"
      description={l`The latest from publications in your places, newest first.`}>
      {registry.pending || excludedLoading ? (
        <Waiting />
      ) : places.length === 0 ? (
        <NoticePanel
          testID="newsLocalNoPlaces"
          title={l`Choose your places`}
          body={l`Add the countries you follow, and the latest from their publications shows here.`}>
          <SettingsLink />
        </NoticePanel>
      ) : (
        <>
          {places.map(
            place =>
              place.dids.length > 0 && (
                <LatestSection
                  key={place.country}
                  testID={`newsLocal-${place.country}`}
                  title={place.name}
                  dids={place.dids}
                />
              ),
          )}
          {unreadable.length > 0 && (
            <NoticePanel
              testID="newsLocalUnreadable"
              title={
                unreadable.length === places.length
                  ? l`Nothing from your places in your languages yet`
                  : l`Some places have nothing in your languages`
              }
              body={l`No publication from ${unreadableNames} writes in a language you read. You can add languages in your news preferences.`}>
              <SettingsLink />
            </NoticePanel>
          )}
        </>
      )}
    </NewsFrame>
  )
}

/**
 * Following: the newest articles and videos from the publications the
 * reader follows, a section a publication, the newest follows first.
 */
export function NewsFollowingScreen() {
  const {t: l} = useLingui()
  const t = useTheme()
  const publications = useYourPublications()
  useSetTitle(l({message: 'Following', context: 'news page tab title'}))

  return (
    <NewsFrame
      tab="following"
      testID="newsFollowingScreen"
      description={l`The latest from the publications you follow, newest first.`}>
      {publications.isPending ? (
        <Waiting />
      ) : publications.followed.length === 0 ? (
        <NoticePanel
          testID="newsFollowingNone"
          title={l`Follow publications to see their latest here`}
          body={l`Their newest articles and videos show here as they publish them.`}>
          <Link
            to="/publications"
            label={l`Find publications`}
            style={[a.self_start, a.py_sm]}>
            <Text style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
              <Trans>Find publications</Trans>
            </Text>
          </Link>
        </NoticePanel>
      ) : (
        publications.followed.map(publisher => (
          <LatestSection
            key={publisher.did}
            testID={`newsFollowing-${publisher.id}`}
            title={publisher.name}
            dids={[publisher.did]}
            showSource={false}
            action={{
              text: l({message: 'All articles', context: 'news page'}),
              label: l`All articles from ${publisher.name}`,
              to: publicationHref(publisher.id, 'articles'),
            }}
          />
        ))
      )}
    </NewsFrame>
  )
}

/** The News page around a tab: its header, the tabs, then the tab's sections. */
export function NewsFrame({
  tab,
  description,
  testID,
  children,
}: {
  tab: NewsTab
  description: string
  testID: string
  children: React.ReactNode
}) {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  return (
    <Layout.Screen
      testID={testID}
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID={`${testID}-sections`}>
          <PageHeader
            title={l({
              message: 'News',
              context: 'news app navigation: the big news stories',
            })}
            description={description}>
            <NewsTabs active={tab} />
          </PageHeader>
          {children}
        </SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}

function Waiting() {
  return (
    <View style={[a.py_2xl, a.align_center]}>
      <Loader size="lg" />
    </View>
  )
}

function SettingsLink() {
  const {t: l} = useLingui()
  const t = useTheme()
  return (
    <Link
      to="/settings/today"
      label={l`Open news preferences`}
      style={[a.self_start, a.py_sm]}>
      <Text style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
        <Trans>News preferences</Trans>
      </Text>
    </Link>
  )
}
