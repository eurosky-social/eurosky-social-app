/*
 * Reads the sprite sheet an owner chose to share in their Atmochi pet record
 * (`dev.arigonzalez.atmochi.pet/self`, by Ari Gonzalez, https://atmochi.pet).
 * Only the sheet leaves the record: scores, inventory, gifts and the rest are
 * never kept. People edit their own records, so every field is checked. Pure:
 * no network, no clock.
 */
import {isValidDid} from '@atproto/syntax'

export const ATMOCHI_PET_COLLECTION = 'dev.arigonzalez.atmochi.pet'
export const ATMOCHI_PET_RKEY = 'self'

/**
 * The shared sheet, in the `actor.rpg.sprite` layout: rows face down, left,
 * right and up, and each row is a walk cycle.
 */
export type AtmochiSheet = {
  url: string
  width: number
  height: number
  rows: number
  columns: number
  /** Side of a (square) frame, in sheet pixels. */
  frame: number
  /** Milliseconds per walk frame. */
  speed: number
}

const DID =
  /^did:(plc:[a-z2-7]{24}|web:[a-zA-Z0-9._%-]{1,253}(:[a-zA-Z0-9._%-]{1,253})*)$/
/** Blobs are always CIDv1, raw codec, sha-256. */
const BLOB_CID = /^bafkrei[a-z2-7]{52}$/
const MAX_SHEET_BYTES = 1_000_000
const DEFAULT_SPEED = 180

type Data = Record<string, unknown>
const obj = (value: unknown): Data =>
  value && typeof value === 'object' ? (value as Data) : {}
const int = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max
    ? value
    : undefined

function pdsOrigin(endpoint: unknown): string | undefined {
  if (typeof endpoint !== 'string') return undefined
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:') return undefined
    if (url.username || url.password) return undefined
    return url.origin
  } catch {
    return undefined
  }
}

/** The public URL of the pet record of `did` on its PDS. */
export function atmochiRecordUrl(
  did: string,
  endpoint: unknown,
): string | undefined {
  const origin = pdsOrigin(endpoint)
  if (!origin || !isValidDid(did) || !DID.test(did)) return undefined
  return (
    `${origin}/xrpc/com.atproto.repo.getRecord` +
    `?repo=${encodeURIComponent(did)}` +
    `&collection=${ATMOCHI_PET_COLLECTION}&rkey=${ATMOCHI_PET_RKEY}`
  )
}

/**
 * The sheet shared in a pet record, with its blob on `endpoint` (the owner's
 * PDS). Undefined when the pet has no shared sheet or any part of it does not
 * add up: a PNG blob cut into a whole grid of square frames.
 */
export function readAtmochiSheet(
  record: unknown,
  did: string,
  endpoint: unknown,
): AtmochiSheet | undefined {
  const pet = obj(record)
  if (pet.$type !== undefined && pet.$type !== ATMOCHI_PET_COLLECTION) {
    return undefined
  }
  const sheet = obj(pet.spriteSheet)
  const blob = obj(sheet.spriteSheet)
  const cid = obj(blob.ref).$link
  if (blob.$type !== 'blob' || blob.mimeType !== 'image/png') return undefined
  if (typeof cid !== 'string' || !BLOB_CID.test(cid)) return undefined
  if (int(blob.size, 1, MAX_SHEET_BYTES) === undefined) return undefined
  const width = int(sheet.width, 1, 4096)
  const height = int(sheet.height, 1, 4096)
  const rows = int(sheet.rows, 1, 16)
  const columns = int(sheet.columns, 1, 16)
  const frames = int(sheet.frames, 1, 256)
  const frame = int(sheet.frameWidth, 1, 512)
  if (!width || !height || !rows || !columns || !frames || !frame) {
    return undefined
  }
  // The companion renderer draws square cells that tile the whole sheet.
  if (sheet.frameHeight !== frame) return undefined
  if (columns * frame !== width || rows * frame !== height) return undefined
  if (frames !== rows * columns) return undefined
  const origin = pdsOrigin(endpoint)
  if (!origin || !isValidDid(did) || !DID.test(did)) return undefined
  return {
    url: `${origin}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${cid}`,
    width,
    height,
    rows,
    columns,
    frame,
    speed: int(sheet.animationSpeed, 50, 2000) ?? DEFAULT_SPEED,
  }
}
