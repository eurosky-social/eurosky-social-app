/**
 * The Minis tab's curation: writes the `social.mu.tiles.curation` record in
 * the brand's admin repo (src/features/tiles/curation.ts reads it;
 * lexicons/social/mu/tiles/curation.json is the shape). The record holds
 * the categories of the Minis tab, each a list of tiles picked by hand, and
 * what is kept out of Trending and of every category. Open apps go by a new
 * record within five minutes. No deploy.
 *
 *   node services/tiles/curation.mjs status
 *   node services/tiles/curation.mjs put
 *   node services/tiles/curation.mjs put my-curation.json
 *   node services/tiles/curation.mjs put my-curation.json --yes
 *   node services/tiles/curation.mjs check my-curation.json
 *
 * `status` prints what the record holds now. `put` writes a file as the
 * record: the one named, or the curation the app is built with
 * (src/features/tiles/curation.default.json) when none is. `check` reads a
 * file the way `put` would and says what is wrong with it, writing nothing.
 * With no record at all, every client goes by the curation it was built
 * with, so the first `put` changes nothing until the file is edited.
 *
 * A record that is already there is not written over without a word: `put`
 * shows it beside what is to be written and asks, in the terminal, whether
 * to go on. A run with no terminal to ask in must say so itself, with
 * `--yes`. The write names the record it saw (`swapRecord`), so one that
 * somebody else changed in the meantime is refused, not written over.
 *
 * A file is `{categories: [{id, name, tiles}], hidden: {tiles, text,
 * categories}}`. A tile is `{uri, note}`: the at-URI of its ing.dasl.masl
 * record, repo by DID, and a note for whoever keeps the list (its name,
 * say), which no client shows.
 *
 * The record is the admin account's: the creator of the trusted-verifier
 * list in src/config/brand.json (eurosky.social for mu), or HANDLE when the
 * environment sets one. `put` asks for an app password of that account in
 * the terminal, without showing it; nothing keeps it. A run with no
 * terminal to ask in (a script) takes it from APP_PASSWORD. `status` and
 * `check` need neither. Zero dependencies.
 */
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const COLLECTION = 'social.mu.tiles.curation'
const RKEY = 'self'
const PUBLIC_API = 'https://public.api.bsky.app'
const DEFAULT_FILE = fileURLToPath(
  new URL('../../src/features/tiles/curation.default.json', import.meta.url),
)

const args = process.argv.slice(2)
const flags = args.filter(arg => arg.startsWith('--'))
const [command, file] = args.filter(arg => !arg.startsWith('--'))
const yes = flags.includes('--yes')
if (
  !['status', 'put', 'check'].includes(command) ||
  (command === 'check' && !file) ||
  flags.some(flag => flag !== '--yes') ||
  (yes && command !== 'put')
) {
  console.error(
    'usage: node services/tiles/curation.mjs status | put [file.json] [--yes] | check file.json',
  )
  process.exit(2)
}

const TILE_URI =
  /^at:\/\/did:[a-z]+:[A-Za-z0-9._:%-]+\/ing\.dasl\.masl\/[A-Za-z0-9._~:-]+$/

const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'})

/**
 * A file's curation as the record it becomes, and what is wrong with it.
 * The checks are the ones the app applies when it reads the record
 * (`parseTilesCuration`), which drops what fails them without a word, and
 * the limits of the lexicon, which no PDS applies (the record is written
 * with `validate: false`): here each is said out loud, so that a typo does
 * not quietly empty a category.
 */
