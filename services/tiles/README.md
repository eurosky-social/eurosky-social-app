# Tile blob CDN

Bunny.net Edge Script that serves the resources of DASL web tiles (see
`src/features/tiles/README.md`) from the edge instead of from each author's
PDS.

## Why it matters

A tile is a bundle of blobs on its author's PDS, and the web loader fetches
every one of them when the tile runs. Without this service each viewer's
browser does that against the PDS directly (`com.atproto.sync.getBlob`), so a
popular tile hammers its author's host, and a PDS that rate-limits or goes
away takes the tile with it. The card thumbnail already rides `cdn.bsky.app`;
this does the same for the tile itself.

## How it works

`GET /blob/<did>/<cid>`:

1. checks the DID (`did:plc` or `did:web`) and the CID (base32 CIDv1) by shape;
2. resolves the DID to its PDS from its DID document (the PLC directory, or the
   `did:web` host), remembered for `DID_TTL` seconds;
3. passes `getBlob` through, following redirects hop by hop (the bsky.social
   entryway answers with one to the account's host), https on public names
   only, since the host comes from a document anyone can write;
4. checks the bytes against the CID (a SHA-256, as every blob of a repo
   has; any other CID is a 400) for every blob it reads whole, up to 8 MiB: a
   PDS that answers a CID with other bytes gets a 502, and nothing that is
   not what its key names is ever cached or answered. Larger blobs are
   streamed, and cannot be checked that way;
5. answers under `*` CORS and the inert headers the reference PDS itself
   sends (`Content-Disposition: attachment`, a sandboxed CSP, `nosniff`,
   `X-Frame-Options: DENY`), with `Cache-Control: public, max-age=3600` and
   the CID as `ETag`; a viewer that already holds
   the blob (`If-None-Match`) is answered 304.

A CID names its bytes for good, so the script stores each blob in the edge
cache (the Cache API) and answers from there afterwards. A missing blob is a
404 cached for `ERROR_SECONDS`; a PDS error is a 502, a rate limit a 503,
neither cached. Bodies above `MAX_BLOB_BYTES` are refused (413 when the PDS
states the length, a failed stream otherwise). A blob missing on a PDS
remembered for over a minute makes the script resolve the DID afresh, in case
the account moved.

## What stops being served, and when

A CID says what a blob is, not whether it should still be served, so the
cache does not keep its own counsel for long.

- **Deleted at its source.** A cached blob is answered on the edge's own
  word for `REVALIDATE_SECONDS` (a day). The first request for it after that
  makes the script ask the blob's PDS whether it still has it (a `getBlob`
  whose body is dropped; `X-Tile-Cache: REVALIDATED`), so a PDS is asked
  about a blob at most once a day per region, and only while someone is
  asking for it. Nothing runs on a schedule: there is no job that walks the
  cache. A blob the PDS no longer has is removed from the cache and answered
  404, and so is every blob of an account that is deleted, deactivated or
  taken down there, or whose DID is tombstoned. So what is removed at its
  source is gone from this host within a day, in every region, with nobody
  doing anything here; what cannot wait a day goes on the deny list.
  Browsers are told an hour, and on Bunny they keep nothing at all (see
  "Verify").
- **A PDS that cannot be asked** (down, rate limiting) leaves the cached copy
  standing (`X-Tile-Cache: STALE`), which is half the point of the cache, but
  only for `STALE_SECONDS` (three days) since it last vouched for the blob. After
  that the blob is a 502 until the PDS answers again.
- **Nobody asks for it.** An entry is dropped `CACHE_SECONDS` (30 days) after
  it was stored.
- **Denied.** See "Takedown".

When a blob's PDS last vouched for it is kept in memory and in a small cache
entry beside the blob's own, per region, so a new isolate does not begin by
asking for everything again. Bumping `CACHE_NAME` in the script still drops
everything at once.

## Takedown

For what must stop being served now, or must stop although its PDS still has
it (illegal content, a legal notice, a DSA order, an erasure request the PDS
has not acted on):

1. In the Bunny dashboard, open the script's Env Configuration and add to
   `DENY` what is to go, separated by commas or spaces:
   - a DID (`did:plc:…`), for every blob of that account;
   - a CID (`bafkrei…`), for that blob in whichever account it is asked for;
   - `<did>/<cid>`, for one blob of one account.
