import {ModerationDecision} from '@bsky/sdk/moderation'

import {type FeedPostSliceItem} from '#/state/queries/post-feed'
import {articleFromPost, type PostArticle} from '#/features/articles/articles'
import {type FakeStory, type Localized, type TopicCode} from '../types'
import {accountByDid, ACCOUNTS} from './accounts'
import {PLACES} from './places'
import {topicByCode} from './topics'

type Templates = {en: readonly string[]; de: readonly string[]}

/*
 * Invented headline patterns per topic, four each in English and German. A
 * place name is put in front (“Munich: …”) unless the place is Global.
 */
const HEADLINES: Record<TopicCode, Templates> = {
  'medtop:11000000': {
    en: [
      'Coalition agrees budget after all-night talks',
      'New transparency rules for lobbyists pass first vote',
      'Voter turnout climbs as young people register early',
      'Ministers clash over plans to cut red tape',
    ],
    de: [
      'Koalition einigt sich nach Nachtsitzung auf Haushalt',
      'Neue Transparenzregeln für Lobbyisten nehmen erste Hürde',
      'Wahlbeteiligung steigt: Junge Menschen melden sich früh an',
      'Streit im Kabinett über Bürokratieabbau',
    ],
  },
  'medtop:04000000': {
    en: [
      'Energy bills set to fall for the first time in three years',
      'Start-ups raise record funding despite higher rates',
      'Port traffic rebounds as shipping routes reopen',
      'Small shops push back against new card fees',
    ],
    de: [
      'Energiepreise sinken erstmals seit drei Jahren',
      'Start-ups sammeln trotz hoher Zinsen Rekordsummen ein',
      'Hafenumschlag zieht wieder an',
      'Einzelhändler wehren sich gegen neue Kartengebühren',
    ],
  },
  'medtop:16000000': {
    en: [
      'Ceasefire holds for a third day as talks continue',
      'Aid convoys reach cut-off towns for the first time in weeks',
      'Defence ministers agree joint air-defence purchase',
      'Peace talks: what each side is asking for',
    ],
    de: [
      'Waffenruhe hält den dritten Tag in Folge',
      'Hilfskonvois erreichen erstmals abgeschnittene Orte',
      'Verteidigungsminister beschließen gemeinsame Luftabwehr',
      'Friedensgespräche: Was beide Seiten fordern',
    ],
  },
  'medtop:13000000': {
    en: [
      'Researchers unveil a battery that charges in five minutes',
      'Europe’s new supercomputer comes online',
      'Satellite launch puts a homegrown rocket in orbit',
      'Why your next phone might be easier to repair',
    ],
    de: [
      'Forschende stellen Akku vor, der in fünf Minuten lädt',
      'Europas neuer Supercomputer geht ans Netz',
      'Eigene Trägerrakete bringt Satelliten in den Orbit',
      'Warum das nächste Handy leichter zu reparieren ist',
    ],
  },
  'medtop:06000000': {
    en: [
      'Rivers recover as wastewater rules bite',
      'Heat pumps outsell gas boilers for the first time',
      'New nature reserve doubles protected wetlands',
      'City plants 10,000 trees to cool its streets',
    ],
    de: [
      'Flüsse erholen sich dank strengerer Abwasserregeln',
      'Wärmepumpen verkaufen sich erstmals besser als Gasheizungen',
      'Neues Schutzgebiet verdoppelt geschützte Feuchtgebiete',
      'Stadt pflanzt 10.000 Bäume gegen die Hitze',
    ],
  },
  'medtop:07000000': {
    en: [
      'Flu season arrives early, doctors urge vaccination',
      'Waiting times for surgery fall below a year',
      'New guidance on screen time for under-fives',
      'Pharmacies to offer more vaccines without appointment',
    ],
    de: [
      'Grippewelle beginnt früh – Ärzte raten zur Impfung',
      'Wartezeiten für Operationen sinken',
      'Neue Empfehlungen zur Bildschirmzeit für Kleinkinder',
      'Apotheken impfen künftig ohne Termin',
    ],
  },
  'medtop:15000000': {
    en: [
      'Late winner keeps the title race wide open',
      'Marathon record falls on a cold, fast morning',
      'Women’s league sells out its biggest stadium yet',
      'Coach signs new deal after turnaround season',
    ],
    de: [
      'Später Siegtreffer hält das Titelrennen offen',
      'Marathon-Rekord fällt an einem kalten Morgen',
      'Frauen-Liga füllt erstmals das größte Stadion',
      'Trainer verlängert nach starker Saison',
    ],
  },
  'medtop:02000000': {
    en: [
      'Police break up cross-border fraud network',
      'Court rules landlords must disclose energy costs',
      'Cybercrime unit recovers millions in stolen funds',
      'New law gives victims a faster route to court',
    ],
    de: [
      'Polizei zerschlägt grenzüberschreitendes Betrugsnetz',
      'Gericht: Vermieter müssen Energiekosten offenlegen',
      'Ermittler stellen Millionen aus Cyberbetrug sicher',
      'Neues Gesetz soll Opfern schneller zu ihrem Recht verhelfen',
    ],
  },
  'medtop:01000000': {
    en: [
      'Museum reopens after a three-year renovation',
      'Small film festival becomes this year’s surprise hit',
      'Orchestra takes concerts into city tram depots',
      'Bookshops report their best year in a decade',
    ],
    de: [
      'Museum öffnet nach drei Jahren Sanierung wieder',
      'Kleines Filmfestival wird zum Überraschungserfolg',
      'Orchester spielt in Straßenbahndepots',
      'Buchhandlungen melden bestes Jahr seit einem Jahrzehnt',
    ],
  },
  'medtop:14000000': {
    en: [
      'Rents rise faster than wages for a fifth year',
      'Volunteers fill gaps as libraries extend hours',
      'New survey maps loneliness across generations',
      'City trials free public transport for teenagers',
    ],
    de: [
      'Mieten steigen das fünfte Jahr schneller als Löhne',
      'Ehrenamtliche halten Bibliotheken länger offen',
      'Neue Studie vermisst Einsamkeit über Generationen',
      'Stadt testet kostenlosen Nahverkehr für Jugendliche',
    ],
  },
  'medtop:10000000': {
    en: [
      'Night trains return as travellers skip short flights',
      'The best winter walks within an hour of the city',
      'Restaurants embrace the four-day week',
      'Why everyone is suddenly taking up sea swimming',
    ],
    de: [
      'Nachtzüge kehren zurück – Kurzstreckenflüge verlieren',
      'Die schönsten Winterwanderungen vor der Haustür',
      'Restaurants setzen auf die Vier-Tage-Woche',
      'Warum plötzlich alle eisbaden gehen',
    ],
  },
  'medtop:03000000': {
    en: [
      'Flood defences hold as river peaks overnight',
      'Rail line reopens after landslide clean-up',
      'Wildfire crews contain blaze near holiday resort',
      'Bridge closed after inspection finds cracks',
    ],
    de: [
      'Hochwasserschutz hält in der Nacht des Scheitels',
      'Bahnstrecke nach Erdrutsch wieder frei',
      'Feuerwehr bringt Waldbrand nahe Urlaubsort unter Kontrolle',
      'Brücke nach Prüfung wegen Rissen gesperrt',
    ],
  },
  'medtop:05000000': {
    en: [
      'Schools trial a later start to the day',
      'Universities cap fees for international students',
      'Teacher shortage eases as retraining scheme grows',
      'Pupils to learn media literacy from age ten',
    ],
    de: [
      'Schulen testen späteren Unterrichtsbeginn',
      'Hochschulen deckeln Gebühren für internationale Studierende',
      'Lehrermangel entspannt sich dank Quereinstieg',
      'Medienkompetenz wird ab der fünften Klasse Pflicht',
    ],
  },
  'medtop:08000000': {
    en: [
      'Lost wedding ring found 40 years later in a garden',
      'Village bakery celebrates 300 years in one family',
      'The postman who knows every dog on his route',
      'Neighbours rebuild a café destroyed by fire',
    ],
    de: [
      'Verlorener Ehering nach 40 Jahren im Garten gefunden',
      'Dorfbäckerei feiert 300 Jahre in Familienhand',
      'Der Briefträger, der jeden Hund kennt',
      'Nachbarn bauen abgebranntes Café wieder auf',
    ],
  },
  'medtop:09000000': {
    en: [
      'Minimum wage rise takes effect next month',
      'Train drivers and operators reach pay deal',
      'More firms offer four-day weeks to keep staff',
      'Care workers win better shift protections',
    ],
    de: [
      'Mindestlohn steigt im kommenden Monat',
      'Lokführer und Bahn einigen sich auf Tarifvertrag',
      'Mehr Firmen bieten die Vier-Tage-Woche an',
      'Pflegekräfte erstreiten besseren Schichtschutz',
    ],
  },
  'medtop:17000000': {
    en: [
      'First snow of the season expected this weekend',
      'Storm warning issued for coastal areas',
      'Mild autumn breaks temperature records',
      'Fog to disrupt morning flights',
    ],
    de: [
      'Erster Schnee der Saison am Wochenende erwartet',
      'Sturmwarnung für die Küste',
      'Milder Herbst bricht Temperaturrekorde',
      'Nebel behindert Flüge am Morgen',
    ],
  },
  'medtop:12000000': {
    en: [
      'Cathedral restoration uncovers medieval paintings',
      'Faith groups open their doors as winter shelters',
      'Interfaith choir brings communities together',
      'Pilgrim routes see record numbers of walkers',
    ],
    de: [
      'Restaurierung legt mittelalterliche Malereien im Dom frei',
      'Gemeinden öffnen Räume als Wärmestuben',
      'Interreligiöser Chor bringt Menschen zusammen',
      'Pilgerwege so gefragt wie nie',
    ],
  },
}

