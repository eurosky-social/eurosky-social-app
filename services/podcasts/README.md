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

## Apple listing

The player shows only podcasts that Apple Podcasts lists. Apple reviews what
it lists, so this is a light guard against junk: a feed is read on a
listener's word (a pasted address, a link in someone's post), and without it
anyone could have the app show a feed they made up.

It is enforced here, where every feed passes on the web:

- **A feed** is served only if its show is listed; otherwise the answer is
  403 `{"error": "Show not listed"}`, which the app explains to the listener.
- **Search** leaves out unlisted shows. Most results carry an Apple id. For
  the first three without one, Apple is asked (question 2 below); the rest
  without one are left out.

A show counts as listed when either of two questions says yes:

1. Podcast Index, asked by the feed's address, knows an Apple id for it
   (needs the search key);
2. Apple's own search, asked by the show's title, lists a show with this
   feed address, or with this title and author. Titles are compared by
   their letters and digits in any script, and with the same author one
   title may begin with the other ("Show - Publisher" for "Show").

The second exists because publishers serve one show at several addresses and
each directory knows only one. Asked by address alone, two of the nine shows
on the starter shelf were turned away (Brussels Playbook, Affaires sensibles);
with both questions all nine pass, with or without the search key. In a
search test of 23 well-known European shows the rule cost nothing: 20 were
found with it and 20 without.

What to know:

- It is a filter, not proof. A feed that copies a listed show's title and
  author passes the second question.
- An answer is kept in memory for a day when it is yes and an hour when it is
  no. When no directory says yes and one could not be asked, the feed is
  refused with a 503 and nothing is kept. It used to be served, but Apple's
  search stops answering after about 20 questions a minute and anyone can
  ask them through this service, so that let an attacker switch the check
  off. Shows already known to be listed keep working while remembered.
- Apple's search has no key and allows about 20 questions a minute from one
  address. It is asked only when Podcast Index says no, and feeds are cached
  at the edge, so that should be ample; watch it if many unknown feeds are
  opened at once.
- A native build with no proxy configured reads feeds directly and is not
  covered. Set `EXPO_PUBLIC_PODCAST_PROXY_URL` in native builds for the rule
  to hold there.
- `REQUIRE_APPLE_LISTING=false` turns it off.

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
