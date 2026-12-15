import {getErrorStatus} from '#/lib/xrpc-error'
import {
  DidNotFoundError,
  resolveDidServiceEndpoint,
} from '#/state/session/identity-resolver'
import {resolveDidAndPds} from '#/state/session/resolve-pds'

/**
 * Where a repo is: the PDS its DID document names.
 *
 * The Minis tab reads dozens of tile records at once, many of them from the
 * same few authors, and each read has to know the author's PDS first. So a
 * DID's PDS is asked for once and remembered for a few minutes, and two
 * reads that want it at the same moment share the one request. Only the DID
 * document is read: the general resolver (`resolveDidAndPds`) also checks
 * that the document's handle points back at the DID, a second request whose
 * answer no read of a record uses.
 *
 * Nothing that decides whether a tile runs is remembered here, only where
 * its bytes are: the verdict on the author is asked for by DID elsewhere
 * (`permissions.ts`), and a PDS that is no longer the account's answers a
 * read with an error, not with another account's record.
 */
const REMEMBERED_MS = 5 * 60e3
const TIMEOUT_MS = 8e3
const MAX_REMEMBERED = 500

/**
 * Thrown when a DID has no repo to read: its DID document is not there (it
 * was never registered, or has been tombstoned), or names no PDS. That is
 * an answer, unlike a directory that could not be reached: a tile of such
 * an account is gone, not waiting for the network.
 */
export class TileRepoGoneError extends Error {
  constructor(did: string) {
    super(`No PDS for ${did}`)
    this.name = 'TileRepoGoneError'
  }
}

const known = new Map<string, {pds: Promise<string>; at: number}>()

async function readPds(did: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const pds = await resolveDidServiceEndpoint({
      did,
      id: '#atproto_pds',
      type: 'AtprotoPersonalDataServer',
      signal: controller.signal,
    })
    if (!pds) throw new TileRepoGoneError(did)
    return pds
  } catch (e) {
    if (e instanceof DidNotFoundError) throw new TileRepoGoneError(did)
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/** The PDS of a DID, from memory when it was asked for lately. */
export function resolveTilePds(
  did: string,
  now: number = Date.now(),
): Promise<string> {
  const remembered = known.get(did)
  if (remembered && now - remembered.at < REMEMBERED_MS) return remembered.pds
  if (known.size >= MAX_REMEMBERED) known.clear()
  const pds = readPds(did)
  known.set(did, {pds, at: now})
  // A lookup that failed is asked again by whoever comes next.
  pds.catch(() => {
    if (known.get(did)?.pds === pds) known.delete(did)
  })
  return pds
}

/**
 * The DID and PDS of a repo named by DID or by handle. A handle (one typed
 * into the composer, or in the address of a tile's page) goes through the
 * general resolver, and is not remembered.
 */
export async function resolveTileRepo(
  repo: string,
): Promise<{did: string; pds: string}> {
  if (repo.startsWith('did:')) {
    return {did: repo, pds: await resolveTilePds(repo)}
  }
  return resolveDidAndPds(repo)
}

/**
 * How long a read may go unanswered before its PDS is taken to be down, and
 * how long one that failed is left alone, in milliseconds.
 */
const UNANSWERED_MS = 2.5e3
const DOWN_MS = 2 * 60e3

/** Until when each PDS that failed a read is left alone. */
const downUntil = new Map<string, number>()
/** When the oldest read a PDS has not answered yet was sent. */
const waitingSince = new Map<string, number>()
/** When any PDS last answered: what tells a PDS that is down from no network. */
let lastAnswerAt = 0

/**
 * Runs a read from a PDS and notes whether it was answered, for
 * `isTilePdsDown`. An answer that is an error is an answer all the same.
 */
export async function readFromPds<T>(
  pds: string,
  read: () => Promise<T>,
): Promise<T> {
  const sentAt = Date.now()
  if (!waitingSince.has(pds)) waitingSince.set(pds, sentAt)
  const answered = () => {
    lastAnswerAt = Date.now()
    downUntil.delete(pds)
  }
  try {
    const result = await read()
    answered()
    return result
  } catch (e) {
    if (getErrorStatus(e) !== undefined) answered()
    else if (lastAnswerAt > sentAt) downUntil.set(pds, Date.now() + DOWN_MS)
    throw e
  } finally {
    waitingSince.delete(pds)
  }
}

/**
 * Whether the PDS of a DID is not answering, so that a list need not wait
 * for every tile on it in turn. It says so only when another PDS has
 * answered in the meantime: with no network at all nothing is down, and
 * everything is worth asking for again. Opening a tile does not go by this.
 */
export async function isTilePdsDown(did: string): Promise<boolean> {
  const pds = await resolveTilePds(did)
  const now = Date.now()
  if ((downUntil.get(pds) ?? 0) > now) return true
  const since = waitingSince.get(pds)
  return (
    since !== undefined && now - since >= UNANSWERED_MS && lastAnswerAt > since
  )
}

/** Forgets every PDS, for tests. */
export function forgetTilePds() {
  known.clear()
  downUntil.clear()
  waitingSince.clear()
  lastAnswerAt = 0
}
