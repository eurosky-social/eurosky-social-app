# Events in mu: research and plan

Status: research done 2026-11-30; the event screen, the RSVP list, the
reworked post embed and a switched-off discover page are built on `flo/events`
(section 7). Event creation and editing are out of scope.

All events here are `community.lexicon.calendar.event` records with
`community.lexicon.calendar.rsvp` records pointing at them. atmo.rsvp,
Smoke Signal, OpenMeet, Blacksky, Oso and mu all read and write the same two
lexicons, so an event made in one app can be shown and RSVP'd to in any other.

## 1. What mu has today

Only the custom embed in `src/features/customEmbeds/atmoRsvp/`.

- **Detects** links of the form `https://atmo.rsvp/p/{actor}/e/{rkey}` in an
  `app.bsky.embed.external` link card. Nothing else: not Smoke Signal links,
  not links to mu's own site, not a bare AT-URI.
- **Reads** the event from atmo.rsvp's public XRPC,
  `rsvp.atmo.event.getRecord?uri=…&hydrateRsvps=12&profiles=true`, after
  resolving a handle to a DID through the viewer's AppView. The viewer's own
  RSVP comes from the same index, `rsvp.atmo.rsvp.listRecords?actor=…&subjectUri=…`.
- **Writes** RSVPs straight to the viewer's PDS (`createRecord` / `putRecord` /
  `deleteRecord` on `community.lexicon.calendar.rsvp`). The two buttons are
  Going and Interested; pressing the active one deletes the RSVP. The going
  count updates optimistically.
- **Pressing the card** opens the atmo.rsvp web page. mu has no event screen,
  no list of events and no route for one.

Where it falls short:

- No event screen: the full description, the end time, the event's links,
  the host and the attendee list are only on atmo.rsvp.
- **The attendee faces never show.** atmo.rsvp keys the hydrated RSVPs by the
  short status (`going`), but the embed looks them up by the full token
  (`community.lexicon.calendar.rsvp#going`), so the list is always empty and
  only the "+N" bubble shows once more than five people go. Checked against
  the live service.
- Time is shown in the viewer's timezone only, labelled "your time". The
  event's own timezone (`timezone` on the record) is ignored, so an in-person
  event abroad reads at a time nobody there would recognise.
- Only the first location is read; online links in `uris` are ignored; the
  event image comes from the link card's thumb, not the record.
- No moderation: the host's labels, blocks and mutes are not applied, and
  attendee faces would not be filtered either.
- The viewer's RSVP is read from the index, which lags writes made in other
  apps; duplicate RSVP records (other apps leave them) are not handled.
- The atmo.rsvp URL is hard-coded in `api.ts`.

## 2. Blacksky

Reference: `blacksky.community` at `origin/main`.

**Data.** Blacksky indexes events and RSVPs in its own AppView
(`api.blacksky.community`) and serves them through its own lexicons:
`community.blacksky.calendar.getEvents` (by URIs, max 25),
`getEventRsvps` (paged, by status, with a separate `mutedOrBlocked` section)
and `getMyEvents` (upcoming / past for the viewer). The client calls them
through the PDS with an `atproto-proxy` header, so they get the viewer's
labeler and block state. Views are proper hydrated views: `creator` is a
`ProfileViewBasic`, there are `labels`, `viewer.rsvp`, `knownGoing` and
counts. There is no endpoint that lists or searches events in general, so
Blacksky has no discover page.

**Screens.** `/event/:actor/:rkey`: a large poster (or a generated
gradient + emoji when the event has none), title, date in the event's
timezone with "your time" underneath when it differs, place, a Join button for
online events, "Hosted by", two large RSVP buttons, an avatar stack with
counts, About and Links sections, and a guest list with a status pill per
person. A host menu offers share, edit, cancel and delete. Profiles have an
events tab. The embed recognises Blacksky, atmo.rsvp and Smoke Signal links
and falls back to the normal link card when the event can't be loaded.