2. Save, and publish the script so that the setting takes effect.
3. Check: `curl -sI https://tiles.<your-domain>/blob/<did>/<cid>` answers
   `451`. A denied blob is never answered, cached or not, and a request for
   one also removes it from that region's cache.
4. Note who asked, when, and what was added, wherever such requests are kept.

Removing an entry from `DENY` serves the blob again, from its PDS if it is
still there. The list lives in one environment setting, which suits a few
dozen entries; a longer list would want a record or a store of its own, which
is not built.

The tile itself is a separate matter: to stop a tile from playing in the app,
its author's verification is what gates it (see the tiles README), and the
switch below stops all of them.

The app points `EXPO_PUBLIC_TILES_BLOB_URL` at this host, and
`tileBlobUrl` (`src/features/tiles/manifest.ts`) builds the `/blob/` URLs;
empty, the app fetches from the PDS as before. The native apps do not use it:
the hosted page they run tiles in (`@dasl/tile-host`) fetches from the PDS
itself.

## The switch

`policy.mjs` is not part of the CDN: it pauses or resumes tile playback for
everyone by writing the `social.mu.tiles.policy` record in the brand's admin
repo (`src/features/tiles/policy.ts` reads it; see the tiles README). Open
apps notice within a minute, with no release.

```bash
node services/tiles/policy.mjs status
node services/tiles/policy.mjs on
node services/tiles/policy.mjs off "Tiles are paused while we look into a problem."
```

`on` writes a record that says tiles play and nothing else (`enabled: true`
and the time); `off` pauses them, and its message, if any, is shown on every
tile card meanwhile. With no record at all, tiles play.

The account is the creator of the trusted-verifier list in
`src/config/brand.json` (`eurosky.social` for mu; `HANDLE` in the environment
names another). `on` and `off` say which account that is and what the policy
is now, then ask for an app password of that account in the terminal, without
showing it. Nothing keeps the password. Where there is no terminal to ask in,
it is read from `APP_PASSWORD`.


`curation.mjs` is not part of the CDN either: it writes the Minis tab's
curation (the categories, each a list of tiles picked by hand, and what is
kept out of Trending and of every category) as the
`social.mu.tiles.curation` record of the same admin account. See the header
of the script and "The categories" in `src/features/tiles/README.md`.

```sh
node services/tiles/curation.mjs status
node services/tiles/curation.mjs check my-curation.json
node services/tiles/curation.mjs put my-curation.json
```

`check` and `put` hold a file to the limits of the lexicon
(`lexicons/social/mu/tiles/curation.json`), which no PDS applies to the
record, and refuse one with no category in it, or with a hidden word under
three characters (it is matched anywhere in a name or description, so it
would hide nearly everything). Where there is a record
already, `put` shows it beside what is to be written and asks before writing
over it; with no terminal to ask in (a script, with `APP_PASSWORD`), it
writes over a record only when given `--yes`. The write names the record it
saw (`swapRecord`), so a record that changed in the meantime is refused
rather than written over.

With no file, `put` writes the curation the app is built with
(`src/features/tiles/curation.default.json`). Until there is a record, every
client goes by that file.

## Post links

`GET /profile/<handle or DID>/post/<rkey>` answers 302 to the same path on the
app (`APP_URL`, default `https://mu.social`). A tile's card links to its post
through this host (`tileCardLink`, `src/features/tiles/links.ts`): the mu apps
open a link to the app's own host as one of their screens, and one without
tile support would open the post the card sits in instead of the page where
the tile plays. The target is `APP_URL` alone and the path is rebuilt from the
two parts once their shape is checked; anything else is a 400 or a 404. A
query is dropped.

The app change must not reach production before this script is published:
until then such a link is a 404.

## Local run

```bash
deno run --allow-net --allow-env services/tiles/bunny/index.ts   # 127.0.0.1:8080
node services/tiles/test.mjs http://127.0.0.1:8080
```

The SDK listens on 8080 when run outside Bunny (no port setting). The test
fetches a real blob of @berjon.com on eurosky.social, checks the bytes against
the CID and the headers, walks the error cases, and follows post links (set
`APP_URL` for the test too where the script has another). Point it at a
deployment to check that too.

```bash
node services/tiles/local.test.mjs
```

`local.test.mjs` starts the script itself (port 8080 must be free) against a
stand-in PLC directory and PDS of its own, and walks what a real PDS will not
do on request: answer a CID with other bytes, lose a blob, lose an account,
go down and come back, and the deny list. It needs `deno` and nothing else.

