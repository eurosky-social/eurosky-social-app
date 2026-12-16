import {createContext, useContext} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'

import {
  PROFILES_BATCH_SIZE,
  useProfilesBatchQueries,
} from '#/state/queries/profile'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {type NewsOutlet} from './types'

/** Outlet DID -> its Bluesky avatar. */
const OutletAvatarsContext = createContext<ReadonlyMap<string, string>>(
  new Map(),
)

/** DIDs of the outlets whose Bluesky accounts the reader follows. */
const OutletFollowsContext = createContext<ReadonlySet<string>>(new Set())

/**
 * Looks up the Bluesky avatars of the given outlets' accounts once, for every
 * `OutletLogo` below, and which of them the reader follows
 * (`useFollowedOutlets`). Outlets without an account show their initial.
 * Avatars an outer provider already has are kept and not looked up again.
 */
export function OutletAvatarsProvider({
  articles,
  children,
}: {
  articles: readonly {outlet: NewsOutlet | null}[]
  children: React.ReactNode
}) {
  const known = useContext(OutletAvatarsContext)
  const knownFollows = useContext(OutletFollowsContext)
  const dids = [
    ...new Set(
      articles
        .map(article => article.outlet?.did)
        .filter((did): did is string => !!did && !known.has(did)),
    ),
  ].sort()
  const {profiles} = useProfilesBatchQueries({
    batches: chunk(dids, PROFILES_BATCH_SIZE),
  })
  const avatars = new Map(known)
  const follows = new Set(knownFollows)
  for (const profile of profiles) {
    if (profile.avatar) avatars.set(profile.did, profile.avatar)
    if (profile.viewer?.following) follows.add(profile.did)
  }
  return (
    <OutletAvatarsContext.Provider value={avatars}>
      <OutletFollowsContext.Provider value={follows}>
        {children}
      </OutletFollowsContext.Provider>
    </OutletAvatarsContext.Provider>
  )
}

/** Up to `size` at a time: how many DIDs one `getProfiles` call takes. */
function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

/** For the design preview: avatars given directly. */
export const OutletAvatarsPreviewProvider = OutletAvatarsContext.Provider

/** For the design preview: followed outlets given directly. */
export const OutletFollowsPreviewProvider = OutletFollowsContext.Provider

/** DIDs of the outlets on the page whose accounts the reader follows. */
export function useFollowedOutlets() {
  return useContext(OutletFollowsContext)
}

/**
 * An outlet's mark: its Bluesky avatar, else its initial on a quiet tile.
 * Decorative: the outlet's name is always beside it.
 */
export function OutletLogo({
  outlet,
  size = 20,
}: {
  outlet: NewsOutlet | null | undefined
  size?: number
}) {
  const t = useTheme()
  const avatars = useContext(OutletAvatarsContext)
  const avatar = outlet?.did ? avatars.get(outlet.did) : undefined
  const frame = [
    a.rounded_xs,
    a.overflow_hidden,
    t.atoms.bg_contrast_50,
    {width: size, height: size},
  ]
  if (avatar) {
    return (
      <View style={frame}>
        <Image
          source={{uri: avatar}}
          style={[a.flex_1]}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          accessible={false}
          aria-hidden
        />
      </View>
    )
  }
  const initial = (outlet?.name ?? '?').trim().charAt(0).toUpperCase()
  return (
    <View style={[a.align_center, a.justify_center, ...frame]} aria-hidden>
      <Text
        style={[
          a.font_bold,
          t.atoms.text_contrast_medium,
          {fontSize: Math.round(size * 0.55), lineHeight: size},
        ]}>
        {initial}
      </Text>
    </View>
  )
}
