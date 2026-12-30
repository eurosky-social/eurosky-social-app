# Topics

A post can choose **one topic**, like a topic or community on Threads: “Photo
of the Day”, “Formula 1”, “Women's Health”. Its page collects the posts that
chose it and the posts with the same hashtag.

Off unless the build sets `EXPO_PUBLIC_ENABLE_TOPICS=true` (on for the web
builds of mu.social, staging and dev, and native release and preview builds).
`EXPO_PUBLIC_TOPICS_URL` points the app at another topics service, such as one
running locally; empty means https://topics.eurosky.tech.

## The data

The topic is one more entry in the `tags` of the thread's first post:

```json
{
  "$type": "app.bsky.feed.post",
  "text": "First light over the Spree #PhotoOfTheDay",
  "tags": ["social.eurosky.topic:Photo of the Day"]
}
```

The contract (prefix, cleaning, the key that groups spellings) is the topics
service's `docs/topic-tag.md` (github.com/eurosky-social/topics). `tag.ts` ports its
`src/topic.ts`, and `__tests__/tag.test.ts` uses the same examples: keep the
two alike. Replies carry no topic. Other apps' entries in `tags` are left
alone. Bluesky's app doesn't show `tags`, so the hashtag stays in the text for
its readers.

## Writing

The composer shows “Name › Add a topic” above the first post of a new thread
(`components/ComposerTopic.tsx`); replies and edits don't get it. While the
field is empty and has the focus, a line under it says what a topic does (people
find the post on the topic's page); typing replaces it with suggestions. The
topic is one of:

- **taken from the first hashtag** of the first post, while the writer hasn't
  typed one. The hashtag stays in the text. When the service knows the topic
  under another spelling (#PhotoOfTheDay → “Photo of the Day”), that spelling
  is shown and written;
- **typed**, with suggestions from the service (`searchTopics`) and “Tag new
  topic” for one nobody has used. Spaces are allowed, 40 characters at most.
  Typing, picking or clearing the field stops the hashtag from changing it.
- **the topic of the page it was started from**: a new thread started from a
  topic's page or from a topic's published feed starts with that topic, as the
  writer's choice, so hashtags don't change it. The writer can still change or
  clear it. The topic page's compose button gives the composer the topic
  (`topic`); the compose button of a home feed or of a feed's own page gives
  the feed (`startedFromFeed`), and the composer asks the service (`getTopic`
  with `feed`) which topic it is. Only feed generators are asked about; a
  topic the writer chose before the answer comes stays. On desktop, the left
  column's button gives what the screen shows: Home's feed, a feed page's
  feed, or a topic page's topic (`compose.ts`).

The decisions are in `draft.ts`; the composer's reducer keeps a `TopicDraft`
and `post()` in `#/lib/api` writes the tag (`topicTagOf`) on the first post
only.

Drafts have no place for a topic (`app.bsky.draft.defs#draftPost` has no
`tags`), so a restored draft takes it from its first hashtag again; a typed
topic is lost.

## Reading

`components/PostTopic.tsx` shows “› Topic” after the author of a feed post and
under the author of a thread's main post, as the author spelled it. It opens
the topic's page, `/topics/<topic>` (`#/screens/PostTopic`): the service's
`getTopicPosts` gives the posts' URIs, the viewer's AppView the posts. The
header shows the most common spelling and the last 7 days' counts
(`getTopic`). Once the service has published the topic's feed, the page
stands for it: its header is the feed's own page's (`CustomFeedHeader`, with
the topic's counts under the name), so the page has the feed's controls: the
name opens the feed's card (Like, Pin feed, Report feed, Share), and the pin
beside it pins the feed to Home.

## When the service can't be reached

Every call fails quietly: no suggestions (a new topic can still be tagged), the
hashtag's spelling as written, and on the topic page an error with “Try again”.
