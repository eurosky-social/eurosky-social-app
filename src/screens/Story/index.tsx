import {useEffect} from 'react'
import {ActivityIndicator, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'
import {useQueryClient} from '@tanstack/react-query'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {atoms as a} from '#/alf'
import * as Layout from '#/components/Layout'
import {BackBar} from '#/components/news/BackBar'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {useRecordRead} from '#/features/recentlyRead'
import {ShareButton} from '#/features/stories/components/ShareButton'
import {StoriesError} from '#/features/stories/components/StoriesMessage'
import {StoriesWidth} from '#/features/stories/components/StoriesWidth'
import {
  StoryConversation,
  StoryVideos,
} from '#/features/stories/components/StoryConversation'
import {linkedPostUris, publisherDids} from '#/features/stories/conversation'
import {isNewsNotFoundError} from '#/features/stories/errors'
import {readableStory} from '#/features/stories/language'
import {storyHref} from '#/features/stories/links'
import {
  createStoryQueryKey,
  useStoriesFirstPageQueries,
  useStoryQuery,
} from '#/features/stories/queries'
import {isArchivedStory} from '#/features/stories/story'
import {eventArticles} from '#/features/stories/storyPage'
import {
  ArchivedStoryBody,
  StoryBody,
  StoryNotFound,
  StoryNotInYourLanguages,
} from './StoryBody'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'Story'>

/** Related stories asked for: six, plus this one if it comes back. */
const RELATED_LIMIT = 7

/** One story: what happened, who is covering it, every event's coverage. */
export function StoryScreen({route, navigation}: Props) {
  const {t: l} = useLingui()
  const {key} = route.params
  const queryClient = useQueryClient()
  const story = useStoryQuery({key})
  const data = story.data
  const thread = data?.thread
  const live = thread && !isArchivedStory(thread) ? thread : undefined
  /* Languages are a filter: only what the reader can read is shown. */
  const languages = useNewsLanguages()
  const readable = live ? readableStory(live, languages) : null
  const topic = live?.topics?.[0]?.slug
  const [related] = useStoriesFirstPageQueries({
    lists: topic ? [{sort: 'burst', topic, limit: RELATED_LIMIT}] : [],
  })
  useSetTitle((live ? readable?.lead?.title : thread?.headline) || l`Story`)
  useRecordRead(
    live && readable?.lead?.title
      ? {
          href: storyHref(live.key),
          kind: 'story',
          title: readable.lead.title,
          source: readable.lead.outlet?.name ?? undefined,
          /* The lead's picture, else any other picture in the story. */
          image:
            readable.lead.imageUrl ||
            readable.events
              .flatMap(event =>
                (event.lead ? [event.lead] : []).concat(event.articles),
              )
              .find(article => !!article.imageUrl)?.imageUrl ||
            undefined,
        }
      : undefined,
  )

  /*
   * A key another story took over answers with its successor: put the
   * successor under its own key and move the address there.
   */
  const successor = data?.supersededBy?.to
  useEffect(() => {
    if (!data || !successor || successor === key) return
    queryClient.setQueryData(createStoryQueryKey({key: successor}), {
      ...data,
      supersededBy: undefined,
    })
    navigation.setParams({key: successor})
  }, [data, successor, key, navigation, queryClient])

  const surfaces = useNewsSurfaces()
  return (
    <Layout.Screen
      testID="storyScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <BackBar title={l`Story`} />
      <Layout.Content>
        <View style={[a.pt_lg, a.pb_5xl]}>
          <StoriesWidth>
            {story.isError ? (
              isNewsNotFoundError(story.error) ? (
                <StoryNotFound />
              ) : (
                <StoriesError
                  error={story.error}
                  onRetry={() => void story.refetch()}
                />
              )
            ) : !thread ? (
              <View style={[a.py_5xl, a.align_center]}>
                <ActivityIndicator />
              </View>
            ) : isArchivedStory(thread) ? (
              <ArchivedStoryBody story={thread} />
            ) : !readable ? (
              <StoryNotInYourLanguages />
            ) : (
              <StoryBody
                story={thread}
                readable={readable}
                related={related?.data}
                aside={
                  <StoryConversation
                    uris={linkedPostUris(thread.events)}
                    publishers={publisherDids(
                      thread.events.flatMap(eventArticles),
                    )}
                  />
                }
                action={
                  <ShareButton
                    kind="story"
                    href={storyHref(thread.key)}
                    title={readable.lead?.title || l`Story`}
                    prominent
                  />
                }
                video={<StoryVideos uris={linkedPostUris(thread.events)} />}
              />
            )}
          </StoriesWidth>
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}
