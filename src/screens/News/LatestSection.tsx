import {useEffect} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {usePostFeedQuery} from '#/state/queries/post-feed'
import {
  CardRows,
  PageBlock,
} from '#/screens/Publisher/components/PublicationParts'
import {videoColumns} from '#/screens/Publisher/Publication'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {LinkCard} from '#/components/news/LinkCard'
import {Section, SectionHeading} from '#/components/news/section'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {articleModeration} from '#/features/articles/moderation'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {
  articlesFromPublisherFeed,
  isReadableArticle,
} from '#/features/publishers/articles'
import {publisherFeedDescriptor} from '#/features/publishers/feedDescriptor'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {latestItems} from './latest'

/**
 * Articles a section shows: a row with pictures, then headlines. The rest
 * are on the publications' own pages.
 */
const ARTICLES_SHOWN = 9
/** Videos under a section's articles: one row on wide pages. */
const VIDEOS_SHOWN = 4
/** Pages asked for at most to fill a section. */
const MAX_PAGES = 3

/**
 * One section of Local or Following: the newest articles and videos from
 * a set of publications, in the reader's languages only. Articles open on
 * the publication's own site and videos in Videos. A section with nothing
 * the reader can read is left out.
 */
export function LatestSection({
  title,
  dids,
  showSource = true,
  action,
  testID,
}: {
  title: string
  /** The publications' accounts. */
  dids: readonly string[]
  /** Name the publication on each card; off when the section is its own. */
  showSource?: boolean
  action?: {text: string; label: string; to: string}
  testID?: string
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const opts = useModerationOpts()
  const languages = useNewsLanguages()
  const registry = usePublisherRegistry()
  const feed = usePostFeedQuery(publisherFeedDescriptor('articles', dids))
  /*
   * Videos are asked for on their own: among a publication's posts they can
   * be too few to turn up in the first pages.
   */
  const videoFeed = usePostFeedQuery(publisherFeedDescriptor('videos', dids))
  const articles = [feed, videoFeed]
    .flatMap(query =>
      articlesFromPublisherFeed(
        query.data?.pages.flatMap(page => page.slices) ?? [],
        registry,
      ),
    )
    .filter(
      article =>
        !(opts && articleModeration(article, opts).filter) &&
        isReadableArticle(article, languages, registry),
    )
  const {links, videos} = latestItems(articles, did => registry.findByDid(did))

  /* A first page of mostly posts without articles asks for another. */
  const pageCount = feed.data?.pages.length ?? 0
  const wantsMore =
    !feed.isPending &&
    !feed.isError &&
    !feed.isFetchNextPageError &&
    links.length < ARTICLES_SHOWN &&
    pageCount < MAX_PAGES &&
    !!feed.hasNextPage &&
    !feed.isFetchingNextPage
  const {fetchNextPage} = feed
  useEffect(() => {
    if (wantsMore) void fetchNextPage()
  }, [wantsMore, fetchNextPage, pageCount])

  if (feed.isPending) {
    return (
      <View testID={testID && `${testID}-loading`} style={[a.w_full]}>
        <SectionHeading title={title} />
        <View style={[a.py_2xl, a.align_center]}>
          <Loader size="lg" />
        </View>
      </View>
    )
  }
  if (feed.isError && links.length === 0 && videos.length === 0) {
    return (
      <View testID={testID && `${testID}-error`} style={[a.w_full]}>
        <SectionHeading title={title} />
        <View style={[a.flex_row, a.align_center, a.gap_md]}>
          <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
            <Trans>Couldn’t load the latest from here.</Trans>
          </Text>
          <Button
            label={l`Try again`}
            color="secondary"
            size="small"
            onPress={() => void feed.refetch()}>
            <ButtonText>
              <Trans>Try again</Trans>
            </ButtonText>
          </Button>
        </View>
      </View>
    )
  }
  if (links.length === 0 && videos.length === 0) return null

  return (
    <PageBlock testID={testID} title={title} action={action}>
      <View style={[a.w_full, a.gap_xl]}>
        {links.length > 0 && (
          <Section
            layout="mediumRow"
            items={links.slice(0, ARTICLES_SHOWN)}
            keyExtractor={link => link.uri}
            hasPicture={link => !!link.imageUrl}
            renderItem={(link, slot) => (
              <LinkCard article={link} size={slot.size} source={showSource} />
            )}
          />
        )}
        {videos.length > 0 && (
          <CardRows
            items={videos.slice(0, VIDEOS_SHOWN)}
            keyExtractor={video => video.uri}
            columns={videoColumns}
            renderItem={video => <VideoCard video={video.card} />}
          />
        )}
      </View>
    </PageBlock>
  )
}
