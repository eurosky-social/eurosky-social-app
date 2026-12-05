import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Check_Stroke2_Corner0_Rounded as CheckIcon} from '#/components/icons/Check'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import * as Layout from '#/components/Layout'
import {InlineLinkText} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {CATALOGUE} from './catalogue'
import {Artwork} from './components/Artwork'
import {ConsentGate} from './components/ConsentGate'
import {EpisodeRow} from './components/EpisodeRow'
import {follow, unfollow, useIsFollowing} from './library'
import {normalizeFeedUrl, NotAPodcastFeedError} from './parse'
import {MINI_PLAYER_ROOM} from './PodcastsScreen'
import {ShowNotListedError, toTrack, usePodcastFeedQuery} from './queries'
import {type PodcastFeed} from './types'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'PodcastShow'>

/** Rows from the top that look up their number of comments. */
const COUNTED_ROWS = 10

/** Episodes drawn at first, and added by each press of "Show more". */
const PAGE = 30

/**
 * One show: what it is, a follow button, and its newest episodes. The show is
 * named by its feed address in the page's own address, so a link to it works
 * for anyone, whether or not mu has seen the show before.
 */
export function PodcastShowScreen({route}: Props) {
  const feedUrl = normalizeFeedUrl(route.params?.feed ?? '') ?? ''
  return (
    <ConsentGate>
      <PodcastShow key={feedUrl} feedUrl={feedUrl} />
    </ConsentGate>
  )
}

function PodcastShow({feedUrl}: {feedUrl: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {data, isLoading, error, refetch, isRefetching} = usePodcastFeedQuery({
    feedUrl,
  })
  const [shown, setShown] = useState(PAGE)
  // What the starter shelf knows, to name the page while the feed loads.
  const known = CATALOGUE.find(show => show.feedUrl === feedUrl)

  return (
    <Layout.Screen testID="podcastShowScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            {data?.show.title ?? known?.title ?? <Trans>Podcast</Trans>}
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>

      <Layout.Content>
        {!feedUrl ? (
          <MessageText>
            <Trans>This link does not name a podcast feed.</Trans>
          </MessageText>
        ) : isLoading ? (
          <View style={[a.align_center, a.py_5xl]}>
            <Loader size="xl" />
          </View>
        ) : error || !data ? (
          <View style={[a.align_center, a.gap_md]}>
            <MessageText>
              {error instanceof ShowNotListedError ? (
                <Trans>
                  mu shows podcasts that are listed on Apple Podcasts, and this
                  one is not, or could not be matched to its listing.
                </Trans>
              ) : error instanceof NotAPodcastFeedError ? (
                <Trans>
                  This address answers, but not with a podcast feed. Look for a
                  link named RSS on the show’s website.
                </Trans>
              ) : (
                <Trans>
                  This show’s feed could not be reached. Its publisher may be
                  having trouble, or the address may have changed.
                </Trans>
              )}
            </MessageText>
            <Button
              label={l`Try again`}
              size="small"
              color="secondary"
              disabled={isRefetching}
              onPress={() => void refetch()}>
              <ButtonText>
                <Trans>Try again</Trans>
              </ButtonText>
            </Button>
          </View>
        ) : (
          <>
            <ShowHeader feed={data} />
            {data.episodes.length === 0 ? (
              <MessageText>
                <Trans>This show has no episodes yet.</Trans>
              </MessageText>
            ) : (
              <View style={[a.border_t, t.atoms.border_contrast_low]}>
                {data.episodes.slice(0, shown).map((episode, i) => (
                  <EpisodeRow
                    key={episode.id}
                    track={toTrack(episode, data)}
                    countComments={i < COUNTED_ROWS}
                  />
                ))}
              </View>
            )}
            {data.episodes.length > shown && (
              <View style={[a.align_center, a.py_lg]}>
                <Button
                  label={l`Show more episodes`}
                  size="small"
                  color="secondary"
                  onPress={() => setShown(n => n + PAGE)}>
                  <ButtonText>
                    <Trans>Show more</Trans>
                  </ButtonText>
                </Button>
              </View>
            )}
          </>
        )}
        <View style={{height: MINI_PLAYER_ROOM}} />
      </Layout.Content>
    </Layout.Screen>
  )
}

function ShowHeader({feed}: {feed: PodcastFeed}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {show} = feed
  const following = useIsFollowing(show.feedUrl)
  const [expanded, setExpanded] = useState(false)

  return (
    <View style={[a.gap_md, a.px_lg, a.py_lg]}>
      <View style={[a.flex_row, a.gap_md]}>
        <Artwork uri={show.imageUrl} size={112} radius={10} />
        <View style={[a.flex_1, a.gap_xs, a.justify_center]}>
          <Text emoji style={[a.text_xl, a.font_bold, a.leading_snug]}>
            {show.title}
          </Text>
          {show.author && (
            <Text emoji style={[a.text_md, t.atoms.text_contrast_medium]}>
              {show.author}
            </Text>
          )}
          <View style={[a.flex_row, a.pt_xs]}>
            <Button
              label={
                following ? l`Unfollow ${show.title}` : l`Follow ${show.title}`
              }
              size="small"
              color={following ? 'secondary' : 'primary'}
              onPress={() =>
                following ? unfollow(show.feedUrl) : follow(show)
              }>
              <ButtonIcon icon={following ? CheckIcon : PlusIcon} />
              <ButtonText>
                {following ? <Trans>Following</Trans> : <Trans>Follow</Trans>}
              </ButtonText>
            </Button>
          </View>
        </View>
      </View>

      {show.description && (
        <Text
          emoji
          numberOfLines={expanded ? undefined : 3}
          onPress={() => setExpanded(e => !e)}
          style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
          {show.description}
        </Text>
      )}

      {show.link && (
        <InlineLinkText
          to={show.link}
          label={l`Visit the website of ${show.title}`}
          style={[a.text_sm]}>
          <Trans>Show website</Trans>
        </InlineLinkText>
      )}
    </View>
  )
}

function MessageText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.text_md,
        a.leading_snug,
        a.text_center,
        a.px_xl,
        a.py_2xl,
        t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}
