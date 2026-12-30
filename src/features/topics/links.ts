/**
 * Where a topic's page is: `/topics/<topic>`, any spelling. Upstream's
 * `/topic/:topic` is a search for the words, so topics have their own path.
 * The topic is encoded once more in the route's params, as hashtags are.
 */
export function topicLink(topic: string) {
  return {
    screen: 'PostTopic',
    params: {topic: encodeURIComponent(topic)},
  } as const
}

/** The topic in a page's route params; a malformed encoding is taken as is. */
export function topicFromParam(param: string): string {
  try {
    return decodeURIComponent(param)
  } catch {
    return param
  }
}
