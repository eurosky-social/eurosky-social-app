/**
 * Runs the tile blob CDN (services/tiles/bunny/index.ts) under Deno against a
 * stand-in PLC directory and a stand-in PDS, both in this process, and walks
 * what the live test (test.mjs) cannot: a PDS that answers a CID with other
 * bytes, a blob deleted at its source, an account that is gone, a PDS that is
 * down, and the deny list.
 *
 *   node services/tiles/local.test.mjs
 *
 * Needs `deno` on the PATH and port 8080 free (where the SDK listens outside
 * Bunny). The script is told the two stand-ins through TEST_ORIGINS, the one
 * way it fetches anything that is not a public https name. Every run uses
 * DIDs of its own, so nothing a previous run left in Deno's cache is found.
 * Exits non-zero on a failure.
 */
import {spawn} from 'node:child_process'
import {createHash, randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const BASE = 'http://127.0.0.1:8080'
/** Seconds: short, so that the test can wait them out. */
const REVALIDATE = 1
const STALE = 3

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'
function base32(bytes) {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
    value &= (1 << bits) - 1
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}
/** The CID of some bytes as a PDS names a blob: CIDv1, raw, sha2-256. */
function cidOf(bytes) {
  const digest = createHash('sha256').update(bytes).digest()
  return `b${base32(Buffer.concat([Buffer.from([1, 0x55, 0x12, 0x20]), digest]))}`
}
const randomDid = () => `did:plc:${base32(randomBytes(15))}`
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

let failures = 0
function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`)
  if (!ok) failures++
}

/* The stand-in PDS: blobs by CID, and the ways it can misbehave. */
const pds = {
  blobs: new Map(),
  down: false,
  asked: 0,
}
const pdsServer = createServer((req, res) => {
  const url = new URL(req.url, 'http://pds')
  if (url.pathname !== '/xrpc/com.atproto.sync.getBlob') {
    res.writeHead(404).end()
    return
  }
  pds.asked++
  if (pds.down) {
    res.writeHead(503).end()
    return
  }
  const body = pds.blobs.get(url.searchParams.get('cid'))
  if (!body) {
    res
      .writeHead(400, {'content-type': 'application/json'})
      .end(JSON.stringify({error: 'InvalidRequest', message: 'Blob not found'}))
    return
  }
  res
    .writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-length': body.length,
    })
    .end(body)
})

/* The stand-in PLC directory: every DID lives on the PDS, unless it is gone. */
const plc = {gone: new Set(), down: false}
const plcServer = createServer((req, res) => {
  const did = decodeURIComponent(req.url.slice(1))
  if (plc.down) {
    res.writeHead(503).end()
    return
  }
  if (plc.gone.has(did)) {
    res.writeHead(410).end()
    return
  }
  res.writeHead(200, {'content-type': 'application/json'}).end(
    JSON.stringify({
      id: did,
      service: [
        {
          id: '#atproto_pds',
          type: 'AtprotoPersonalDataServer',
          serviceEndpoint: `http://127.0.0.1:${pdsServer.address().port}`,
        },
      ],
    }),
  )
})

const listen = server =>
  new Promise(resolve => server.listen(0, '127.0.0.1', resolve))

async function get(did, cid, headers = {}) {
  const res = await fetch(`${BASE}/blob/${did}/${cid}`, {headers})
  const body = Buffer.from(await res.arrayBuffer())
  return {
    status: res.status,
    state: res.headers.get('x-tile-cache'),
    headers: res.headers,
    body,
  }
}

