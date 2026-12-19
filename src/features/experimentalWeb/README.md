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

Signed in, the shell has two tabs at every width, a phone's included
(`useTabbedShell`, which `TabbedShellProvider` in `App.web.tsx` answers from
the session). Where each piece stands at each width
is worked out in one place, `tabbedLayout` in `shell/tabs.ts`, which
`useTabbedLayout` reads for the window as it is.

- `TopBar` (`shell/TopBar.tsx`) lies across the top of the window, 60 px
  high: the logo, the switch between Social and Minis, a search box that
  follows the tab, Settings, and the account with its menu (the other
  accounts, Donate, Feedback, Privacy and Terms). Under 1100 px the search
  box is a button, and on a phone Settings goes and the account opens the
  drawer. The bar sets `--shell-top` on the document, which every header
  that sticks to the top of the window starts from (`STICKY_TOP` in
  `#/components/Layout/const`).
- The side menu (`DesktopLeftNav`) stands at the window's left edge and
  holds the menu of the tab that is open: 176 px wide over 1300 px, 68 px
  of icons from 800 px, and not there on a phone, which keeps its bottom
  bar. Social has Home, News, Explore, Notifications and Profile, then a
  smaller group with Messages, Feeds, Lists and Saved. Minis has its own
  menu (`#/features/tiles/components/MinisMenu`).
- The tab that is open follows from the screen (`shellTabOf`): the Minis
  screens are the Minis tab, every other screen is Social.

The center column is 720 px wide in this build (`CENTER_COLUMN_WIDTH`), up
from 600. It is set in the middle of the room between the menu and the right
column (`useCenterColumnOffset` in `#/components/Layout`);
`shell/__tests__/shell.test.ts` holds that the three fit the narrowest window
of each layout.

The shell has depth (`shell/Sheet.tsx`, colours from `useShellColours`): the
page is tinted, the center column lies on a raised sheet with rounded top
corners, and the right column's parts are cards that stand on the page. A
screen that draws its own columns lays the page down itself with
`PageBackdrop`.

The Minis tab has no right column. Its pages take the whole room beside the
menu, the stage (`#/features/tiles/components/MinisStage`), and an open mini
sits on a sheet whose header says what it is and who made it, so that the
top bar, the menu and that header are always around a mini.

Signed out, the shell is the one every build has. On the Messages screens
the menu is the narrow one of icons, as it is in every build, so that the
two columns of a conversation have their room.
