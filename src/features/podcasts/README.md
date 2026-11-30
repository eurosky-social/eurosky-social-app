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
opened from an episode's menu and from "Comments" in the full player). With
`PODCAST_MOMENTS_ENABLED` it carries comments linked to a second of the
episode, grouped into moments, on top of the comments built for video posts
(`#/features/mediaTime`, whose README explains moments).

That feature needs a post to reply to, and an episode is not a post. So each
episode gets one, its **anchor**:

- **Who writes it:** an account mu runs (`EXPO_PUBLIC_PODCAST_ANCHOR_DID`),
  through the feed proxy (`POST ?anchor`), the first time someone comments.
  Until then the page says nobody has commented.
- **Where it is:** its record key is worked out from the feed address and the
  episode's id (`moments/anchor.ts`), so the app knows an episode's post
  without a lookup, and a second request never writes a second post. The
  proxy holds the same sums; `__tests__/anchor.test.ts` pins three answers
  that both must give. Changing them orphans every comment made so far.
- **What it says:** the show's and the episode's title, a link card to the
  episode's page, and a field `network.eurosky.podcastEpisode` with
  `{feedUrl, guid, title, showTitle}`, which is how a link to the post finds
  the episode.
- **A comment** is an ordinary reply to the anchor from the listener's own
  account, with `network.eurosky.mediaTime` and the visible `▶ 12:41` link,
  exactly as on a video. It is public, unlike the library.

How the video parts are made to fit:

- `moments/bridge.ts` reports the podcast player to mediaTime's playback
  register under the anchor's address, and registers it as the thing that
  can jump. So the strip, the timeline, the comment field and a moment's
  comments (`MomentStrip`, `MomentsTimeline`, `ComposerField`, `MomentRoom`)
  follow the episode unchanged, given the anchor post in place of a video
  post (`moments/EpisodeMoments.tsx`).
- Three small changes in `#/features/mediaTime`, each marked: the composer
  lets a reply to an anchor carry a time, and a time link or a thread opened
  with `?t=` for an anchor opens the episode's page (`?anchor=<rkey>&t=`)
  when its episode is not the one in the player.
- Moments come from the same AppView endpoint
  (`network.eurosky.feed.getMoments`), which answers for any post.

Known limits:

- The shared parts still say "video" in places ("Comments along the video",
  "comments on the whole video").
- A show followed under two feed addresses has two sets of anchors. The
  show's `podcast:guid` would be a steadier key where feeds give one.
- Shows that splice in different adverts per listener do not have the same
  second for everyone, so comments can sit a little off.
- An episode that has dropped out of the feed's newest 150 cannot be opened,
  though its comments still exist.
- The anchor account is the "author" of every episode, so the host badge,
  "With <author>" and the insights page never apply.
- The field has no lexicon file yet; `lexicons/` is generated from a
  manifest, so adding one is its own change.
- Not run end to end: there is no anchor account yet. See "Checks" in the
  pull request.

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