**Server side.** `bskyweb` renders `/event/...` with per-event OpenGraph tags
(title, description, image), `bskyogcard` draws a 1200×630 event card with
satori, and `bskylink` records link click events (analytics, not calendar
events).

**Done well.** A defensive record parser (`record.ts`): every field except
`name` is optional, bad dates and invalid timezones are dropped, locations are
split into a place and online links. Time handling (`format.ts`): event
timezone first, viewer time when different, an "upcoming / now / past" phase
with an assumed four-hour duration when there is no end. Moderation comes from
the AppView: hidden covers for sensitive labels, blocked and muted guests in a
separate section. RSVP mutation writes through to the cache and never refetches
the lagging index. Six test files around events plus the og-card and template
tests in Go.

**Done badly, or not for us.** It depends on Blacksky's AppView and lexicons,
which mu does not run. The event screen is heavy and decorative (gradient
hero, emoji RSVP buttons, emoji pins, cards for About and Links): the opposite
of mu's UI rules. Strings use the older `_(msg…)` style. Streamplace / live
pieces are Blacksky-specific.

## 3. Oso

Reference: `origin/oso`, `src/features/events/` (about 4,700 lines with tests).

**Data.** A separate events AppView: a contrail instance at
`https://contrail-production.up.railway.app`, namespace `social.40verse`,
public, unauthenticated, open CORS, called straight from the client. Contrail
is a generic firehose indexer; this instance adds `event.byLocation`,
`event.agenda`, `getFeed` (events by people you follow) and
`event.followingRsvps`. It is hosted on Railway by the 40verse team; nothing
in the repo says who is on call or what it costs to depend on. The viewer's
RSVPs are read from the viewer's own repo (`com.atproto.repo.listRecords`),
not from the index, which avoids index lag.