async function main() {
  await listen(pdsServer)
  await listen(plcServer)
  const pdsOrigin = `http://127.0.0.1:${pdsServer.address().port}`
  const plcOrigin = `http://127.0.0.1:${plcServer.address().port}`

  const did = randomDid()
  const deniedDid = randomDid()
  const good = Buffer.from(`a blob ${randomBytes(8).toString('hex')}`)
  const goodCid = cidOf(good)
  const denied = Buffer.from(`a denied blob ${randomBytes(8).toString('hex')}`)
  const deniedCid = cidOf(denied)
  const paired = Buffer.from(`a blob of two ${randomBytes(8).toString('hex')}`)
  const pairedCid = cidOf(paired)
  const pairedDid = randomDid()

  const deno = spawn(
    'deno',
    ['run', '--allow-net', '--allow-env', join(HERE, 'bunny', 'index.ts')],
    {
      env: {
        ...process.env,
        PLC_URL: plcOrigin,
        TEST_ORIGINS: `${plcOrigin} ${pdsOrigin}`,
        REVALIDATE_SECONDS: String(REVALIDATE),
        STALE_SECONDS: String(STALE),
        DID_TTL: '1',
        ERROR_SECONDS: '1',
        DENY: `${deniedDid}, ${deniedCid} ${pairedDid}/${pairedCid}`,
      },
      stdio: ['ignore', 'inherit', 'inherit'],
    },
  )
  const stop = () => {
    deno.kill()
    pdsServer.close()
    plcServer.close()
  }
  try {
    // Up when it answers anything at all.
    let up = false
    for (let i = 0; i < 100 && !up; i++) {
      await sleep(200)
      up = await fetch(`${BASE}/`).then(
        () => true,
        () => false,
      )
    }
    if (!up) throw new Error('The script did not come up on 8080')

    // ---- A blob is fetched once, checked, and then answered from the cache.
    pds.blobs.set(goodCid, good)
    const first = await get(did, goodCid)
    check(
      'a blob is fetched from its PDS',
      first.status === 200 && first.state === 'MISS' && first.body.equals(good),
      `${first.status} ${first.state}`,
    )
    check(
      'viewers are told a lifetime no longer than the revalidation window',
      first.headers.get('cache-control') === `public, max-age=${REVALIDATE}`,
      first.headers.get('cache-control') ?? '',
    )
    const asked = pds.asked
    const second = await get(did, goodCid)
    check(
      'a repeat is answered from the cache, without asking the PDS',
      second.state === 'HIT' && second.body.equals(good) && pds.asked === asked,
      `${second.state}, PDS asked ${pds.asked - asked} more times`,
    )
    const held = await get(did, goodCid, {'If-None-Match': `"${goodCid}"`})
    check(
      'a viewer that holds the blob is answered 304, with no body',
      held.status === 304 && held.body.length === 0,
      String(held.status),
    )

    // ---- Bytes that are not what the CID names are never served or kept.
    const liar = cidOf(Buffer.from('what was published'))
    pds.blobs.set(liar, Buffer.from('something else entirely'))
    const wrong = await get(did, liar)
    check(
      'bytes that do not match the CID are refused',
      wrong.status === 502 && !wrong.body.includes('something else'),
      `${wrong.status} ${wrong.body.toString().slice(0, 60)}`,
    )
    pds.blobs.set(liar, Buffer.from('what was published'))
    const righted = await get(did, liar)
    check(
      'and were not cached: the right bytes are fetched afterwards',
      righted.status === 200 && righted.state === 'MISS',
      `${righted.status} ${righted.state}`,
    )
    const sha512 = `b${base32(Buffer.concat([Buffer.from([1, 0x55, 0x13, 0x40]), randomBytes(64)]))}`
    const other = await get(did, sha512)
    check('a CID with another hash is refused', other.status === 400)

    // ---- Past the window the PDS is asked whether it still has the blob.
    await sleep(REVALIDATE * 1000 + 300)
    const before = pds.asked
    const again = await get(did, goodCid)
    check(
      'past the window the PDS is asked, and the cached copy served',
      again.state === 'REVALIDATED' &&
        again.body.equals(good) &&
        pds.asked === before + 1,
      `${again.state}, PDS asked ${pds.asked - before} times`,
    )
    const within = await get(did, goodCid)
    check(
      'and not asked again inside the next window',
      within.state === 'HIT' && pds.asked === before + 1,
      within.state ?? '',
    )

    // ---- A PDS that cannot be asked: the copy stands, for a while.
    pds.down = true
    await sleep(REVALIDATE * 1000 + 300)
    const stale = await get(did, goodCid)
    check(
      'a PDS that is down leaves the cached copy standing',
      stale.status === 200 &&
        stale.state === 'STALE' &&
        stale.body.equals(good),
      `${stale.status} ${stale.state}`,
    )
    await sleep((STALE - REVALIDATE) * 1000 + 300)
    const tooStale = await get(did, goodCid)
    check(
      'but not for longer than STALE_SECONDS since it last vouched for it',
      tooStale.status === 502,
      String(tooStale.status),
    )
    pds.down = false
    const back = await get(did, goodCid)
    check(
      'and it is served again once the PDS is back',
      back.status === 200 && back.state === 'REVALIDATED',
      `${back.status} ${back.state}`,
    )

    // ---- Deleted at its source: gone from the cache within the window.
    pds.blobs.delete(goodCid)
    await sleep(REVALIDATE * 1000 + 300)
    const deleted = await get(did, goodCid)
    check(
      'a blob its PDS no longer has is answered 404',
      deleted.status === 404,
      String(deleted.status),
    )
    pds.blobs.set(goodCid, good)
    await sleep(1300) // past ERROR_SECONDS and the DID's TTL
    const refetched = await get(did, goodCid)
    check(
      'and was dropped from the cache: it is fetched anew when it is back',
      refetched.status === 200 && refetched.state === 'MISS',
      `${refetched.status} ${refetched.state}`,
    )

    // ---- An account that is gone takes its cached blobs with it.
    plc.gone.add(did)
    await sleep(REVALIDATE * 1000 + 300)
    const orphan = await get(did, goodCid)
    check(
      'a blob of an account that is gone is answered 404',
      orphan.status === 404,
      String(orphan.status),
    )
    plc.gone.delete(did)

    // ---- The deny list.
    pds.blobs.set(deniedCid, denied)
    pds.blobs.set(pairedCid, paired)
    const byDid = await get(deniedDid, goodCid)
    check('a denied account is answered 451', byDid.status === 451)
    const byCid = await get(did, deniedCid)
    check('a denied CID is answered 451, in any account', byCid.status === 451)
    const byPair = await get(pairedDid, pairedCid)
    check('a denied pair is answered 451', byPair.status === 451)
    await sleep(1300)
    const pairElsewhere = await get(did, pairedCid)
    check(
      'and the same CID in another account is served',
      pairElsewhere.status === 200 && pairElsewhere.body.equals(paired),
      String(pairElsewhere.status),
    )
    check(
      'nothing of a denied blob is in the answer',
      !byCid.body.includes('denied blob'),
    )

    // ---- A blob too large to read whole is streamed, and cached.
    const large = randomBytes(9 * 1024 * 1024)
    const largeCid = cidOf(large)
    pds.blobs.set(largeCid, large)
    const streamed = await get(did, largeCid)
    check(
      'a large blob streams through whole',
      streamed.status === 200 && streamed.body.equals(large),
      `${streamed.status}, ${streamed.body.length} bytes`,
    )
    let state = streamed.state
    for (let i = 0; i < 10 && state !== 'HIT'; i++) {
      await sleep(300)
      state = (await get(did, largeCid)).state
    }
    check('and is cached as it goes', state === 'HIT', state ?? '')
  } finally {
    stop()
  }
  console.log(failures === 0 ? '\nall good' : `\n${failures} failed`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch(e => {
  console.error(e)
  process.exit(1)
})
