import {type AtIdentifierString, AtUri} from '@atproto/syntax'
import {type QueryClient, queryOptions, useQuery} from '@tanstack/react-query'

import {TRUSTED_VERIFIER_LIST_URIS} from '#/lib/constants'
import {createServiceClient} from '#/lib/lexClient'
import {isRecordNotFoundError} from '#/lib/xrpc-error'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {resolveDidAndPds} from '#/state/session/resolve-pds'
import {com} from '#/lexicons'
import {device} from '#/storage'
import {TILES_AVAILABLE} from './availability'

/**
 * The switch that pauses every tile at once: a `social.mu.tiles.policy`
 * record (lexicons/social/mu/tiles/policy.json) in the brand's admin repo,
 * the account that owns its trusted-verifier list, so the people who decide
 * whose tiles run also decide whether any do. Every client reads it when a
 * tile is about to play and keeps rereading it while one runs, so flipping
 * it (services/tiles/policy.mjs) reaches open apps within a minute, with no
 * release.
 *
 * No record means tiles play. A record that cannot be read (the admin PDS is
 * down, or the device is offline) leaves things as this device last knew
 * them: tiles it knew to be paused stay paused, across restarts too, until
 * the policy can be read again; otherwise tiles play. So the switch can stop
 * tiles and an outage cannot, but an outage does not undo the switch either.
 * A device that has never read the policy has nothing to go by, and plays.
 */
export const TILES_POLICY_COLLECTION = 'social.mu.tiles.policy'

/** The repo the policy lives in: the creator of the first trusted-verifier list. */
export const TILES_POLICY_REPO: string | undefined =
  TRUSTED_VERIFIER_LIST_URIS[0]
    ? new AtUri(TRUSTED_VERIFIER_LIST_URIS[0]).host
    : undefined

export type TilesPolicy = {
  enabled: boolean
  /** Shown on the cards while paused. */
  message?: string
}

export const TILES_ON: TilesPolicy = {enabled: true}

/** The policy of a build without tiles (`availability.ts`): never read. */
const TILES_UNAVAILABLE: TilesPolicy = {enabled: false}

/** The policy a record holds; anything malformed reads as "tiles play". */
export function parseTilesPolicy(value: unknown): TilesPolicy {
  if (!value || typeof value !== 'object') return TILES_ON
  const {enabled, message} = value as {enabled?: unknown; message?: unknown}
  if (typeof enabled !== 'boolean') return TILES_ON
  const text = typeof message === 'string' ? message.trim() : ''
  return text ? {enabled, message: text} : {enabled}
}

/** The policy as the admin repo has it now. Throws when it cannot be read. */
async function readTilesPolicy(): Promise<TilesPolicy> {
  if (!TILES_POLICY_REPO) return TILES_ON
  const {did, pds} = await resolveDidAndPds(TILES_POLICY_REPO)
  const client = createServiceClient(pds)
  try {
    const record = await client.call(com.atproto.repo.getRecord, {
      repo: did as AtIdentifierString,
      collection: TILES_POLICY_COLLECTION,
      rkey: 'self',
    })
    return parseTilesPolicy(record.value)
  } catch (e) {
    if (isRecordNotFoundError(e)) return TILES_ON
    throw e
  }
}

/** The pause this device last knew of, if tiles were paused then. */
export function rememberedTilesPause(): TilesPolicy | undefined {
  try {
    const paused = device.get(['tilesPaused'])
    if (!paused || typeof paused !== 'object') return undefined
    const message =
      typeof paused.message === 'string' ? paused.message : undefined
    return message ? {enabled: false, message} : {enabled: false}
  } catch {
    return undefined
  }
}

function rememberTilesPolicy(policy: TilesPolicy) {
  try {
    if (policy.enabled) {
      device.remove(['tilesPaused'])
    } else {
      device.set(
        ['tilesPaused'],
        policy.message ? {message: policy.message} : {},
      )
    }
  } catch {
    // Storage that cannot be written only costs the memory of the pause.
  }
}

/**
 * The policy to go by: the one just read, which is also noted on the device,
 * or, when it cannot be read, the pause the device last knew of. With neither
 * it throws, and the callers below take that as "tiles play".
 */
export async function fetchTilesPolicy(
  read: () => Promise<TilesPolicy> = readTilesPolicy,
): Promise<TilesPolicy> {
  let policy: TilesPolicy
  try {
    policy = await read()
  } catch (e) {
    const paused = rememberedTilesPause()
    if (paused) return paused
    throw e
  }
  rememberTilesPolicy(policy)
  return policy
}

export function tilesPolicyQueryOptions() {
  return queryOptions<TilesPolicy>({
    queryKey: createQueryKey('tiles-policy', {repo: TILES_POLICY_REPO ?? ''}),
    queryFn: () => fetchTilesPolicy(),
    staleTime: STALE.SECONDS.THIRTY,
    refetchInterval: STALE.MINUTES.ONE,
    refetchOnWindowFocus: true,
    enabled: TILES_AVAILABLE,
  })
}

/**
 * The current policy for a render. Until it is known: the pause this device
 * last knew of, if there was one, and "tiles play" otherwise.
 */
export function useTilesPolicy(): TilesPolicy {
  const {data} = useQuery(tilesPolicyQueryOptions())
  if (!TILES_AVAILABLE) return TILES_UNAVAILABLE
  return data ?? rememberedTilesPause() ?? TILES_ON
}

/**
 * Whether tiles are paused, for code outside a render: the gate the embeds
 * apply before loading anything and the composer before attaching. The
 * policy when paused, false otherwise, including when it cannot be read and
 * this device does not remember tiles being paused (`fetchTilesPolicy`).
 * A build without tiles (`availability.ts`) is always paused, and the record
 * is not read.
 */
export async function fetchTilesPaused(
  queryClient: QueryClient,
): Promise<TilesPolicy | false> {
  if (!TILES_AVAILABLE) return TILES_UNAVAILABLE
  try {
    const policy = await queryClient.fetchQuery(tilesPolicyQueryOptions())
    return policy.enabled ? false : policy
  } catch {
    return false
  }
}

/** Thrown by the post pipeline when a tile is attached while tiles are paused. */
export class TilesPausedError extends Error {
  constructor() {
    super('Tiles are paused')
  }
}
