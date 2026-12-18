# Dev panel

A floating panel for testing Mu News, asked for by Barry on 2026-12-18.
Everyone using the app gets it, signed in or not. It is temporary:
[EUR-871](https://linear.app/eurosky/issue/EUR-871) removes it before
release.

- **Switch:** “Dev panel” in the desktop sidebar, under You
  (`DevPanelToggle`). It remembers whether the panel is open, in the
  browser's local storage.
- **Panel:** fixed at the bottom right of the window, over everything,
  mounted once in the web shell (`DevPanel`).
- **Actions:** delete the account's news preferences, delete its shared
  location (`src/features/newsLocation`), start onboarding (clears the
  preferences and opens setup, like the old “Start onboarding (test)”
  button it replaces), and reload the app.
- **Console:** errors, news service activity and everything else, newest
  first, with filters, Copy (as text, to paste into a bug report) and Clear.
  `capture.ts` gathers it without changing the code it watches: it reads
  the logger's in-memory log, wraps `console` and `fetch`, and listens for
  uncaught errors. A request to `EXPO_PUBLIC_DUTCH_API_URL` (the news
  service) or `EXPO_PUBLIC_PUBLISHER_API_URL` is listed with its status and
  how long it took. One that fails or times out also counts as an error.
  Analytics (`metric`) log entries are left out.

Its strings are not translated: it never reaches readers.

## Removing it (EUR-871)

1. Delete this folder.
2. In `src/view/shell/desktop/LeftNav.tsx`, remove the `DevPanelToggle`
   import and its use.
3. In `src/view/shell/index.web.tsx`, remove the `DevPanel` import and its
   use.
4. In `docs/news-integration-hooks.md`, remove the dev panel row.
