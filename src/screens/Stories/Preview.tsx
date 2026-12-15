import {View} from 'react-native'

import {moderationOptsOverrideContext} from '#/state/preferences/moderation-opts'
import {ArticleBody, ArticleNotFound} from '#/screens/Article/ArticleBody'
import {
  ArchivedStoryBody,
  StoryBody,
  StoryNotFound,
  StoryNotInYourLanguages,
} from '#/screens/Story/StoryBody'
import {atoms as a, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {OutletAvatarsPreviewProvider} from '#/components/news/OutletLogo'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {DutchApiError} from '#/features/news/dutch/errors'
import {toArticlePage} from '#/features/stories/articlePage'
import {EventCoverage} from '#/features/stories/components/EventCoverage'
import {ShareButton} from '#/features/stories/components/ShareButton'
import {StoriesError} from '#/features/stories/components/StoriesMessage'
import {
  ConversationList,
  VideoRow,
} from '#/features/stories/components/StoryConversation'
import {StoryStats} from '#/features/stories/components/StoryStats'
import {hasVideo, publisherDids} from '#/features/stories/conversation'
import {matchesFilter} from '#/features/stories/coverage'
import {buildStoryGroups} from '#/features/stories/groups'
import {
  isReadable,
  isReadablePost,
  readableStory,
} from '#/features/stories/language'
import {storyHref} from '#/features/stories/links'
import {
  PREVIEW_ARCHIVED_STORY,
  PREVIEW_MORE_STORIES,
  PREVIEW_OUTLET_AVATARS,
  PREVIEW_STORIES,
  PREVIEW_STORY_PAGE,
  previewArticleLookup,
} from '#/features/stories/preview/fixtures'
import {
  PREVIEW_MODERATION_OPTS,
  PREVIEW_POSTS,
} from '#/features/stories/preview/posts'
import {
  eventArticles,
  storyTimeline,
  toStoryTopLine,
} from '#/features/stories/storyPage'
import {StoriesItem, storyGroupItems} from './StoriesItems'

/*
 * Dev-only design preview of the Stories components with sample data, for
 * reviewing designs without a news API session. Debug-only strings, so not
 * translated. Registered for development builds only.
 */
const PREVIEW_TOP = toStoryTopLine(PREVIEW_STORY_PAGE, ['en'])
const PREVIEW_ARTICLES = PREVIEW_STORY_PAGE.events.flatMap(eventArticles)
/** The preview reader reads English only. */
const PREVIEW_LANGUAGES = ['en']
const PREVIEW_READABLE =
  readableStory(PREVIEW_STORY_PAGE, PREVIEW_LANGUAGES) ?? PREVIEW_STORY_PAGE
const PREVIEW_READABLE_ARTICLES = PREVIEW_READABLE.events.flatMap(eventArticles)

export function StoriesPreviewScreen() {
  const all = [...PREVIEW_STORIES, ...PREVIEW_MORE_STORIES]
  const {groups} = buildStoryGroups({
    biggest: all,
    discussed: [...PREVIEW_STORIES].reverse(),
    themes: [
      {slug: 'politics', stories: PREVIEW_MORE_STORIES.slice(8, 11)},
      {slug: 'sport', stories: PREVIEW_MORE_STORIES.slice(11)},
    ],
  })
  const tabItems = [
    ...storyGroupItems(groups, ['en']),
    {type: 'caughtUp' as const, key: 'caughtUp'},
  ]
  const surfaces = useNewsSurfaces()
  return (
    <moderationOptsOverrideContext.Provider value={PREVIEW_MODERATION_OPTS}>
      <OutletAvatarsPreviewProvider value={PREVIEW_OUTLET_AVATARS}>
        <Layout.Screen
          testID="storiesPreviewScreen"
          noCenterBorders
          style={{backgroundColor: surfaces.page}}>
          <Layout.Content>
            <View
              style={[
                a.w_full,
                a.px_xl,
                a.py_2xl,
                a.gap_2xl,
                {maxWidth: 1400, alignSelf: 'center'},
              ]}>
              <Section
                title="Article page (EUR-759)"
                testID="previewArticlePage">
                <ArticleBody
                  page={toArticlePage(
                    {...previewArticleLookup(), postUri: PREVIEW_POSTS[0].uri},
                    PREVIEW_STORY_PAGE.events[0],
                  )}
                  aside={
                    <ConversationList
                      posts={PREVIEW_POSTS}
                      pinnedUri={PREVIEW_POSTS[0].uri}
                    />
                  }
                />
              </Section>
              <Section title="Article page: not placed in an event yet (header and publisher post only)">
                <ArticleBody
                  page={toArticlePage(
                    {
                      ...previewArticleLookup(),
                      event: null,
                      pending: true,
                      thread: null,
                      postUri: PREVIEW_POSTS[0].uri,
                    },
                    undefined,
                  )}
                  aside={
                    <ConversationList
                      posts={PREVIEW_POSTS.slice(0, 1)}
                      pinnedUri={PREVIEW_POSTS[0].uri}
                    />
                  }
                />
              </Section>
              <Section title="Article page: not in the archive">
                <ArticleNotFound url="https://example.com/news/some-article" />
              </Section>
              <Section title="Story page (EUR-757)" testID="previewStoryPage">
                <StoryBody
                  story={PREVIEW_STORY_PAGE}
                  readable={PREVIEW_READABLE}
                  related={PREVIEW_MORE_STORIES.slice(0, 7)}
                  aside={
                    <ConversationList
                      posts={PREVIEW_POSTS.filter(post =>
                        isReadablePost(post, PREVIEW_LANGUAGES),
                      )}
                      publishers={publisherDids(
                        PREVIEW_STORY_PAGE.events.flatMap(eventArticles),
                      )}
                      title="Join the conversation"
                    />
                  }
                  action={
                    <ShareButton
                      kind="story"
                      href={storyHref(PREVIEW_STORY_PAGE.key)}
                      title={PREVIEW_STORY_PAGE.headline ?? ''}
                      prominent
                    />
                  }
                  video={<VideoRow posts={PREVIEW_POSTS.filter(hasVideo)} />}
                />
              </Section>
              <Section title="Story page: not covered in the reader's languages">
                <StoryNotInYourLanguages />
              </Section>
              <Section title="Story figures: Outlets tab">
                <StoryStats
                  top={PREVIEW_TOP}
                  timeline={storyTimeline(PREVIEW_STORY_PAGE.events)}
                  articles={PREVIEW_ARTICLES}
                  filter={null}
                  onFilter={() => {}}
                  initialTab="outlets"
                />
              </Section>
              <Section title="Story figures: Countries tab, France chosen">
                <StoryStats
                  top={PREVIEW_TOP}
                  timeline={storyTimeline(PREVIEW_STORY_PAGE.events)}
                  articles={PREVIEW_ARTICLES}
                  filter={{kind: 'country', code: 'fr'}}
                  onFilter={() => {}}
                  initialTab="countries"
                />
              </Section>
              <Section title="Story figures: Languages tab">
                <StoryStats
                  top={PREVIEW_TOP}
                  timeline={storyTimeline(PREVIEW_STORY_PAGE.events)}
                  articles={PREVIEW_ARTICLES}
                  filter={null}
                  onFilter={() => {}}
                  initialTab="languages"
                  isYours={row =>
                    row.kind === 'language' &&
                    isReadable(row.code, PREVIEW_LANGUAGES)
                  }
                  canFilter={row =>
                    PREVIEW_READABLE_ARTICLES.some(article =>
                      matchesFilter(article, row),
                    )
                  }
                />
              </Section>
              <Section title="Coverage filtered to France (one event)">
                <EventCoverage
                  event={PREVIEW_STORY_PAGE.events[0]}
                  filter={{kind: 'country', code: 'fr'}}
                />
              </Section>
              <Section title="Conversation: no posts yet, and loading">
                <ConversationList posts={[]} />
                <ConversationList posts={undefined} loading />
              </Section>
              <Section title="Story page: closed story (note only)">
                <StoryBody
                  story={{
                    ...PREVIEW_STORY_PAGE,
                    state: 'closed',
                    events: PREVIEW_STORY_PAGE.events.slice(4),
                  }}
                  related={[]}
                />
              </Section>
              <Section title="Story page: archived story">
                <ArchivedStoryBody story={PREVIEW_ARCHIVED_STORY} />
              </Section>
              <Section title="Story page: unknown story">
                <StoryNotFound />
              </Section>
              <Section title="Stories tab (EUR-756): groups as the tab builds them">
                {tabItems.map(item => (
                  <StoriesItem key={item.key} item={item} onRetry={() => {}} />
                ))}
              </Section>
              <Section title="Stories tab: account server without news access (403)">
                <StoriesError
                  error={new DutchApiError(403, 'preview')}
                  onRetry={() => {}}
                />
              </Section>
              <Section title="Stories tab: other load failure">
                <StoriesError
                  error={new DutchApiError(500, 'preview')}
                  onRetry={() => {}}
                />
              </Section>
            </View>
          </Layout.Content>
        </Layout.Screen>
      </OutletAvatarsPreviewProvider>
    </moderationOptsOverrideContext.Provider>
  )
}

function Section({
  title,
  testID,
  children,
}: {
  title: string
  testID?: string
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View testID={testID} style={[a.gap_xl]}>
      <View
        style={[
          a.pt_md,
          a.border_t,
          {borderTopWidth: 2},
          t.atoms.border_contrast_high,
        ]}>
        <Text style={[a.text_lg, a.font_bold, t.atoms.text_contrast_medium]}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  )
}