const STANDFIRST: Localized = {
  en: 'What happened, why it matters and what comes next.',
  de: 'Was passiert ist, warum es wichtig ist und wie es weitergeht.',
}

/** A stable small hash, so the generated data never changes between runs. */
function hash(text: string) {
  let value = 5381
  for (let i = 0; i < text.length; i++) {
    value = (value * 33 + text.charCodeAt(i)) % 2147483647
  }
  return value
}

const BASE_TIME = Date.parse('2026-11-27T08:00:00Z')

function prefixFor(placeId: string, language: 'en' | 'de') {
  const place = PLACES.find(p => p.id === placeId)
  if (!place || place.kind === 'global') return ''
  return `${place.name[language]}: `
}

function story(
  id: string,
  authorDid: string,
  topic: TopicCode,
  placeId: string,
  language: string,
  headline: string,
  standfirst: string,
): FakeStory {
  const seed = hash(id)
  return {
    id,
    authorDid,
    topic,
    placeId,
    language,
    headline,
    standfirst,
    createdAt: new Date(BASE_TIME - (seed % 36) * 3600_000).toISOString(),
    score: 20 + (seed % 76),
    hasImage: seed % 5 !== 0,
  }
}

function generate(): FakeStory[] {
  const stories: FakeStory[] = []
  for (const account of ACCOUNTS) {
    const slug = account.did.replace('did:plc:fake-', '')
    const launchLanguages = account.languages.filter(
      (l): l is 'en' | 'de' => l === 'en' || l === 'de',
    )
    account.topics.forEach((topic, topicIndex) => {
      for (const language of launchLanguages) {
        for (const n of [0, 1]) {
          const placeId =
            account.places[(topicIndex + n) % account.places.length]
          const templates = HEADLINES[topic][language]
          const template =
            templates[(hash(`${account.did}${topic}`) + n) % templates.length]
          stories.push(
            story(
              `${slug}-${topicIndex}-${language}-${n}`,
              account.did,
              topic,
              placeId,
              language,
              `${prefixFor(placeId, language)}${template}`,
              STANDFIRST[language],
            ),
          )
        }
      }
    })
    /* The account's own latest headline, in each of its languages. */
    for (const [language, headline] of Object.entries(account.latestHeadline)) {
      if (!headline) continue
      stories.push(
        story(
          `${slug}-latest-${language}`,
          account.did,
          account.topics[0],
          account.places[0],
          language,
          headline,
          language === 'de' ? STANDFIRST.de : STANDFIRST.en,
        ),
      )
    }
  }
  return stories
}

