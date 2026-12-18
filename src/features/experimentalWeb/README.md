# Experimental web build

The experimental web build is the web app as served at `e.mu.social`: the same
code as the production web app, with the features that are still being tried
out switched on. It is chosen at build time by `EXPO_PUBLIC_EXPERIMENTAL_WEB`
(`config.ts`), is never on in a native build, and is deployed by hand from the
"Deploy web" workflow with the `experimental` environment.

Everything here is behind `EXPERIMENTAL_WEB_ENABLED`, so none of it changes
the production web app or the phone apps.

## The logo

`logo.ts` holds the emu logo. `getLogo` (`#/config/brand-logo`) hands it out in
place of every logo role in this build, so each logo in the app is the emu
one. The favicon, the app icons and the splash drawn before the app loads are
made from `assets/brand/` at build time and stay mu's.

## The tabs

In a window wider than 1300 px, signed in, the shell has two tabs
(`shell/tabs.ts`, and `useTabbedShell` in `shell/index.ts`):

- `TabRail` (`shell/TabRail.tsx`) stands at the window's left edge, 64 px
  wide: the logo, a tab for Social and one for Minis, and Settings at the foot.
- The side menu (`DesktopLeftNav`) stands beside the rail, 232 px wide, and
  holds the menu of the tab that is open. Social has Home, News, Search,
  Notifications and Profile, then a smaller group with Messages, Feeds, Lists
  and Saved. Minis has its own menu (`#/features/tiles/components/MinisMenu`).
- The tab that is open follows from the screen (`shellTabOf`): the Minis
  screens are the Minis tab, every other screen is Social.

The menu no longer hangs off the center column, so the column is 680 px wide
in this build (`CENTER_COLUMN_WIDTH`), up from 600, and stays in the middle of
the window with the right column beside it. The rail and the menu together
(296 px) end before the column starts in the narrowest window the tabs show
in, which `shell/__tests__/shell.test.ts` holds to.

In a narrower window, and signed out, the shell is the one every build has.
On the Messages screens the menu is the narrow one of icons, as it is in
every build, so that the two columns of a conversation have their room.
