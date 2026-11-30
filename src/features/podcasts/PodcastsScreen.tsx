import {useEffect, useState} from 'react'
import {ScrollView, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import {ChainLink_Stroke2_Corner0_Rounded as LinkIcon} from '#/components/icons/ChainLink'
import {Check_Stroke2_Corner0_Rounded as CheckIcon} from '#/components/icons/Check'
import {MagnifyingGlass_Stroke2_Corner0_Rounded as SearchIcon} from '#/components/icons/MagnifyingGlass'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {SettingsGear2_Stroke2_Corner0_Rounded as SettingsIcon} from '#/components/icons/SettingsGear2'
import * as Layout from '#/components/Layout'
import {InlineLinkText, Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {CATALOGUE} from './catalogue'
import {Artwork} from './components/Artwork'
import {ConsentGate} from './components/ConsentGate'
import {EpisodeRow} from './components/EpisodeRow'
import {PlaybackSettingsDialog} from './components/PlaybackSettingsDialog'
import {MIN_SEARCH_LENGTH, usePodcastSearchQuery} from './directory'
import {
  follow,
  unfollow,
  useAllProgress,
  useIsFollowing,
  usePodcastSubscriptions,
  useRecentTracks,
} from './library'
import {normalizeFeedUrl, parseOpml} from './parse'
import {useLatestEpisodesQuery} from './queries'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'Podcasts'>

/** Episodes shown under "Continue listening". */
const CONTINUE_COUNT = 4
/** Milliseconds of quiet typing before a search is sent. */
const SEARCH_DELAY = 350
/** Room at the foot of the page for the mini-player. */
export const MINI_PLAYER_ROOM = 96

/** The address of a show's page. */
export function showHref(feedUrl: string): string {
  return `/podcasts/show?feed=${encodeURIComponent(feedUrl)}`
}

/**
 * The podcast player's home: a search box, what the listener was in the
 * middle of, the shows they follow and their newest episodes, a starter
 * shelf, and a box to add any show by its feed address.
 */
export function PodcastsScreen({navigation}: Props) {
  return (
    <ConsentGate>
      <PodcastsHome
        onOpenShow={feedUrl =>
          navigation.navigate('PodcastShow', {feed: feedUrl})
        }
      />
    </ConsentGate>
  )
}

function PodcastsHome({onOpenShow}: {onOpenShow: (feedUrl: string) => void}) {
  const {t: l} = useLingui()
  const settingsControl = useDialogControl()
  const subscriptions = usePodcastSubscriptions()
  const recent = useRecentTracks()
  const progress = useAllProgress()
  const [search, setSearch] = useState('')
  const searching = search.trim().length >= MIN_SEARCH_LENGTH

  const unfinished = recent
    .filter(track => !progress[track.id]?.played)
    .slice(0, CONTINUE_COUNT)

  const followed = new Set(subscriptions.map(s => s.feedUrl))
  const shelf = CATALOGUE.filter(show => !followed.has(show.feedUrl))

  return (
    <Layout.Screen testID="podcastsScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Podcasts</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot>
          <Button
            label={l`Playback settings`}
            size="small"
            variant="ghost"
            color="secondary"
            shape="round"
            onPress={() => settingsControl.open()}>
            <ButtonIcon icon={SettingsIcon} size="md" />
          </Button>
        </Layout.Header.Slot>
      </Layout.Header.Outer>

      <Layout.Content keyboardShouldPersistTaps="handled">
        <View style={[a.px_lg, a.pt_md]}>
          <TextField.Root>
            <TextField.Icon icon={SearchIcon} />
            <TextField.Input
              label={l`Search for podcasts`}
              placeholder={l`Search for podcasts`}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          </TextField.Root>
        </View>

        {searching ? (
          <SearchResults term={search} />
        ) : (
          <>
            {unfinished.length > 0 && (
              <Section title={l`Continue listening`}>
                {unfinished.map(track => (
                  <EpisodeRow
                    key={track.id}
                    track={track}
                    showName
                    showArtwork
                    inHistory
                  />
                ))}
              </Section>
            )}

            {subscriptions.length > 0 && (
              <Section title={l`Your shows`}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={[a.gap_md, a.px_lg, a.pb_md]}>
                  {subscriptions.map(show => (
                    <Link
                      key={show.feedUrl}
                      to={showHref(show.feedUrl)}
                      label={show.title}
                      style={[a.flex_col, a.gap_xs, {width: 104}]}>
                      <Artwork uri={show.imageUrl} size={104} />
                      <Text
                        emoji
                        numberOfLines={2}
                        style={[a.text_sm, a.font_semi_bold, a.leading_snug]}>
                        {show.title}
                      </Text>
                    </Link>
                  ))}
                </ScrollView>
              </Section>
            )}

            {subscriptions.length > 0 && (
              <LatestEpisodes feedUrls={subscriptions.map(s => s.feedUrl)} />
            )}

            {shelf.length > 0 && (
              <Section
                title={
                  subscriptions.length > 0
                    ? l`More to try`
                    : l`Shows to start with`
                }>
                {shelf.map(show => (
                  <ShowRow
                    key={show.feedUrl}
                    show={{...show, author: show.publisher}}
                  />
                ))}
              </Section>
            )}

            <AddShow onOpenShow={onOpenShow} />
          </>
        )}

        <View style={{height: MINI_PLAYER_ROOM}} />
      </Layout.Content>

      <PlaybackSettingsDialog control={settingsControl} />
    </Layout.Screen>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <View style={[a.pt_lg]}>
      <Text style={[a.text_lg, a.font_bold, a.px_lg, a.pb_sm]}>{title}</Text>
      {children}
    </View>
  )
}

function LatestEpisodes({feedUrls}: {feedUrls: string[]}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {tracks, isLoading} = useLatestEpisodesQuery({feedUrls})

  return (
    <Section title={l`Latest episodes`}>
      {tracks.map(track => (
        <EpisodeRow key={track.id} track={track} showName showArtwork />
      ))}
      {isLoading && (
        <View style={[a.align_center, a.py_lg]}>
          <Loader size="lg" />
        </View>
      )}
      {!isLoading && tracks.length === 0 && (
        <Text
          style={[a.text_md, a.px_lg, a.py_sm, t.atoms.text_contrast_medium]}>
          <Trans>Your shows could not be reached just now.</Trans>
        </Text>
      )}
    </Section>
  )
}

/**
 * Shows matching what was typed, from the podcast directory. The search waits
 * for a pause in typing, so each letter is not its own request.
 */
function SearchResults({term}: {term: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [settled, setSettled] = useState(term)

  useEffect(() => {
    const timeout = setTimeout(() => setSettled(term), SEARCH_DELAY)
    return () => clearTimeout(timeout)
  }, [term])

  const {data, isFetching, isError} = usePodcastSearchQuery({term: settled})
  const waiting = isFetching || settled !== term
  const shows = data?.shows

  return (
    <Section title={l`Results`}>
      {shows?.map(show => (
        <ShowRow key={show.feedUrl} show={show} />
      ))}
      {waiting && !shows?.length ? (
        <View style={[a.align_center, a.py_lg]}>
          <Loader size="lg" />
        </View>
      ) : isError ? (
        <Text
          style={[a.text_md, a.px_lg, a.py_sm, t.atoms.text_contrast_medium]}>
          <Trans>
            Search is not available just now. Try again in a moment.
          </Trans>
        </Text>
      ) : shows?.length === 0 ? (
        <Text
          style={[a.text_md, a.px_lg, a.py_sm, t.atoms.text_contrast_medium]}>
          <Trans>
            No shows found. If you know the show’s feed address, clear the
            search and paste it under “Add a show”.
          </Trans>
        </Text>
      ) : null}
      {data?.source === 'podcastindex' && shows && shows.length > 0 && (
        <Text
          style={[a.text_xs, a.px_lg, a.pt_sm, t.atoms.text_contrast_medium]}>
          <Trans>
            Search results from{' '}
            <InlineLinkText
              to="https://podcastindex.org"
              label={l`Podcast Index website`}
              style={[a.text_xs]}>
              Podcast Index
            </InlineLinkText>
          </Trans>
        </Text>
      )}
    </Section>
  )
}

function ShowRow({
  show,
}: {
  show: {
    feedUrl: string
    title: string
    author?: string
    imageUrl?: string
    language?: string
  }
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const following = useIsFollowing(show.feedUrl)
  const detail = [show.author, show.language?.slice(0, 2).toUpperCase()]
    .filter(Boolean)
    .join(' \u00b7 ')

  return (
    <View style={[a.flex_row, a.align_center, a.gap_md, a.px_lg, a.py_sm]}>
      <Link
        to={showHref(show.feedUrl)}
        label={show.title}
        style={[a.flex_1, a.flex_row, a.align_center, a.gap_md]}>
        <Artwork uri={show.imageUrl} size={56} />
        <View style={[a.flex_1, a.gap_2xs]}>
          <Text emoji numberOfLines={1} style={[a.text_md, a.font_semi_bold]}>
            {show.title}
          </Text>
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {detail}
          </Text>
        </View>
      </Link>
      <Button
        label={following ? l`Unfollow ${show.title}` : l`Follow ${show.title}`}
        size="small"
        color={following ? 'secondary' : 'primary_subtle'}
        onPress={() =>
          following
            ? unfollow(show.feedUrl)
            : follow({
                feedUrl: show.feedUrl,
                title: show.title,
                author: show.author,
                imageUrl: show.imageUrl,
              })
        }>
        <ButtonIcon icon={following ? CheckIcon : PlusIcon} />
        <ButtonText>
          {following ? <Trans>Following</Trans> : <Trans>Follow</Trans>}
        </ButtonText>
      </Button>
    </View>
  )
}

/**
 * Add any show by the address of its feed. The same box takes the text of an
 * OPML file, which is what other podcast apps export a list of shows as.
 */
function AddShow({onOpenShow}: {onOpenShow: (feedUrl: string) => void}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)

  const submit = () => {
    const text = value.trim()
    if (!text) return

    if (/<outline\b/i.test(text)) {
      const shows = parseOpml(text)
      if (shows.length === 0) {
        setInvalid(true)
        return
      }
      for (const show of shows.reverse()) {
        follow({feedUrl: show.feedUrl, title: show.title || show.feedUrl})
      }
      setValue('')
      const count = shows.length
      Toast.show(l`Following ${count} shows from your file`)
      return
    }

    const feedUrl = normalizeFeedUrl(text)
    if (!feedUrl) {
      setInvalid(true)
      return
    }
    setValue('')
    onOpenShow(feedUrl)
  }

  return (
    <View style={[a.pt_xl, a.px_lg, a.gap_sm]}>
      <Text style={[a.text_lg, a.font_bold]}>
        <Trans>Add a show</Trans>
      </Text>
      <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
        <Trans>
          Paste the address of a show’s RSS feed. Any podcast with a public feed
          works. To bring your shows from another app, paste the contents of its
          OPML export.
        </Trans>
      </Text>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <View style={[a.flex_1]}>
          <TextField.Root isInvalid={invalid}>
            <TextField.Icon icon={LinkIcon} />
            <TextField.Input
              label={l`Feed address`}
              placeholder={l`https://example.eu/feed.xml`}
              value={value}
              onChangeText={text => {
                setValue(text)
                setInvalid(false)
              }}
              onSubmitEditing={submit}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
            />
          </TextField.Root>
        </View>
        <Button
          label={l`Open this show`}
          size="large"
          color="primary"
          disabled={!value.trim()}
          onPress={submit}>
          <ButtonText>
            <Trans>Open</Trans>
          </ButtonText>
        </Button>
      </View>
      {invalid && (
        <Text style={[a.text_sm, {color: t.palette.negative_500}]}>
          <Trans>That does not look like a feed address.</Trans>
        </Text>
      )}
    </View>
  )
}