/*
 * A few more invented headlines in the quick-pick languages that the
 * patterns don't cover, so each has a handful: [account, topic, language,
 * headline].
 */
const EXTRA: readonly (readonly [string, TopicCode, string, string])[] = [
  [
    'pub-el-pais',
    'medtop:14000000',
    'es',
    'Madrid: los alquileres suben por quinto año consecutivo',
  ],
  [
    'sofia-reyes',
    'medtop:05000000',
    'es',
    'Barcelona: los colegios retrasan la hora de entrada',
  ],
  [
    'pub-el-pais',
    'medtop:01000000',
    'es',
    'El Prado reabre su ala renovada tras tres años',
  ],
  [
    'pub-corriere',
    'medtop:15000000',
    'it',
    'Milano, il derby resta aperto fino all’ultimo minuto',
  ],
  [
    'paolo-ricci',
    'medtop:04000000',
    'it',
    'Roma, le bollette scendono per la prima volta in tre anni',
  ],
  [
    'pub-nos',
    'medtop:17000000',
    'nl',
    'Eerste sneeuw van het seizoen verwacht dit weekend',
  ],
  [
    'ruth-van-dijk',
    'medtop:06000000',
    'nl',
    'Amsterdam plant 10.000 extra bomen tegen de hitte',
  ],
  [
    'pub-wyborcza',
    'medtop:14000000',
    'pl',
    'Kraków testuje darmową komunikację dla nastolatków',
  ],
  [
    'marta-kowal',
    'medtop:16000000',
    'pl',
    'Rozmowy pokojowe: czego chce każda ze stron',
  ],
  [
    'pub-publico',
    'medtop:01000000',
    'pt-PT',
    'Museu reabre em Lisboa após três anos de obras',
  ],
  [
    'prof-irene-costa',
    'medtop:02000000',
    'pt-PT',
    'Nova lei dá às vítimas acesso mais rápido aos tribunais',
  ],
  [
    'pub-aftonbladet',
    'medtop:15000000',
    'sv',
    'Sent segermål håller guldstriden vid liv',
  ],
  [
    'anna-lindqvist',
    'medtop:03000000',
    'sv',
    'Skogsbränderna börjar tidigare för varje år',
  ],
  [
    'pub-digi24',
    'medtop:04000000',
    'ro',
    'Facturile la energie scad pentru prima dată în trei ani',
  ],
  [
    'pub-digi24',
    'medtop:11000000',
    'ro',
    'Guvernul aprobă bugetul după negocieri de toată noaptea',
  ],
  [
    'pub-ukrainska-pravda',
    'medtop:16000000',
    'uk',
    'Перемир’я тримається третій день поспіль',
  ],
  [
    'pub-ukrainska-pravda',
    'medtop:11000000',
    'uk',
    'Уряд погодив бюджет після нічних переговорів',
  ],
  [
    'pub-kathimerini',
    'medtop:04000000',
    'el',
    'Οι λογαριασμοί ενέργειας μειώνονται για πρώτη φορά σε τρία χρόνια',
  ],
  [
    'pub-kathimerini',
    'medtop:15000000',
    'el',
    'Ο τελικός του κυπέλλου γέμισε το στάδιο',
  ],
]

