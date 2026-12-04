import {getPublisherRegistry} from './registry'

/** Stable registry order also isolates each Following selection in the shared feed cache. */
export function publisherFeedDescriptor(
  mode: 'articles' | 'videos',
  dids?: readonly string[],
) {
  if (dids === undefined) return `publishers|${mode}` as const
  const sources = getPublisherRegistry().sort(dids)
  return `publishers|${mode === 'videos' ? 'following-videos' : 'following'}|${sources.join(',')}` as const
}

export function publisherFeedSources(descriptor: string) {
  if (!descriptor.startsWith('publishers|following')) return undefined
  return getPublisherRegistry().sort(descriptor.split('|')[2]?.split(',') ?? [])
}
