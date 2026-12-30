import {useMemo} from 'react'
import {Image} from 'react-native'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useSession} from '#/state/session'
import {resolveDidServiceEndpoint} from '#/state/session/identity-resolver'
import {type Species} from '../types'
import {atmochiRecordUrl, type AtmochiSheet, readAtmochiSheet} from './sheet'
import {atmochiSpecies} from './species'

/**
 * `none`: the account has no Atmochi pet. `unshared`: it has one, without a
 * sprite sheet the companion can draw.
 */
export type AtmochiPet =
  | {status: 'ready'; sheet: AtmochiSheet}
  | {status: 'unshared'}
  | {status: 'none'}

type Size = {width: number; height: number}

const imageSize = (url: string) =>
  new Promise<Size>((resolve, reject) =>
    Image.getSize(url, (width, height) => resolve({width, height}), reject),
  )

/**
 * Reads the pet record of `did` from its own PDS, unauthenticated: the record
 * and its blob are public, and nothing is ever written to Atmochi.
 */
export async function fetchAtmochiPet({
  did,
  pds,
  signal,
  measure = imageSize,
}: {
  did: string
  /** The account's PDS when already known; resolved from the DID otherwise. */
  pds?: string
  signal?: AbortSignal
  measure?: (url: string) => Promise<Size>
}): Promise<AtmochiPet> {
  const endpoint =
    pds ??
    (await resolveDidServiceEndpoint({
      did,
      id: '#atproto_pds',
      type: 'AtprotoPersonalDataServer',
      signal,
    }))
  const url = atmochiRecordUrl(did, endpoint)
  if (!url) return {status: 'none'}

  const res = await fetch(url, {headers: {accept: 'application/json'}, signal})
  // RecordNotFound and friends.
  if (res.status === 400 || res.status === 404) return {status: 'none'}
  if (!res.ok) throw new Error(`Atmochi getRecord failed: ${res.status}`)
  const json = (await res.json()) as {value?: unknown}

  const sheet = readAtmochiSheet(json.value, did, endpoint)
  if (!sheet) return {status: 'unshared'}
  // The sheet has to be the picture its record describes; anything else
  // (including a blob that does not load) is not drawn.
  const size = await measure(sheet.url)
  if (size.width !== sheet.width || size.height !== sheet.height) {
    return {status: 'unshared'}
  }
  return {status: 'ready', sheet}
}

const atmochiPetQueryKeyRoot = 'atmochi-pet'
export const createAtmochiPetQueryKey = (did: string) =>
  createQueryKey(atmochiPetQueryKeyRoot, {did})

export function useAtmochiPetQuery({enabled = true}: {enabled?: boolean} = {}) {
  const {currentAccount} = useSession()
  const did = currentAccount?.did ?? ''
  const pds = currentAccount?.pdsUrl
  return useQuery({
    queryKey: createAtmochiPetQueryKey(did),
    enabled: enabled && !!did,
    staleTime: STALE.MINUTES.FIVE,
    // Keep an unchanged sheet stable so refetches don't restart a walk.
    structuralSharing: true,
    queryFn: ({signal}) => fetchAtmochiPet({did, pds, signal}),
  })
}

/**
 * The signed-in account's Atmochi pet as a companion species. `species` is
 * undefined while loading and whenever the pet cannot be drawn, so callers
 * fall back to a bundled species.
 */
export function useAtmochiSpecies(options?: {enabled?: boolean}): {
  species: Species | undefined
  /** `unavailable`: the pet could not be read (offline, failing PDS). */
  status: AtmochiPet['status'] | 'pending' | 'unavailable'
} {
  const {data, isLoading} = useAtmochiPetQuery(options)
  const sheet = data?.status === 'ready' ? data.sheet : undefined
  // The companion restarts whenever its species changes identity.
  const species = useMemo(() => sheet && atmochiSpecies(sheet), [sheet])
  return {
    species,
    status: data?.status ?? (isLoading ? 'pending' : 'unavailable'),
  }
}
