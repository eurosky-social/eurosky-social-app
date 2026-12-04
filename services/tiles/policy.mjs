/**
 * The tiles switch: pauses or resumes tile playback for every mu user at
 * once by writing the `social.mu.tiles.policy` record in the brand's admin
 * repo (src/features/tiles/policy.ts reads it; lexicons/social/mu/tiles/
 * policy.json is the shape). Open apps notice within a minute. No deploy.
 *
 *   node services/tiles/policy.mjs status
 *   node services/tiles/policy.mjs on
 *   node services/tiles/policy.mjs off "Tiles are paused while we look into a problem."
 *
 * `on` writes a record that says tiles play, and nothing else; `off` pauses
 * them, with the message, if there is one, shown on every tile card
 * meanwhile. `resume` and `pause` are the same two under their older names.
 *
 * The record is the admin account's: the creator of the trusted-verifier
 * list in src/config/brand.json (eurosky.social for mu), or HANDLE when the
 * environment sets one. `on` and `off` ask for an app password of that
 * account in the terminal, without showing it; nothing keeps it. A run with
 * no terminal to ask in (a script) takes it from APP_PASSWORD. `status`
 * needs neither. Zero dependencies.
 */
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const COLLECTION = 'social.mu.tiles.policy'
const RKEY = 'self'
const PUBLIC_API = 'https://public.api.bsky.app'

const [asked, ...rest] = process.argv.slice(2)
const message = rest.join(' ').trim()
const command = {on: 'resume', off: 'pause'}[asked] ?? asked
if (!['status', 'pause', 'resume'].includes(command)) {
  console.error(
    'usage: node services/tiles/policy.mjs status | on | off [message]',
  )
  process.exit(2)
}

/**
 * Asks for a line in the terminal without showing what is typed or pasted.
 * Undefined when there is no terminal to ask in.
 */
function askHidden(question) {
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
        if (ch === '\u007f' || ch === '\b') typed = typed.slice(0, -1)
        else if (ch >= ' ') typed += ch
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

async function current() {
  try {
    const r = await json(
      `${pds}/xrpc/com.atproto.repo.getRecord?repo=${did}&collection=${COLLECTION}&rkey=${RKEY}`,
    )
    return r.value
  } catch (e) {
    if (e.body?.error === 'RecordNotFound') return null
    throw e
  }
}

function describe(value) {
  if (!value) return 'tiles play (no policy record)'
  if (value.enabled !== false) return `tiles play (since ${value.updatedAt})`
  return `tiles PAUSED since ${value.updatedAt}${value.message ? `: ${value.message}` : ''}`
}

if (command === 'status') {
  console.log(`${name} (${did}) on ${pds}`)
  console.log(describe(await current()))
  process.exit(0)
}

console.log(`${name} (${did}) on ${pds}`)
console.log(`now: ${describe(await current())}`)
let password = process.env.APP_PASSWORD
if (!password) {
  try {
    password = (await askHidden(`App password for ${name}: `))?.trim()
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

const record = {
  $type: COLLECTION,
  enabled: command === 'resume',
  ...(command === 'pause' && message ? {message} : {}),
  updatedAt: new Date().toISOString(),
}
const put = await json(`${pds}/xrpc/com.atproto.repo.putRecord`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    authorization: `Bearer ${session.accessJwt}`,
  },
  body: JSON.stringify({repo: did, collection: COLLECTION, rkey: RKEY, record}),
})
console.log(`${put.uri}`)
console.log(`now: ${describe(record)}`)
