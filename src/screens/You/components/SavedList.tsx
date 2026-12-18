import {useEffect} from 'react'
import {View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {moderatePost} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'

import {useCleanError} from '#/lib/hooks/useCleanError'
import {makeProfileLink} from '#/lib/routes/links'
import {POST_TOMBSTONE, usePostShadow} from '#/state/cache/post-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useBookmarkMutation} from '#/state/queries/bookmarks/useBookmarkMutation'
import {useBookmarksQuery} from '#/state/queries/bookmarks/useBookmarksQuery'
import {atoms as a, useTheme} from '#/alf'
import {Bookmark_Filled_Corner0_Rounded as BookmarkFilled} from '#/components/icons/Bookmark'
import {LinkCard} from '#/components/news/LinkCard'
import {OutletAvatarsProvider} from '#/components/news/OutletLogo'
import {BookmarkButton} from '#/components/PostControls/BookmarkButton'
import {
  PostControlButton,
  PostControlButtonIcon,
} from '#/components/PostControls/PostControlButton'
import * as toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {articleFromPost} from '#/features/articles/articles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {ListColumns} from './parts'

/**
 * One thing the reader saved: a publication's post, or one that has since
 * been deleted, which stays until the reader removes it.
 */
export type SavedItem =
  | {
      kind: 'post'
      uri: string
      post: app.bsky.feed.defs.PostView
      record: app.bsky.feed.post.Main
    }
  | {kind: 'gone'; uri: string}

/**
 * What the reader saved, newest first, read on page by page until at least
 * `wanted` items are in or there are no more. Pages can come back short,
 * since only publications' posts are kept from each.
 */
export function useSavedItems(wanted: number) {
  const query = useBookmarksQuery()
  const items: SavedItem[] = (query.data?.pages ?? [])
    .flatMap(page => page.bookmarks)
    .flatMap((bookmark): SavedItem[] => {
      const item = bookmark.item
      if (bsky.isType(app.bsky.feed.defs.notFoundPost, item)) {
        return [{kind: 'gone', uri: item.uri}]
      }
      if (
        bsky.isType(app.bsky.feed.defs.postView, item) &&
        bsky.matches(app.bsky.feed.post, item.record)
      ) {
        return [{kind: 'post', uri: item.uri, post: item, record: item.record}]
      }
      return []
    })
  const canFetch = !!query.hasNextPage && !query.error
  const {fetchNextPage, isFetching} = query
  const count = items.length
  useEffect(() => {
    if (count >= wanted || !canFetch || isFetching) return
    void fetchNextPage()
  }, [count, wanted, canFetch, isFetching, fetchNextPage])
  return {
    items,
    /** More can be read on: past what is in, or still on the server. */
    hasMore: (shown: number) => count > shown || canFetch,
    query,
  }
}

/**
 * Saved items as a news section's list: a row each, as the story page lists
 * coverage, each ending with the button that removes it.
 */
export function SavedList({
  items,
  testID,
}: {
  items: readonly SavedItem[]
  testID?: string
}) {
  const opts = useModerationOpts()
  if (!opts) return null
  return (
    <OutletAvatarsProvider
      articles={items.flatMap(item =>
        item.kind === 'post'
          ? [{outlet: {name: null, did: item.post.author.did}}]
          : [],
      )}>
      <ListColumns
        testID={testID}
        items={items}
        keyExtractor={item => item.uri}
        renderRow={item =>
          item.kind === 'post' ? (
            <SavedRow
              key={item.uri}
              post={item.post}
              record={item.record}
              moderation={moderatePost(item.post, opts)}
            />
          ) : (
            <GoneRow key={item.uri} uri={item.uri} />
          )
        }
      />
    </OutletAvatarsProvider>
  )
}

/**
 * One saved post as a list row: the link's picture (or the publication's
 * logo), its headline and the publication, leading to the post's page, with
 * the save button at the end to remove it.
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

/**
 * A saved post its publication has since deleted: a line saying so, and the
 * same button, which removes it from Saved.
 */
function GoneRow({uri}: {uri: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {mutateAsync: bookmark} = useBookmarkMutation()
  const cleanError = useCleanError()
  const remove = async () => {
    try {
      await bookmark({action: 'delete', uri})
      toast.show(l`Removed from saved posts`, {type: 'info'})
    } catch (e) {
      const {raw, clean} = cleanError(e)
      toast.show(clean || raw || l`Couldn’t remove it. Try again.`, {
        type: 'error',
      })
    }
  }
  return (
    <View
      testID={`youSavedGone-${uri}`}
      style={[a.flex_row, a.align_center, a.gap_md, a.py_md, a.pl_lg, a.pr_md]}>
      <Text
        style={[
          a.flex_1,
          a.text_md,
          a.leading_snug,
          a.italic,
          t.atoms.text_contrast_medium,
        ]}>
        {l`This post was deleted by its publication.`}
      </Text>
      <PostControlButton
        testID="youSavedGoneRemove"
        active
        activeColor={t.palette.primary_500}
        label={l`Remove from saved posts`}
        onPress={() => void remove()}>
        <PostControlButtonIcon icon={BookmarkFilled} />
      </PostControlButton>
    </View>
  )
}
