import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {useDebouncedValue} from '#/lib/hooks/useDebouncedValue'
import {cleanError} from '#/lib/strings/errors'
import {sanitizeHandle} from '#/lib/strings/handles'
import {useApplyProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {List} from '#/view/com/util/List'
import {atoms as a, useTheme} from '#/alf'
import {SearchInput} from '#/components/forms/SearchInput'
import * as SegmentedControl from '#/components/forms/SegmentedControl'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {ListFooter} from '#/components/Lists'
import {SubtleHover} from '#/components/SubtleHover'
import {Text} from '#/components/Typography'
import * as EventMeta from './components/EventMeta'
import {type EventsDiscoverItem, getEventsDiscoverItems} from './discover'
import {getEventImageUrl, makeEventLink} from './links'
import {
  type EventsDiscoverSort,
  useEventsDiscoverQuery,
  usePrecacheEvent,
} from './queries'
import {useFillEmptyList} from './useFillEmptyList'

/**
 * Discover: upcoming events from the events index, to search and to sort by
 * date or by how many are going. Only routed while the discover flag is on;
 * see `flag.ts`.
 */
export function EventsScreen() {
  const {t: l} = useLingui()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<EventsDiscoverSort>('soonest')
  const debouncedSearch = useDebouncedValue(search, 300)

  return (
    <Layout.Screen testID="eventsScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Events</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Center style={[a.gap_sm, a.px_lg, a.py_sm]}>
        <SearchInput
          label={l`Search events`}
          placeholder={l`Search events`}
          value={search}
          onChangeText={setSearch}
          onClearText={() => setSearch('')}
        />
        <SegmentedControl.Root
          type="tabs"
          size="small"
          label={l`Sort events`}
          value={sort}
          onChange={setSort}>
          <SegmentedControl.Item value="soonest" label={l`Soonest first`}>
            <SegmentedControl.ItemText>
              <Trans comment="Sort order of a list of events: by date, the next one first">
                Soonest
              </Trans>
            </SegmentedControl.ItemText>
          </SegmentedControl.Item>
          <SegmentedControl.Item value="popular" label={l`Most going first`}>
            <SegmentedControl.ItemText>
              <Trans comment="Sort order of a list of events: by how many people are going">
                Most going
              </Trans>
            </SegmentedControl.ItemText>
          </SegmentedControl.Item>
        </SegmentedControl.Root>
      </Layout.Center>
      <EventsList sort={sort} search={debouncedSearch} />
    </Layout.Screen>
  )
}

function EventsList({
  sort,
  search,
}: {
  sort: EventsDiscoverSort
  search: string
}) {
  const t = useTheme()
  const moderationOpts = useModerationOpts()
  const applyProfileShadow = useApplyProfileShadow()
  const [isPTRing, setIsPTRing] = useState(false)
  const {
    data,
    error,
    isLoading,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useEventsDiscoverQuery({sort, search})

  const items =
    data && moderationOpts
      ? getEventsDiscoverItems(
          // Shadowed, so blocking or muting a host here applies at once.
          data.pages.map(page => ({
            ...page,
            hosts: page.hosts.map(applyProfileShadow),
          })),
          moderationOpts,
          new Date(),
        )
      : []

  // Moderation and past events can leave pages with nothing to show.
  const isStuck = useFillEmptyList(
    {
      isEmpty: items.length === 0,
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
    if (hasNextPage && !isFetchingNextPage && !error) void fetchNextPage()
  }

  return (
    <List
      data={items}
      keyExtractor={(item: EventsDiscoverItem) => item.event.uri}
      renderItem={({item}: {item: EventsDiscoverItem}) => (
        <EventListItem item={item} />
      )}
      refreshing={isPTRing}
      onRefresh={() => void onRefresh()}
      onEndReached={onEndReached}
      onEndReachedThreshold={2}
      ListEmptyComponent={
        isLoading || isStuck || error || !moderationOpts ? undefined : (
          <View style={[a.p_xl]}>
            <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
              {search.trim() ? (
                <Trans>No upcoming events match your search.</Trans>
              ) : (
                <Trans>No upcoming events.</Trans>
              )}
            </Text>
          </View>
        )
      }
      ListFooterComponent={
        <ListFooter
          isFetchingNextPage={isLoading || isStuck || isFetchingNextPage}
          error={cleanError(error)}
          // A later page failing shouldn't reload the ones already shown.
          onRetry={() => (data ? fetchNextPage() : refetch())}
        />
      }
      sideBorders={false}
    />
  )
}

const THUMB_SIZE = 72

function EventListItem({item}: {item: EventsDiscoverItem}) {
  const {event, parsed, host, moderation, phase} = item
  const t = useTheme()
  const {t: l} = useLingui()
  const precacheEvent = usePrecacheEvent()
  const image = moderation.ui('banner').blur ? undefined : parsed.image
  const imageUrl =
    image && getEventImageUrl(event.did, image.cid, 'feed_thumbnail')
  const goingCount = event.rsvpsGoingCount ?? 0
  const byline = [
    sanitizeHandle(host.handle, '@'),
    goingCount > 0
      ? plural(goingCount, {one: '# going', other: '# going'})
      : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Link
      to={makeEventLink(event, host.handle)}
      label={l`View event “${parsed.name}”`}
      onPress={() => precacheEvent(event)}
      style={[a.border_b, t.atoms.border_contrast_low]}>
      {({hovered}) => (
        <>
          <SubtleHover hover={hovered} />
          <View style={[a.flex_1, a.flex_row, a.gap_md, a.px_lg, a.py_md]}>
            <View style={[a.flex_1, a.gap_xs]}>
              <EventMeta.Status event={parsed} phase={phase} />
              <Text
                emoji
                numberOfLines={2}
                style={[a.text_md, a.font_bold, a.leading_snug]}>
                {parsed.name}
              </Text>
              <EventMeta.Time event={parsed} />
              <EventMeta.Place event={parsed} />
              <Text
                numberOfLines={1}
                style={[a.text_sm, t.atoms.text_contrast_medium]}>
                {byline}
              </Text>
            </View>
            {image && imageUrl && (
              <Image
                source={{uri: imageUrl}}
                alt={image.alt}
                accessibilityIgnoresInvertColors
                contentFit="cover"
                style={[
                  a.rounded_sm,
                  t.atoms.bg_contrast_25,
                  {width: THUMB_SIZE, height: THUMB_SIZE},
                ]}
              />
            )}
          </View>
        </>
      )}
    </Link>
  )
}