function extraStories(): FakeStory[] {
  return EXTRA.flatMap(([slug, topic, language, headline], i) => {
    const account = accountByDid(`did:plc:fake-${slug}`)
    if (!account) return []
    return [
      story(
        `${slug}-extra-${i}`,
        account.did,
        topic,
        account.places[0],
        language,
        headline,
        STANDFIRST.en,
      ),
    ]
  })
}

/** Every fake story, generated once from the patterns and the accounts. */
export const STORIES: readonly FakeStory[] = [...generate(), ...extraStories()]

/**
 * Shape a fake story as the feed item the front-page cards take: a post with
 * a link card, so the cards treat it as a news story. The topic travels as a
 * hashtag so the card's kicker shows it.
 */
export function toPostArticle(
  fake: FakeStory,
  labelLanguage: 'en' | 'de' = 'en',
): PostArticle {
  const author = accountByDid(fake.authorDid)
  const uri = `at://${fake.authorDid}/app.bsky.feed.post/${fake.id}`
  const seed = hash(fake.id)
  const topicLabel = topicByCode(fake.topic)?.shortLabel[labelLanguage]
  const item = {
    _reactKey: fake.id,
    uri,
    post: {
      $type: 'app.bsky.feed.defs#postView',
      uri,
      cid: `bafyfake${fake.id}`,
      author: {
        did: fake.authorDid,
        handle: author?.handle ?? 'unknown.news.example',
        displayName: author?.displayName,
      },
      record: {},
      indexedAt: fake.createdAt,
      replyCount: seed % 60,
      repostCount: seed % 140,
      likeCount: seed % 900,
      quoteCount: 0,
      viewer: {},
      labels: [],
      embed: {
        $type: 'app.bsky.embed.external#view',
        external: {
          uri: `https://example.invalid/${fake.id}`,
          title: fake.headline,
          description: fake.standfirst,
          thumb: fake.hasImage
            ? `https://picsum.photos/seed/${fake.id}/1200/800`
            : undefined,
        },
      },
    },
    record: {
      $type: 'app.bsky.feed.post',
      text: fake.headline,
      createdAt: fake.createdAt,
      langs: [fake.language],
      facets: topicLabel
        ? [
            {
              index: {byteStart: 0, byteEnd: 1},
              features: [
                {$type: 'app.bsky.richtext.facet#tag', tag: topicLabel},
              ],
            },
          ]
        : undefined,
    },
    moderation: new ModerationDecision(),
  } as unknown as FeedPostSliceItem
  return articleFromPost(item)
}
