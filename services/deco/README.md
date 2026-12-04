# Mu supporter subscription service

Mollie subscription backend for the mu supporter mark in
`src/features/supporter/`. It runs as a Bunny Edge Script, stores subscription
state in Bunny Database/libSQL, and manages membership in an exact Bluesky
subscriber list owned by the supporter issuer account.

Membership alone grants the mark. There are no cosmetic choices or user settings
records. Paid entitlement is a standard `app.bsky.graph.listitem` pointing to
the exact `DECO_SUBSCRIBER_LIST_URI`. Memberships added manually through an
ordinary Bluesky client are valid too. Membership is public.

The `deco` directory, existing NSIDs, environment variables, database tables,
and service identities remain unchanged for deployment compatibility.

## Endpoints

The three XRPC methods require an atproto service-auth JWT with this service's
DID as `aud` and the method NSID as `lxm`:

| Method | Endpoint                              | Result                                                                                                                                                                                                                                                             |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/xrpc/social.mu.deco.getStatus`      | `active`, `paidUntil`, `renewing`, the current plan price, `checkout.status` of a checkout not applied yet (read from Mollie, left out if Mollie fails), and `renewal.status` (`pending` or `failed`) once the paid period has ended while the subscription renews |
| POST   | `/xrpc/social.mu.deco.createCheckout` | `{checkoutUrl}` for Mollie's hosted checkout                                                                                                                                                                                                                       |
| POST   | `/xrpc/social.mu.deco.cancel`         | Stops renewal, keeping the paid period; allowed whenever the subscription still renews                                                                                                                                                                             |

Other routes:

- `POST /mollie/webhook` - Mollie sends a payment ID as form data. The service
  re-fetches the payment with its Mollie API key before trusting anything.
- `GET /sweep` - removes service-owned memberships whose
  `paidUntil + GRACE_DAYS` has passed, creates subscriptions whose mandate was
  still pending at payment, and removes orphaned list items (see below).
  `GRACE_DAYS` defaults to 10: SEPA direct-debit renewals can take about five
  business days to reach `paid`. Requires
  `Authorization: Bearer <SWEEP_SECRET>`.
- `GET /.well-known/did.json` - did:web service identity.
- `GET /xrpc/_health` - uptime check.

Lexicon definitions are under `lexicons/social/mu/deco/`.

## Payment and membership lifecycle

1. `createCheckout` creates or reuses a Mollie customer and first payment.
   Checkout attempts and Mollie requests use idempotency keys, so retries reuse
   an existing hosted checkout instead of charging twice. A checkout that is
   `pending` or `authorized` at Mollie blocks a new one (`PaymentProcessing`).
   Concurrent requests store one checkout nonce between them, which is also
   Mollie's idempotency key, so they get one payment. One that is paid but was
   never applied, for example because its webhook failed until Mollie gave up,
   is applied then. A refunded or charged-back checkout no longer blocks
   anything.
2. Mollie calls the webhook. A paid first payment with a valid mandate creates
   the recurring subscription beginning when the first paid period ends. If the
   mandate is still pending, the paid period is granted anyway and the daily
   sweep creates the subscription once the mandate is valid; it drops the plan
   if the mandate turns invalid, the period ends first, or the supporter
   cancels. The subscription keeps the amount of the first payment, even if the
   price changed meanwhile. If a cancel or a reversal lands while the sweep is
   creating it, the sweep cancels the subscription it just created. One the
   sweep created but failed to store is found by its first payment and stored
   next time, and `cancel` stops it in any case. The subscription carries the
   first payment's ID in its metadata, and a retried webhook reuses it: Mollie
   keeps idempotency keys for one hour but retries webhooks for 26. Once the
   payment is stored, every other renewing `deco` subscription of the customer
   is canceled (for example after a failed renewal, or when two first payments
   were applied at once), so paying again never adds a second charge. A
   subscription whose own first payment is not applied yet is left to that
   payment's webhook for two days; whichever first payment is stored last wins.
   A renewal from a subscription other than the stored one triggers the same
   cleanup.
3. A successful first or recurring payment advances `paidUntil` and writes an
   `app.bsky.graph.listitem` into the configured subscriber list.
4. `cancel` deletes the Mollie subscription immediately, preventing another
   charge, but keeps membership through `paidUntil`. It works whenever the
   stored subscription still renews (`renewing` in `getStatus`), also after a
   failed renewal when the paid period has already ended. It cancels every
   renewing `deco` subscription of the customer in Mollie, including one a
   webhook or sweep created but has not stored yet, and checks again before
   answering, so it never reports success while one still renews; one already
   canceled elsewhere is only recorded. Cancellation is kept apart from lapse:
   the sweep ends a membership but never clears a cancellation.
5. Once the paid period has ended while the subscription renews, `getStatus`
   reports whether the renewal is still `pending` (Mollie has not created it
   yet, or a SEPA direct debit is still settling, which takes about five
   business days) or `failed`. While it is pending, `createCheckout` answers
   `RenewalPending` instead of taking a second payment on top; once it failed,
   paying again replaces the subscription.
6. Failed, expired and canceled payments never extend entitlement. The daily
   sweep removes the service-owned membership after the grace period, including
   when a new checkout is pending or abandoned.
7. A chargeback, or a refund of the whole amount, stops the billing agreement
   the payment belongs to: its subscription is canceled and, when it is the
   current agreement, the paid period ends at once and the list item is removed
   without a grace period. A reversal of a payment from an older, replaced
   agreement leaves the current one alone. A partial refund changes nothing.
   Each reversal is recorded before anything else is done, and from then on the
   payment can no longer be applied: a "paid" webhook racing the reversal grants
   nothing and undoes its own subscription and list item. Once handled, replays
   and retries do nothing more. SEPA direct-debit returns (for example for
   insufficient funds) arrive as chargebacks, so they end the subscription too;
   the supporter can subscribe again. A chargeback that is later reversed in our
   favour does not restore the subscription.
8. Successfully applied payment IDs are checked before any subscription/PDS side
   effects. Replaying an old webhook cannot restore swept membership or
   overwrite a newer subscription. Failed membership writes remain retryable.
9. A new first payment creates a new recurring subscription, rather than reusing
   a canceled subscription ID retained in the subscriber row. Only a first
   payment changes the stored subscription ID, so a late payment from a canceled
   subscription cannot hide the current one from `cancel`.

Service-created list items use `putRecord` with a deterministic rkey: a valid
TID (the listitem lexicon requires `key: tid`) whose bits come from SHA-256 of
the list URI and subject DID rather than the clock. A retried write overwrites
the same record instead of adding a second one, and the same account can own
separate test and production lists. The derived timestamps fall in 2023 and
early 2024, before any subscriber list existed, so they cannot collide with an
item a Bluesky client creates by hand. The client does not rely on the rkey:
manually created list items count equally.

The sweep also reconciles the list with the database. It reads every list item
in the issuer's repo and removes an item only if all of these hold: it is in the
configured list, its rkey is exactly the service's deterministic rkey for that
subject, it is more than two days old (longer than Mollie retries a webhook), no
membership row accounts for it, and Mollie is not charging for it. A checkout
payment that is paid but was never applied (its database write kept failing
until Mollie stopped retrying) is applied instead, keeping the item; an item
whose customer still has a renewing subscription from a first payment that was
never applied is kept and logged as an error for a person to look at. A
subscription whose first payment was applied does not count: after a failed
renewal Mollie keeps it active, but the membership has ended. Rows are looked up
a hundred at a time. The sweep reads at most 10,000 list items (100 pages) and
reports `listComplete:
false` when there were more; items past that point are
not reconciled until the list is shorter or the limit raised. Items added by
hand have clock-based TIDs, which never equal the derived one, so they are never
touched, nor are items in other lists. In the other direction, a paid membership
whose item is missing from a fully read list gets it back.

The expiry sweep lapses a row only while its paid period is still over, in the
same statement, and removes the list item afterwards. A renewal or new payment
applied meanwhile keeps the row; one applied between the two steps has its item
put back at once or by the next sweep.

## Storage

The service creates and migrates these tables on start. The migration is safe on
an empty database and on one from an earlier release: it adds new columns and
carries the old `cancel_at_period_end` flag over once.

- `deco_subscribers` - one row per DID with Mollie IDs, checkout state,
  `paidUntil`, service-owned list-item identity, and cancellation state.
- `deco_processed_payments` - payment IDs observed by the service for auditing
  and idempotency.
- `deco_payment_reversals` - chargebacks and full refunds, recorded before they
  are acted on and marked `handled` afterwards.

`DB_URL` and `DB_TOKEN` point to Bunny Database/libSQL. With no `DB_URL`, local
dev uses an ephemeral in-memory implementation. The service refuses to start
without `DB_URL` unless `MOLLIE_API_KEY` is a `test_` key.

## Configuration

Copy `env.example` for production or `env.test.example` for the isolated
`test.deco.mu.social` Mollie test deployment, then set the values as Bunny
environment variables/secrets. Required production secrets are:

- `MOLLIE_API_KEY`
- `DECO_ISSUER_APP_PASSWORD`
- `DB_TOKEN`
- `SWEEP_SECRET`

Required non-secret identity settings include `DECO_ISSUER_DID`,
`DECO_ISSUER_IDENTIFIER`, `DECO_ISSUER_PDS_URL`, and the exact
`DECO_SUBSCRIBER_LIST_URI`. The app accepts exact list URIs from
`src/config/brand.json` under `decorations.subscriberListUris`. A test build can
override that array without allowing the test list in production.

`BILLING_MONTHS` supports 1 through 12. Changing it affects new supporters only:
a renewal extends membership by its own subscription's interval. `MOLLIE_AMOUNT`
must use two decimal places. Changing it affects new supporters only: a first
payment must match the current price, a renewal must match the amount of its own
Mollie subscription, and an open checkout at the old price is not offered again.
A checkout page that was already open at the old price and is paid after the
change is honoured at that price, and so is its subscription. Start in Mollie
test mode with a `test_...` API key.

`DEV_TRUST_DID_HEADER=1` allows local requests to identify a caller using
`x-did`. It bypasses service-auth and must never be enabled in production; the
service refuses to start with it unless `MOLLIE_API_KEY` is a `test_` key.

## Develop and test

Deno 2.4 or later is required (`deno bundle` returned in 2.4):

```sh
cd services/deco
deno task check
deno lint src
deno task test
```

To run locally, load `env.example` values, use a Mollie test key, leave `DB_URL`
unset if ephemeral storage is acceptable, and then:

```sh
DEV_TRUST_DID_HEADER=1 deno task dev
```

The lifecycle tests use fake Mollie and list-membership clients against both
in-memory storage and real in-memory SQLite (`node:sqlite` in current Deno 2).
They cover checkout reuse, activation, recurring payments, price changes,
cancellation (also after a failed renewal), resubscription, chargebacks and
refunds, pending mandates, webhook replay after expiry, abandoned-checkout
sweeping, orphaned list items, retryable PDS and database failures, request
timeouts, and the schema migration from an empty and from an older database,
without contacting Mollie or a PDS.

`./scripts/emit-test-records.mjs` remains available for testing client rendering
without any payment flow.

## Deploy to Bunny

1. Create a Bunny Database and inject its URL/token into the Edge Script.
2. Create the subscriber list and an app password on the issuer account. The
   same account may own separate test and production lists; configure each
   deployment with its own exact list URI.
3. Build the single file and paste it into a new Bunny Edge Script (see below).
4. Attach `deco.mu.social` (or the configured host) and verify
   `/.well-known/did.json` resolves to the exact `SERVICE_DID`.
5. Add every setting from `env.example`; leave `DEV_TRUST_DID_HEADER` unset.
6. Configure a daily external cron request to `/sweep` with the bearer secret.
7. Test the entire lifecycle using Mollie test mode before installing a live API
   key.

### Single-file paste-in deploy

Bunny's script editor takes one file, so bundle the service with its
dependencies:

```sh
cd services/deco
deno task bundle
```

This writes `dist/deco.js` (ignored by git), with the local modules and the
pinned `esm.sh` imports from `deno.json` inlined. In the Bunny dashboard, create
a standalone Edge Script, replace its code with the contents of `dist/deco.js`,
and publish. Repeat for every change: the bundle is the deployed artifact, so
build it from the commit you mean to deploy. Settings and secrets stay in the
script's environment, never in the bundle.

Outgoing requests to Mollie and the PDS time out after 10 seconds, inside the 15
seconds Mollie waits for a webhook answer; a failed webhook is retried by Mollie
and every step is safe to repeat. A malformed webhook body gets 400.

Operational checks should monitor `/xrpc/_health`, failed webhook responses, and
sweep failures. Payment and subscription records contain account DIDs, so the
privacy policy and retention policy must cover this processing.