function toRecord(value) {
  const problems = []
  /** Holds a string to a lexicon's `maxGraphemes` and `maxLength` (in UTF-8). */
  const within = (text, where, {maxGraphemes, maxLength}) => {
    if (maxGraphemes && [...graphemes.segment(text)].length > maxGraphemes) {
      problems.push(`${where}: more than ${maxGraphemes} characters`)
    } else if (Buffer.byteLength(text, 'utf8') > maxLength) {
      problems.push(`${where}: more than ${maxLength} bytes`)
    }
  }
  const tile = (entry, where) => {
    const uri = typeof entry === 'string' ? entry : entry?.uri
    if (typeof uri !== 'string' || !TILE_URI.test(uri)) {
      problems.push(
        `${where}: not a tile's at-URI by DID: ${JSON.stringify(entry)}`,
      )
      return undefined
    }
    const note = typeof entry === 'object' ? entry.note : undefined
    if (note !== undefined && typeof note !== 'string') {
      problems.push(`${where}.note: not text`)
      return {uri}
    }
    if (!note) return {uri}
    within(note, `${where}.note`, {maxGraphemes: 120, maxLength: 1200})
    return {uri, note}
  }
  const tiles = (list, where, max) => {
    if (list !== undefined && !Array.isArray(list)) {
      problems.push(`${where}: not a list`)
      return []
    }
    if ((list ?? []).length > max) problems.push(`${where}: more than ${max}`)
    const seen = new Set()
    return (list ?? [])
      .map((entry, i) => tile(entry, `${where}[${i}]`))
      .filter(entry => {
        if (!entry) return false
        if (seen.has(entry.uri)) {
          problems.push(`${where}: ${entry.uri} is listed twice`)
          return false
        }
        seen.add(entry.uri)
        return true
      })
  }
  const words = (list, where, maxLength, minLength = 1) => {
    if (list === undefined) return []
    if (
      !Array.isArray(list) ||
      list.some(w => typeof w !== 'string' || !w.trim())
    ) {
      problems.push(`${where}: not a list of words`)
      return []
    }
    if (list.length > 50) problems.push(`${where}: more than 50`)
    return list.map((w, i) => {
      within(w.trim(), `${where}[${i}]`, {maxLength})
      if (w.trim().length < minLength) {
        problems.push(
          `${where}[${i}]: shorter than ${minLength} characters, which would hide far too much`,
        )
      }
      return w.trim()
    })
  }
  if (!Array.isArray(value?.categories)) {
    problems.push('categories: missing, or not a list')
    return {problems}
  }
  // The app takes a record with no usable category for a broken one.
  if (value.categories.length === 0) problems.push('categories: empty')
  if (value.categories.length > 12) problems.push('categories: more than 12')
  const ids = new Set()
  const categories = value.categories.map((category, i) => {
    const where = `categories[${i}]`
    const id = category?.id
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(id)) {
      problems.push(
        `${where}.id: lower-case letters, digits and hyphens, 32 at most`,
      )
    } else if (ids.has(id)) {
      problems.push(`${where}.id: "${id}" is used twice`)
    }
    ids.add(id)
    if (typeof category?.name !== 'string' || !category.name.trim()) {
      problems.push(`${where}.name: missing`)
    } else {
      within(category.name.trim(), `${where}.name`, {
        maxGraphemes: 40,
        maxLength: 400,
      })
    }
    const listed = tiles(category?.tiles, `${where}.tiles`, 100)
    if (listed.length === 0) problems.push(`${where}.tiles: empty`)
    return {id, name: String(category?.name ?? '').trim(), tiles: listed}
  })
  if (
    value.hidden !== undefined &&
    (value.hidden === null ||
      typeof value.hidden !== 'object' ||
      Array.isArray(value.hidden))
  ) {
    problems.push('hidden: not an object')
    return {problems}
  }
  const hidden = value.hidden ?? {}
  return {
    problems,
    record: {
      $type: COLLECTION,
      categories,
      hidden: {
        tiles: tiles(hidden.tiles, 'hidden.tiles', 500),
        // Matched anywhere in a name or description: "a" would hide it all.
        text: words(hidden.text, 'hidden.text', 200, 3),
        categories: words(hidden.categories, 'hidden.categories', 64),
      },
      updatedAt: new Date().toISOString(),
    },
  }
}

function describe(value) {
  if (!value)
    return 'no curation record: clients go by the one they were built with'
  const lines = [`curation of ${value.updatedAt}`]
  for (const category of value.categories ?? []) {
    lines.push(
      `  ${category.id} (${category.name}): ${category.tiles?.length ?? 0} tiles`,
    )
  }
  const hidden = value.hidden ?? {}
  lines.push(
    `  hidden: ${hidden.tiles?.length ?? 0} tiles, text ${JSON.stringify(hidden.text ?? [])}, categories ${JSON.stringify(hidden.categories ?? [])}`,
  )
  return lines.join('\n')
}

/** The curation a file holds, checked; exits when there is something wrong with it. */
function readFile(path) {
  let value
  try {
    value = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    console.error(`${path}: ${e.message}`)
    process.exit(1)
  }
  const {problems, record} = toRecord(value)
  if (problems.length > 0) {
    console.error(
      `${path} has ${problems.length} problem(s); nothing was written:`,
    )
    for (const problem of problems) console.error(`  ${problem}`)
    process.exit(1)
  }
  return record
}

if (command === 'check') {
  console.log(describe(readFile(file)))
  console.log('No problems found.')
  process.exit(0)
}

/**
 * Asks for a line in the terminal. With `hidden`, without showing what is
 * typed or pasted. Undefined when there is no terminal to ask in.
 */
function ask(question, {hidden = false} = {}) {
  const {stdin, stderr} = process
  if (!stdin.isTTY || !stderr.isTTY) return Promise.resolve(undefined)
  return new Promise((resolve, reject) => {
    let typed = ''
    const done = () => {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.off('data', onData)
      stderr.write('\n')
    }
    const show = text => {
      if (!hidden) stderr.write(text)
    }
    const onData = chunk => {
      for (const ch of chunk.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          done()
          return resolve(typed)
        }
        if (ch === '\u0003' || ch === '\u0004') {
          done()
          return reject(new Error('cancelled'))
        }
        if (ch === '\u007f' || ch === '\b') {
          if (typed) show('\b \b')
          typed = typed.slice(0, -1)
        } else if (ch >= ' ') {
          typed += ch
          show(ch)
        }
      }
    }
    stderr.write(question)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.on('data', onData)
  })
}

