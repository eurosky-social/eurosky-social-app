# Tile loading server

Bunny.net Edge Script that gives every DASL web tile (see
`src/features/tiles/README.md`) a throwaway origin to run on. It is
[`@dasl/tile-server`](https://www.npmjs.com/package/@dasl/tile-server) as one
edge script, so mu no longer depends on `load.webtil.es`.

## What it does

- `load.<BASE_HOST>` serves the dock, under `/.well-known/web-tiles/dock/`:
  the page the app frames. Asked for without a tile origin it mints one, a
  fresh `<20 random letters>.<BASE_HOST>`, and redirects to itself with it:
  each load gets its own origin, cross-origin from mu and from every other
  tile. The dock frames the runtime on that origin and keeps it there: its
  policy lets its frame be at that runtime and nowhere else, so a tile that
  scripts its runtime into following a link out gets a refused navigation,
  and is stopped. Any other path there still answers with a 303 to a fresh
  origin, where a loader from before the dock is told to update.
- On such a tile origin it serves the loader runtime (the shuttle page, its
  scripts and the service worker) under `/.well-known/web-tiles/`, with the
  runtime policy from `@dasl/tile-lexicon`. Every other path there is a dead
  end: a 404 that loads nothing, runs nothing and cannot be framed.
- `/.well-known/web-tiles/wipe` on a tile origin answers with
  `Clear-Site-Data`. The runtime loads it when the app closes a tile, so that
  an origin made for one load does not stay in the browser, with its worker
  registered and whatever the tile stored, for good. It answers a page of
  that origin and no one else (`Sec-Fetch-Site: same-origin`, which the
  browser sets): anything else gets a 403 that clears nothing.
- No shared worker runs on a tile origin. A request there for one
  (`Sec-Fetch-Dest: sharedworker`, which the browser sets), whatever its
  path, gets a 403 dead end that no cache keeps. A shared worker outlives the
  wipe that ends a tile's run, with what it holds: into the next run on a
  tile's CID, and past the close on an origin made for one load. The
  runtime's worker (from `@dasl/tile-server` 4.2.0 on) refuses one while it
  is registered; this is for what reaches the edge once a tile has
  unregistered it, as `@dasl/tile-server`'s own router does.
- `<BASE_HOST>/.well-known/web-tiles/host/` is the page the native apps'
  WebView runs one tile in
  ([`@dasl/tile-host`](https://www.npmjs.com/package/@dasl/tile-host), inlined
  like the runtime), beside the dock and the runtime. Its CSP lets it frame
  this server's tile origins only. The same page is served at
  `<BASE_HOST>/host/`, its address until it moved, which the native builds
  installed before then open: that one can go once no installed build uses
  it.
- A tile's CID, `<the CID of its manifest>.<BASE_HOST>`, is a tile origin
  too, as `@dasl/tile-server` takes it from 4.0 on, but only under a base
  host on a site of its own. The name is decoded and checked as
  `@dasl/tile-lexicon` does it (a CIDv1 of DRISL with a SHA-256, in
  lowercase base32, written the one way it can be: not a pattern), and the
  runtime there serves the one tile whose manifest that CID names, and no
  other. The name is the same at every load. Since `@dasl/tile-loader`
  5.0.0 the loader wipes such an origin before the tile starts there and
  when it is closed, as an origin made for one load, and runs it in a
  credentialless frame unless the host asks for a plain one; but only
  Chromium has credentialless frames, and elsewhere, or in a plain frame, a
  frame there has the cookies of its origin's site: under `t.mu.social`,
  which shares a site with mu.social, a tile would read and set mu.social's
  cookies, and any link to the host page can ask for such an origin
  (`&origin=cid`). So the script takes no tile's CID
  under a base host on the site of mu's own pages (mu.social, mycopunk.it,
  and those of the hosts in `src/config/brand.json`), whatever a request
  says; under a base host on a domain of its own, it takes them with no
  further step (see "A domain of their own, and t.mu.social"). Built
  from a `@dasl/tile-server` older than 4.0, whose runtime holds no such
  origin to its tile, it takes none anywhere.
- Any other name gets a 404. Only names of the shape it mints are tile
  origins, and tiles' CIDs where those are, so the runtime and its worker
  never land on another subdomain.

It never sees tile content: the page embedding the tile hands the resources
to the worker (through the blob CDN, `services/tiles`).

## Files

- `bunny/index.ts`: the script to paste. **Generated**: the runtime files and
  the policy headers are inlined from `node_modules`.
- `template.ts`: its source. Edit this, not the generated file.
- `build.mjs`: `pnpm tiles:loader:build` regenerates the script;
  `pnpm tiles:loader:check` fails if it is stale, and runs in CI with the
  linters. Rerun after bumping `@dasl/tile-server`, `@dasl/tile-lexicon` or
  `@dasl/tile-host`, or changing the hosts in `src/config/brand.json`, **and
  paste the new script into Bunny**: CI keeps the repository consistent, it
  does not deploy. The runtime served has to be the one the app's
  `@dasl/tile-loader` expects.
- `test.mjs`: checks a running instance against the packages (redirect,
  byte-identical runtime, policy headers, dead ends, non-tile names, tiles'
  CIDs under its base host, a cookie jar of 12 kB).

## Local run

```bash
BASE_HOST=localhost deno run --allow-net --allow-env services/tileLoader/bunny/index.ts
node services/tileLoader/test.mjs http://localhost:8080 localhost
```

A tile does not actually render through a plain-http `*.localhost` loader in
a browser (the reference `tiles-loading-server` behaves the same), so the
local check is parity with the reference; a real tile is checked once
deployed. Run with `BASE_HOST=t.mu.social`, and `t.mu.social` as
`test.mjs`'s second argument, the same check covers mu's own names, where
tiles' CIDs are refused: `test.mjs` sends every request to this machine
when its first argument is on `localhost`.

## Deploy

Once the script exists on Bunny, it is published from GitHub:
`.github/workflows/deploy-tile-loader.yml` publishes `bunny/index.ts` with
Bunny's deploy action whenever the generated script changes on
`eurosky/deploy`, or when the workflow is run by hand (Actions > Deploy tile
loader > Run workflow). It needs two repository secrets,
`BUNNY_TILE_LOADER_SCRIPT_ID` and `BUNNY_TILE_LOADER_DEPLOY_KEY`, both shown
in the Bunny dashboard under the script's Deployments > Settings. Until they
are set the workflow runs and skips everything, and the file is pasted as
described here. Either way, run the test against
the deployment afterwards.

`BASE_HOST` defaults to `mu.webtil.es`: the load domain is `load.mu.webtil.es`,
tile origins are `<random>.mu.webtil.es` (and tiles' CIDs, `<CID>.mu.webtil.es`),
and the host page is at `https://mu.webtil.es/.well-known/web-tiles/host/`.
webtil.es's own zone, at Gandi, hands `mu.webtil.es` to Bunny DNS (`mu NS
kiki.bunny.net.` and `mu NS coco.bunny.net.`), so that Bunny can issue the
wildcard certificate.

1. Bunny dashboard: Edge Scripting, a **standalone** script, `bunny/index.ts`
   pasted, deployed. Leave "Run script before cache" off. No env is needed. On
   the script's pull zone, under Caching, **Strip Response Cookies** is off:
   Bunny has it on by default, and it removes the expiries the script sends
   (see "Cookies"). `test.mjs` says so when it is on. And one Edge Rule on
   the pull zone: **Strip Cookies to Origin**, for Request URL `*/*`. Bunny
   then hands the script no request cookie, and no longer refuses a request
   for the cookies it carries (see "Large cookie jars" under "Things to
   know"); `test.mjs` then notes that the CDN hands the script no cookies.
2. On the script's pull zone, three hostnames, with SSL on each:
   `mu.webtil.es` itself (the native host page), `load.mu.webtil.es` and the
   wildcard `*.mu.webtil.es` (its certificate is issued through Bunny DNS).
   The wildcard's certificate does not cover `mu.webtil.es` itself: that
   hostname needs a certificate of its own, which Bunny issues once the apex
   record below points at the pull zone. Without it the host page answers
   with Bunny's `*.b-cdn.net` certificate, and `test.mjs` fails on
   `https://mu.webtil.es/.well-known/web-tiles/host/ is reachable`.
3. DNS (Bunny DNS, zone `mu.webtil.es`): at the apex, a Pull Zone record to
   the script's pull zone (an apex cannot be a CNAME); `load` and `*`, CNAME
   records to the pull zone's `<zone>.b-cdn.net`.
4. Check it:

```bash
node services/tileLoader/test.mjs https://mu.webtil.es mu.webtil.es
```

   It says `tiles' CIDs are tile origins under mu.webtil.es`, and ends with
   `all good`. Without the Edge Rule of step 1, the three checks that send a
   12 kB Cookie header fail with `400, Bunny's own, before the script`.
   `EXPO_PUBLIC_TILES_LOAD_DOMAIN` and
   `EXPO_PUBLIC_TILES_HOST_URL` in `.github/environments/common.env` point
   every web build at it (the demo build takes `TILES_LOAD_DOMAIN`), and the
   same two are the app's built-in defaults (`src/features/tiles/constants.ts`
   and `app.config.js`, which makes the iOS app-bound domain from them), which
   is what native builds use.

Every rebuild of the script (`pnpm tiles:loader:build`) has to be pasted there
too: CI keeps the repository consistent, it does not deploy.

## A domain of their own, and t.mu.social

Until 30 November 2026 tile origins were under `t.mu.social`, which shares a
site with mu.social: a tile's script could set a cookie for `Domain=mu.social`,
and the script took no tile's CID for a tile origin there. Under
`mu.webtil.es`, on webtil.es, no cookie a tile sets reaches mu's hosts, and the
script takes tiles' CIDs with no further step.

`t.mu.social` is retired. Its script became this one, with the new default,
and the builds that had it built in (`load.t.mu.social`, and the host page at
`https://t.mu.social/.well-known/web-tiles/host/` or, older, `/host/`) no
longer show tiles: none of them was a production build. Its hostnames on the
pull zone, and its records in Bunny DNS's mu.social zone (`t`, `load.t`,
`*.t`), go. The web app's cookie scrub (`src/lib/cookies/scrub.ts`) stays a
while, for cookies tiles set for mu.social before the move.

## Cookies

Tile origins are cross-origin from everything, but `<random>.mu.webtil.es`
shares a *site* with webtil.es, and cookies follow sites: a cookie set for
`Domain=webtil.es` is sent to every subdomain, and a script on a subdomain may
set one. webtil.es also runs a loading server of its own (`load.webtil.es` and
its tile origins), make.webtil.es and its check pages: a tile on either server
can set a cookie for all of webtil.es. What keeps tiles apart:

- **Nothing on webtil.es keeps a cookie.** Neither loading server sets one,
  and both expire what reaches them; nothing else there sets one. That is the
  property to keep: anything that runs on webtil.es is to set none.
- **Tiles are framed credentialless on the web** (`TileEmbed/index.web.tsx`).
  In Chromium that gives the frame, and every frame inside it, a cookie jar
  and storage of its own that starts empty and is discarded with the page: a
  tile sees no cookie from outside and none it sets, for any domain, gets
  out. Firefox and Safari ignore the attribute.
- **The wipe clears the site's cookies.** When a tile is closed, and on a
  tile's CID's origin before each run, the runtime loads the wipe, which
  answers `Clear-Site-Data: "storage", "cookies"` (`wipeWithCookiesHeaders`
  in `@dasl/tile-lexicon`): the browser drops every cookie of webtil.es, for
  any host and at any path, whoever set it. Only because nothing on
  webtil.es keeps a cookie.
- **This server expires what reaches it**, where anything does. Deployed
  behind the Edge Rule of Deploy step 1 nothing does: Bunny hands the script
  no request cookie, and the wipe is what clears them. Without that rule: it
  never sets a cookie, and any
  cookie arriving on a request is expired in the answer, for every domain from
  the base host up to its site (`mu.webtil.es`, then `webtil.es`) and
  host-only, as many as fit in 16 kB of `Set-Cookie`. What does not fit is
  expired in the answers to the requests that follow. The expiries say
  `Secure` and `SameSite=None`: tiles are framed in pages of another site,
  mu's, where Chromium takes no expiry without them, and Chromium and Firefox
  take none without `Secure` for a cookie named `__Secure-...`. That needs
  **Strip Response Cookies** off on the pull zone (Deploy, step 1): with it
  on, Bunny removes every expiry. Tile origins are fresh per load, and a
  tile's CID's origin is wiped before and after each run, so their own
  storage never outlives a run anyway.
- **Native** runs each tile in an `incognito` WebView (`TilePlayer.tsx`): a
  cookie store of its own on iOS, never written to disk; on Android the
  app's WebView cookies are removed whenever a tile's WebView starts. The
  app sets none.

What this cannot do: a cookie a tile sets stays until the wipe, and the
tiles loaded beside it, or after it before it is closed, see it on the
paths it names. A tile whose frame is taken away without `Tile.close()` is
not wiped: what it left waits for the next tile's wipe.

## Things to know

- **Another site from the app.** Tile origins under `mu.webtil.es` are
  cross-site from the app and from every `*.mu.social` service: no cookie
  they set reaches mu, and browsers isolate processes by site. They share
  webtil.es with webtil.es's own tile servers (see "Cookies"), so it is not a
  tiles domain used for nothing else. It is what lets tiles' CIDs be tile
  origins.
- **How the script knows mu's site.** It is part of the script, not of its
  settings, so that nothing set in Bunny, and nothing in a request, can
  make a tile's CID a tile origin there: mu.social and mycopunk.it always
  (demo builds of mu's web app run on mycopunk.it, so a tiles domain there
  would share their site), and the sites of the hosts in
  `src/config/brand.json`, which `build.mjs` reads. It refuses to build
  when one of those is not written as a bare host name, in lower case and
  in ASCII (with a scheme, a path or a port, in capitals, in Unicode rather
  than its `xn--` form, with a dot at the end): the script could read no
  site from it, and that site would take tiles' CIDs. A site is read as a
  host's last two labels. Two hosts on one site always end in the same
  two, so this never takes one of mu's for another's; under a public
  suffix of more than one label (`co.uk`) it can take two sites for one,
  which only refuses more. A `BASE_HOST` that is not a plain host name
  takes no CID either.
- **The app asks for no CID origin.** mu web's mothership is made without
  `cidOrigins`, and the native player's address for the host page has no
  `&origin=cid`, so every tile still runs on a fresh origin for each load,
  in a credentialless frame on the web. What asking would gain, since
  `@dasl/tile-loader` 5.0.0: little. The origin is the same at every load,
  but the loader wipes it before the tile starts there and when it is
  closed, so a tile keeps nothing from one load to the next, as on a fresh
  origin. What it would cost: the host name tells DNS and the network which
  tile is shown; any frame of a page that shows the tile, of whatever site,
  can run it there, feed it data and take its messages; and where its frame
  is not credentialless (outside Chromium, or a host that asks for a plain
  one), the cookies of the tiles' domain on every site that shows tiles (a
  channel between tiles). It is a change in `src/features/tiles`, not
  here.
- **Native.** The iOS and Android apps run tiles in a WebView on the hosted
  page, `https://mu.webtil.es/.well-known/web-tiles/host/`
  (`EXPO_PUBLIC_TILES_HOST_URL`; this and the
  load domain are the app's built-in defaults, so a native build needs no
  setting). The page defaults its loading server to `load.<its own host>`,
  which is ours. `app.config.js` derives the iOS app-bound domain,
  `mu.webtil.es`, from the two settings: changing either means a new native
  build.
- Bunny rewrites `Cache-Control` on script responses to `no-cache`, which
  suits the runtime: it revalidates on each load, by ETag.
- **Large cookie jars.** Every request to the loading host or a tile
  origin brings the cookies a tile left there, and the next tiles' loads
  bring them too. In Chromium a page's credentialless tiles share a jar of
  about 11 kB; over HTTP/2 a browser sends each cookie as a field of its
  own, which comes to about 19 kB of headers. Where frames are not
  credentialless (Firefox, Safari, the native WebView) a tile can fill the
  jar the browser keeps for the tiles' site: some 740 kB in Firefox. Bunny
  refuses a request past its own limit before the script runs, a bare 400
  from about 4 kB of cookies, and the limit is not documented: the next
  tiles would fail to load until the page is reloaded, and outside a
  credentialless frame until those cookies are cleared. The Edge Rule of
  Deploy step 1 (Strip Cookies to Origin, `*/*`) ends that: with it Bunny
  takes a 12 kB jar (`test.mjs`), drops it, and hands the request on. If
  the rule is ever taken away, the lock-out comes back.
