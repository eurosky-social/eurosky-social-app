import {followedPeople} from '#/components/news/FollowedPeople'
import {type DutchThread} from '#/features/news/dutch/types'
import {linkedPostUris} from '#/features/stories/conversation'
import {useStoryPostsQuery} from '#/features/stories/queries'
import {type app} from '#/lexicons'

/**
 * Social proof on Today: the people the reader follows on Bluesky who posted
 * about a story. Only people they follow, never a publication, and nothing at
 * all when there are none.
 */

/** Posts per story looked up: enough to find who the reader follows. */
const POSTS_PER_STORY = 10

type Author = app.bsky.actor.defs.ProfileViewBasic
type Post = Pick<app.bsky.feed.defs.PostView, 'uri' | 'author'>

/** The DIDs of the outlets covering a story. */
function storyPublishers(story: DutchThread): string[] {
  return story.events.flatMap(event =>
    event.articles
      .map(article => article.outlet?.did)
      .filter((did): did is string => !!did),
  )
}

/**
 * For each story, by key, the people the reader follows who posted about it.
 * `outletDids` are every publication the news service knows, so that a
 * publication the reader follows never counts as a person.
 */
export function useFollowedDiscussers(
  stories: readonly DutchThread[],
  outletDids: readonly string[] = [],
): Map<string, Author[]> {
  const uriLists = stories.map(story =>
    linkedPostUris(story.events).slice(0, POSTS_PER_STORY),
  )
  const uris = [...new Set(uriLists.flat())].sort()
  const {data: posts} = useStoryPostsQuery({uris})
  const byUri = new Map<string, Post>(
    (posts ?? []).map(post => [post.uri, post]),
  )
  const result = new Map<string, Author[]>()
  stories.forEach((story, i) => {
    const storyPosts = uriLists[i]
      .map(uri => byUri.get(uri))
      .filter((post): post is NonNullable<typeof post> => !!post)
    const people = followedPeople(
      storyPosts.map(post => post.author),
      [...outletDids, ...storyPublishers(story)],
    )
    if (people.length > 0) result.set(story.key, people)
  })
  return result
}