**Screens.** `/events` (tabs: Upcoming, Following, 40verse, Mine, My RSVPs;
filters for place and dates; a sort toggle; a right rail on desktop),
`/events/:name/:rkey` (the event followed by Bluesky posts that link to it,
found with `app.bsky.feed.searchPostsV2?urls=…` against Bluesky's AppView),
`/events/:name/:rkey/rsvps` (Going / Interested tabs of profile cards with a
follow button, people you follow first), a create / edit dialog and a composer
prompt. It also changed mu's embed so links to the brand's own
`/events/...` pages render the event card.

**Done well.** Small, readable modules; types written down for the index
responses; malformed dates guarded; duplicate RSVP records collected and
deleted together; optimistic counts across every cached feed; post shadows
and profile shadows wired into the new caches; RSVP buttons built from the
post controls with full accessibility labels; tests for links, filters,
attendee order and the form.

**Done badly or missing.**

- No event timezone: times are viewer-local only, with no hint which zone.
- No past, cancelled or postponed handling on the screen: RSVP stays live on
  an event that ended or was cancelled.
- No moderation at all: the host's labels and blocks, and the attendees' are
  not applied; images from blocked or labelled hosts show.
- Not-found only covers a 404 from the index; a deleted event that the index
  still holds keeps showing.
- The screen has no share action.
- RSVP changes update the newest record but leave older duplicates with a
  stale status.
- "Posts about this event" needs a signed-in Bluesky search and only matches
  exact URLs; it is a feature of its own and much heavier than the rest.
- Brand bits are in the components (the `40verse` feed, the Amsterdam
  "curation", the FortyVerse icon) and the namespace is a constant.

## 4. Where the data can come from

| Option | Who runs it | What it gives | Cost of depending on it |
| --- | --- | --- | --- |
| **atmo.rsvp** (`https://atmo.rsvp`, namespace `rsvp.atmo`) | The atmo.rsvp project, not Eurosky | A contrail instance with the same API shape as Oso's: `event.getRecord`, `event.listRecords` (search, sort by start / counts, date range, `rsvpsCountMin`), `rsvp.listRecords` (by event, status, actor), profiles and hydrated RSVPs | **mu already depends on it** for the embed. Public, unauthenticated, behind Cloudflare. No SLA; no labels or blocks. No byLocation / agenda / following feeds |
| **40verse contrail** (`contrail-production.up.railway.app`, `social.40verse`) | The 40verse / Oso team, on Railway | The same API plus location, agenda, following feed and following RSVPs | A **new** dependency on another team's production service. Same lack of moderation |
| **Blacksky AppView** (`community.blacksky.calendar.*`) | Blacksky | Hydrated, moderated views (labels, blocks, viewer RSVP). No list or search | Another team's production AppView, proxied through the user's PDS; no discover |
| **Eurosky AppView** (`api.eurosky.network`) | Eurosky | It already answers the `community.blacksky.calendar.*` methods, but returns nothing for events that exist (checked with AtmosphereConf 2027 and the atproto.nl meetup), so it does not index calendar records today | The only option Eurosky controls. Needs the AppView team to turn indexing on, and a list endpoint for discover |
| **The host's PDS** (`com.atproto.repo.getRecord`) | Whoever hosts the host | The authoritative record. No counts, no attendees | No new dependency; one DID resolution and one request |
| **Constellation** (`constellation.microcosm.blue`) | microcosm | Backlink counts and lists, e.g. RSVPs whose `subject.uri` is the event | Another third party; counts only, no status split without fetching each RSVP |
| **Self-hosted contrail** | Eurosky, if it chooses | Everything the contrail instances give, under Eurosky's control | Something to run and pay for |

The contrail options are interchangeable from the client's point of view:
the same requests with a different base URL and namespace. That is what makes
it possible to port Oso's client once and point it at any of them through
configuration.

## 5. Recommendation

1. **Event screen, now.** Port Oso's client and screen, then fix what is
   missing (timezone, phases, moderation, not-found, share, duplicate RSVPs).
   Read from **atmo.rsvp**, the index mu already depends on for the embed, so
   this adds no new third party. Put the URL and namespace in configuration
   (`EXPO_PUBLIC_EVENTS_INDEX_URL`, `EXPO_PUBLIC_EVENTS_INDEX_NAMESPACE`), so
   Oso can point the same code at its contrail and Eurosky at its own index
   later. Read the record itself from the host's PDS, side by side with the
   index, and take only counts and attendees from the index. The screen then
   still shows title, time, place, description and host if atmo.rsvp is down
   or hasn't indexed a new event yet (counts and attendees are simply
   missing), edits and cancellations show at once, and a record that the PDS
   says is gone is "not found" even when the index still has it.
