import {useState} from 'react'
import {View} from 'react-native'
import {moderateProfile} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useInitialNumToRender} from '#/lib/hooks/useInitialNumToRender'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {useApplyProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {Pager} from '#/view/com/pager/Pager'
import {TabBar} from '#/view/com/pager/TabBar'
import {ProfileCardWithFollowBtn} from '#/view/com/profile/ProfileCard'
import {List} from '#/view/com/util/List'
import {atoms as a, web} from '#/alf'
import * as Layout from '#/components/Layout'
import {ListFooter, ListMaybePlaceholder} from '#/components/Lists'
import {type app} from '#/lexicons'
import {EventGate} from './components/EventGate'
import {useEventRsvpsQuery} from './queries'
import {RSVP_GOING, RSVP_INTERESTED} from './rsvp'
import {type EventData} from './types'
import {useFillEmptyList} from './useFillEmptyList'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'EventRsvps'>

const TABS = [RSVP_GOING, RSVP_INTERESTED] as const
type Tab = (typeof TABS)[number]

/**
 * The people who RSVP'd to an event, in a “Going” and an “Interested” tab,
 * like a post's “Liked by” screen. `?tab=interested` opens the second tab.
 */
export function EventRsvpsScreen({route}: Props) {
  const {name, rkey, tab} = route.params

  return (
    <Layout.Screen testID="eventRsvpsScreen">
      <EventGate actor={name} rkey={rkey} header={<Header />}>
        {({event, parsed}) => (
          <EventRsvpsPager
            event={event}
            name={parsed.name}
            initialTab={tab === 'interested' ? RSVP_INTERESTED : RSVP_GOING}
          />
        )}
      </EventGate>
    </Layout.Screen>
  )
}

function Header({
  name,
  noBottomBorder,
}: {
  name?: string
  noBottomBorder?: boolean
}) {
  return (
    <Layout.Header.Outer noBottomBorder={noBottomBorder}>
      <Layout.Header.BackButton />
      <Layout.Header.Content>
        <Layout.Header.TitleText>
          <Trans comment="Title of the list of people who RSVP’d to an event">
            RSVPs
          </Trans>
        </Layout.Header.TitleText>
        {name && (
          <Layout.Header.SubtitleText>{name}</Layout.Header.SubtitleText>
        )}
      </Layout.Header.Content>
      <Layout.Header.Slot />
    </Layout.Header.Outer>
  )
}

function EventRsvpsPager({
  event,
  name,
  initialTab,
}: {
  event: EventData
  name: string
  initialTab: Tab
}) {
  const {t: l, i18n} = useLingui()
  const initialPage = TABS.indexOf(initialTab)
  const [activePage, setActivePage] = useState(initialPage)

  const formatCount = (count = 0) =>
    i18n.number(count, {notation: 'compact', maximumFractionDigits: 1})
  const tabLabels: Record<Tab, string> = {
    [RSVP_GOING]: event.counted
      ? l({
          message: `Going (${formatCount(event.rsvpsGoingCount)})`,
          comment:
            'Tab listing the people going to an event, followed by how many there are',
        })
      : l({
          message: 'Going',
          comment: 'Tab listing the people going to an event',
        }),
    [RSVP_INTERESTED]: event.counted
      ? l({
          message: `Interested (${formatCount(event.rsvpsInterestedCount)})`,
          comment:
            'Tab listing the people interested in an event, followed by how many there are',
        })
      : l({
          message: 'Interested',
          comment: 'Tab listing the people interested in an event',
        }),
  }

  return (
    <Pager
      initialPage={initialPage}
      onPageSelected={setActivePage}
      renderTabBar={props => (
        <Layout.Center style={[a.z_10, web([a.sticky, {top: 0}])]}>
          <Header name={name} noBottomBorder />
          <TabBar items={TABS.map(status => tabLabels[status])} {...props} />
        </Layout.Center>
      )}>
      {TABS.map((status, i) => (
        <View key={status}>
          <EventRsvpsTab
            eventUri={event.uri}
            status={status}
            active={activePage === i}
          />
        </View>
      ))}
    </Pager>
  )
}

type Profile = app.bsky.actor.defs.ProfileViewDetailed

function EventRsvpsTab({
  eventUri,
  status,
  active,
}: {
  eventUri: string
  status: Tab
  active: boolean
}) {
  const {t: l} = useLingui()
  const initialNumToRender = useInitialNumToRender()
  const moderationOpts = useModerationOpts()
  const applyProfileShadow = useApplyProfileShadow()
  const [isPTRing, setIsPTRing] = useState(false)
  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
    refetch,
  } = useEventRsvpsQuery({uri: eventUri, status, enabled: active})

  /*
   * People can hold several RSVP records, so the same person can come back on
   * a later page. Accounts the viewer blocks, mutes or is blocked by are left
   * out, as in any other list of people.
   */
  const seen = new Set<string>()
  const profiles = (data?.pages.flatMap(page => page.profiles) ?? [])
    .map(applyProfileShadow)
    .filter(profile => {
      if (seen.has(profile.did)) return false
      seen.add(profile.did)
      return (
        !moderationOpts ||
        !moderateProfile(profile, moderationOpts).ui('profileList').filter
      )
    })

  // A page can come back with nobody left to show.
  const isStuck = useFillEmptyList(
    {
      isEmpty: profiles.length === 0,
      hasNextPage,
      isFetching: isFetchingNextPage,
      hasError: !!error,
      pageParams: data?.pageParams ?? [],
    },
    fetchNextPage,
  )

  const onRefresh = async () => {
    setIsPTRing(true)
    try {
      await refetch()
    } finally {
      setIsPTRing(false)
    }
  }

  const onEndReached = () => {
    if (isFetchingNextPage || !hasNextPage || error) return
    void fetchNextPage()
  }

  if (profiles.length < 1) {
    return (
      <ListMaybePlaceholder
        isLoading={isLoading || !data || isStuck || isFetchingNextPage}
        isError={!!error}
        emptyType="results"
        emptyTitle={
          status === RSVP_GOING
            ? l`Nobody is going yet`
            : l`Nobody is interested yet`
        }
        emptyMessage=""
        errorMessage={cleanError(error)}
        // Only offer the buttons on errors, not on an empty list.
        onRetry={error ? refetch : undefined}
        hideBackButton={!error}
        sideBorders={false}
        topBorder={false}
      />
    )
  }

  return (
    <List
      data={profiles}
      renderItem={({item, index}: {item: Profile; index: number}) => (
        <ProfileCardWithFollowBtn profile={item} noBorder={index === 0} />
      )}
      keyExtractor={(item: Profile) => item.did}
      refreshing={isPTRing}
      onRefresh={() => void onRefresh()}
      onEndReached={onEndReached}
      onEndReachedThreshold={4}
      ListFooterComponent={
        <ListFooter
          isFetchingNextPage={isFetchingNextPage}
          error={cleanError(error)}
          onRetry={fetchNextPage}
        />
      }
      /*
       * No desktopFixedHeight: its viewport-high minimum keeps the list's
       * height from changing while short pages load, and the web List only
       * re-checks onEndReached when its height changes.
       */
      initialNumToRender={initialNumToRender}
      windowSize={11}
      sideBorders={false}
    />
  )
}
