# Marque

Lets a user buy a domain through [Marque](https://marque.at) and use it, or a
domain they already have there, as their handle - without touching DNS.

Reference: <https://docs.marque.at> (Partner API and Records).

## Where it shows up

- **Settings -> Account -> Handle** (`ChangeHandleDialog`)
  - "Buy a domain" opens `BuyDomainFlow`.
  - "I have my own domain" gains a **Marque** tab (`MarqueHandleTab`) for
    accounts that have Marque domains.
- **Settings -> Account** shows a "Manage in Marque" row when the current
  handle sits on a Marque domain.

## How it talks to Marque

There is no Marque API key. Everything goes through the user's own PDS with
their session:

- `api/partner.ts` - the Partner API (`at.marque.partner.*`): pricing,
  availability, registry requirements, checkout, order status. The PDS proxies
  these to `did:web:marque.at#marque_registrar`.
- `api/records.ts` - Marque's records on the PDS (`at.marque.domain`,
  `at.marque.dns`). Marque reads these and acts on them; writing a record is
  how a zone or setting is changed.

### Public and private records

An account keeps each kind of record either in its public repo or, if it chose
private records and its PDS supports atproto Spaces, in its Marque space
(`at:space/<did>/at.marque.portfolio/self`). Marque only applies a record
written where that kind already lives. `api/records.ts` is the one place that
knows this:

- Reads look in the space first and fall back to the public repo.
- Writes go back to wherever the read found that kind.
- New records are created in the public repo unless the space already holds
  records of that kind. Marque moves them if the account is private. We never
  create the space.

Reading a private space needs the `space:at.marque.portfolio` OAuth scope
(`OAUTH_MARQUE_SPACE_GRANT_SCOPE`), which rides along with the existing handle
step-up. Without it a Spaces-capable PDS answers "denied", which the UI turns
into an "Allow access" prompt.

## The purchase flow

`search -> contact -> review -> (hosted payment) -> order -> done`

1. `createCheckout` returns a hosted payment page. Web navigates to it in the
   same tab and stores the order in `pendingCheckout.ts`; native opens it in a
   browser.
2. Back in the app, `OrderStep` polls `getOrder`. The redirect back proves
   nothing - only the order status does.
3. Once the domain is active its records are written
   (`publishRegisteredDomain`), domain first, then the zone that references it.
4. `SetHandleForm` adds the `_atproto` TXT entry to the zone, waits for DNS,
   then calls `updateHandle`.

Steps 3 and 4 are safe to repeat, which is what lets the flow resume after a
payment redirect or an OAuth permission step.
