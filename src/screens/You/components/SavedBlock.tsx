import {View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {moderatePost} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'

import {makeProfileLink} from '#/lib/routes/links'
import {POST_TOMBSTONE, usePostShadow} from '#/state/cache/post-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useBookmarksQuery} from '#/state/queries/bookmarks/useBookmarksQuery'
import {useAutoPagination} from '#/state/queries/util'
import {atoms as a} from '#/alf'
import {LinkCard} from '#/components/news/LinkCard'
import {OutletAvatarsProvider} from '#/components/news/OutletLogo'
import {SectionListPanel} from '#/components/news/section'
import {BookmarkButton} from '#/components/PostControls/BookmarkButton'
import {articleFromPost} from '#/features/articles/articles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {Block, EmptyLine} from './parts'
import {Loading} from './PublicationBlocks'

/** Saved articles listed on You before See all. */
const SAVED_SHOWN = 10

/**
 * What the reader saved, newest first, as a list: one row each, as the
 * story page lists coverage, up to ten, then See all on the Saved page.
 * Each row's save button removes it, with an undo.
 */
export function SavedBlock() {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  const {pending: registryPending} = usePublisherRegistry()
  const {
    data,
    isLoading,
    isRefetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
  } = useBookmarksQuery()
  const posts = (data?.pages ?? [])
    .flatMap(page => page.bookmarks)
    .flatMap(bookmark =>
      bsky.isType(app.bsky.feed.defs.postView, bookmark.item)
        ? [bookmark.item]
        : [],
    )
  /*
   * Only publications' posts are kept from each page, so a page can come
   * back short: read on until one more than is shown is in, which says
   * whether See all is needed.
   */
  useAutoPagination(
    {
      data,
      isLoading,
      isRefetching,
      isFetchingNextPage,
      hasNextPage: !!hasNextPage && !error,
      fetchNextPage,
    },
    posts.length,
    SAVED_SHOWN + 1,
  )
  const shown = opts ? posts.slice(0, SAVED_SHOWN) : []
  const more = posts.length > SAVED_SHOWN || !!hasNextPage
  return (
    <Block
      testID="youSaved"
      title={l({
        message: 'Saved',
        context: 'You page: articles saved to read later',
      })}
      actions={
        more
          ? [
              {
                to: '/saved',
                label: l`See everything you saved`,
                text: hasNextPage
                  ? l`See all saved`
                  : l`See all ${posts.length}`,
              },
            ]
          : []
      }>
      {shown.length === 0 ? (
        isLoading || registryPending || !opts ? (
          <Loading />
        ) : (
          <EmptyLine
            testID="youSavedEmpty"
            text={l`Nothing saved yet. Save an article to come back to it later.`}
            action={{
              to: '/',
              label: l`Go to Today`,
              text: l({message: 'Go to Today', context: 'You page'}),
            }}
          />
        )
      ) : (
        <OutletAvatarsProvider
          articles={shown.map(post => ({
            outlet: {name: null, did: post.author.did},
          }))}>
          <SectionListPanel testID="youSavedList">
            {shown.map(post =>
              opts && bsky.matches(app.bsky.feed.post, post.record) ? (
                <SavedRow
                  key={post.uri}
                  post={post}
                  record={post.record}
                  moderation={moderatePost(post, opts)}
                />
              ) : null,
            )}
          </SectionListPanel>
        </OutletAvatarsProvider>
      )}
    </Block>
  )
}

/**
 * One saved post as a list row: the link's picture (or the publication's
 * logo), its headline and the publication, leading to the post's page as
 * Saved does, with the save button at the end to remove it.
 */
function SavedRow({
  post,
  record,
  moderation,
}: {
  post: app.bsky.feed.defs.PostView
  record: app.bsky.feed.post.Main
  moderation: ReturnType<typeof moderatePost>
}) {
  const registry = usePublisherRegistry()
  const shadow = usePostShadow(post)
  if (shadow === POST_TOMBSTONE) return null
  const article = articleFromPost({
    _reactKey: post.uri,
    uri: post.uri,
    post,
    record,
    moderation,
  })
  const publisher = registry.findByDid(post.author.did)
  return (
    <View style={[a.flex_row, a.align_center]}>
      <View style={[a.flex_1, {minWidth: 0}]}>
        <LinkCard
          size="list"
          testID={`youSaved-${post.uri}`}
          article={{
            uri: post.uri,
            href: makeProfileLink(
              post.author,
              'post',
              new AtUri(post.uri).rkey,
            ),
            title: article.title,
            imageUrl: article.image,
            outlet: {
              slug: publisher?.id,
              name:
                publisher?.name ||
                post.author.displayName?.trim() ||
                post.author.handle,
              did: post.author.did,
              country: publisher?.country,
            },
            lang: record.langs?.[0],
            publishedAt: record.createdAt,
          }}
        />
      </View>
      <View style={[a.pr_md]}>
        <BookmarkButton post={shadow} logContext="Post" />
      </View>
    </View>
  )
}