2. **Embed, now.** Move it onto the same client and cache, so the embed and
   the screen show the same RSVP state; open the event screen when the card is
   pressed; also recognise mu's own `/events/...` links and Smoke Signal links
   (Blacksky's idea); fix the attendee faces; show time in the event's zone
   where it matters.
3. **Who is going, now.** Port Oso's RSVPs screen (Going / Interested),
   filtering out accounts the viewer blocks, is blocked by or mutes.
4. **Discover, now but off.** A plain list of upcoming events from the same
   index (soonest first, or most going), with search, behind the local flag
   `EventsDiscoverEnable`. Off means no entry point, the route renders Not
   Found, and no request is made. Before switching it on, decide the index
   (see below) and the curation: an open index lists everything on the
   network, including calendars imported by bots, often several times over.
   As a first, crude bar the default list only shows events with at least one
   RSVP; a search covers everything.
5. **Later.** Per-event OpenGraph tags in `services/og` (the Bunny edge
   script that already does posts, profiles and starter packs), "posts about
   this event", an events tab on profiles, Following / My RSVPs feeds
   (these need an index that knows the viewer's follows), and creation.

What to take from where:

- **Port from Oso:** config, API client, types, viewer RSVPs from the
  viewer's repo, RSVP mutation with optimistic counts, event screen
  structure, RSVPs screen, image and avatar helpers, `/events/:name/:rkey`
  route shape (so the two brands share links), the brand-link detection in the
  embed.
- **Take from Blacksky as ideas:** the defensive record parser, event-timezone
  time display with "your time" when different, the upcoming / now / past
  phase, hiding RSVP on past and cancelled events, moderated guest lists,
  Smoke Signal link detection, server-rendered og tags.
- **Write new:** moderation of the host and attendees, PDS fallback, share,
  postponed / cancelled states, the discover flag and its tests.
- **Leave out:** create / edit dialog, composer prompt, "posts about this
  event", the 40verse feed and Amsterdam filter, Oso's location / following /
  agenda feeds (they need Oso's contrail), Blacksky's decorative hero,
  posters, emoji buttons and Streamplace bits.

## 6. Open decisions for the owner

1. **Which index for discover.** atmo.rsvp works today but is a third party
   with no moderation. Recommended: ask the Eurosky AppView team whether the
   calendar indexing they already expose can be switched on and given a list
   endpoint; until then keep discover off.
2. **Whether the event screen may keep depending on atmo.rsvp.** It is the
   same dependency the embed already has, and the PDS fallback covers outages
   for the core content. Recommended: yes for now.
3. **Link previews for `mu.social/events/...`.** Shared links unfurl with
   the default card until `services/og` learns the route. Recommended: add it
   next; it is a small change to an existing worker.
4. **Event-record labels.** Neither contrail instance carries labels, so a
   label on the event record itself (as opposed to the host account) is not
   applied. Recommended: accept for now; it comes for free with an AppView
   source.
5. **How discover is curated.** Requiring one RSVP hides most imported noise
   but also every new event nobody has answered yet. Recommended: fine for a
   trial; for a real launch, curate by who hosts (people you follow, a
   Eurosky-run list) once there is an index that can do that.

## 7. What was built

All in `src/features/events` (see its README), on branch `flo/events`.

- **Event screen**, `/events/:name/:rkey`: title, host, time in the viewer's
  timezone plus the time on the clocks where the event is when that differs,
  place and address or the link to join online, Going / Interested with the
  viewer's current RSVP, faces and counts of who is going, description, links,
  share. Shows Cancelled, Postponed, Happening now and Ended, and takes the
  RSVP buttons away once an event is cancelled or over. Not found for deleted
  events and unknown hosts. Works signed out; RSVP then asks to sign in.
- **RSVP list**, `/events/:name/:rkey/rsvps`: Going and Interested tabs of
  profiles with a follow button.
- **Post embed**: same data and RSVP state as the screen, opens the screen,
  also recognises Smoke Signal links and mu's own event links, and now shows
  the attendee faces.
- **Moderation** from the host's AppView profile: nothing across a block, a
  warning screen for labelled hosts (including "sign in required" accounts
  when signed out), not found for accounts the AppView doesn't serve; blocked
  and muted attendees are left out; the embed falls back to a plain link card.
- **Discover**, `/events`, off: search, soonest or most going, moderated like
  the rest, no ended or cancelled events.

Ported from Oso and reworked: `config.ts`, `api.ts`, `types.ts`, the viewer
RSVP query and RSVP mutation in `queries.ts`, `applyRsvpChange`, the image
helper, `EventRsvpsScreen.tsx`, the shape of `EventScreen.tsx` and
`EventsScreen.tsx`, the route paths, and brand-link detection in the embed.
Written new: `record.ts`, `time.ts`, `source.ts`, `discover.ts`,
`components/EventGate.tsx`, `components/EventMeta.tsx`, the RSVP buttons and
attendees, link detection for other apps, the flag and the tests. Left out of
the port: create / edit, the composer prompt, posts about an event, the feed
tabs, filters, sort toggle and right rail, which need Oso's index.

Not done: per-event link previews (`services/og`), anything on the Go
`bskyweb` server (not in mu's request path), native deep-link configuration.
