# News preferences

What the reader has told us about the news they want: where they live, other
places they follow, the languages in which they read the news, the topics they want
more of, and the name Today greets them by. The first run asks for all of it
on one page (`src/screens/TodaySetup`), and the same form is a sheet over Today
(“Change what’s in Today”) and a page in Settings (`/settings/today`).

Publications are not stored here. Following one is a real Bluesky follow, and
Today reads follows from the publication profiles.

## Where it lives

`useNewsPreferences()` in `index.ts` is the only way in. It returns the
preferences, `update(partial)` and `reset()`.

**On the account, privately (EUR-787).** Signed in, preferences are kept in
the account's private preference `app.bsky.news.prefs`, written with
`app.bsky.actor.putPreferences`, which only the account can read. It is shared
with the news feed (`src/features/newsFeed/state/prefs.ts`): `topics` and
`languages` are the same fields, and `home`, `places`, `name`, `onboarded` and
`welcomed` were added to its schema for us. They follow the reader to every
device. `account.ts` maps between the two shapes.

A copy stays on the device (`src/storage/schema.ts`, key `newsPreferences`, per
account DID), so Today opens without waiting for the account. Choices made on a
device before the move are copied to the account once. Signed out, the device
is the only place.

The PDS only accepts `app.bsky.*` preference types, so this borrows Bluesky's
namespace; move it to a server of our own before relying on it for good.

## Files

| File | What it does |
| --- | --- |
| `account.ts` | Maps preferences to and from the account's `app.bsky.news.prefs` |
| `types.ts` | The stored shape and its defaults (EU and English) |
| `places.ts` | Countries, continents, the EU and global; place and language suggestions and search |
| `names.ts` | Place and language names in the reader's language, from `Intl.DisplayNames` |
| `suggest.ts` | Suggested publications, as Local and specialist and Widely read |
| `today.ts` | Which places get a Today section, and the setup page's progress |
| `components/PreferencesForm.tsx` | The questions, shared by the first run, the sheet and Settings |
| `components/PlacePickers.tsx` | Place search (wide screens) and the place sheet (phones) |
| `components/Preparing.tsx` | The one-time moment between the questions and Today |
| `components/PreferencesSheet.tsx` | The form over Today |
| `components/StartOnboardingLink.tsx` | **Temporary.** Sidebar link that restarts the first run, for testing. Remove before release (EUR-778) |

## How Today uses them

- **Home** is the Your place section and boosts local stories in Top stories.
- **Other places** each get a section after Your place. Countries are filtered
  by the news service; the EU is filtered on the device from the day's
  stories. Global and continents are saved but add no section until the news
  service can filter by region (`HOOK(onboarding, EUR-777)`).
- **Languages** are sent as `lang`, so each story leads with an article the
  reader can read. Before the first run, Today uses Bluesky's content languages.
- **Topics** each get a section, all of them. Before the reader chooses, Today
  shows the three busiest themes.
- **Followed publications** are sent as `boost`, and their stories rank higher.
- **Name** greets the reader. Empty means no name; not set means the first word
  of the Bluesky display name.

`onboarded` is `done` or `skipped` once the first run ends, and `welcomed`
is false until the reader leaves their first Today, which shows a welcome
instead of the usual greeting.
