import {FollowedPeople, followedPeople} from '#/components/news/FollowedPeople'
import {type app} from '#/lexicons'

/**
 * Who the reader follows that shared this article: their faces and names.
 * Only people the reader follows, never the publisher, and nothing when there
 * is no one, as everywhere social proof appears.
 */
export function ArticleSocialStack({
  authors,
  publisherDid,
}: {
  /** The authors of the article's discussion posts. */
  authors: app.bsky.actor.defs.ProfileViewBasic[]
  publisherDid?: string
}) {
  const people = followedPeople(authors, publisherDid ? [publisherDid] : [])
  return <FollowedPeople people={people} size={24} />
}
