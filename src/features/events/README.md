# Events

Calendar events from the AT Protocol network: a screen for one event, the list
of who RSVP'd, the event card in posts, and a discover page that ships switched
off. No creation or editing. The research behind it, and the open decisions, are
in `docs/events-plan.md`.

Events are `community.lexicon.calendar.event` records in the host's repo; an
RSVP is a `community.lexicon.calendar.rsvp` record in the guest's repo pointing
at one. atmo.rsvp, Smoke Signal, OpenMeet, Blacksky and Oso use the same two
lexicons, so events and RSVPs made in any of them show up here.

The structure follows Oso's `src/features/events` (branch `oso`), which this was
ported from, so the two brands can share it.

## Routes

| Route        | Path                         | Screen                                   |
| ------------ | ---------------------------- | ---------------------------------------- |
| `Event`      | `/events/:name/:rkey`        | `EventScreen.tsx`                        |
| `EventRsvps` | `/events/:name/:rkey/rsvps`  | `EventRsvpsScreen.tsx`                   |
| `Events`     | `/events`                    | `EventsScreen.tsx`, or Not Found if off  |

`:name` is the host's handle or DID. The paths are the same as Oso's.

## Where the data comes from

| What                                  | From                                             |
| ------------------------------------- | ------------------------------------------------ |
| The event record                      | The host's PDS (`com.atproto.repo.getRecord`)    |
| RSVP counts, attendees, event lists   | The events index (`config.ts`)                   |
| The viewer's own RSVPs                | The viewer's PDS (`com.atproto.repo.listRecords`) |
| Host and attendee profiles, moderation | The AppView (`app.bsky.actor.getProfile(s)`)    |

**The events index is a third-party service.** It is a contrail instance: a
public, unauthenticated XRPC service that indexes calendar records from the
firehose. mu defaults to atmo.rsvp's (`https://atmo.rsvp`, namespace
`rsvp.atmo`), which nobody at Eurosky runs. Point it elsewhere with
`EXPO_PUBLIC_EVENTS_INDEX_URL` and `EXPO_PUBLIC_EVENTS_INDEX_NAMESPACE`; Oso's
instance speaks the same API under `social.40verse`.

The record is read from the host's PDS as well as the index (`source.ts`), so an
event still shows, without counts, when the index is down or hasn't seen it
yet, and a deleted event is gone even if the index still has it. Once one of
the two has the event, the other gets 1.5 seconds before the event shows
without it; its answer is merged in when it comes.

The host's DID document and PDS, and the index, are reached through
`safeFetch.ts` (`hostPds.ts` for the PDS): HTTPS to public hostnames only, no
redirects, a 6 second timeout tied to the query's abort signal, and a cap on
the response size. Only the host's PDS endpoint is resolved, not its handle.

## Moderation

The index knows nothing about labels, blocks or mutes, so the app applies them
from the host's AppView profile:

- **Event screen and RSVP list** (`components/EventGate.tsx`,
  `moderation.ts`): no event across a block in either direction; a warning
  screen when the host's account has a label that blurs or that the viewer
  hides, and the label shown on the page when it only warns; "not found" when the AppView doesn't serve the account
  (deactivated or taken down). The event's image follows the moderation of the
  host's banner.
- **Attendees**: accounts the viewer blocks, mutes or is blocked by are left
  out of the faces and the lists.
- **Post embed**: falls back to the ordinary link card in the same cases. No
  image, not even the link card's, until the host's moderation is known or
  when the host's media is blurred.
- **Discover** (`discover.ts`): events of blocked, muted, hidden, warned
  about or unserved hosts are dropped.

Labels on the event record itself are not applied: the index doesn't carry
them.

## The discover flag

`Features.EventsDiscoverEnable` in `#/analytics/features` is off. With it off:

- there is no entry in the drawer or the desktop navigation,
- `/events` renders Not Found (`src/Navigation.tsx`),
- `useEventsDiscoverQuery` is disabled, so nothing is requested.

The event screen, the RSVP list and the post embed are not behind the flag.

When it is on, the page lists upcoming events from the index, soonest first or
by how many are going, and searches them. The index holds every event on the
network, much of it imported by bots, so the default list only shows events
with at least one RSVP (`EVENTS_DISCOVER_MIN_RSVPS`); a search covers
everything. Decide on the index and on real curation before switching it on.

## Tests

`pnpm test src/features/events` covers record parsing, time and timezone
display, RSVP state and writes, link detection, the index client, how the two
sources combine, discover moderation, and that the flag being off means no
requests. The drawer entry is covered in `src/view/shell/Drawer.test.tsx`.
