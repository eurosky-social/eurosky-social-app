import {getPublisherRegistry} from './registry'

/** Only registered publisher identities and the active account's real follow state. */
export function followedPublisherDids(
  profiles: readonly {
    did: string
    viewer?: {
      following?: string
      blocking?: string
      blockedBy?: boolean
      blockingByList?: unknown
    }
  }[],
  registry = getPublisherRegistry(),
) {
  return registry.sort(
    profiles
      .filter(
        profile =>
          !!profile.viewer?.following &&
          !profile.viewer.blocking &&
          !profile.viewer.blockedBy &&
          !profile.viewer.blockingByList,
      )
      .map(profile => profile.did),
  )
}
