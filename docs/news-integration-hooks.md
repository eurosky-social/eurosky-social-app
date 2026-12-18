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
| Where preferences are kept | EUR-787 | Done: on the account's private `app.bsky.news.prefs` preference, with a device copy. Needs the fields kept in Quentin's lexicon | `src/features/newsPreferences/index.ts`, `account.ts`, `src/features/newsFeed/state/prefs.ts` |
| Place (country, city) | EUR-777 | Without a home, the country the reader is in when they allow their location (asked only from a button on Today); otherwise no local section. The other places are one section, asked for as a list of countries (the EU and continents spread into theirs); Global adds none | `src/screens/TodayScreen/index.tsx`, `src/features/today/plan.ts`, `src/features/newsPreferences/places.ts` |
| News languages | EUR-781 | Bluesky's content languages until the first run; the Stories list, story and article pages use `useNewsLanguages` as a strict filter | `src/screens/TodayScreen/index.tsx`, `src/features/stories/language.ts` |
| Publications by the reader's choices | EUR-790, EUR-802 | Device country, Bluesky content languages, the busiest themes | `src/screens/Publisher/Directory.tsx` |
| Followed stories | EUR-784, EUR-763 | Hidden until readers can follow stories | `src/screens/TodayScreen/index.tsx` |
| Dev panel (start onboarding, delete preferences and location, console), open to everyone | EUR-871 | Remove before release (see its README) | `src/features/devPanel/`, `src/view/shell/desktop/LeftNav.tsx`, `src/view/shell/index.web.tsx` |

### `social` – Bluesky signals from the reader's network (EUR-762, EUR-758)

- “… are discussing this” on Today cards is real: people the reader follows
  who wrote the posts the news service linked to each story (up to 10 per
  story), never a publication (`src/features/today/discussing.ts`). Posts the
  service did not link are missed, as for EUR-758. Social proof everywhere
  goes through `src/components/news/FollowedPeople.tsx`.
- Most discussed (Today and the Stories tab) uses the news service's own
  `discussed` sort, not the reader's network:
  `src/screens/TodayScreen/index.tsx`, `src/screens/Stories/index.tsx`.
- The conversation's People you follow tier only sees posts the service
  linked to the coverage: `src/features/stories/conversation.ts`.

### `weather` – EUR-774

Sample weather under the Today welcome, shown only when the reader lets the app use their location, placed in the capital of the country they are in:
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
`src/features/stories/conversation.ts`. A publication's page and its videos page
do the same for one account: `src/features/publication/videos.ts`.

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
- A publication's page guesses its kind the same way (EUR-868):
  `src/screens/Publisher/components/PublicationHeader.tsx`.

### `exclusives` – what only one publication covers (EUR-864)

The publication page's Only here section is worked out on the device from the
publication's last week of articles: an article in no story, or in a story no
other outlet has joined. A fresh article may still be joined later:
`src/features/publication/rules.ts`.

### `counts` – a publication's numbers (EUR-865, EUR-867)

- Articles a week are counted from up to 300 articles read on the device; when
  those don't reach a week back, the page says "More than" the number read
  (EUR-865):
  `src/features/publication/rules.ts`, `src/features/publication/queries.ts`.
- Topic counts on the About page are current stories, not articles (EUR-867):
  `src/screens/Publisher/components/PublicationParts.tsx`.

### `topics` – a publication's articles on one topic (EUR-866)

Articles carry no topic, so a topic page shows the publication's articles that
sit in stories on that topic, and leaves out articles in no story:
`src/screens/Publisher/Topic.tsx`.

### `today-samples`

The flag that gates every Today sample: `src/features/today/sample.ts`. Delete
the file once nothing uses it.

## Not hooks

The dev-only design previews (`src/screens/Stories/Preview.tsx`,
`SectionsPreview.tsx`, `ComponentSheet.tsx`, with
`src/features/stories/preview/`) use fixtures on purpose and are not shipped.
