# Tiles

Fork-owned support for embedding [DASL web tiles](https://dasl.ing/) in posts.

A tile is a self-contained bundle of web content published as an
`ing.dasl.masl` record (its MASL manifest), with every resource a blob on the
author's PDS. The loader runs it in an iframe on a throwaway origin served by
a tile loading server, with a service worker answering every request from the
tile's own resources and a CSP that keeps the tile from reaching anything else.

## What a tile post is

A tile post is an ordinary `app.bsky.embed.external` link card, so every client
shows something sensible, plus a pointer:

- `external.uri` leads to the post itself on mu (`/profile/<did>/post/<rkey>`),
  which is why `post()` mints the record key before it resolves the embed. The
  poster is named by DID, not by handle: the link is stored for good, and a
  handle can change. It
  is that path on the tiles host (`https://tiles.mu.social/profile/…`,
  `tileCardLink` in `links.ts`), which redirects to the app (`services/tiles`),
  and not on mu's own host: the mu apps open a link to their own host as one of
  their screens, so an app without tile support (every build before tiles;
  over-the-air updates are off, so only a store release replaces one) would
  open the very post the card sits in. A link to another host goes to the
  browser. Bluesky's redirector does not do instead: the apps read
  `go.bsky.app/<one word>` as a starter pack's short link. A build with no
  tiles host links to the post directly.
- `external.title` / `description` come from the manifest's `name` / `description`.
- `external.thumb` is the manifest's first screenshot with a translucent play
  button drawn over it (`thumb.web.ts`), so the card reads as playable anywhere.
- `external.tile` is `{uri, cid}`: the strongRef of the tile record
  (`record.ts`, `TileExternal`). Lexicon objects admit unknown fields, so the PDS
  keeps it; the appview's `#viewExternal` does not carry it, so renderers read it
  from `PostView.record`. The `uri` names the tile's repo by DID. A pointer
  that names it by handle is not acted on, and its card stays a plain link
  card: see "Who may post, and whose tiles run".

In another client, and in a mu app that cannot run tiles, the card leads to the
post on mu in a browser, where the tile plays. On mu,
`TileEmbed` renders the card and, when clicked, swaps the screenshot for the
running tile instead of following the link.

## Pieces

| File | Role |
| --- | --- |
| `detect.ts` | `at://<repo>/ing.dasl.masl/<rkey>` parsing and scanning |
| `record.ts` | `TileRef` / `TileExternal`, reading the pointer off a post record |
| `manifest.ts` | manifest helpers: resource CIDs, blob URLs, the screenshot |
| `resolve.ts` | reads the tile record from the author's PDS (handle or any DID), and hands back a pointer by DID |
| `pds.ts` | the PDS of a DID, from its DID document, remembered for a few minutes: the lists read dozens of records at once |
| `play.ts` | the checks before a play, and what a tile embed does around its tile (`useTilePlay`), shared by web and native |
| `icon.ts` | SVG icons: fetched and shown as an image from a `data:` URI |
| `inset.ts` | native: where an embed sits in its post, so that a running tile can spread across it |
| `catalogue.ts` | the tiles that have been posted: search, the trending tiles and how they are ordered, and the check on a category's tiles |
| `curation.ts` | the categories of the Minis tab, picked by hand, and what Trending leaves out: the admin repo's `social.mu.tiles.curation` record, or `curation.default.json` |
| `looks.ts` | the name and icon each installed tile had last time, kept on this device |
| `recent.ts` | when each tile was last opened on this device, which orders the installed ones |
| `official.ts` | the minis of "mu official": the hand-kept list of tiles published from mu's own account and, in the experimental web build, of our own web apps (`EXPO_PUBLIC_HOSTED_MINIS`) |
| `components/OfficialMinis.tsx` | the "mu official" section, an official mini's card and its sheet, and how one is opened |
| `officialAdded.ts` | the official minis someone added to "Your minis", kept on the device |
| `pinned.ts` | the minis pinned to the right column, up to six, kept on the device |
| `components/PinnedMinis.tsx` | the pinned minis' rows in the right column (`view/shell/desktop/ExperimentalColumn.tsx`) |
| `player.ts` | web: which pinned mini plays, and whether in the column or in a window |
| `components/MiniPlayer/` | web: that mini, drawn once at the top of the shell, over its row's room or in a window |
| `window.ts` | the size of that window, and how far it can be moved and resized |
| `components/TileCatalogue.tsx` | the lists of the Minis tab: search results, and the cards of Trending and of a category |
| `components/TileActions.tsx` | the row of labelled buttons: install or uninstall, post, copy link |
| `thumb(.web).ts` | the card thumbnail; the web build composites the play button |
| `permissions.ts` | whether a tile's author is trusted, and the error the post pipeline throws |
| `availability.ts` | whether this build has tiles at all: off with `EXPO_PUBLIC_ENABLE_TILES=false`, and on native unless `EXPO_PUBLIC_ENABLE_TILES_NATIVE=true` |
| `policy.ts` | the switch that pauses every tile: the admin repo's `social.mu.tiles.policy` record, read at play time |
| `author.ts` | the author of a tile (the repo in its URI), the trust check, and the hook the card footer uses |
| `attach.ts` | attaching a tile to a post draft, with the author check; used by the paste path, the toolbar button and a composer opened with a tile |
| `mothership(.web).ts` | the page's one `TileMothership`, with a mu loader that resolves the PDS itself |
| `space.ts` | tiles in spaces: who the viewer is for the loader (`useTileViewer`), whether this build runs them, and telling a refusal apart |
| `spaceLoader(.web).ts` | web: loads a tile that is in a space, with the library's own AT loader and the viewer's session |
| `sizing.ts` | the rendered height for a manifest's `sizing` and a card width, shared by web and native |
| `host.ts` | the URL of the hosted page the native player loads (`@dasl/tile-host`) |
| `components/TileCard.tsx` | the card, shared by the feed embed and the composer preview |
| `components/AddTileButton.tsx` | the composer toolbar button and its dialog, which asks for a tile's at-URI |
| `components/TileAuthor.tsx` | the footer line: the author's avatar, name, check and handle |
| `components/TileEmbed/` | web: card that runs the tile in the page; native: card that runs it in a WebView |
| `components/TilePlayer.tsx` | native: the WebView on the hosted page, and the message bridge |
| `components/TileFrame(.web).tsx` | web: a loaded tile's frame in the page, with the size and link protocols; shared by the embed and the tile's own page |
| `installs.ts` | the install records of the signed-in account, installing and uninstalling, and the cached read of a tile's record |
| `actions.ts` | the install toggle with its toasts, and "post this tile" (the composer with the tile attached) |
| `links.ts` | the path of the page a tile runs on by itself |
| `components/TileInstallButton.tsx` | the install button in a tile post's controls |
| `components/TileIcon.tsx` | a tile's icon, from its manifest |
| `components/TileInfoDialog.tsx` | the sheet about a tile, which a tile in a list opens: screenshot, description, size, author, a button to open it, and `TileActions` |
| `components/TileRunner/` | a tile running outside a post; web runs the loader, native the WebView |
| `screens/AppsScreen.tsx` | the Minis tab: search, the category chips, the installed tiles, Trending and the categories |
| `screens/TileAppScreen.tsx` | the page a tile runs on by itself |

Touchpoints in upstream code, each marked `EUROSKY`:

- `lib/api/resolve.ts`: a tile at-URI resolves to an external card with `tile` set.
  So does a link to a tile's own page (`tileUriFromAppLink`, the link "Copy
  link" hands out), when the tile would play: one that is paused, by an
  unverified author or not there stays the ordinary link card.
- `lib/api/index.ts`: the rkey is minted before the embed resolves; a tile card
  gets the post URL and the pointer; a tile by an unverified author is refused.
- `components/Post/Embed/index.tsx`: the `link` case checks the post record for a
  pointer before the custom embed handlers, and tells the embed whether it may
  spread to the post's edges (not in a quote or a DM) and whether to autoplay
  (the post is shown on its own, as a thread's anchor, rather than in a feed).
- `view/com/composer/text-input/TextInput.web.tsx` and `TextInput.tsx`: a tile
  at-URI pasted (web) or appearing in the text (native) attaches it, since facet
  detection never sees at-URIs; a pasted URI stays out of the text, whatever
  was pasted with it (`takeTileUri`), because the card says what it would
  and no client shows an at-URI as a link.
- `lib/hooks/useIntentHandler.ts` and `view/com/composer/Composer.tsx`: a
  compose intent can name a tile, as its `at-uri` or as an at-URI in its
  `text` (which is what a tile's own share button sends, and which comes out
  of the text). The composer attaches it once, through `attach.ts`, in place
  of a link card the text suggested.
- `app.config.js`: the host page's domain in `WKAppBoundDomains` (below).
- `view/com/composer/Composer.tsx`: a pasted tile is resolved and its author
  checked before it is attached (`attach.ts`); a tile by an unverified author
  gets a toast. The footer toolbar has the add-tile button next to the GIF
  one, disabled while the post carries a link card or media (one tile per
  post, and the pipeline prefers media to a card) and back once it is removed.
- `view/com/composer/ExternalEmbed.tsx`: a tile link previews as its card.
- `components/PostControls/index.tsx`: the install button, before the bookmark.
- `Navigation.tsx`, `routes.ts`, `lib/routes/types.ts`: the `Apps` and
  `TileApp` screens. `view/shell/desktop/LeftNav.tsx` and
  `view/shell/Drawer.tsx`: the Apps item, under News.
  `analytics/metrics/types.ts`: `apps` among the nav items.
- `bskyweb/cmd/bskyweb/server.go`: the two paths, so the web server answers
  them with the app.

## Who may post, and whose tiles run

Anyone may post, repost or quote a tile. What is gated is the tile itself: it
only runs if its *author*, the account whose repo holds the `ing.dasl.masl`
record, is verified by one of mu's trusted verifiers (`useMuVerificationQuery`)
or is one of them. A tile is code, so the trust root is ours alone: Bluesky's
own verifications do not count, and a denylisted account never does
(`permissions.ts`).

The check is applied where it matters, at play time: `TileEmbed` asks
`tileMayPlay` (`play.ts`) when the card is clicked, before the loader (web) or
the WebView (native) touches anything of the tile. That covers posts from any
client and authors who have lost their verification since posting. A play
asks for the author's verification anew, whatever is cached, so a withdrawn
verification stops the next play; what can lag is the list of who may verify,
which the app rereads once an hour, and a tile already running, which runs on.
An author whose verification cannot be read is not trusted.

The verdict is on a DID, and the tile is loaded by that same DID. A pointer
that names the tile's repo by handle is refused outright (`tileUriDid` in
`detect.ts`): the handle would be resolved once to check the author and again
to load the tile, and whoever answers for the name could tell the first
lookup a verified account's DID and the second their own. So nothing that
decides whether a tile runs, or which one, goes by a handle. A handle typed
into the composer or in the address of a tile's page is resolved once, in
`fetchTileRecord`, and everything after goes by the DID that came back. The card
shows the verdict once it is known: the footer names the author, with the check
when they are verified and a link to their profile, and a tile by an
unverified author says so there. The composer and the post pipeline apply the same check up front
so nobody attaches a card that will never play. This is a client-side rule for
now.

## Installing, and the Apps tab

A tile can be installed, which keeps it at hand outside the post it came in.
It is the tile that is installed, not the post: an install is a
`ing.dasl.install` record (`lexicons/ing/dasl/install.json`) in
the account's own repo, whose `subject` is the strongRef of the tile's
`ing.dasl.masl` record, repo by DID. Uninstalling deletes it. The record is
under `ing.dasl`, beside the tile's own, and not under mu's names, because it
is meant to be shared: any client that installs tiles can read and write the
same list. It is proposed as a DASL spec, Installing Tiles, on the `install`
branch of dasl.ing; the schema here is that proposal's, and it is not
published at dasl.ing until the branch is merged. `installs.ts`
lists the account's records once for the whole app and edits that list in
place, so every button agrees. A tile whose author is not verified is not
installed, since it would never run.

An install record is public, like everything in a repo: anyone can list the
tiles an account has installed. The toast that confirms an install says so,
and so does the Apps tab.

- **On a post.** A post that carries a tile has one more control, before the
  bookmark (`TileInstallButton`): the Apps mark with a plus where its last
  square would be, and the whole mark, filled, in the brand colour once the
  tile is installed, on every post of that tile. Pressing it again
  uninstalls.
- **The Minis tab** (`/apps`, under News in the left nav and the drawer; the
  route and the code still say Apps and tiles, the screen says Minis and
  minis throughout). From the top: a search field; the categories as a row
  of chips; the installed tiles; Trending; then the first two rows of each
  category, with a button that leads to the rest. Choosing a chip shows
  that category whole and nothing else.
- **A tile in a list** is a card: its screenshot (or, when it has none, its
  icon on the colour its manifest gives), then the icon, the name, the
  author with the check, two lines of its description, and an Install
  button or, once installed, the word. Two cards to a row on a phone and
  three where there is room. A card opens the tile's info sheet
  (`TileInfoDialog`), not the tile: the sheet has the screenshot, the whole
  description, how much there is to download, the author, a button to open
  the tile, and the row every tile gets (`TileActions`): install or
  uninstall, post, and copy link. So a tap that only meant to look fetches
  nothing, and an 18 MB tile says so first.
- **The installed tiles** are a compact list, the same two or three to a
  row: icon, name (the manifest's `short_name` when it has one) and the
  author's handle. A row opens the tile on its own page; the info button at
  its end opens the sheet. They are ordered by when each was last used on
  this device, an install counting as a use (`recent.ts`, in device storage:
  what someone opens is not put in their public repo). The icon is the
  biggest one the manifest's `icons` declares (`tileIcon`), or the author's
  avatar in the same shape when it declares none or the one it declares
  cannot be shown. An SVG icon is fetched and shown as an image from a
  `data:` URI of its bytes (`icon.ts`): an image element only draws an SVG
  served as `image/svg+xml`, and blobs often are not; and an SVG drawn as an
  image runs no script and loads nothing. A tile whose record is gone shows
  as unavailable and can still be uninstalled from its sheet.
- **Your minis keep their looks.** The name and icon of an installed tile
  are noted on the device when its record is read (`looks.ts`), and its row
  starts with them the next time. With none noted it goes by the name on
  the tile's posts. A tile whose PDS is down keeps its name and is dimmed;
  "Unavailable" is for one that is gone, or that nothing is known of.
- **Search** finds every tile by a verified author that has been posted. It
  is worked out from posts and nothing else (`catalogue.ts`). A tile post's
  card links through the tiles host, so the app view's post search, asked
  for the posts that link to that host, answers with the tile posts there
  are, the best-faring and the latest, a few hundred at most. Each carries
  the pointer to its tile, the name and description on its card, and its
  counts. A search matches what is typed against each tile's name,
  description and what its posts say, and adds what the app view's own
  search of tile posts finds for the same words; its results take the place
  of the rest of the tab. Posts made before cards linked through the tiles
  host are not found this way, and a build with no tiles host has neither
  search nor Trending.
- **App views answer the search differently.** Bluesky's and Eurosky's
  both take `domain:<host>` among the words searched for, so that is what
  `fetchTilePosts` asks first. Bluesky's also takes the search's `domain`
  parameter; Eurosky's ignores it and answers with posts of every kind
  (which for `*` takes it five seconds), so the parameter is only the second
  way, for an app view that does not read the words that way. It is asked
  when the first answer could not be had, has posts but no tile among them,
  or is empty where that says little (every tile post was asked for, or it
  is not yet known which form the app view takes). The form that worked is
  remembered for that app view. Eurosky's also ignores the order asked for
  (its answers come latest first) and hands out a cursor it then refuses, so
  a page after the first is asked for by date when its cursor fails: what
  is older than the oldest post read, with `until:` among the words. Trending
  does not need the app view's order: it works out its own from the posts
  of the week.
- **Trending** is narrower than search on purpose. It is the dozen tiles
  doing best right now among those that may be listed (`tileIsListable`):
  a tile needs an icon of its own, and must not be one the curation hides,
  by its address, by words in its name or description, or by a category in
  its manifest (articles and test pieces, in the curation the build
  carries). The best-placed are checked in order, and only until there are
  a dozen. A tile's place is the sum over its posts of the last seven days
  of the square root of each post's likes, reposts, quotes and replies,
  halved for every three days since the post (`postHeat`). The root lets a
  tile that several people posted to some notice pass one that a single
  post made popular; the halving lets this week's pass last week's.
- **The categories** are lists picked by hand, since "worth keeping" is a
  judgement: `curation.ts` reads them from a `social.mu.tiles.curation`
  record (`lexicons/social/mu/tiles/curation.json`) in the brand's admin
  repo, the one that holds the tiles policy, so they change without a
  release (`services/tiles/curation.mjs` checks a file and writes it). With
  no record, or none that can be read, the tab goes by
  `curation.default.json`; so it does by a record with no usable category
  in it, which is taken for one gone wrong and not for an empty tab. What is
  read is held to the lexicon's limits, as no PDS checks the record against
  its schema. A category's tiles are still checked each time
  (`fetchTileCategory`): by a verified author, with a record that can be
  read, and listable, so a tile that is deleted or whose author loses the
  verification drops out by itself. Under "All" only as many are checked as
  the first rows show, and one more, which says whether there is a rest to
  ask for; the whole category is checked when it is opened. The app
  translates the category ids it
  knows (`games`, `entertainment`, `music-art`, `tools`, `learn`) and shows any other
  by the name its record gives it.
- **mu official**, directly under Trending, holds the tiles mu publishes
  from its own account (`official.ts`, `components/OfficialMinis.tsx`): the
  advent calendar (`mu advent`, to be taken off the list after Christmas),
  and Breathe with the mu cat, Bubble Wrap, Rake the Sand and Kirigami
  Snowflake, made in the `mu-tiles` repository. The list is short and kept
  by hand in code: nothing a person, a post or a record supplies can add to
  it. Each has the card and the info sheet every tile has, so it can be
  installed and posted. The list holds the key of its record (`rkey`), and
  one without a key has not been published yet and is not shown. The
  section is not there when it would be empty. A search does not look
  through official minis.

  The experimental web build (`EXPO_PUBLIC_EXPERIMENTAL_WEB=true`, e.mu.social)
  also lists the web apps that `EXPO_PUBLIC_HOSTED_MINIS` names
  (`journeys,unpacked,weather`). Every other build, native included, ignores
  that setting.
  - A **hosted mini** is a web app of our own on an address of its own that
    opens there, in a new tab: Unpacked (`unpacked.mu.social`), which signs
    the person in and so cannot run in a frame. It is opened by its id in
    the list, never by an address from elsewhere, and the address is opened
    as written there: no handle, DID, token or parameter is added.
  - A **screen mini** runs in a frame on a screen of this app:
    Journeys (`/journeys`) and Weather (`/weather`), web apps of ours that
    need the network access a tile does not have
    (`features/embeddedMinis`). Their routes exist only in that build.

  The card of a hosted or a screen mini is shaped like a tile's and opens a
  sheet with Open, Copy link and a button that adds it to "Your minis".
  That is kept on the device (`officialAdded.ts`): there is no record to
  install.
- **Pinned minis**, in the experimental web build only
  (`EXPO_PUBLIC_EXPERIMENTAL_WEB=true`), sit in the right column of a wide
  window, next to every page that has one (`pinned.ts`,
  `components/PinnedMinis.tsx`). One plays at a time, in the column or,
  detached, in a window that can be moved, resized and made larger, and
  that stays while the pages under it change. A frame moved in the document
  starts again, so the mini is drawn once, at the top of the shell
  (`components/MiniPlayer`), and only ever laid over its place. However it
  is sized, the window leaves part of the page in sight (`MAX_SHARE` in
  `window.ts`), so that a mini made to look like mu or the desktop cannot
  pass for it. A tile is held to the same rules as on its own page: the
  pause switch, and the check on its author each time it plays. In that
  build the right column's feeds and pinned minis can each be hidden
  (Customize), and Donate, Feedback, Privacy and Terms move to the foot of
  the side menu. Every other build keeps the right column as it was.
- **What loads when.** Nothing on the tab waits for more than it needs.
  The installed tiles and a search do not wait for the curation; the tile
  posts are asked for as the tab opens, and Trending is worked out from
  them once the curation is read. A search shows what the posts already
  held and what the app view's search adds as each arrives. A list that
  could not be checked at all (offline, a rate limit, an app view or a PDS
  that is down) is an error with a button to try again, and is not
  remembered as an empty list; a tile that is really gone (its record
  deleted, its account removed from its PDS or from the directory) just
  drops out. Where some of a list could
  be checked and some not, what could be is shown.
- **A tile's own page** (`/<author handle or DID>/app/<rkey>`, the `TileApp`
  route) runs the tile with no post around it, laid out like one all the same:
  its author above it, and under it `TileActions` and the tile's
  description. Its address is the link "Copy link" hands out, on the app's
  public host, where the page plays for anyone, signed in or not. The page
  works for any tile,
  installed or not, and applies the rules of a post's embed: nothing runs
  while tiles are paused, and the author's verification is asked afresh each
  time the page opens. The tile takes the column's width and the height its
  manifest and its size requests come to, up to the viewport less
  `TILE_APP_CHROME`, which is less than a post leaves.
- **Posting** an installed tile opens the composer with the tile attached as
  its card (`usePostTile`), after the same checks as attaching one by hand.

The route is the last in `routes.ts`, so that every other path, each of
which starts with a word of its own, is matched first; `links.test.ts` holds
that. The Apps icon is Phosphor's `squares-four`, kept under
`assets/icons/tmp/ui/` so that it changes no native font: move the two
sources to `assets/icons/ui/` and regenerate before a native release
(`scripts/icons/README.md`).

## Signed out

Someone who is not signed in and lands on a tile post, or on a tile's own
page, is not asked to sign in: no dialog opens and nothing covers the page.
The tile plays. Under it sits `components/TileInvite.tsx`, an invitation with
the companion in it, a few of mu's features, and two buttons. A post that its
author keeps from signed-out visitors is still not shown to them, as for any
post. The card can be closed, which this device then remembers
(`tileInviteDismissed` in device storage). The buttons a post has anyway
(like, reply, install) still open the sign-in dialog when pressed.

Both buttons bring the visitor back to the page, where a web sign-in
otherwise ends on the home page (OAuth returns to the site root):

- "Log in" opens the app's sign-in view in the same tab. The page asked to be
  returned to (`setOAuthReturnPage`, `state/session/oauth-return.ts`), so its
  path rides through the flow in the OAuth `state`, which stays in the
  browser, and `oauth-web-callback.ts` puts it back before the navigator
  reads the address. That holds for a sign-in started from any button on the
  page, not only the card's.
- "Get a Eurosky account" opens Eurosky's sign-up in a new tab
  (`oauthCreateAccountInNewTab`), so the tile is still there, still running,
  for someone who gives up halfway. The new tab ends on the same page, after
  onboarding, and the first tab learns of the session the way any second tab
  does. Where no tab can be opened, it is the same-tab flow, which returns
  too.

The Minis tab itself (`/apps`) is for signed-in accounts: a visitor who is
not signed in gets the sign-in view there.

On native a signed-out visitor never gets this far: the apps show their
sign-in screens for every page.

## Pausing every tile

In a native build without `EXPO_PUBLIC_ENABLE_TILES_NATIVE` (see "Native"),
or any build with `EXPO_PUBLIC_ENABLE_TILES=false`, the record is never read
and tiles are off. The record pauses tiles in every build of the brand at once;
a build that should have none, such as a partner's web build, sets
`EXPO_PUBLIC_ENABLE_TILES=false` instead.

`social.mu.tiles.policy` (`lexicons/social/mu/tiles/policy.json`) is a
singleton record in the brand's admin repo, the account that owns the
trusted-verifier list in `brand.json`, so the people who decide whose tiles
run also decide whether any do. `policy.ts` reads it with a one-minute refetch
while any tile embed is mounted, and every gate asks it first: a card shows a
pause icon and the record's `message` instead of offering to play, autoplay
stays off, a tile running when the switch flips comes down, and the composer
and the post pipeline refuse to attach one. No record means tiles play. A
record that cannot be read (the admin PDS is down, the device is offline)
leaves things as the device last knew them: it remembers a pause
(`tilesPaused` in device storage), so tiles it knew to be paused stay paused,
across restarts too, until the policy can be read again, and otherwise tiles
play. The switch can stop tiles and an outage cannot, but an outage does not
undo the switch either. A device that has never read the policy has nothing
to go by, and plays.

Both this switch and the check on the author live in the app. The hosted page
the native apps load (`TILES_HOST_URL`) runs whatever tile its address names,
for anyone who has the address, paused or not: it is a page on the tiles'
own site, with nothing of mu's in reach, but it is not gated.
`services/tiles/policy.mjs` flips the switch from a terminal with the admin
account's app password; open apps notice within a minute, with no release.

## Playing

On the web a running tile is given the whole post: when the card is clicked,
the embed measures how far it sits in from the post's edges (the avatar column,
the padding) by the test ids upstream puts on feed items and thread posts, and
cancels that out with negative margins, so the frame runs flush from edge to
edge, without side borders or rounding. Where the author's avatar is beside the
card (a feed item whose text is short or missing), the tile also moves down by
what the avatar reaches below the card's top, so that it spreads under the
avatar and not over it. Nothing is measured in a quote or a DM,
where the tile keeps its card's width. iOS and Android do the same as the
web: there the post is found and measured from the embed's own view and the
views around it (`inset.ts`), with no test ids to go by: the post is the
nearest view around the embed that is wider than it and fills what it is in,
and an avatar is a square of an avatar's size beside the embed.

