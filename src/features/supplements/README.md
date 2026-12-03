# Supplements

A supplement is a temporary news theme, such as an election or the World Cup,
with coverage from various outlets. It has a title, a start date and an optional
end date. An editor adds and removes its articles, much as on a
[frontpage](../frontpages/editorial/README.md). Dutch and French readers see it
as a **dossier**.

Behind a build flag: `EXPO_PUBLIC_ENABLE_SUPPLEMENTS=true`, and only with news
v2 on (`config.ts`). Off, their routes are Not Found, the frontpage has no
**Supplements** button or picker tab, and a supplement pinned on a frontpage is
left out of it, though its record keeps it.

## Where they show

Nowhere until their editor puts them there. On their frontpage, an editor
adds a supplement as they add a post: the **+** between stories opens the
picker, whose **Supplements** tab lists the account's own, with **New
supplement**. The slot shows the supplement's card (its first article's image,
title and dates) and can be moved, sized and removed like any other
story; a carousel takes posts only. A frontpage can only show its own account's
supplements (`isAllowedSlotUri`).

An upcoming supplement on the page shows to its editor alone, tagged
**Upcoming**, until its start date. An archived one stays, tagged **Archived**,
until the editor removes it. A supplement's page names its editor, linking
back to the frontpage.

- `/news/supplements` - **Your supplements**: the signed-in account's own,
  upcoming, current and archived, with **New**. The owner reaches it from
  **Supplements** beside **Edit front page**. Discarding a new supplement or
  deleting one with no page to go back to lands here.
- `/news/supplements/new` - a new one, as a draft in the editor.
- `/news/supplements/:name/:rkey` - one supplement, by handle or DID.

## Storage

Each supplement is a public `social.mu.supplement` record with a TID key, in
its editor's repository: `lexicons/social/mu/supplement.json`. As with
`social.mu.frontpage`, the client validates every read and write
(`supplement.ts`) and writes with `validate: false` until PDSes can discover the
lexicon. Compare-and-swap stops two editors overwriting each other.

An article is copied into the record when it is picked: address, headline,
summary, image, date and outlet. Readers need no news aggregator to read a
supplement, and it keeps working after its articles leave the aggregator's
archive. The copy does not follow later changes to the article.

Only `http` and `https` addresses are accepted, and a malformed record is left
out of the list rather than hiding the others.

## Archiving

Nothing runs at the end date. `supplementStatus` works it out from the dates and
the reader's calendar day, which are `YYYY-MM-DD` with no time zone: current
through the last day, archived from the day after. An archived supplement can
still be opened, and its editor can still change it; moving the end date brings
it back. Without an end date it stays current.

## Editing

Only the account holding the record sees **Edit**. Changes stay in a local draft
until **Publish**; **Discard** drops them. In the draft:

- **Add articles** searches every outlet (`GET /api/articles/search`), starting
  from the supplement's dates. Unticking **Only these dates** searches
  everything.
- **Add an article by link** takes any page with a headline, for a source the
  aggregator does not read. Its outlet is named after the site.
- Each article can be moved up or down, or removed. The first is the lead. The
  same article cannot be added twice (`articleLinkKey`), and there is room for
  100.
- **Delete** removes the record, after asking.

## Finding them

Nothing indexes these records, and nothing needs to: a frontpage pins them by
URI, and the picker lists its own account's, read from that account's
repository. There is no list across editors.

## Not built

- Several editors on one supplement: a record belongs to one account.
- Posts as items: a supplement holds articles only.
- A list of every editor's supplements: they are found through frontpages.

Tests: `pnpm test --runInBand src/features/supplements`.
