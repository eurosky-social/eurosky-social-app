import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {useSession} from '#/state/session'
import {atoms as a, useBreakpoints} from '#/alf'
import {Bookmark_Stroke2_Corner0_Rounded as SavedIcon} from '#/components/icons/Bookmark'
import {BuildingComplexPlus_Stroke2_Corner0_Rounded as FollowingIcon} from '#/components/icons/Building'
import {History_Stroke2_Corner0_Rounded as RecentIcon} from '#/components/icons/History'
import * as Layout from '#/components/Layout'
import {SectionStack, useNewsSurfaces} from '#/components/news/section'
import {PageTabs} from '#/components/news/Tabs'
import {FollowingTab} from './components/FollowingTab'
import {RecentTab} from './components/RecentTab'
import {SavedTab} from './components/SavedTab'
import {YouHeader} from './components/YouHeader'

export type YouTab = 'following' | 'saved' | 'recent'

/** Each tab's own address, so a tab can be shared or opened on its own. */
export const YOU_TAB_HREF: Record<YouTab, string> = {
  following: '/you',
  saved: '/you/saved',
  recent: '/you/recent',
}

/** You on its Following tab, at /you. */
export function YouScreen() {
  return <YouPage tab="following" />
}

/** You on its Saved tab, at /you/saved, and at /saved in Mu News. */
export function YouSavedScreen() {
  return <YouPage tab="saved" />
}

/** You on its Recent tab, at /you/recent. */
export function YouRecentScreen() {
  return <YouPage tab="recent" />
}

/**
 * The reader's own page in Mu News (EUR-765). Not a profile: no one else
 * sees it, and it shows none of their Bluesky posts. Their picture and name,
 * the way to their news preferences and to their account in Mu Social, then
 * three tabs: the publications they follow, what they saved, and what they
 * read last. Each tab shows all of it, a page at a time.
 */
function YouPage({tab}: {tab: YouTab}) {
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const surfaces = useNewsSurfaces()
  const opts = useModerationOpts()
  const profile = useProfileQuery({did: currentAccount?.did})
  const {gtMobile} = useBreakpoints()
  useSetTitle(l({message: 'You', context: "news app: the reader's own page"}))

  return (
    <Layout.Screen
      testID="youScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID="youScreen-sections">
          {/* The tab's content belongs to its tab, so it sits close under it. */}
          <View style={{gap: gtMobile ? 32 : 24}}>
            <YouHeader
              profile={profile.data}
              handle={currentAccount?.handle ?? ''}
              opts={opts}
              tabs={
                <PageTabs
                  testID="youTabs"
                  active={tab}
                  tabs={[
                    {
                      id: 'following',
                      to: YOU_TAB_HREF.following,
                      label: l({
                        message: 'Following',
                        context:
                          'You page tab: publications the reader follows',
                      }),
                      icon: FollowingIcon,
                    },
                    {
                      id: 'saved',
                      to: YOU_TAB_HREF.saved,
                      label: l({
                        message: 'Saved',
                        context: 'You page tab: articles saved to read later',
                      }),
                      icon: SavedIcon,
                    },
                    {
                      id: 'recent',
                      to: YOU_TAB_HREF.recent,
                      label: l({
                        message: 'Recent',
                        context: 'You page tab: what the reader read last',
                      }),
                      icon: RecentIcon,
                    },
                  ]}
                />
              }
            />
            {tab === 'following' ? (
              <FollowingTab />
            ) : tab === 'saved' ? (
              <SavedTab />
            ) : (
              <RecentTab />
            )}
          </View>
        </SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}