The height follows the manifest's `sizing` at the width the tile ends up with
(`sizing.ts`): the requested size scaled to the width but never shorter than
the height it asked for, the way the reference loader honours a declared
height as is; a wider column grows it in proportion; no sizing means 16:9.
As it runs, a tile can ask for another height over the size protocol
(https://dasl.ing/tp-size.html), and one whose manifest declares `sizing.fit`
follows its content without any script of its own. Whatever is asked for is
settled by the rules all tile contexts share (`resolveSize` in
`@dasl/tile-lexicon`): inside the range the manifest declares, then inside
mu's limits (`tileLimits` in `sizing.ts`), which win. On the web
the loader's `tileSize` passes requests on and tells the tile what it got; on
native the hosted page sends them up as `size` events and the WebView is
resized.

mu's limits are these. The width is nailed to the column: minimum and maximum
are both the column's width, so a tile can ask for another and will be told
the one it has. The height is at least `MIN_TILE_HEIGHT` and at most the
viewport's height less `TILE_POST_CHROME`, the room kept on screen for the
app's bars and the post's author line above the tile, so a running tile fits
on screen whole. The card's footer and the post's actions, under the tile, are
not counted: a tile that needs the height pushes them off the bottom of the
screen rather than run in a strip above them. For the same reason a thread
whose post is a tile has its "Write your reply" prompt in the thread, under
the post, on a phone: stuck over the bottom of the page, as it is for any
other post, it would sit on the tile. Native takes the safe areas off the viewport first, and sends the
limits down to the hosted page (its `limits` command), so a tile in the
WebView is answered with the same limits as one on the web. The limits follow
the window: rotating a phone or resizing a browser settles the tile again.
The frame fills a div whose height React owns, so a resize never remounts the
tile. A post shown on its own, as the anchor of its thread rather than as a
feed item, loads the tile on mount instead of waiting for a click; the card's
link is the plain post URL, so other clients lead there.

A tile navigates itself and nothing else. It cannot open a window, and the
frame it runs in is held in place by the dock: the page on the loading server
that the app frames, which in turn frames the tile's origin and lets it be
nowhere else. A link out of a tile is a request
(https://dasl.ing/tp-link.html), made when the user follows an ordinary link
in it or by the tile's script, and mu decides: the address goes into the link
warning dialog, the one shown for any link mu does not vouch for, and the user
opens it from there, in the browser the app uses for links. A request nobody
tapped for is dropped. On the web that is `tileLinks` in the embed; on native
the hosted page sends `link` events and nothing is ever opened in the
WebView.

A tile that could not be put in its frame is not left as whatever the browser
shows there. Firefox loads the frames of a page that was reloaded past its
cache (shift-reload) past service workers, and a tile is served to its frame
by one; the runtime gets round that, and if a frame still ends up without its
tile, twice, it hides the frame and says so (`frame`, the loader's `error`
event). `TileFrame.web.tsx` then shows a notice in the tile's place that
offers to reload the page, which is what brings the tile back.

## Loading server

`TILES_LOAD_DOMAIN` (`EXPO_PUBLIC_TILES_LOAD_DOMAIN`, default
`load.mu.webtil.es`) is the `@dasl/tile-server` the loader frames tiles from:
mu's own, `services/tileLoader`, the same server as a Bunny Edge Script. On
the web the tile's frame is credentialless, so that in Chromium its cookies
and storage are a jar of their own, apart from everything else's (see that
service's README on cookies). The loader in the app
(`@dasl/tile-loader` 2.3 or later, from npm) stamps the tile policy on every
response the tile receives regardless of what the server does; the server-side
half (dead-end origins, the runtime CSP, a worker that survives being
restarted) depends on the server running `@dasl/tile-server` 2.2.1 or later.

## Blob CDN

Every resource of a tile is a blob on its author's PDS, and the web loader
fetches each one when the tile runs. With `TILES_BLOB_URL`
(`EXPO_PUBLIC_TILES_BLOB_URL`; `https://tiles.mu.social` for every web
environment, in `.github/environments/common.env`) set, `tileBlobUrl`
(`manifest.ts`) points those fetches, and the card screenshot the composer
composites, at `services/tiles` instead: a Bunny Edge Script that answers
`GET /blob/<did>/<cid>` by resolving the DID to its PDS and passing
`com.atproto.sync.getBlob` through, and keeps each blob at the edge by CID, so
a tile costs its author's PDS about one fetch per resource per edge location,
and at most a short question a day while the tile is being played, rather
than a fetch per viewer. The bytes are checked against the CID before they
are kept. What is deleted at its PDS is gone from the edge within a day, and
a deny list takes down what must go at once. The script serves blobs with `*` CORS and the same inert headers the
reference PDS uses; see its README for the deploy, the takedown steps and the
pull-zone settings to check. Unset, everything is fetched from the PDS as
before.

The native path does not go through it: the hosted page (`@dasl/tile-host`)
runs the reference loader, which fetches from the PDS itself. Teaching the
page a blob base URL is a change to that package.

## Tiles in spaces

A tile can be published in an AT
[space](https://github.com/bluesky-social/proposals/tree/main/0016-permissioned-data),
where only those the space lets in can read it. Its address is the space's,
then its author and its record, with DIDs and never handles:
`at:space/<authority>/<type>/<key>/<author>/ing.dasl.masl/<rkey>`
(`parseSpaceTileUri` in `detect.ts`, which is `parseSpaceTileAddress` of
`@dasl/tile-lexicon`). Nothing of such a tile is public: its author's PDS
serves its record and its blobs only to a request that carries the viewer's
credential for the space.

This is a first step, and it is the web's:

- **Where one opens.** On the tile's own page, with the space in the query:
  `/<author DID>/app/<rkey>?space=<authority>/<type>/<key>`
  (`tileUriFromAppRoute`). A `space` that makes no address names no tile; it
  never falls back to the author's public tile of the same key.
- **How it loads.** By the library's own path and none of mu's
  (`spaceLoader.web.ts`): `ATTileLoader` of `@dasl/tile-loader/at`, let into
  spaces by `spaceAuthorizer` of `@dasl/tile-loader/space`, which gets the
  credential from the viewer's session and has the record proven by the
  author's PDS. Record and blobs come from that PDS, with the credential,
  and never through the blob CDN, which fetches without one and keeps what
  it fetched for everyone. Requests are made with `cache: 'no-store'`, and
  credentials are kept in memory, by session. The loader's pieces for spaces
  are imported when the first such tile is opened, since they bring
  `@atproto/lex-space` and a second copy of several `@atproto` packages.
- **Who the viewer is** (`useTileViewer`). An account signed in through its
  hosting provider (OAuth) is asked for as itself, if its session was
  granted the scope to read tile spaces
  (`space:ing.dasl.tiles?authority=*&collection=ing.dasl.masl&action=read`, which is
  `tileSpaceScope({readOnly: true})` of `@dasl/tile-lexicon`; sign-in asks
  for it when `oauth.scope` in `brand.json` has it). A session that was
  never asked has no grant; it is refused a credential, and the tile is
  then asked for as anyone would. An account
  signed in with a password or an app password is granted nothing in
  spaces, and someone signed out is nobody: both are let in only where
  anyone is.
- **Not let in.** The loader's `forbidden` (`isTileForbidden`), which the
  page says in so many words, with what the viewer can do about it. A
  space's host does not say whether a space exists to someone it does not
  let in.
- **The author is still checked.** A tile in a space runs only if its
  author, the account whose repo in the space holds it, is verified, as for
  a public tile. Whose space it is plays no part.
- **Opening one says who is asking, and the page does not ask first.** To
  be let in, the viewer's PDS vouches for them to the space's host, and
  anyone can write an address that names any space. The page opens the tile
  as it opens any other, so following a link to one names the account to
  that host. What stands in the way is the author check: nothing is asked of
  a space for a tile whose author is not verified. Someone signed out, or
  signed in with a password, is asked for as anyone.

What is left out, on purpose:

- **Posts.** A pointer to a tile in a space is not acted on (`tileUriDid`),
  and its card stays a link card. The composer attaches none: the add-tile
  dialog says why, a pasted address stays in the text, and a link to such a
  tile's page is an ordinary link. A post is public, and its card would say
  of the tile what its space keeps to those it lets in.
- **Installs.** An install record is public too, and its `subject` is a
  strongRef, whose `uri` is an at-URI, which the address of a tile in a
  space is not. The page of such a tile has no row of actions, and an
  install record that points at one is not read.
- **Signing in from the page.** The invitation under a tile is not shown:
  it returns to the page by its path (`oauth-return.ts`), which leaves the
  query, and so the space, behind.
- **iOS and Android.** The hosted page (`@dasl/tile-host`) has no way to be
  given credentials yet. The page of a tile in a space says that it opens
  on the web (`SPACE_TILES_SUPPORTED`).
- **Icons and screenshots** of such a tile are blobs like the rest, and
  nothing shows them yet.

## Native

**A switch for native builds.** `EXPO_PUBLIC_ENABLE_TILES_NATIVE` (`availability.ts`)
is a build-time switch that every gate asks before the policy record: unless a
build sets it to `true`, iOS and Android never fetch, play or install a tile,
tile posts are plain link cards, the composer attaches none, and the Apps tab
and the tile routes are gone (Not Found). The `production`, `testflight` and
`testflight-android` profiles in `eas.json` set it. The web ignores it. Of the
problems that put the switch there, two are dealt with: the player takes
messages from the host page only, so a tile can no longer forge them, and a
tile that never loads or whose WebView process dies ends in a notice. Still
open: WebRTC on iOS, teardown and media handling in the player, and the store
rules for mini-apps.

The loader needs iframes and a service worker, which React Native has no
equivalent of, so iOS and Android run the tile in a WebView on a hosted page:
[`@dasl/tile-host`](https://tangled.org/robin.berjon.com/dasl-tiles/tree/main/tile-host),
`TILES_HOST_URL` (`EXPO_PUBLIC_TILES_HOST_URL`, default
`https://mu.webtil.es/.well-known/web-tiles/host/`, served by
`services/tileLoader`). The page runs the same hardened loader against the
same loading server; `TilePlayer` only talks to it over the WebView message
bridge (manifest size, readiness, errors) and keeps anything but the page out
of the top frame, sending links a tile opens through `useOpenLink`. The
bridge can be reached from every frame in the WebView, a tile's own included,
so the player only takes messages sent from the host page's origin (each one
comes with its sender: the frame's URL on iOS, its origin on Android), and a
tile cannot pass for the page. If the page has not said the tile loaded
within 45 seconds, the player gives up and says the tile could not be
loaded.

Two things the native builds need:

- **iOS: App-Bound Domains.** WKWebView only provides service workers to
  app-bound domains, so `app.config.js` lists the host page's domain in
  `WKAppBoundDomains` (derived from the two env settings) and the player sets
  `limitsNavigationsToAppBoundDomains`. Changing the host or loading domain
  means a new native build. Up to ten domains fit.
- **WebRTC on iOS.** The loader spends Chromium's peer-connection budget before
  a tile loads, which covers Android's WebView. WebKit has no such cap, so on
  iOS, as in Safari, WebRTC egress from a tile stays open.
- **Cookies: the player is `incognito`.** The host page is the top page in
  the WebView, so cookies a tile sets on the tiles' site are first-party
  there, and the default store keeps them across launches. A tile could set
  a jar large enough that Bunny refuses every later request to the tiles'
  hosts (it answers a bare 400 from about 4 kB of cookies, before the script
  runs), the host page's own included: every tile in the app would then fail
  until the app's data is cleared. With `incognito`, iOS gives each tile's
  WebView a store of its own that is never written to disk, and Android
  removes the app's WebView cookies each time a tile's WebView starts (the
  other WebViews' too: embedded players, the sign-up captcha).

A drag that starts in a running tile is the tile's. It does not scroll the feed
or pull the drawer out, so the page is scrolled from beside the tile. Android
gets this from a gesture (`ownTouches` in `TilePlayer`). On iOS the gesture
library only honors that for native controls, so there `OwnTouchesView`
(`modules/expo-bluesky-swiss-army`) does it, which takes a native build. A
tile's own `touch-action: none` does not stop a native list. Calling
`preventDefault` on its touches does, but only if the page answers in time.

Neither native app could be built here (no Xcode, no Android SDK), so the native
path is typechecked and its pure parts tested, and the host page itself is
tested end to end in Chromium in its own package; it has not been run on a
device yet. Two assumptions to confirm on a device: that service workers work
in the WebView for subdomains of an app-bound domain, and that they still do
in the store of its own `incognito` gives the WebView on iOS (a tile that
never starts would say they do not).

## Limits

- Native posts a tile with its plain screenshot as the card image: the play
  button is composited with a canvas, which only the web build has.
- The native embed starts at the default height and adjusts when the host page
  reports the manifest's size, under the loading overlay.
- The rendered height is kept between `MIN_TILE_HEIGHT` and what the screen
  leaves once the bars and the author line are counted (`tileLimits`),
  whatever the manifest or the running tile asks for. `TILE_POST_CHROME` is one figure for
  every layout, not a measurement of the post.
- A running tile has a Close mini button at the right of the card's footer, which
  brings the card back.
- A running tile is also put away when its screen is left for another one in
  the app (another tab, such as Home to Notifications, or a screen opened over
  it): that screen stays mounted, and the tile would go on running in it,
  sound included (`focus.ts`). In a post the card comes back; on a tile's own
  page the tile starts again when the page is come back to. A browser tab or
  window that loses focus, or the app going to the background, stops nothing. The mothership keeps a reference to every frame it
  has started, and the loader has no teardown API yet.
