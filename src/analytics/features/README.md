# Feature policy

`index.ts` is the checked-in feature configuration for all accounts. Shared
components retain their `ax.features.enabled()` / `getValue()` interface.

## PostHog flags

When PostHog is on (`EXPO_PUBLIC_POSTHOG_KEY`), a PostHog feature flag with
the same key overrides the checked-in entry. Keys swap `:` for `-`, since
PostHog does not allow colons: `moderation_inbox:enable` is the flag
`moderation_inbox-enable`.

- Boolean features: the flag decides when it exists for the user. Off is off;
  on or any variant is on. A missing or inactive flag falls back to `index.ts`.
- Value features (`starter_packs:config` and so on): the flag's JSON payload,
  when it is on and has one.
- Flags load after startup (nothing is persisted before an account opts in), so
  the first render uses `index.ts`; `useAnalytics()` consumers re-render when
  flags arrive. Startup and session creation never await flags.
- Reading a flag sends no `$feature_flag_called` event. Flags evaluate for the
  anonymous cookieless user or, after the opt-in, for the account's DID.

Two remote configs are flag payloads too, replacing Bluesky's workers unless
a build opts back in (`EXPO_PUBLIC_ENABLE_LIVE_EVENTS` / `_APP_CONFIG=true`):

- `live-events`: `{feeds: LiveEventFeed[]}` (`#/features/liveEvents/types`).
- `app-config`: `{liveNow: {allow, exceptions}}` (`#/state/appConfig`).

Policy:

- Group chats, contact discovery, Live Now and profile links remain available
  subject to their normal service, age and regional restrictions. Features
  upstream has released to everyone without a flag (such as the redesigned
  notifications) are available too.
- Experimental galleries, language detection, known-liker displays, follow
  sorting, Following v2, mandatory onboarding interests, Atmosphere Explore,
  share destinations, post view counts and web list virtualization stay off.
  Following v2's existing e2e override remains.
- The moderation inbox stays off through the fork-only
  `ModerationInboxEnable` flag. Upstream released it without a flag, but it
  only reads `MOD_PROXY_SERVICE` (Bluesky's labeler by default), so Eurosky
  reports and actions would not appear. With the flag off, the
  `tools.ozone.inbox` queries in `#/state/queries/moderation-inbox` never run,
  so no unread badge shows; the Moderation screen hides its inbox link; and the
  `/moderation/inbox` routes render Not Found. The appeal dialogs outside the
  inbox (takedown, chat, Live Now, age assurance, labels) are unaffected.
- Starter packs allow 150 people. Trending feed insertion uses positions 5,
  15 and 30; trending topic lists show 10. These match the previous public
  general-user configuration, without experiments or privileged overrides.
- Unknown boolean keys are off; unknown value keys use the caller's fallback.

The remote beta-program settings, debug dialog and server HTML fallback have
been removed. Existing AT Protocol beta preferences are not changed or deleted;
other clients may still use them, but they cannot alter this app's policy.

Tests: `pnpm test --runInBand src/analytics`.
