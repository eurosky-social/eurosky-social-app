import {type WatchVideo} from './videos'

/*
 * HOOK(video, EUR-580): "related" should lead with videos about the same
 * story. Video posts are not matched to stories yet, so it starts with the
 * same publication.
 */
/**
 * Videos to watch after `current`: landscape videos from the same
 * publication first, then the reader's ranking, in the order given, without
 * `current` and each once.
 */
export function relatedVideos<T extends WatchVideo>(
  pool: readonly T[],
  current: WatchVideo | undefined,
  limit: number,
): T[] {
  const seen = new Set<string>(current ? [current.uri] : [])
  const landscape = pool.filter(video => video.kind === 'video')
  const ordered = current
    ? [
        ...landscape.filter(video => video.did === current.did),
        ...landscape.filter(video => video.did !== current.did),
      ]
    : landscape
  const out: T[] = []
  for (const video of ordered) {
    if (seen.has(video.uri)) continue
    seen.add(video.uri)
    out.push(video)
    if (out.length === limit) break
  }
  return out
}
