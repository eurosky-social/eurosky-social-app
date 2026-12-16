import {ActivityIndicator, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {atoms as a} from '#/alf'
import * as Layout from '#/components/Layout'
import {BackBar} from '#/components/news/BackBar'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {useRecordRead} from '#/features/recentlyRead'
import {toArticlePage} from '#/features/stories/articlePage'
import {StoriesError} from '#/features/stories/components/StoriesMessage'
import {StoriesWidth} from '#/features/stories/components/StoriesWidth'
import {StoryConversation} from '#/features/stories/components/StoryConversation'
import {publisherDids} from '#/features/stories/conversation'
import {articleHref} from '#/features/stories/links'
import {
  useArticleLookupQuery,
  useStoryEventQuery,
} from '#/features/stories/queries'
import {isArchivedEvent} from '#/features/stories/story'
import {eventArticles} from '#/features/stories/storyPage'
import {ArticleBody, ArticleNotFound} from './ArticleBody'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'Article'>

/**
 * One article in the app: the article, its story, other outlets' versions
 * and its conversation, with a way out to the outlet's own page.
 */
export function ArticleScreen({route}: Props) {
  const {t: l} = useLingui()
  const url = route.params.url
  const lookup = useArticleLookupQuery({uri: url})
  const found = lookup.data && lookup.data.known ? lookup.data : undefined
  const eventQuery = useStoryEventQuery({key: found?.event?.key})
  const event =
    eventQuery.data && !isArchivedEvent(eventQuery.data.event)
      ? eventQuery.data.event
      : undefined
  const page = found ? toArticlePage(found, event) : undefined
  /* Wait for the event when there is one: it holds the picture and summary. */
  const waiting = lookup.isLoading || (!!found?.event && eventQuery.isLoading)
  useSetTitle(page?.title ?? l`Article`)
  useRecordRead(
    page && !waiting && page.title !== page.uri
      ? {
          href: articleHref(url),
          kind: 'article',
          title: page.title,
          source: page.outletName ?? undefined,
          image: page.imageUrl ?? undefined,
        }
      : undefined,
  )

  const surfaces = useNewsSurfaces()
  return (
    <Layout.Screen
      testID="articleScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <BackBar title={l`Article`} />
      <Layout.Content>
        <View style={[a.pt_lg, a.pb_5xl]}>
          <StoriesWidth>
            {!url ? (
              <ArticleNotFound url="" />
            ) : lookup.isError ? (
              <StoriesError
                error={lookup.error}
                onRetry={() => void lookup.refetch()}
              />
            ) : waiting ? (
              <View style={[a.py_5xl, a.align_center]}>
                <ActivityIndicator />
              </View>
            ) : !page ? (
              <ArticleNotFound url={url} />
            ) : (
              <ArticleBody
                page={page}
                aside={
                  <StoryConversation
                    uris={page.postUris}
                    publishers={publisherDids(
                      event ? eventArticles(event) : [],
                    )}
                    pinnedUri={page.publisherPostUri}
                  />
                }
              />
            )}
          </StoriesWidth>
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}
