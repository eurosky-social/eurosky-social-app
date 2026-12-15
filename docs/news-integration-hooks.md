# News integration hooks

The news app (Today, Stories, the story and article pages, Publications) was built
ahead of several data sources. Where hardcoded, sample or stand-in data takes
the place of a future integration, the code carries a comment tagged:

```
HOOK(<area>, <Linear ticket>): what is stubbed. What replaces it and where the data should come from.
```

Find them all with:

```bash
grep -rn "HOOK(" src
```

or one area, e.g. `grep -rn "HOOK(weather" src`. Line numbers drift, so this
index lists files, not lines. When you wire an integration, delete its HOOK
comments (and any sample data they point to) in the same change, and update
this file.

Sample data on Today only shows in development builds (`SHOW_TODAY_SAMPLES` in
`src/features/today/sample.ts`); production builds leave those sections out.

## Areas

### `onboarding` – the reader's choices (epic EUR-778, saved by EUR-787, editable in EUR-786)

The first run (`src/screens/TodaySetup`) now asks for these, and Today uses
them. See `src/features/newsPreferences/README.md`.

| Choice | Ticket | What is still standing in | Files |
| --- | --- | --- | --- |
| Where preferences are kept | EUR-787 | On this device only, in account storage. They do not follow the reader to another device | `src/features/newsPreferences/index.ts`, `src/storage/schema.ts` |
| Place (country, city) | EUR-777 | Germany until the reader says. The other places are one section, asked for as a list of countries (the EU and continents spread into theirs); Global adds none | `src/screens/TodayScreen/index.tsx`, `src/features/today/plan.ts`, `src/features/newsPreferences/places.ts` |
| News languages | EUR-781 | Bluesky's content languages until the first run, and still on Stories, story and article pages | `src/screens/TodayScreen/index.tsx`, `src/features/stories/language.ts` |
| Publications by the reader's choices | EUR-790, EUR-802 | Device country, Bluesky content languages, the busiest themes | `src/screens/Publisher/Directory.tsx` |
| Followed stories | EUR-784, EUR-763 | Hidden until readers can follow stories | `src/screens/TodayScreen/index.tsx` |
| Temporary first-run link in the sidebar | EUR-778 | Remove before release | `src/features/newsPreferences/components/StartOnboardingLink.tsx`, `src/view/shell/desktop/LeftNav.tsx` |

### `social` – Bluesky signals from the reader's network (EUR-762, EUR-758)

- “Anna and Jonas are discussing this” on Today cards is made up:
  `src/screens/TodayScreen/index.tsx`, `src/features/today/sample.ts`,
  `src/features/today/components/TodayStorySlot.tsx`.
- Most discussed (Today and the Stories tab) uses the news service's own
  `discussed` sort, not the reader's network:
  `src/screens/TodayScreen/index.tsx`, `src/screens/Stories/index.tsx`.
- The conversation's People you follow tier only sees posts the service
  linked to the coverage: `src/features/stories/conversation.ts`.

### `weather` – EUR-774

Sample weather under the Today welcome, placed in the capital of the device locale's country (Berlin when it names none):
`src/features/today/sample.ts`, `src/features/today/components/WeatherCard.tsx`,
`src/screens/TodayScreen/index.tsx`. Replace with a forecast for the device's location.

### `sport` – EUR-775

Sample results above the Sport section:
`src/features/today/sample.ts`, `src/features/today/components/SportResults.tsx`,
`src/screens/TodayScreen/index.tsx`.

### `podcasts` – EUR-776

Sample episodes in Listen. The section is hidden for now (`SHOW_LISTEN = false`
in the Today screen); turn it on when real episodes arrive:
`src/features/today/sample.ts`, `src/features/today/components/AudioCard.tsx`,
`src/screens/TodayScreen/index.tsx`.

### `video` – EUR-580, EUR-766

The news API does not mark articles as video, so Watch reads video posts from
publishers' Bluesky accounts, with no duration: `src/screens/TodayScreen/index.tsx`,
`src/features/stories/conversation.ts`.

### `live` – no ticket yet

`VideoCard` can draw a live stream with viewer counts, but nothing produces one:
`src/components/news/types.ts`.

### `outlets` – Publications data from the news service (EUR-797, EUR-803)

- Follower counts and follows come from loading every publisher profile:
  `src/screens/Publisher/Directory.tsx`.
- Kind and reach (local, national, international) are guessed from the API's
  free-text kind; there is no ownership data, so nothing is marked
  independent: `src/features/publishers/publications.ts`.
- The full list filters and searches the whole registry on the device:
  `src/screens/Publisher/AllPublications.tsx`.

### `today-samples`

The flag that gates every Today sample: `src/features/today/sample.ts`. Delete
the file once nothing uses it.

## Not hooks

The dev-only design previews (`src/screens/Stories/Preview.tsx`,
`SectionsPreview.tsx`, `ComponentSheet.tsx`, with
`src/features/stories/preview/`) use fixtures on purpose and are not shipped.
