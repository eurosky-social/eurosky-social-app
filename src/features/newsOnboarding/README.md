# News onboarding prototype

A fake-data prototype of the Mu News onboarding: App language → News languages → Topics → Places → Follows → “Your news is ready” → a personalised “For you” preview with inline prompts. Design spec: `docs/superpowers/specs/2026-11-27-news-onboarding-design.md`.

## Run it

Only local development builds of the news product register the routes (`config.ts`). Start the `web-news` launch configuration and open:

- `http://127.0.0.1:8081/news/welcome` – a new account
- `http://127.0.0.1:8081/news/welcome?persona=social` – a Mu Social account with old news picks and six follows

Every other build serves Not Found on these routes.

## What is fake

Everything in `data/`. Outlets carry their real names; every person is invented; every headline is invented and never names a real individual. All DIDs are fake (`did:plc:fake-…`), so nothing resolves to a real publisher page. Story images are seeded Lorem Picsum photos and are not on-topic.

Nothing is written to the account: follows are simulated in the store, and fake cards render through the shared `NewsCard` in preview mode (`src/features/newsCards/preview.tsx`), where likes, reposts and bookmarks only toggle on screen. The app-language step does set the device’s local app-language preference.

Data follows standards so it can be swapped for real sources: IPTC Media Topics (level 1), BCP 47 / ISO 639-1 languages, UN M49 areas, ISO 3166-1/-2 countries and regions, and GeoNames cities. GeoNames ids were recorded by hand; check them against geonames.org before relying on them.

## Remove it

Delete this folder, `src/features/newsCards/preview.tsx` and `NewsCard/PreviewCardActions.tsx` (and their use in `NewsCard/index.tsx`), the `NewsWelcome` and `NewsWelcomeHome` routes (`src/routes.ts`, `src/lib/routes/types.ts`, `src/Navigation.tsx`, `src/config/product-presets.json`) and the onboarding entries in `src/locale/locales/de/messages.po`.
