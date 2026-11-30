# Podcast feed proxy

The podcast player (`src/features/podcasts`) reads each show's RSS feed. Most
podcast feeds send no CORS headers, so a web build cannot fetch them from the
browser. This service refetches a feed and re-serves it with CORS headers.

It also carries search: with `?search=<words>` it asks a podcast directory and
returns the matching shows, so the directory sees this service and not the
listener. The directory is Podcast Index when `PODCAST_INDEX_KEY` and
`PODCAST_INDEX_SECRET` are set, and fyyd.de when they are not (see "Search
key" below).

Audio, video and covers never pass through it. The player loads them straight
from the publisher.

## Local dev (web)

```bash
node services/podcasts/dev-proxy.mjs       # listens on :8789
```

A local web dev build looks for it there without any env setup. To point the
app elsewhere:

```bash
EXPO_PUBLIC_PODCAST_PROXY_URL=http://localhost:8789
```

The app appends `?url=<feed>` itself. Native builds can read feeds directly, so
the proxy is optional there; when the variable is set, native uses it too.

## Search key

Podcast Index gives out a free key and secret at
<https://api.podcastindex.org>. Every request is signed with both, so they
live only in this service's environment and never in the app.

- **Local:** put the two lines in the repo's `.env` (ignored by git; only
  `EXPO_PUBLIC_` variables reach the app bundle) and start the proxy with
  `node --env-file=.env services/podcasts/dev-proxy.mjs`.
- **Bunny:** add both under the script's Env Configuration as secrets.

Without them search still works, through fyyd's much smaller index. The
response says which directory answered (`source`), and the app credits
Podcast Index under its results.

## Episode comments

`POST ?anchor` with a JSON body `{"feedUrl": "...", "id": "..."}` makes sure
an episode has the post its comments reply to, and answers `{uri, cid}`. The
app calls it when someone writes an episode's first comment. See "Comments on
episodes" in `src/features/podcasts/README.md`.

The post is written by an account mu runs, so the service is careful about
what anyone can make that account say:

- the show must be listed in Podcast Index and not marked dead (needs the
  search key above; without it the service refuses, unless
  `ANCHOR_ALLOW_UNLISTED=true`, which is for local use only);
- the episode must be in that show's feed, read at that moment;
- the post holds only the show's and the episode's titles, cut to length.

It does not check who is asking, and it has no rate limit of its own. Before
this is switched on in production, put one in front of it, and decide who
watches the account: a feed's titles are its publisher's words, and Podcast
Index lists almost anything submitted to it.

Settings (the repo's `.env` locally, Env Configuration on Bunny):

| Name                    | What                                                            |
| ----------------------- | --------------------------------------------------------------- |
| `ANCHOR_IDENTIFIER`     | The account's handle or DID. Without it, no episode comments.   |
| `ANCHOR_APP_PASSWORD`   | An app password for it. A secret.                               |
| `ANCHOR_PDS_URL`        | Its PDS. Default `https://eurosky.social`.                      |
| `PUBLIC_APP_URL`        | Where episode pages are. Default `https://mu.social`.           |
| `ANCHOR_ALLOW_UNLISTED` | `true` skips the Podcast Index check. Local only.               |

The app needs the same account's DID as `EXPO_PUBLIC_PODCAST_ANCHOR_DID`. The
service signs in once and keeps the session while its process lives; a PDS
limits sign-ins per account per day, so a host that restarts the script for
every request would run into that.

## Production

`bunny/index.ts` is the production equivalent (Bunny Edge Scripting), set up
like the sibling services: create a standalone Edge Script on its own hostname,
paste the file, and point `EXPO_PUBLIC_PODCAST_PROXY_URL` at it in the web
build. It has not been deployed yet.

The newsroom proxy (`services/rss`) only fetches from a list of publisher
hosts. This one cannot: a listener may add any show. Both versions here apply
the same rules instead:

- GET only, http(s) only, public host names on ports 80 and 443 only. IP
  literals and local names are refused, and redirects are followed by hand so
  a hop cannot leave those rules.
- The body must be RSS. A web page, JSON or any other file gets a 415, so the
  service cannot be used to read arbitrary sites.
- Feeds over 16 MB are refused, and a feed is cut to its newest 150 episodes
  (`MAX_ITEMS`). A daily show's full feed runs to several megabytes; cut, it is
  a few hundred kilobytes.
- The edge script caches a feed for 15 minutes (`CACHE_SECONDS`), so many
  listeners of one show cost about one upstream fetch per interval.

The host name check looks at names, not at the addresses they resolve to. On
Bunny's edge there is no private network behind the script to reach, which is
why that is enough there; do not run the dev proxy on a machine where it
matters.
