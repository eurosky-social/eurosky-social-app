# Podcasts

A podcast player inside mu: follow shows by their RSS feed, play episodes, and
keep listening while doing something else in the app or with the app in the
background.

Off unless the build sets `EXPO_PUBLIC_ENABLE_PODCASTS=true`. The same variable
switches on background audio in the native build config (`app.config.js`), so
it must be set when the native projects are generated, not only when the
JavaScript is bundled.

## What is where

| Part                                | File                                                |
| ----------------------------------- | --------------------------------------------------- |
| Home (`/podcasts`)                  | `PodcastsScreen.tsx`                                |
| A show (`/podcasts/show?feed=<url>`) | `PodcastShowScreen.tsx`                             |
| Mini-player, mounted in the shell   | `index.tsx`, `components/MiniPlayer.tsx`            |
| Full player sheet                   | `components/NowPlayingDialog.tsx`                   |
| The player itself                   | `player/store.ts`                                   |
| Audio, per platform                 | `player/engine.web.ts`, `player/engine.ts` (native) |
| What is remembered                  | `library.ts`, stored through `#/storage`            |
| What follows the account            | `sync.ts`                                           |
| Reading feeds                       | `parse.ts`, `queries.ts`                            |
| Starter shelf                       | `catalogue.ts`                                      |
| Search                              | `directory.ts`                                      |
| Video picture                       | `player/VideoSurface.tsx`, `.web.tsx`               |
| Cover sizes                         | `cover.ts`                                          |
| Feed proxy for web                  | `services/podcasts/`                                |
| An episode (`/podcasts/episode`)    | `PodcastEpisodeScreen.tsx`                          |
| Comments on episodes                | `moments/`                                          |

A show is identified by its feed address and nothing else. The listener finds
one by searching, from the starter shelf, by pasting a feed address, or by
pasting the contents of an OPML export from another app.

## Which shows are shown

Only podcasts that Apple Podcasts lists, as a light guard against junk feeds.
The feed proxy enforces it (`services/podcasts/README.md`, "Apple listing"):
it serves no feed of an unlisted show, and search leaves such shows out. The
app's part is to say so (`ShowNotListedError` in `queries.ts`) on a show's
or an episode's page. A show followed before it lost its listing keeps its
card, which then opens to that message.

A native build that reads feeds directly, with no proxy configured, is not
covered.

## Search

The search box on the home screen asks a podcast directory for shows by name
(`directory.ts`). With the feed proxy configured, which is always the case on
web, the search goes through it (`?search=`), so the directory sees the proxy
and the words searched for, not the listener.

