import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {useSession} from '#/state/session'
import {atoms as a} from '#/alf'
import * as Layout from '#/components/Layout'
import {SectionStack, useNewsSurfaces} from '#/components/news/section'
import {AccountBlock} from './components/AccountBlock'
import {PEOPLE_SHOWN, PeopleBlock} from './components/PeopleBlock'
import {
  FollowedPublications,
  HiddenPublications,
} from './components/PublicationBlocks'
import {RecentlyReadBlock} from './components/RecentlyReadBlock'
import {SavedBlock} from './components/SavedBlock'
import {YouHeader} from './components/YouHeader'
import {YourNewsBlock} from './components/YourNewsBlock'
import {useYourPeople, useYourPublications} from './data'

/**
 * The reader's own page in Mu News (EUR-765). Not a profile: no one else
 * sees it, and it shows none of their Bluesky posts. Their name and card,
 * then what they follow, what they saved and read, what their news is made
 * from, what they hid, and their account. One page of sections that ends.
 */
export function YouScreen() {
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const surfaces = useNewsSurfaces()
  const opts = useModerationOpts()
  const profile = useProfileQuery({did: currentAccount?.did})
  const publications = useYourPublications()
  const people = useYourPeople({max: PEOPLE_SHOWN})
  useSetTitle(l({message: 'You', context: "news app: the reader's own page"}))

  return (
    <YouFrame testID="youScreen" background={surfaces.page}>
      <YouHeader
        profile={profile.data}
        handle={currentAccount?.handle ?? ''}
        opts={opts}
      />
      <FollowedPublications data={publications} />
      <SavedBlock />
      <RecentlyReadBlock />
      <YourNewsBlock />
      <PeopleBlock data={people} />
      <HiddenPublications data={publications} />
      <AccountBlock />
    </YouFrame>
  )
}

/** The page around You and its See all pages: the news page column. */
export function YouFrame({
  children,
  testID,
  background,
}: {
  children: React.ReactNode
  testID: string
  background: string
}) {
  return (
    <Layout.Screen
      testID={testID}
      noCenterBorders
      style={{backgroundColor: background}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: background}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID={`${testID}-sections`}>{children}</SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}