## Deploy

Once the script exists on Bunny (step 1), it is published from GitHub:
`.github/workflows/deploy-tiles-blob-cdn.yml` runs the local test, publishes
`bunny/index.ts` with Bunny's deploy action and checks the live host,
whenever the script changes on `eurosky/deploy` or when the workflow is run
by hand (Actions > Deploy tile blob CDN > Run workflow). It needs two
repository secrets, `BUNNY_TILES_BLOBS_SCRIPT_ID` and
`BUNNY_TILES_BLOBS_DEPLOY_KEY`, both shown in the Bunny dashboard under the
script's Deployments > Settings. Until they are set the workflow runs and skips
everything, and the file is pasted as before. The loader has the same arrangement
(`deploy-tile-loader.yml`, `BUNNY_TILE_LOADER_SCRIPT_ID`,
`BUNNY_TILE_LOADER_DEPLOY_KEY`).

1. Create a standalone Edge Script in the Bunny dashboard and paste
   `bunny/index.ts`, on its own pull zone and hostname, e.g.
   `tiles.<your-domain>`.
2. Caching is the point, and the pull zone does not do it: Bunny does not
   cache what a standalone script answers and rewrites its `Cache-Control` to
   `no-cache` (seen on tiles.mu.social and rss.mu.social, 2026-11-13, with the
   zone on "Respect origin Cache-Control"). The script therefore keeps blobs
   itself through the Edge Scripting Cache API (`caches`, entries of up to
   100 MB, kept per region) and reports `X-Tile-Cache: HIT` or `MISS`. The one
   zone setting that matters: **Cache expiration time** must not be
   "Override: do not cache", which silently turns the Cache API off. Leave
   **Run script before cache** off.
3. Env Configuration, all optional:
   - `APP_URL`: where post links are redirected (default `https://mu.social`).
   - `ALLOWED_ORIGIN`: `Access-Control-Allow-Origin` (default `*`; the blobs
     are public, and the demo origins fetch them too).
   - `PLC_URL`: the PLC directory (default `https://plc.directory`).
   - `MAX_BLOB_BYTES`: largest blob served (default 52428800, 50 MiB).
   - `DID_TTL`: seconds to remember a DID's PDS (default 3600).
   - `CACHE_SECONDS`: how long a blob nobody asks for stays cached (default
     2592000, 30 days).
   - `REVALIDATE_SECONDS`: how long a cached blob is served before a request
     for it makes the script ask its PDS again whether it still has it
     (default 86400, a day).
   - `STALE_SECONDS`: how long a cached blob outlives the last time its PDS
     vouched for it, while that PDS cannot be asked (default 259200, three
     days).
   - `DENY`: DIDs and CIDs never served (see "Takedown").
   - `ERROR_SECONDS`: a missing blob's cache TTL (default 60).

   `TEST_ORIGINS` is for the local test alone and must never be set on a
   deployment: it lets the script fetch from the origins it lists although
   they are not public https names.
4. Set `EXPO_PUBLIC_TILES_BLOB_URL=https://tiles.<your-domain>` in the web
   build (the demo build script takes `TILES_BLOB_URL`).

## Verify

```bash
node services/tiles/test.mjs https://tiles.<your-domain>
curl -sI https://tiles.<your-domain>/blob/did:plc:izttpdp3l6vss5crelt5kcux/bafkreihdadacrx6zowligm4yqvvdnili6oiyvjbmhtiqj6bb5ug54t3dcy
```

Run the `curl` twice: the second answer should say `X-Tile-Cache: HIT` (or
`REVALIDATED`, when the PDS has just been asked again; the
zone's own `CDN-Cache` stays `MISS`, and `Cache-Control` reads `no-cache`,
both Bunny's doing). The test checks the same thing. Because of that
rewritten header browsers do not keep blobs themselves; each play asks the
edge, which answers from its cache without touching the PDS.

## Limits

- Bunny documents no response size limit, only 128 MB of memory per isolate;
  the body is streamed, not buffered, and `MAX_BLOB_BYTES` keeps a tile from
  pulling anything huge through.
- Range requests are not supported: tiles fetch whole resources.
- `did:web` DIDs with a port (`%3A`) or path segments resolve, but have not
  been exercised against a live account.