The proxy asks [Podcast Index](https://podcastindex.org) (about 4.7 million
feeds, run from the United States) when it holds a key and secret for it, and
[fyyd.de](https://fyyd.de) (about 40,000 shows, run from Germany, no key) when
it does not. Podcast Index was chosen for breadth: in a test of 36 well-known
shows in 20 European languages fyyd found 15, and Podcast Index then found
all 17 of the fyyd misses it was asked for. Podcast Index signs each request
with the secret, so it can never be asked from the app itself; a native build
with no proxy configured asks fyyd directly. For the same search on every
platform, set `EXPO_PUBLIC_PODCAST_PROXY_URL` in native builds too.

Results from Podcast Index carry a one-line credit with a link, which its
terms ask for. Its terms also forbid keeping results beyond their cache
headers: the app holds a search for five minutes in memory and stores none.
The terms read were v1.1 (March 2021); a shorter version is said to have
replaced them, so read the current text before release. fyyd publishes no
terms for its API at all, which is a reason not to depend on it.

Results show each show's own cover: fyyd's thumbnails refuse to load on other
sites.

## Comments on episodes

An episode has a page of its own (`/podcasts/episode?feed=<url>&id=<id>`,
opened from the comment icon on an episode row and in both players, and from
an episode's menu). With `PODCAST_MOMENTS_ENABLED` it carries comments, each
linked to a second of the episode or to the episode as a whole. That takes
three switches: `EXPO_PUBLIC_ENABLE_PODCASTS`, `EXPO_PUBLIC_ENABLE_MEDIA_TIME`
and `EXPO_PUBLIC_ENABLE_PODCAST_COMMENTS`. The last is its own switch so the
player can go out to an environment without comments.

It works the way the newsroom gathers an article's discussion
(`#/features/news`, "Article anchoring"): nothing stands for the episode in
the network. There is no account that posts on mu's behalf and no service.

- **A comment** is an ordinary post from the listener's own account. It
  carries a link card to the episode, the field `network.eurosky.mediaTime`
  with the second, and a visible `▶ 12:41` link, as a comment on a video
  does. It is public and shows in the writer's followers' feeds, unlike the
  library, which is private.
- **An episode's comments** are every post in the network that links to the
  episode, found by searching for its address (`app.bsky.feed.searchPosts`
  with `url`, in `moments/useEpisodeComments.ts`). Eurosky's and Bluesky's
  AppViews both answer it, signed in or not.
- **The address is the key** (`moments/episodeLink.ts`). The search matches
  a link's path and query to the letter and ignores what follows a `#`
  (checked against both AppViews on 1 December 2026). So:
  - an episode has exactly one address, always on `https://mu.social`
    whichever build writes it (`EXPO_PUBLIC_PODCAST_LINK_ORIGIN` changes it);
  - the time link puts the second after a `#` (`…#t=761`), so a post that
    kept only that link is still found;
  - the search refuses a question much over 500 characters, so an address
    is kept under 480. An episode whose id is very long (some feeds use the
    media file's whole address) is named by a short key worked out from the
    id instead, and its page finds it by working out the same key for each
    episode in the feed. A show whose feed address alone is too long has no
    comments;
  - `__tests__/episodeLink.test.ts` pins the address and the key. Changing how it is
    built loses every comment made so far.
- **The card** is made from the show's feed (`moments/episodeCard.ts`, a
  marked branch in `#/lib/api/resolve.ts`), because the address is a page of
  this app with nothing of its own to say about each episode.

On the page (`moments/EpisodeComments.tsx`): a strip of where people
commented, "at 12:41 · Add a comment…", then the comments linked to a second
in the order of the episode, with a heading where three or more pile up into
a moment, then the comments on the whole episode. Tapping a time plays from
there. The comment icon's count is the number of posts found.

Shared with the comments on video posts (`#/features/mediaTime`):

- the grouping into moments (`groupIntoMoments`) and the strip
  (`MomentStrip`), done in the app from the posts found;
- the playback register: `moments/bridge.ts` reports the podcast player
  under the episode's address, where a video player reports under its post.
  That is what gives the composer the second being listened to and lets a
  time link jump the player;
- the composer's time control and `post()`, which take an episode's link in
  place of a video post to reply to. The changes there are small and marked:
  `composer.ts`, `record.ts` (`parseMediaTimeLink`, `appendMediaTimeLink`),
  `useJumpToMediaTime.ts`, `components/ComposerMediaTime.tsx`, and the three
  spots in `#/view/com/composer/Composer.tsx`.

Known limits:

- **The search is the only index.** A new comment takes a few seconds to be
  found (the app shows its own straight away), an episode shows its newest
  300 comments at most, and a list asks once per row for its count, four at
  a time, kept for five minutes. A show's page asks only for its first ten
  rows; the rest show the icon without a number. An endpoint on Eurosky's AppView that groups posts by episode
  would lift all three.
- **It depends on that search staying as it is.** If an AppView stopped
  matching links exactly, or stopped ignoring the `#`, comments would go
  unfound.
- **The links point at `mu.social/podcasts/episode`**, so that page has to
  be live there before comments are written anywhere, test builds included.
  Until then a comment's card leads to a page that is not there.
- A comment whose writer removed both the card and the time is just a post.
- A comment on the whole episode shows after the search finds it, not at
  once.
- A show followed under two feed addresses has two addresses per episode,
  and so two sets of comments.
- Shows that splice in different adverts per listener do not have the same
  second for everyone, so comments can sit a little off.
- An episode that has dropped out of the feed's newest 150 cannot be opened,
  though its comments still exist.
- Moments here are simpler than on a video: no page per moment, no replies
  shown under a comment (the comment's own thread has them), no insights.
- Anyone can write a post with an episode's link, so the page applies the
  reader's moderation settings, as feeds do, and nothing more.

## Video podcasts

An episode whose enclosure is video (`video: true` on the episode) plays in
the same player. The mini-player and lists treat it like any other episode;
the full player shows the picture in place of the cover, with a full-screen
button. Closing the full player leaves the sound playing.

- **Web:** the player's one media element is a `<video>` element, which plays
  audio files too. It sits in an out-of-sight box and is moved into the full
  player while that is open (`player/VideoSurface.web.tsx`). It is moved, not
  removed: a browser pauses a media element taken out of the page.
- **iOS and Android:** the full player attaches a `VideoView` to the running
  `expo-video` player (`player/VideoSurface.tsx`).

## Covers

Feeds name one cover, usually 3000 pixels square. `cover.ts` rewrites the
address to a smaller version for the publishers whose image servers are known
to offer one (DW, BBC, tagesschau). For DW this is also a fix: its server cuts
the 3000 pixel file off part-way, so that cover draws with its lower half
missing. Other publishers' covers load at full size.

## Playing in the background

There is one player for the whole app, held in a module outside React
(`player/store.ts`), so leaving a screen never touches playback. Screens read it
with `usePlayer` / `usePlayerSelector` and call its functions.

- **Web** uses one `<audio>` element that is never attached to a screen, plus
  the Media Session API for the lock screen, the browser's media hub and
  hardware media keys. Browsers keep audio playing in a background tab.
- **iOS and Android** use `expo-video`'s player with no view attached, with
  `staysActiveInBackground` and `showNowPlayingNotification` set. Both depend
  on the config plugin's `supportsBackgroundPlayback`, which adds the audio
  background mode on iOS and a media playback service on Android. That is a
  native change: it arrives with a new build, not an over-the-air update.

## What is remembered

Everything is kept on the device, per account (`podcasts` in `#/storage`, scoped
by DID, or `device` while signed out): followed shows, the position in each
episode, the listening history, the queue, the last episode the player held,
and the playback settings (speed, skip steps, whether the queue runs on).

Nothing is written to the account's repository. Records there are public, and
what someone listens to should not be.

### What follows the account

For a signed-in listener, followed shows and the playback settings are also
kept in the account's private preferences on its PDS (`sync.ts`), which only
the account can read, so they are the same on the web and on a phone. This
works on any PDS, not only Eurosky's.

- **What is stored:** each followed show's feed address, title, author, cover
  address and the date it was followed (300 shows at most), and the speed,
  skip steps and whether the queue runs on.
- **What is not:** positions, history and the queue. They change every few
  seconds while playing, and preferences are one list rewritten whole on each
  save. The publisher notice is also asked once per device.
- **When it runs:** at launch or sign-in, two seconds after a change, and on
  coming back to the app if a minute has passed. A failed round is tried again
  a minute later at the earliest.
- **How two devices are reconciled:** the device remembers what it and the
  account last agreed on (`synced` in the library). What the device changed
  since is carried onto the account's copy, and the rest of the account's copy
  is taken as it is, so a show unfollowed on a phone stays unfollowed on the
  web. On a device's first sync the two lists are joined and the account's
  settings win.
- **Signed out:** nothing leaves the device, and the device's library is not
  carried into an account at sign-in.

The entry's type is `app.bsky.podcasts.prefs`. Like the news feed's
(`#/features/newsFeed/state/prefs.ts`), it borrows Bluesky's namespace because
the PDS refuses preferences outside it. Bluesky could start dropping unknown
types there; a preferences service of our own is the durable home, and would
be the place for positions too.

The Privacy Policy should name this: the shows someone follows are stored
with their account.

The position is saved every ten seconds while playing, on pause, when the page
is hidden, and when another episode starts. An episode within its last thirty
seconds counts as played. On the next launch the last episode is shown paused
where it was left, and its audio is not requested until play is pressed.

## Where requests go

- **Feeds.** On web they are read through the feed proxy, so the publisher
  sees the proxy. On native they are read directly unless
  `EXPO_PUBLIC_PODCAST_PROXY_URL` is set, in which case native goes through
  the proxy too.
- **Audio and covers.** Always straight from the publisher, as in every podcast
  app. The publisher (and any measurement prefix it puts in front of its
  audio, such as Podtrac) sees the listener's IP address and user agent.

Because of the second point the screens sit behind `components/ConsentGate.tsx`:
nothing is loaded from a publisher until the listener has been told and has
continued, once per account on the device.

Publishers may place adverts inside their audio. The app adds none, tracks
nothing about listening, and sends no analytics event beyond the navigation
click.

## Known limits

- Not run on a device. The native engine typechecks and follows `expo-video`'s
  documented behaviour, but background playback, the lock-screen card, audio
  interruptions (a call, another app) and how it shares the audio session with
  the app's video players all need testing on iOS and Android.
- The lock screen's skip buttons take their step when playback first starts; a
  changed skip setting reaches them the next time the player is started fresh.
- Covers from publishers `cover.ts` does not know load at full size, often
  several megabytes. An image resizer in front of them would cut this.
- Video has no picture-in-picture, and the picture has only been confirmed on
  web by the browser's own frame count, not by eye.
- A feed is cut to its newest 150 episodes; there is no way to reach older
  ones.
- No downloads for offline listening, no chapters, no transcripts.
- A feed that answers with something other than RSS through the proxy shows the
  general "could not be reached" message rather than "not a podcast feed".
