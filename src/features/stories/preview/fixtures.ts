/*
 * Sample stories for the dev-only design preview (/dev/stories-preview).
 * Placeholder content, shaped like the news API's answers. Not shipped: the
 * preview route renders nothing outside development builds.
 */
import {
  type DutchArticle,
  type DutchArticleLookup,
  type DutchEvent,
  type DutchThread,
} from '#/features/news/dutch/types'

const HOUR = 60 * 60 * 1000

/** The preview outlets' Bluesky accounts; Reuters matches its sample posts. */
export function previewOutletDid(slug: string) {
  return slug === 'reuters'
    ? 'did:plc:dddddddddddddddddddddddd'
    : `did:plc:preview${slug}`
}

export function gradient(from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const IMAGES = [
  gradient('#9fb4c7', '#5d7a91'),
  gradient('#c9b09a', '#8e7360'),
  gradient('#a7c99a', '#5e9a5c'),
  gradient('#9cc7c2', '#4f8f88'),
  gradient('#c79cba', '#8e4f78'),
  gradient('#b2b7dd', '#5d6596'),
]

const OUTLETS: Record<string, {name: string; country: string; lang: string}> = {
  figaro: {name: 'Le Figaro', country: 'fr', lang: 'fr'},
  spiegel: {name: 'SPIEGEL', country: 'de', lang: 'de'},
  reuters: {name: 'Reuters', country: 'gb', lang: 'en'},
  politico: {name: 'Politico', country: 'be', lang: 'en'},
  nos: {name: 'NOS', country: 'nl', lang: 'nl'},
  lemonde: {name: 'Le Monde', country: 'fr', lang: 'fr'},
  guardian: {name: 'The Guardian', country: 'gb', lang: 'en'},
  marca: {name: 'Marca', country: 'es', lang: 'es'},
  kicker: {name: 'kicker', country: 'de', lang: 'de'},
  rte: {name: 'RTÉ', country: 'ie', lang: 'en'},
  irishtimes: {name: 'The Irish Times', country: 'ie', lang: 'en'},
}

function article(
  outlet: keyof typeof OUTLETS,
  title: string,
  hoursAgo: number,
  imageUrl: string | null = null,
): DutchArticle {
  const o = OUTLETS[outlet]
  return {
    uri: `https://${outlet}.example/${encodeURIComponent(title)}`,
    title,
    summary: null,
    imageUrl,
    publishedAt: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
    outlet: {
      slug: outlet,
      did: previewOutletDid(outlet),
      name: o.name,
      country: o.country,
    },
    siteUrl: null,
    province: null,
    lang: o.lang,
    labels: [],
  }
}

function story({
  key,
  theme = null,
  outlets,
  countries,
  posts,
  hoursAgo,
  articles,
}: {
  key: string
  theme?: string | null
  outlets: number
  countries: number
  posts: number
  hoursAgo: number
  articles: DutchArticle[]
}): DutchThread {
  const [lead, ...rest] = articles
  const event: DutchEvent = {
    key: `${key}-e1`,
    day: new Date(Date.now() - hoursAgo * HOUR).toISOString().slice(0, 10),
    lead,
    articles: rest,
  }
  return {
    id: 0,
    key,
    scope: 'all',
    kind: 'story',
    headline: lead.title,
    theme,
    counts: {events: 1, posts, articles: outlets * 3, outlets},
    provinces: {},
    countries: ['fr', 'de', 'gb', 'nl', 'es', 'ie', 'be', 'it', 'pl'].slice(
      0,
      countries,
    ),
    languages: [],
    firstSeen: new Date(Date.now() - (hoursAgo + 48) * HOUR).toISOString(),
    lastSeen: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
    lead,
    events: [event],
  }
}

export const PREVIEW_STORIES: DutchThread[] = [
  story({
    key: 'a00000000001',
    theme: 'crime-law-and-justice',
    outlets: 175,
    countries: 9,
    posts: 412,
    hoursAgo: 1,
    articles: [
      article(
        'reuters',
        'China’s top spy agency recruited woman who targeted Jensen Huang',
        1,
        IMAGES[0],
      ),
      article(
        'spiegel',
        'Megaspeed »ermöglichte« laut US-Ermittlern Chip-Schmuggel nach China',
        2,
      ),
      article(
        'figaro',
        'Un intermédiaire de Megaspeed inculpé pour contrebande de puces Nvidia',
        3,
      ),
    ],
  }),
  story({
    key: 'a00000000002',
    theme: 'politics',
    outlets: 62,
    countries: 6,
    posts: 96,
    hoursAgo: 2,
    articles: [
      article(
        'politico',
        'EU leaders agree emergency energy package',
        2,
        IMAGES[1],
      ),
      article('nos', 'EU-leiders eens over noodpakket energie', 3),
      article('lemonde', 'Les dirigeants de l’UE s’accordent sur l’énergie', 4),
    ],
  }),
  story({
    key: 'a00000000003',
    theme: 'sport',
    outlets: 34,
    countries: 5,
    posts: 210,
    hoursAgo: 3,
    articles: [
      article(
        'guardian',
        'Champions League: holders knocked out in extra time',
        3,
        IMAGES[2],
      ),
      article('marca', 'El campeón cae en la prórroga', 4),
      article('kicker', 'Titelverteidiger scheitert in der Verlängerung', 4),
    ],
  }),
  story({
    key: 'a00000000004',
    outlets: 24,
    countries: 2,
    posts: 40,
    hoursAgo: 4,
    articles: [
      article(
        'rte',
        'Storm Bram brings flooding to Ireland and Wales',
        4,
        IMAGES[3],
      ),
      article('irishtimes', 'Homes evacuated as Storm Bram floods towns', 5),
    ],
  }),
  story({
    key: 'a00000000005',
    outlets: 14,
    countries: 4,
    posts: 70,
    hoursAgo: 5,
    articles: [
      article(
        'guardian',
        'As prices for new drugs soar, patients face tough choices',
        5,
        IMAGES[4],
      ),
      article('spiegel', 'Neue Medikamente werden immer teurer', 6),
    ],
  }),
  story({
    key: 'a00000000006',
    outlets: 13,
    countries: 1,
    posts: 55,
    hoursAgo: 6,
    articles: [
      article('nos', 'Dutch cabinet survives confidence vote', 6),
      article('reuters', 'Dutch government survives no-confidence motion', 6),
    ],
  }),
  story({
    key: 'a00000000007',
    outlets: 7,
    countries: 3,
    posts: 30,
    hoursAgo: 7,
    articles: [
      article(
        'reuters',
        'Iceland eruption reopens fissure near Grindavík',
        7,
        IMAGES[3],
      ),
      article('guardian', 'Volcano erupts again on Reykjanes peninsula', 8),
    ],
  }),
  story({
    key: 'a00000000008',
    outlets: 9,
    countries: 1,
    posts: 12,
    hoursAgo: 8,
    articles: [
      article(
        'politico',
        'Belgian rail strike called for Friday',
        8,
        IMAGES[1],
      ),
      article('nos', 'Spoorstaking in België op vrijdag', 9),
    ],
  }),
  story({
    key: 'a00000000009',
    outlets: 11,
    countries: 4,
    posts: 48,
    hoursAgo: 9,
    articles: [
      article(
        'reuters',
        'EU fines search giant over ad-tech practices',
        9,
        IMAGES[5],
      ),
      article(
        'lemonde',
        'Bruxelles inflige une amende au géant de la recherche',
        10,
      ),
    ],
  }),
]

const MORE_HEADLINES: [keyof typeof OUTLETS, string, string | null][] = [
  ['politico', 'Polish president vetoes media law', IMAGES[1]],
  ['nos', 'Coalition talks stall over housing plan', IMAGES[0]],
  ['lemonde', 'Paris mayor unveils car-free centre plan', null],
  [
    'guardian',
    'Four-day week trial results published across three countries',
    IMAGES[4],
  ],
  ['reuters', 'AI chatbot ban for under-16s proposed', IMAGES[5]],
  ['kicker', 'Referee row after Bundesliga derby', IMAGES[2]],
  ['marca', 'Record transfer bid rejected by Spanish club', IMAGES[3]],
  ['rte', 'Six Nations fixtures confirmed for spring', null],
  ['spiegel', 'Rail operator to cut night trains', IMAGES[0]],
  ['irishtimes', 'Housing starts reach decade high', IMAGES[1]],
  ['figaro', 'Wine harvest smallest since 1957', IMAGES[2]],
  ['reuters', 'Central bank holds rates, signals cut', IMAGES[3]],
  ['guardian', 'Museum returns looted bronzes', IMAGES[4]],
  ['politico', 'Commission opens probe into steel subsidies', IMAGES[5]],
]

/** More sample stories, for the Stories tab's later groups. */
export const PREVIEW_MORE_STORIES: DutchThread[] = MORE_HEADLINES.map(
  ([outlet, title, image], index) =>
    story({
      key: `b0000000${String(index).padStart(4, '0')}`,
      theme: index >= 11 ? 'sport' : index >= 8 ? 'politics' : null,
      outlets: 40 - index * 2,
      countries: (index % 6) + 1,
      posts: 300 - index * 17,
      hoursAgo: 2 + index,
      articles: [
        article(outlet, title, 2 + index, image),
        article('reuters', `${title} (Reuters)`, 3 + index),
      ],
    }),
)

const SUMMARY =
  'EU energy ministers agreed a joint gas purchasing scheme and a cap on wholesale prices after talks ran through the night, ending weeks of deadlock between northern and southern member states.'

const EVENT_SUMMARY =
  'Officials briefed reporters as the talks moved on, with ministers signalling where they could give ground and where they would hold firm.'

/** Placeholder avatars for some outlets' Bluesky accounts; the rest show their initial. */
export const PREVIEW_OUTLET_AVATARS: ReadonlyMap<string, string> = new Map(
  (
    [
      ['reuters', '#e06c00'],
      ['guardian', '#052962'],
      ['lemonde', '#111111'],
      ['spiegel', '#c4122f'],
      ['nos', '#e5352b'],
      ['politico', '#b31b1b'],
    ] as const
  ).map(([slug, colour]) => {
    const letter = OUTLETS[slug].name.replace(/^(The|Le) /, '').charAt(0)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${colour}"/><text x="32" y="44" font-family="Georgia,serif" font-size="36" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text></svg>`
    return [
      previewOutletDid(slug),
      `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    ]
  }),
)

const EVENT_DAYS: [number, string, (keyof typeof OUTLETS)[], number][] = [
  [
    0,
    'Ministers agree joint gas buying and price cap',
    Object.keys(OUTLETS),
    2.4,
  ],
  [
    1,
    'Talks run through the night as deadlock holds',
    ['reuters', 'politico', 'spiegel', 'nos', 'lemonde'],
    1.6,
  ],
  [
    2,
    'Southern states push for wider price cap',
    ['politico', 'marca', 'reuters'],
    1.1,
  ],
  [
    4,
    'Commission tables emergency energy package',
    ['reuters', 'figaro', 'spiegel', 'guardian'],
    1.4,
  ],
  [7, 'Gas prices jump after supply warning', ['reuters', 'guardian'], 0.8],
  [
    9,
    'Leaders call for coordinated response on energy',
    ['politico', 'lemonde', 'nos'],
    0.9,
  ],
]

function pageEvent(
  [daysAgo, headline, outlets, burst]: (typeof EVENT_DAYS)[number],
  index: number,
): DutchEvent {
  const hours = daysAgo * 24 + 3
  const articles = outlets.map((outlet, i) => {
    /* Some articles carry a picture, as real ones do; most do not. */
    const picture =
      i === 0 || i % 3 === 2 ? IMAGES[(index + i) % IMAGES.length] : null
    const a = article(
      outlet,
      i === 0 || outlet === 'reuters'
        ? headline
        : `${headline} (${OUTLETS[outlet].name})`,
      hours + i,
      picture,
    )
    if (index === 0 && outlet === 'reuters') {
      return {...a, summary: SUMMARY, imageUrl: IMAGES[0]}
    }
    return i === 0 ? {...a, summary: EVENT_SUMMARY} : a
  })
  /* The latest event has more articles than it shows at first. */
  const extra =
    index === 0
      ? Array.from({length: 5}, (_, i) =>
          article(
            'reuters',
            `Energy deal: what it means, part ${i + 1}`,
            hours + 12 + i,
          ),
        )
      : []
  const [lead, ...rest] = [...articles, ...extra]
  return {
    key: `c0000000e00${index}`,
    day: new Date(Date.now() - hours * HOUR).toISOString().slice(0, 10),
    lead,
    articles: rest,
    headline,
    size: articles.length + extra.length + (EVENT_DAYS.length - index) * 3,
    burst,
    counts: {
      posts: 40 - index * 5,
      articles: articles.length + extra.length,
      outlets: outlets.length,
    },
  }
}

/** A full story, as the story page receives it. */
export const PREVIEW_STORY_PAGE: DutchThread = {
  ...PREVIEW_STORIES[1],
  key: 'c00000000001',
  theme: 'politics',
  counts: {events: 6, posts: 96, articles: 184, outlets: 62},
  countries: ['fr', 'de', 'gb', 'nl', 'es', 'ie', 'be'],
  languages: ['en', 'fr', 'de', 'nl', 'es'],
  firstSeen: new Date(Date.now() - (9 * 24 + 3) * HOUR).toISOString(),
  lastSeen: new Date(Date.now() - 3 * HOUR).toISOString(),
  topics: [{slug: 'energy', articles: 120, share: 0.65}],
  state: 'open',
  events: EVENT_DAYS.map(pageEvent),
}
PREVIEW_STORY_PAGE.lead = PREVIEW_STORY_PAGE.events[0].lead
PREVIEW_STORY_PAGE.headline = PREVIEW_STORY_PAGE.events[0].headline ?? null

/** A story the service archived. */
export const PREVIEW_ARCHIVED_STORY = {
  key: 'c00000000002',
  scope: 'all',
  state: 'archived' as const,
  archivedAt: new Date(Date.now() - 30 * 24 * HOUR).toISOString(),
  headline: 'Dutch cabinet falls over asylum policy',
  events: [
    {
      key: 'c0000000ea01',
      day: '2026-10-12',
      headline: 'Coalition partner quits over asylum plan',
      size: 40,
      outlets: 18,
    },
    {
      key: 'c0000000ea02',
      day: '2026-10-13',
      headline: 'Prime minister offers resignation to the King',
      size: 62,
      outlets: 25,
    },
  ],
}

/** The article lookup for the preview story's Reuters article. */
export function previewArticleLookup(): DutchArticleLookup {
  const event = PREVIEW_STORY_PAGE.events[0]
  const reuters = [event.lead, ...event.articles].find(
    a => a?.outlet?.slug === 'reuters',
  )!
  return {
    uri: reuters.uri,
    known: true,
    title: reuters.title,
    publishedAt: reuters.publishedAt,
    lang: 'en',
    postUri: null,
    outlet: reuters.outlet,
    pending: false,
    event: {id: 1, key: event.key, day: event.day},
    thread: {
      id: 1,
      key: PREVIEW_STORY_PAGE.key,
      kind: 'story',
      headline: PREVIEW_STORY_PAGE.headline,
      theme: 'politics',
    },
    topics: ['energy'],
  }
}
