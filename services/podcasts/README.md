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

The app appends `?url=<feed>` itself. Every platform reads feeds through the
proxy, native too: without the variable the player is off, since reading a
feed directly would get round the Apple listing rule below.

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

## Apple listing

The player shows only podcasts that Apple Podcasts lists. Apple reviews what
it lists, and a feed is read on a listener's word (a pasted address, a link
in someone's post), so without this anyone could have the app show a feed
they made up.

The rule is strict: **a feed is fetched for a listener only from an address
that Apple gives for a show.** It is enforced here, and the app reads every
feed through here, on every platform.

| The feed is | Answer | What the app does |
| --- | --- | --- |
| at the address Apple gives for a show | 200, the feed | shows it |
| a listed show, at another address | 409 `{"error": "Show moved", "canonical": "<Apple's address>"}` | reads Apple's address instead, once |
| not a show Apple lists | 403 `{"error": "Show not listed"}` | says so |
| not checkable just now | 503 `{"error": "Listing could not be checked"}` | says it could not be reached |

The second row covers two cases with one answer. Publishers serve one show at
several addresses, and a made-up feed can copy a listed show's title and
author. Either way the listener ends up at Apple's address, so a copy only
ever sends people to the real show.

How Apple's address is found:

1. Podcast Index, asked by the feed's address, gives the show's Apple id
   (needs the search key), and Apple's lookup gives that id's address.
2. Otherwise Apple's search, asked by the show's title: a result with this
   very address, or with the same title and author. Titles are compared by
   their letters and digits in any script, and with the same author one
   title may begin with the other ("Show - Publisher" for "Show").

Search follows the same rule: results with an Apple id are kept, the first
three without one are put to Apple and shown at Apple's address, and the
rest are left out.

What to know:

- **Apple gives no address for a few shows it lists.** Where Podcast Index
  has the Apple id for the feed, that is taken as Apple's word. The rest
  have to be named by hand: `HAND_CHECKED_FEEDS` in the script (one so far,
  Affaires sensibles) and `ALLOWED_FEEDS`, a comma-separated list, in the
  environment.
- **Nothing is served on doubt.** When Apple cannot be asked, the answer is
  503 and nothing is remembered. The one exception is a feed Podcast Index
  ties to an Apple id while Apple's lookup is down: it is served, since
  nobody can make the index say so. An answer is otherwise kept in memory
  for a day, and a no is also cached at the edge for a day.
- **Apple's search and lookup have no key** and allow about 20 questions a
  minute from one address. Feeds are cached at the edge and answers are
  remembered, and the service holds itself to about 20 questions a minute
  (see "Limits"), so many new shows opened at once will see 503s for up to a
  minute. That limit is the thing to watch.
- **Apple's address can be a different file.** Freak Show's `m4a` feed moves
  to its `mp3` one, which has no chapter marks.
- **It rests on Apple's review.** A show Apple lists is shown, whatever it
  is.
- On the starter shelf (10 addresses tried) 7 were Apple's own, 2 moved to
  Apple's and one is hand-checked. A feed copying Today in Focus was sent to
  the Guardian's, and a made-up one was refused.
- `REQUIRE_APPLE_LISTING=false` turns it off, for local testing.

## Limits

Three limits, each for a different thing.

| Limit | Where | Over it |
| --- | --- | --- |
| 20 requests a second from one address, burst 40 | pull zone, Network limits | Bunny slows or refuses the address |
| about 20 questions to Apple a minute | script (`APPLE_PER_MINUTE`, 2 a copy) | 503 `Listing could not be checked`, `Retry-After: 60` |
| about 100 searches a minute from one address | script (`SEARCHES_PER_ADDRESS`, 10 a copy; `SEARCHES_PER_MINUTE`, 120 a copy in all) | 429 `Too many searches`, `Retry-After: 60` |

- **The two in the script are rough.** They count in memory, and Bunny runs
  about ten copies of the script at one location, each with its own count,
  with every request going to any of them (measured 5 December 2026: 40
  requests were answered by 10 copies). So the numbers in the script are a
  tenth of what is meant, and the real ceiling moves with the number of
  copies. The `X-Copy` response header names the copy and how many requests
  it has answered. Exact limits need a shared store (Bunny Database).
- The Apple budget is there so that nobody can spend Apple's allowance by
  asking for made-up feeds. A show already checked costs no question, and a
  feed Podcast Index ties to an Apple id is served even with the budget
  spent.
- Only searches that reach the script are counted. One the edge has cached
  (15 minutes) costs nothing and counts for nothing.
- A 429 is sent with `no-store`, so one listener's refusal is never cached
  as the answer to a search.
- The app paces itself under the flood limit: it sends its first 20 feed
  requests at once and the rest at 10 a second
  (`src/features/podcasts/feedSource.ts`), so a long list of followed shows
  loads in turn instead of being refused.
- Opening the player reads about ten feeds at once, and an office or a
  mobile network can share one address, which is why the flood limit is
  loose.

## Production

`bunny/index.ts` is the production equivalent (Bunny Edge Scripting), set up
like the sibling services: a standalone Edge Script on its own hostname,
`podcasts.mu.social`, with the file pasted in. `EXPO_PUBLIC_PODCAST_PROXY_URL`
points at it for every environment (`.github/environments/common.env`).

It is the Edge Script `mu-podcasts` (pull zone `mu-podcasts-61972`), live
since 5 December 2026. Two settings on it matter:

- **Smart Cache is off** on the pull zone. With it on, Bunny caches only
  files it takes for static ones, and feeds and search answers were never
  cached. With it off, the zone follows the script's `Cache-Control`.
- **Vary Cache by URL Query String is on** (the default). Every feed is a
  different `?url=`, so without it one feed would be served for all.
- **Requests limit** per address is set on the pull zone (see "Limits").

After changing the script's secrets, purge the zone's cache: search answers
are cached for 15 minutes.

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
