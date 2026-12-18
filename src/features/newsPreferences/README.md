# News preferences

What the reader has told us about the news they want: where they live, other
places they follow, the languages in which they read the news, and the topics
they want more of. Today greets the reader by their Bluesky display name, so
there is no name here. The first run asks for all of it
on one page (`src/screens/TodaySetup`), and the same form is a sheet over Today
(“Change what’s in Today”) and a page, Edit News Preferences (`/preferences`,
`src/screens/NewsPreferences`), reached from You and Settings. That page ends
with Moderation: links to the reader's muted and blocked accounts in Mu
Social.

Publications are not stored here. Following one is a real Bluesky follow, and
Today reads follows from the publication profiles.

## Where it lives

`useNewsPreferences()` in `index.ts` is the only way in. It returns the
preferences, `update(partial)` and `reset()`.

**On the account, privately (EUR-787, EUR-847).** Signed in, preferences are
kept in the account's private preference `app.bsky.news.prefs`, written with
`app.bsky.actor.putPreferences`, which only the account can read. It is shared
with the news feed and the news tab in Mu Social
(`src/features/newsFeed/state/prefs.ts`), and we use its schema as it is, so
the reader's choices are the same in both apps. `account.ts` maps between the
two shapes:

| Here | On the account |
| --- | --- |
| The first place, if it was the old home | The interest with the id `home`, holding that one country. It is kept only while that country is still a place, and never written new (Barry, 2026-12-18) |
| A country in `places` | An interest holding that country, with a random id, as the news tab makes them |
| `eu`, `g`, `c:<continent>` in `places` | An interest with a fixed id: `eu`, or the UN M49 code (`001` for Global, `150` Europe, `002` Africa, `142` Asia, `003` North America, `005` South America, `009` Oceania). The EU and continents hold their countries; Global holds none, which the news tab reads as everywhere |
| `languages` | `languages` |
| `topics` | `topics`, or `all` when none are chosen, because the news tab's feed takes empty topics to mean it was never set up |
| `onboarded` | The `NewsSetup` NUX flag, with `done` or `skipped` in its data (`flags.ts`) |
| `welcomed` | The `NewsTodayWelcome` NUX flag |

Interests made in the news tab count too: each of their countries (and any
the news tab added to Home) is one of the reader's places, and taking a place
out here takes that country out of them. An interest from everywhere (no
countries) is left alone. The news tab names the EU, continent and Global
interests after the place, not their countries (`useInterestTitle`). Everything
else in the preference (`regions`, `excludedDids`, and the themes, places
inside countries and outlets set on interests) is kept as it is.

The released Mu Social app's news tab still keeps its own settings in the
public record `social.mu.newsFeedPrefs`. Saving here leaves that record
alone, so a reader can use both apps.

Prefs saved before EUR-847 hold flat `home`, `places`, `name`, `onboarded` and
`welcomed` fields. They are read until the account is next read by the news
app, which saves once in the new shape and drops them.

A copy stays on the device (`src/storage/schema.ts`, key `newsPreferences`, per
account DID), so Today opens without waiting for the account. Choices made on a
device before the move are copied to the account once. Signed out, the device
is the only place.

The PDS only accepts `app.bsky.*` preference types, so this borrows Bluesky's
namespace; move it to a server of our own before relying on it for good.

## The first run

News setup (`src/screens/TodaySetup`) runs once per account, before anything
else, for every signed-in reader whose account has not been through it
(EUR-854). That covers a brand-new account and an existing account opening the
news app for the first time. `useNewsFirstRun()` in `firstRun.ts` decides, and
the shell (`src/view/shell/createNativeStackNavigatorWithAuth.tsx`) shows
setup in place of the app.

- **Remembered on the account.** Setup sets the `NewsSetup` NUX flag (`done`
  or `skipped`), so it never runs again on another device or after site data
  is cleared. A reader who leaves before the end gets it again next
  time, with their choices kept.
- **Straight after sign-up.** Sign-up starts Bluesky's onboarding. The news
  app never shows it: it takes it as the sign that the account is new, so
  setup opens at once, and closes it when setup is done.
- **Waiting for the account.** On a device that knows nothing yet, the app
  shows a plain page for the moment it takes to read the account's prefs. If
  they can't be read, the app opens and asks again next time.

## Files

| File | What it does |
| --- | --- |
| `account.ts` | Maps preferences to and from the account's `app.bsky.news.prefs` |
| `types.ts` | The stored shape and its defaults (EU and English) |
| `places.ts` | Countries, continents, the EU and global; place and language suggestions and search |
| `names.ts` | Place and language names in the reader's language, from `Intl.DisplayNames` |
| `suggest.ts` | Suggested publications, as Local and specialist and Widely read |
| `today.ts` | Which places get a Today section, and the setup page's progress |
| `flags.ts` | The setup and welcome NUX flags: reading them, and the flags to set |
| `useNewsFlags.ts` | Reads the account's flags, and sets and clears them |
| `firstRun.ts` | Whether news setup runs now: once per account, remembered on it |
| `components/PreferencesForm.tsx` | The questions, shared by the first run, the sheet and Settings |
| `components/PlacePickers.tsx` | Place search (wide screens) and the place sheet (phones) |
| `components/Preparing.tsx` | The one-time moment between the questions and Today |
| `components/FirstRunWait.tsx` | The plain page shown while the first run asks the account |
| `components/PreferencesSheet.tsx` | The form over Today |
| `components/StartOnboardingLink.tsx` | **Temporary.** Sidebar link that restarts the first run, for testing. Remove before release (EUR-778) |

## How Today uses them

- **Places** make one local section, named after the place when there is one
  and "Places you follow" when there are more, and lift their stories in Top
  stories. Countries are filtered by the news service; the EU is filtered on
  the device from the day's stories. There is no home any more: "Where do you
  live?" was dropped, and an old home became the first place. The reader's
  shared location (`src/features/newsLocation`) is only for the weather and to
  suggest a country here. Global and continents are saved but add no section
  until the news service can filter by region (`HOOK(onboarding, EUR-777)`).
- **Languages** are sent as `lang`, so each story leads with an article the
  reader can read. Before the first run, Today uses Bluesky's content languages.
- **Topics** each get a section, all of them. Before the reader chooses, Today
  shows the three busiest themes.
- **Followed publications** are sent as `boost`, and their stories rank higher.
`onboarded` is `done` or `skipped` once the first run ends, and `welcomed`
is false until the reader leaves their first Today, which shows a welcome
instead of the usual greeting.
