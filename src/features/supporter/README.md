# Supporter subscriptions

A single paid supporter tier: members get a small mark beside their name - the
brand logo on a neutral tile - meaning "mu supporter". It is distinct from the
round accent verification check. There are no cosmetic choices, avatar frames,
name gradients, or per-user settings.

## Where the mark renders

`SupporterBadge` (`src/components/SupporterBadge.tsx`) draws the mark at the
same size as the verification check. `ProfileBadges` calls
`useIsSupporter(did)` and puts the mark right after the check, so it appears
wherever profile badges do: profile header, posts in feeds and threads,
profile cards and hover cards, lists, search, notifications and chat. Headers
that render the check on their own (news frontpage and newsroom mastheads, the
editorial frontpage, the article byline) use `VerificationAndSupporterBadges`,
and the automation-label settings preview adds the mark by hand.

Where the check is pressable, so is the mark: it explains in one sentence that
the person supports mu and that it is not identity verification.

## Entitlement

Entitlement is membership in an exact `app.bsky.graph.list` URI configured in
`BRAND.decorations.subscriberListUris`. Constellation's `getManyToMany` checks
both list-item links and verifies that the linking record belongs to the list
owner. Manually added list memberships work too. Constellation does not always
apply its `otherSubject` and `did` filters, so the client checks each item
itself and follows the cursor for up to five pages.

One per-DID React Query lookup is shared across badge instances, with a 30-minute
stale time and the same garbage-collection time, so scrolling back to an author
within half an hour does not ask Constellation again. The key includes the trusted list URIs. Nothing is read from or
written to the member's own repo.

## Subscription page

Settings -> Support Mu (`/settings/supporter`) displays the service-provided
price/status, starts Mollie checkout on web, and supports cancellation. After
Mollie redirects back (`?checkout=return`), `useCheckoutReturn` polls until the
payment is applied, or stops at once when the checkout was canceled, expired or
failed and says which. After a minute it gives up, saying the payment was not
completed (still open) or is still processing. The cancel button follows `renewing`, not `active`: after
a failed renewal the paid period is over but Mollie would still charge again. It tells the user that supporters are listed publicly
before they pay. The page and its settings row exist on web only: the app stores
do not allow selling digital goods outside their own billing, so native builds
show the mark but never the offer, the price, or a link to buy.

Once a payment the page waited for is applied, the viewer's own badge lookup is
refreshed at once and after indexing delays (8 and 30 seconds), not on every
visit. The timers are cleaned up on unmount and account change.

## Configuration compatibility

The `decorations` brand key, `EXPO_PUBLIC_DECO_*` build variables,
`social.mu.deco.*` service methods, database tables, and service hostname remain
unchanged so existing deployments do not need a migration. Their purpose is now
supporter subscriptions, not selectable decorations.

The default feature flag is still **off**, and the accepted-list array is empty.
`enabled=false` hides the route/row, suppresses membership queries, and hides even
cached badges. It does not cancel Mollie subscriptions.

Backend: `services/deco/README.md`. Deployment checklist:
`docs/DECORATIONS_SETUP.md` in the workspace root.

## Testing without payments

Enable the feature in a test build and configure an exact test-list URI. Add the
user to that list with a normal Bluesky client, or use
`services/deco/scripts/emit-test-records.mjs`. Membership alone is enough; the user
need not save any settings. Use `MODE=revoke` to remove the test membership.