/** The admin handle: the env, else the brand's verifier-list creator. */
function adminActor() {
  if (process.env.HANDLE) return process.env.HANDLE
  const brand = JSON.parse(
    readFileSync(
      fileURLToPath(new URL('../../src/config/brand.json', import.meta.url)),
      'utf8',
    ),
  )
  const uri = brand.verification?.trustedVerifierListUris?.[0]
  if (!uri) throw new Error('no trusted-verifier list in brand.json')
  return uri.split('/')[2]
}

async function json(url, init) {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(
      `${new URL(url).pathname} ${res.status}: ${JSON.stringify(body)}`,
    )
    err.body = body
    throw err
  }
  return body
}

async function resolveDid(actor) {
  if (actor.startsWith('did:')) return actor
  const r = await json(
    `${PUBLIC_API}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`,
  )
  return r.did
}

/** The account's PDS, and the handle its DID document gives it, if any. */
async function resolveAccount(did) {
  let url = `https://plc.directory/${did}`
  if (did.startsWith('did:web:')) {
    // AT accounts only use a did:web that is a host (with a port as %3A):
    // one with a path is refused rather than read from the wrong place.
    const host = did.slice('did:web:'.length)
    if (host.includes(':')) {
      throw new Error(`a did:web with a path is not an AT account: ${did}`)
    }
    url = `https://${decodeURIComponent(host)}/.well-known/did.json`
  }
  const doc = await json(url)
  const pds = doc.service?.find(s => s.id === '#atproto_pds')?.serviceEndpoint
  if (!pds) throw new Error(`no PDS in the DID document of ${did}`)
  const handle = doc.alsoKnownAs
    ?.find(aka => typeof aka === 'string' && aka.startsWith('at://'))
    ?.slice('at://'.length)
  return {pds, handle}
}

const actor = adminActor()
const did = await resolveDid(actor)
const {pds, handle} = await resolveAccount(did)
// What the account is called when it is named to whoever runs this.
const name = actor.startsWith('did:') ? (handle ?? actor) : actor

/** The record as it is now, with its CID; null when there is none. */
async function current() {
  try {
    const r = await json(
      `${pds}/xrpc/com.atproto.repo.getRecord?repo=${did}&collection=${COLLECTION}&rkey=${RKEY}`,
    )
    return {value: r.value, cid: r.cid}
  } catch (e) {
    if (e.body?.error === 'RecordNotFound') return null
    throw e
  }
}

console.log(`${name} (${did}) on ${pds}`)
if (command === 'status') {
  console.log(describe((await current())?.value))
  process.exit(0)
}

const record = readFile(file ?? DEFAULT_FILE)
const live = await current()
console.log(`now: ${describe(live?.value)}`)
console.log(`to write, from ${file ?? DEFAULT_FILE}: ${describe(record)}`)
if (live && !yes) {
  // Every open app goes by the record: writing over it is asked about.
  let answer
  try {
    answer = await ask(
      `Write over the curation of ${live.value?.updatedAt ?? 'unknown date'}? Type "yes" to go on: `,
    )
  } catch {
    answer = ''
  }
  if (answer === undefined) {
    console.error(
      'There is a curation record already, and no terminal to ask in: pass --yes to write over it. Nothing was written.',
    )
    process.exit(2)
  }
  if (answer.trim().toLowerCase() !== 'yes') {
    console.error('Not confirmed: nothing was written.')
    process.exit(1)
  }
}
let password = process.env.APP_PASSWORD
if (!password) {
  try {
    password = (await ask(`App password for ${name}: `, {hidden: true}))?.trim()
  } catch {
    console.error('Cancelled: nothing was written.')
    process.exit(130)
  }
}
if (!password) {
  console.error(
    `An app password of ${name} is required: run this in a terminal, which asks for it, or set APP_PASSWORD.`,
  )
  process.exit(2)
}
const session = await json(`${pds}/xrpc/com.atproto.server.createSession`, {
  method: 'POST',
  headers: {'content-type': 'application/json'},
  body: JSON.stringify({identifier: actor, password}),
})
if (session.did !== did) {
  throw new Error(`signed in as ${session.did}, expected ${did}`)
}
try {
  await json(`${pds}/xrpc/com.atproto.repo.putRecord`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${session.accessJwt}`,
    },
    body: JSON.stringify({
      repo: did,
      collection: COLLECTION,
      rkey: RKEY,
      record,
      // The schema is not published anywhere a PDS could check it against.
      validate: false,
      /*
       * Only over the record that was shown above, or, when there was
       * none, only if there is still none (null).
       */
      swapRecord: live?.cid ?? null,
    }),
  })
} catch (e) {
  if (e.body?.error === 'InvalidSwap') {
    console.error(
      'The record changed while this ran, so nothing was written. Run status, and try again.',
    )
    process.exit(1)
  }
  throw e
}
console.log('Written. Open apps go by it within five minutes.')
