import {useEffect, useSyncExternalStore} from 'react'

import {useSession} from '#/state/session'
import {account, useStorage} from '#/storage'
import {
  canLocate,
  getPosition,
  type Permission,
  permission,
  type PositionResult,
} from './position'
import {distanceKm, loadTowns, namePlace} from './towns'
import {
  type NewsLocation,
  type NoLocationNote,
  type SharedLocation,
} from './types'

export * from './types'

/**
 * The reader's location in Mu News (Barry, 2026-12-18): shared only when the
 * reader presses "Share my location", kept on this device for each account,
 * found again quietly each time the app opens while the browser or phone
 * still allows it, and forgotten when the reader removes it or the browser
 * stops allowing it. Used for the weather and to suggest a place in "Where do
 * you want news from?", nothing else. See README.md.
 */

/** Storage scope for a reader who is not signed in. */
const SIGNED_OUT = 'pwi'
/** An unanswered question in the browser counts as no answer after this. */
const ANSWER_WAIT_MS = 15000
/** Moving less than this keeps the country, so the town list stays unloaded. */
const SAME_PLACE_KM = 10

/** What happened this session, for each account: not saved. */
type Session = {
  phase: 'checking' | 'ready' | 'asking'
  permission?: Permission
  blocked?: boolean
  note?: NoLocationNote
}

const sessions = new Map<string, Session>()
const listeners = new Set<() => void>()
/* Counts asks, so an answer that arrives late only counts for the latest. */
let asks = 0

function sessionOf(scope: string): Session | undefined {
  return sessions.get(scope)
}

function setSession(scope: string, change: Partial<Session>) {
  sessions.set(scope, {phase: 'ready', ...sessions.get(scope), ...change})
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The country at a position from the town list; undefined if it won't load. */
async function countryAt(lat: number, lon: number) {
  try {
    return namePlace(await loadTowns(), lat, lon).country
  } catch {
    return undefined
  }
}

/**
 * On the first open of a session: read what the browser allows, find a
 * shared location again if it still allows it, and forget it if not.
 */
async function check(scope: string) {
  if (sessionOf(scope)) return
  setSession(scope, {phase: 'checking'})
  const state = await permission()
  const saved = account.get([scope, 'newsLocation'])
  if (saved && (state === 'denied' || state === 'prompt')) {
    account.remove([scope, 'newsLocation'])
    setSession(scope, {
      phase: 'ready',
      permission: state,
      blocked: state === 'denied',
      note: 'turnedOff',
    })
    return
  }
  setSession(scope, {
    phase: 'ready',
    permission: state,
    blocked: state === 'denied',
  })
  if (saved && state === 'granted') void refresh(scope, saved)
}

/** Finds a shared location again, without asking. Keeps the old one if not. */
async function refresh(scope: string, saved: SharedLocation) {
  const result = await getPosition()
  if (result.status !== 'found') return
  const moved = distanceKm(saved.lat, saved.lon, result.lat, result.lon)
  const country =
    moved < SAME_PLACE_KM && saved.country
      ? saved.country
      : await countryAt(result.lat, result.lon)
  /* Removed while we looked: leave it removed. */
  if (!account.get([scope, 'newsLocation'])) return
  account.set([scope, 'newsLocation'], {
    ...saved,
    lat: result.lat,
    lon: result.lon,
    accuracy: result.accuracy,
    country,
    updatedAt: Date.now(),
  })
}

async function save(
  scope: string,
  found: Extract<PositionResult, {status: 'found'}>,
) {
  const country = await countryAt(found.lat, found.lon)
  const now = Date.now()
  account.set([scope, 'newsLocation'], {
    lat: found.lat,
    lon: found.lon,
    accuracy: found.accuracy,
    country,
    sharedAt: now,
    updatedAt: now,
  })
  account.remove([scope, 'newsLocationRemoved'])
  setSession(scope, {
    phase: 'ready',
    permission: 'granted',
    blocked: false,
    note: undefined,
  })
}

function settle(scope: string, result: PositionResult) {
  switch (result.status) {
    case 'found':
      return save(scope, result)
    case 'denied':
      setSession(scope, {
        phase: 'ready',
        permission: 'denied',
        blocked: true,
        note: undefined,
      })
      return
    case 'unavailable':
      setSession(scope, {phase: 'ready', note: 'unavailable'})
      return
    default:
      setSession(scope, {phase: 'ready', note: 'noAnswer'})
  }
}

/**
 * Asks the browser or phone for the position and saves it. Call this only
 * from the reader pressing "Share my location".
 */
async function share(scope: string) {
  const ask = ++asks
  setSession(scope, {phase: 'asking', blocked: false, note: undefined})
  const pending = getPosition()
  const result = await Promise.race([
    pending,
    new Promise<null>(resolve =>
      setTimeout(() => resolve(null), ANSWER_WAIT_MS),
    ),
  ])
  if (result) return settle(scope, result)
  /* No answer yet: say so, but take the answer if it still comes. */
  setSession(scope, {phase: 'ready', note: 'noAnswer'})
  const late = await pending
  if (late.status === 'found' && ask === asks) await save(scope, late)
}

function remove(scope: string) {
  account.remove([scope, 'newsLocation'])
  account.set([scope, 'newsLocationRemoved'], true)
  setSession(scope, {phase: 'ready', note: 'removed'})
}

/**
 * The reader's shared location and what can be done with it, for the
 * account signed in (or for this device when signed out).
 */
export function useNewsLocation() {
  const {currentAccount} = useSession()
  const scope = currentAccount?.did ?? SIGNED_OUT
  const [stored] = useStorage(account, [scope, 'newsLocation'])
  const [removed] = useStorage(account, [scope, 'newsLocationRemoved'])
  const [offerClosed, setOfferClosed] = useStorage(account, [
    scope,
    'newsLocationOfferClosed',
  ])
  const session = useSyncExternalStore(subscribe, () => sessionOf(scope))
  const supported = canLocate()

  useEffect(() => {
    if (supported) void check(scope)
  }, [scope, supported])

  const location = ((): NewsLocation => {
    if (!supported) return {status: 'unsupported'}
    if (session?.phase === 'asking') return {status: 'asking'}
    if (stored) return {status: 'shared', location: stored}
    if (!session || session.phase === 'checking') return {status: 'checking'}
    if (session.blocked) {
      return {status: 'blocked', turnedOff: session.note === 'turnedOff'}
    }
    const note =
      session.note ??
      (removed && session.permission !== 'prompt' ? 'removed' : undefined)
    return {status: 'none', note}
  })()

  return {
    location,
    /** The shared location's country, for the weather and a suggestion. */
    country:
      location.status === 'shared' ? location.location.country : undefined,
    share: () => share(scope),
    remove: () => remove(scope),
    /** Today's offer to share was closed for good. */
    offerClosed: !!offerClosed,
    closeOffer: () => setOfferClosed(true),
  }
}
