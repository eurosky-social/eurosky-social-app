import {
  type AccountKind,
  type FakeAccount,
  type LangCode,
  type PlaceId,
  type TopicCode,
} from '../types'

const POL = 'medtop:11000000'
const ECO = 'medtop:04000000'
const WAR = 'medtop:16000000'
const SCI = 'medtop:13000000'
const ENV = 'medtop:06000000'
const HEA = 'medtop:07000000'
const SPO = 'medtop:15000000'
const CRI = 'medtop:02000000'
const ART = 'medtop:01000000'
const SOC = 'medtop:14000000'
const LIF = 'medtop:10000000'
const DIS = 'medtop:03000000'
const EDU = 'medtop:05000000'
const HUM = 'medtop:08000000'
const LAB = 'medtop:09000000'
const WEA = 'medtop:17000000'
const REL = 'medtop:12000000'

function account(
  id: string,
  displayName: string,
  kind: AccountKind,
  details: {
    affiliation?: string
    topics: TopicCode[]
    places: PlaceId[]
    languages: LangCode[]
    followers: number
    followedBy?: number
    headline: Partial<Record<LangCode, string>>
  },
): FakeAccount {
  return {
    did: `did:plc:fake-${id}`,
    handle: `${id}.news.example`,
    displayName,
    kind,
    affiliation: details.affiliation,
    topics: details.topics,
    places: details.places,
    languages: details.languages,
    followerCount: details.followers,
    followedByCount: details.followedBy ?? 0,
    latestHeadline: details.headline,
  }
}

/*
 * Outlets carry their real names; every person is invented. All headlines
 * are invented and never name a real individual. Every DID is fake, so no
 * account resolves to a real publisher page.
 */
export const ACCOUNTS: readonly FakeAccount[] = [
  // The 15 registered publishers.
  account('pub-wired', 'WIRED', 'publisher', {
    topics: [SCI, LIF],
    places: ['global', 'iso:US'],
    languages: ['en'],
    followers: 412000,
    followedBy: 4,
    headline: {en: 'The quiet race to build Europe’s own cloud'},
  }),
  account('pub-the-verge', 'The Verge', 'publisher', {
    topics: [SCI, ART],
    places: ['global', 'iso:US'],
    languages: ['en'],
    followers: 389000,
    followedBy: 3,
    headline: {en: 'Repairable phones are finally getting good'},
  }),
  account('pub-financial-times', 'Financial Times', 'publisher', {
    topics: [ECO, POL],
    places: ['global', 'm49:150', 'iso:GB'],
    languages: ['en'],
    followers: 351000,
    followedBy: 6,
    headline: {en: 'Eurozone growth edges up as energy prices ease'},
  }),
  account('pub-euractiv', 'Euractiv', 'publisher', {
    topics: [POL, ENV, ECO],
    places: ['m49:150', 'iso:BE'],
    languages: ['en', 'de', 'fr'],
    followers: 98000,
    followedBy: 5,
    headline: {
      en: 'EU ministers strike late-night deal on grid investment',
      de: 'EU-Minister einigen sich nachts auf Netzausbau',
      fr: 'Les ministres de l’UE concluent un accord sur les réseaux',
    },
  }),
  account('pub-404-media', '404 Media', 'publisher', {
    topics: [SCI, CRI],
    places: ['global', 'iso:US'],
    languages: ['en'],
    followers: 76000,
    headline: {en: 'Inside the data brokers selling your commute'},
  }),
  account('pub-reuters', 'Reuters', 'publisher', {
    topics: [POL, ECO, WAR, DIS],
    places: ['global'],
    languages: ['en', 'de', 'fr', 'es'],
    followers: 1250000,
    followedBy: 9,
    headline: {
      en: 'Ceasefire talks resume as aid convoys reach border',
      de: 'Waffenstillstandsgespräche gehen weiter',
    },
  }),
  account('pub-ap', 'The Associated Press', 'publisher', {
    topics: [POL, DIS, SPO, HUM],
    places: ['global', 'iso:US'],
    languages: ['en', 'es'],
    followers: 1410000,
    followedBy: 7,
    headline: {en: 'Flood defences hold as storm moves north'},
  }),
  account('pub-guardian', 'The Guardian', 'publisher', {
    topics: [POL, ENV, ART, SOC],
    places: ['global', 'iso:GB'],
    languages: ['en'],
    followers: 980000,
    followedBy: 11,
    headline: {en: 'Why Britain’s rivers are getting cleaner, slowly'},
  }),
  account('pub-cnn', 'CNN', 'publisher', {
    topics: [POL, WAR, WEA],
    places: ['global', 'iso:US'],
    languages: ['en'],
    followers: 1630000,
    followedBy: 5,
    headline: {en: 'What a warmer winter means for Europe’s ski towns'},
  }),
  account('pub-npr', 'NPR', 'publisher', {
    topics: [SOC, ART, SCI],
    places: ['iso:US'],
    languages: ['en'],
    followers: 870000,
    followedBy: 2,
    headline: {en: 'The librarians teaching teens to spot fakes'},
  }),
  account('pub-france-24', 'FRANCE 24', 'publisher', {
    topics: [POL, WAR, ART],
    places: ['global', 'iso:FR'],
    languages: ['fr', 'en', 'es'],
    followers: 540000,
    followedBy: 3,
    headline: {
      fr: 'Grève dans les transports : ce qui change lundi',
      en: 'Transport strike: what changes on Monday',
    },
  }),
  account('pub-politico-europe', 'POLITICO Europe', 'publisher', {
    topics: [POL, ECO],
    places: ['m49:150', 'iso:BE'],
    languages: ['en'],
    followers: 310000,
    followedBy: 8,
    headline: {en: 'The five fights that will define the next Commission'},
  }),
  account('pub-der-spiegel', 'DER SPIEGEL', 'publisher', {
    topics: [POL, ECO, CRI, SOC],
    places: ['iso:DE', 'm49:150'],
    languages: ['de', 'en'],
    followers: 620000,
    followedBy: 10,
    headline: {
      de: 'Wie die Bahn ihre Pünktlichkeit retten will',
      en: 'How Deutsche Bahn plans to win back punctuality',
    },
  }),
  account('pub-die-zeit', 'DIE ZEIT', 'publisher', {
    topics: [POL, ART, EDU, SOC],
    places: ['iso:DE'],
    languages: ['de'],
    followers: 430000,
    followedBy: 6,
    headline: {de: 'Was Schulen von Finnland wirklich lernen können'},
  }),
  account('pub-le-monde', 'Le Monde', 'publisher', {
    topics: [POL, ART, ECO, ENV],
    places: ['iso:FR', 'global'],
    languages: ['fr', 'en'],
    followers: 710000,
    followedBy: 4,
    headline: {
      fr: 'Climat : les villes françaises face aux canicules',
      en: 'French cities brace for longer heatwaves',
    },
  }),

  // Real regional outlets.
  account('pub-sz', 'Süddeutsche Zeitung', 'publisher', {
    topics: [POL, ECO, ART, SOC],
    places: ['iso:DE', 'iso:DE-BY', 'geonames:2867714'],
    languages: ['de'],
    followers: 380000,
    followedBy: 5,
    headline: {de: 'München plant Tempo 30 auf weiteren Hauptstraßen'},
  }),
  account('pub-der-standard', 'Der Standard', 'publisher', {
    topics: [POL, SCI, ART],
    places: ['iso:AT', 'geonames:2761369'],
    languages: ['de'],
    followers: 210000,
    followedBy: 2,
    headline: {de: 'Wien testet kühle Straßen gegen die Sommerhitze'},
  }),
  account('pub-nzz', 'NZZ', 'publisher', {
    topics: [POL, ECO],
    places: ['iso:CH', 'geonames:2657896'],
    languages: ['de'],
    followers: 190000,
    followedBy: 1,
    headline: {de: 'Warum die Schweizer Franken-Stärke Exporteure plagt'},
  }),
  account('pub-bbc', 'BBC News', 'publisher', {
    topics: [POL, SPO, WEA, HUM],
    places: ['iso:GB', 'global'],
    languages: ['en'],
    followers: 2100000,
    followedBy: 12,
    headline: {en: 'Weather warning issued as gales sweep the north'},
  }),
  account('pub-el-pais', 'El País', 'publisher', {
    topics: [POL, ART, SOC],
    places: ['iso:ES', 'geonames:3117735'],
    languages: ['es', 'en'],
    followers: 560000,
    followedBy: 2,
    headline: {
      es: 'Madrid amplía su red de bicicletas eléctricas',
      en: 'Madrid expands its e-bike network',
    },
  }),
  account('pub-corriere', 'Corriere della Sera', 'publisher', {
    topics: [POL, SPO, ART],
    places: ['iso:IT', 'geonames:3173435'],
    languages: ['it'],
    followers: 470000,
    followedBy: 1,
    headline: {it: 'Milano, nuove linee del tram entro il 2028'},
  }),
  account('pub-nos', 'NOS', 'publisher', {
    topics: [POL, SPO, WEA],
    places: ['iso:NL'],
    languages: ['nl'],
    followers: 330000,
    followedBy: 1,
    headline: {nl: 'Kabinet trekt extra geld uit voor dijkversterking'},
  }),
  account('pub-de-standaard', 'De Standaard', 'publisher', {
    topics: [POL, ECO],
    places: ['iso:BE', 'iso:BE-VLG'],
    languages: ['nl'],
    followers: 120000,
    headline: {nl: 'Antwerpse haven zoekt nieuwe groei in waterstof'},
  }),
  account('pub-wyborcza', 'Gazeta Wyborcza', 'publisher', {
    topics: [POL, SOC],
    places: ['iso:PL', 'geonames:756135'],
    languages: ['pl'],
    followers: 260000,
    headline: {pl: 'Warszawa otwiera nowe linie metra szybciej niż planowano'},
  }),
  account('pub-le-temps', 'Le Temps', 'publisher', {
    topics: [POL, ECO, ART],
    places: ['iso:CH', 'geonames:2660646'],
    languages: ['fr'],
    followers: 85000,
    headline: {fr: 'Genève mise sur la géothermie pour se chauffer'},
  }),
  account('pub-tagesschau', 'tagesschau', 'publisher', {
    topics: [POL, WAR, WEA, DIS],
    places: ['iso:DE', 'global'],
    languages: ['de'],
    followers: 940000,
    followedBy: 14,
    headline: {de: 'Unwetterwarnung für weite Teile Süddeutschlands'},
  }),
  account('pub-kleine-zeitung', 'Kleine Zeitung', 'publisher', {
    topics: [SPO, SOC, HUM],
    places: ['iso:AT', 'iso:AT-6', 'geonames:2778067'],
    languages: ['de'],
    followers: 64000,
    headline: {de: 'Grazer Altstadt bekommt mehr Grünflächen'},
  }),
  account('pub-morgenpost', 'Berliner Morgenpost', 'publisher', {
    topics: [POL, SOC, LIF],
    places: ['geonames:2950159', 'iso:DE-BE'],
    languages: ['de'],
    followers: 110000,
    followedBy: 3,
    headline: {de: 'Berlin: Neue Radwege entlang der Spree freigegeben'},
  }),
  account('pub-publico', 'Público', 'publisher', {
    topics: [POL, ART],
    places: ['iso:PT', 'geonames:2267057'],
    languages: ['pt-PT'],
    followers: 140000,
    headline: {'pt-PT': 'Lisboa reforça transportes para a época alta'},
  }),
  account('pub-aftonbladet', 'Aftonbladet', 'publisher', {
    topics: [SPO, HUM, CRI],
    places: ['iso:SE', 'geonames:2673730'],
    languages: ['sv'],
    followers: 290000,
    headline: {sv: 'Stockholm får fler nattbussar i vinter'},
  }),

  account('pub-kathimerini', 'Kathimerini', 'publisher', {
    topics: [POL, ECO],
    places: ['iso:GR', 'geonames:264371'],
    languages: ['el'],
    followers: 98000,
    headline: {el: 'Αθήνα: νέα μέτρα για το κόστος της ενέργειας'},
  }),
  account('pub-ukrainska-pravda', 'Ukrainska Pravda', 'publisher', {
    topics: [POL, WAR],
    places: ['iso:UA', 'geonames:703448'],
    languages: ['uk'],
    followers: 156000,
    headline: {uk: 'Київ: відновлення енергосистеми триває'},
  }),
  account('pub-digi24', 'Digi24', 'publisher', {
    topics: [POL, ECO],
    places: ['iso:RO', 'geonames:683506'],
    languages: ['ro'],
    followers: 87000,
    headline: {ro: 'București: noi linii de tramvai până în 2028'},
  }),

  // Invented journalists.
  account('lena-hartwig', 'Lena Hartwig', 'journalist', {
    affiliation: 'Süddeutsche Zeitung',
    topics: [POL, SOC],
    places: ['geonames:2867714', 'iso:DE-BY'],
    languages: ['de'],
    followers: 18400,
    followedBy: 3,
    headline: {de: 'Was der neue Landtag für Mieter in München bedeutet'},
  }),
  account('tom-ashby', 'Tom Ashby', 'journalist', {
    affiliation: 'Financial Times',
    topics: [ECO, LAB],
    places: ['iso:GB', 'geonames:2643743'],
    languages: ['en'],
    followers: 22100,
    followedBy: 2,
    headline: {en: 'Four-day weeks spread quietly through UK firms'},
  }),
  account('marta-kowal', 'Marta Kowal', 'journalist', {
    affiliation: 'Gazeta Wyborcza',
    topics: [POL, WAR],
    places: ['iso:PL', 'iso:UA'],
    languages: ['pl', 'en'],
    followers: 15300,
    headline: {
      pl: 'Granica wschodnia: co zmienia nowa ustawa',
      en: 'Poland’s eastern border: what the new law changes',
    },
  }),
  account('jonas-weber', 'Jonas Weber', 'journalist', {
    affiliation: 'DER SPIEGEL',
    topics: [CRI, POL],
    places: ['iso:DE', 'geonames:2950159'],
    languages: ['de', 'en'],
    followers: 27800,
    followedBy: 5,
    headline: {
      de: 'Die Spur des Geldes: Ermittlungen gegen Betrugsnetzwerk',
      en: 'Following the money in a cross-border fraud ring',
    },
  }),
  account('claire-dubois', 'Claire Dubois', 'journalist', {
    affiliation: 'Le Monde',
    topics: [ENV, SCI],
    places: ['iso:FR', 'geonames:2988507'],
    languages: ['fr', 'en'],
    followers: 19900,
    headline: {
      fr: 'Seine : la baignade, deux étés plus tard',
      en: 'Swimming in the Seine, two summers on',
    },
  }),
  account('sofia-reyes', 'Sofía Reyes', 'journalist', {
    affiliation: 'El País',
    topics: [SOC, EDU],
    places: ['iso:ES', 'geonames:3128760'],
    languages: ['es'],
    followers: 11200,
    headline: {es: 'Barcelona limita los pisos turísticos en el centro'},
  }),
  account('niklas-berg', 'Niklas Berg', 'journalist', {
    affiliation: 'Der Standard',
    topics: [SPO, LIF],
    places: ['geonames:2761369', 'iso:AT'],
    languages: ['de'],
    followers: 8600,
    headline: {de: 'Wiener Derby: Was das Unentschieden bedeutet'},
  }),
  account('anna-lindqvist', 'Anna Lindqvist', 'journalist', {
    affiliation: 'Reuters',
    topics: [DIS, WEA, ENV],
    places: ['global', 'm49:150'],
    languages: ['en', 'sv'],
    followers: 14700,
    followedBy: 1,
    headline: {en: 'Europe’s wildfire season is starting earlier every year'},
  }),

  // Invented commentators and newsletter writers.
  account('david-osei', 'David Osei', 'commentator', {
    affiliation: 'The Brussels Brief (newsletter)',
    topics: [POL, ECO],
    places: ['m49:150', 'iso:BE'],
    languages: ['en'],
    followers: 41200,
    followedBy: 6,
    headline: {en: 'The budget fight nobody in Brussels wants to name'},
  }),
  account('katrin-vogel', 'Katrin Vogel', 'commentator', {
    affiliation: 'DIE ZEIT',
    topics: [SOC, EDU, REL],
    places: ['iso:DE'],
    languages: ['de'],
    followers: 23600,
    followedBy: 2,
    headline: {de: 'Warum wir über Einsamkeit anders reden müssen'},
  }),
  account('paolo-ricci', 'Paolo Ricci', 'commentator', {
    affiliation: 'Il Punto (newsletter)',
    topics: [POL, ECO],
    places: ['iso:IT', 'geonames:3169070'],
    languages: ['it', 'en'],
    followers: 17800,
    headline: {
      it: 'Roma e Bruxelles, la partita sul debito',
      en: 'Rome, Brussels and the debt game',
    },
  }),
  account('emma-clarke', 'Emma Clarke', 'commentator', {
    affiliation: 'The Guardian',
    topics: [ART, LIF, HUM],
    places: ['iso:GB'],
    languages: ['en'],
    followers: 29300,
    followedBy: 4,
    headline: {en: 'In praise of the small-town cinema'},
  }),
  account('felix-baumann', 'Felix Baumann', 'commentator', {
    affiliation: 'Morgenlage (newsletter)',
    topics: [POL, ECO, LAB],
    places: ['iso:DE', 'iso:AT', 'iso:CH'],
    languages: ['de'],
    followers: 35100,
    followedBy: 7,
    headline: {de: 'Die drei Zahlen, die diese Woche wirklich zählen'},
  }),
  account('ines-moreau', 'Inès Moreau', 'commentator', {
    affiliation: 'FRANCE 24',
    topics: [POL, SOC, REL],
    places: ['iso:FR'],
    languages: ['fr', 'en'],
    followers: 12800,
    headline: {
      fr: 'Laïcité : le débat qui revient chaque rentrée',
      en: 'Secularism: the debate that returns every autumn',
    },
  }),
  account('ruth-van-dijk', 'Ruth van Dijk', 'commentator', {
    affiliation: 'De Avondbrief (newsletter)',
    topics: [POL, ENV],
    places: ['iso:NL', 'geonames:2759794'],
    languages: ['nl', 'en'],
    followers: 9400,
    headline: {
      nl: 'Waarom de stikstofdiscussie nog lang niet klaar is',
      en: 'Why the Dutch nitrogen fight is far from over',
    },
  }),
  account('sam-oconnor', 'Sam O’Connor', 'commentator', {
    affiliation: 'Political Weekly (newsletter)',
    topics: [POL, CRI],
    places: ['iso:IE', 'iso:GB'],
    languages: ['en'],
    followers: 16500,
    headline: {en: 'The border question returns, quietly'},
  }),

  // Invented video and audio explainers.
  account('mia-schneider', 'Mia Schneider', 'explainer', {
    affiliation: 'Video explainers',
    topics: [SCI, ENV],
    places: ['iso:DE', 'global'],
    languages: ['de', 'en'],
    followers: 88000,
    followedBy: 5,
    headline: {
      de: 'Wärmepumpe in 3 Minuten erklärt',
      en: 'Heat pumps explained in three minutes',
    },
  }),
  account('leo-martin', 'Léo Martin', 'explainer', {
    affiliation: 'Podcast “Le Décryptage”',
    topics: [POL, ECO],
    places: ['iso:FR', 'm49:150'],
    languages: ['fr'],
    followers: 54000,
    headline: {fr: 'Comment fonctionne vraiment le Parlement européen'},
  }),
  account('hannah-fischer', 'Hannah Fischer', 'explainer', {
    affiliation: 'Podcast “Nachgefragt”',
    topics: [HEA, SCI],
    places: ['iso:DE', 'iso:AT'],
    languages: ['de'],
    followers: 47000,
    followedBy: 3,
    headline: {de: 'Was hilft wirklich gegen Erkältungen?'},
  }),
  account('omar-haddad', 'Omar Haddad', 'explainer', {
    affiliation: 'Video explainers',
    topics: [WAR, POL],
    places: ['m49:145', 'global'],
    languages: ['en'],
    followers: 132000,
    followedBy: 4,
    headline: {en: 'The map that explains this week’s talks'},
  }),
  account('julia-novak', 'Julia Novak', 'explainer', {
    affiliation: 'Podcast “Five Minutes Europe”',
    topics: [POL, SOC],
    places: ['m49:150'],
    languages: ['en', 'de'],
    followers: 39000,
    followedBy: 2,
    headline: {
      en: 'What actually happens at an EU summit',
      de: 'Was bei einem EU-Gipfel wirklich passiert',
    },
  }),
  account('marco-bianchi', 'Marco Bianchi', 'explainer', {
    affiliation: 'Video explainers',
    topics: [SPO, LIF],
    places: ['iso:IT'],
    languages: ['it'],
    followers: 61000,
    headline: {it: 'Il fuorigioco spiegato una volta per tutte'},
  }),
  account('elif-yilmaz', 'Elif Yılmaz', 'explainer', {
    affiliation: 'Podcast “Stadtgespräch”',
    topics: [SOC, LAB],
    places: ['geonames:2950159', 'iso:DE'],
    languages: ['de'],
    followers: 21000,
    followedBy: 2,
    headline: {de: 'Wie Berlins Mieten so schnell steigen konnten'},
  }),
  account('karl-eriksen', 'Karl Eriksen', 'explainer', {
    affiliation: 'Weather explainers',
    topics: [WEA, ENV],
    places: ['iso:NO', 'iso:SE', 'iso:DK'],
    languages: ['en', 'sv'],
    followers: 27000,
    headline: {en: 'Why Nordic winters are getting wetter, not colder'},
  }),

  // Invented subject experts.
  account('dr-sarah-klein', 'Dr. Sarah Klein', 'expert', {
    affiliation: 'Epidemiologist',
    topics: [HEA, SCI],
    places: ['iso:DE', 'global'],
    languages: ['de', 'en'],
    followers: 45000,
    followedBy: 6,
    headline: {
      de: 'Grippesaison: Was die ersten Daten zeigen',
      en: 'Flu season: what the first data shows',
    },
  }),
  account('prof-jan-de-vries', 'Prof. Jan de Vries', 'expert', {
    affiliation: 'Climate scientist',
    topics: [ENV, WEA, SCI],
    places: ['iso:NL', 'm49:150'],
    languages: ['nl', 'en'],
    followers: 38000,
    followedBy: 3,
    headline: {en: 'Sea level rise: the numbers behind the dikes'},
  }),
  account('dr-amira-nasser', 'Dr. Amira Nasser', 'expert', {
    affiliation: 'Conflict researcher',
    topics: [WAR, POL],
    places: ['m49:145', 'global'],
    languages: ['en', 'fr'],
    followers: 52000,
    followedBy: 2,
    headline: {en: 'Ceasefires that last have three things in common'},
  }),
  account('prof-lukas-maier', 'Prof. Lukas Maier', 'expert', {
    affiliation: 'Economist',
    topics: [ECO, LAB],
    places: ['iso:AT', 'iso:DE'],
    languages: ['de'],
    followers: 19000,
    followedBy: 2,
    headline: {de: 'Inflation sinkt – aber nicht überall gleich'},
  }),
  account('dr-eva-horvath', 'Dr. Eva Horváth', 'expert', {
    affiliation: 'Education researcher',
    topics: [EDU, SOC],
    places: ['iso:HU', 'm49:150'],
    languages: ['en'],
    followers: 9800,
    headline: {en: 'What Europe’s best schools do differently'},
  }),
  account('dr-ben-carter', 'Dr. Ben Carter', 'expert', {
    affiliation: 'Seismologist',
    topics: [DIS, SCI],
    places: ['global'],
    languages: ['en'],
    followers: 31000,
    headline: {en: 'How early-warning systems bought Athens 20 seconds'},
  }),
  account('prof-irene-costa', 'Prof. Irene Costa', 'expert', {
    affiliation: 'Legal scholar',
    topics: [CRI, POL],
    places: ['iso:PT', 'm49:150'],
    languages: ['pt-PT', 'en'],
    followers: 12400,
    headline: {
      'pt-PT': 'O que muda com a nova lei europeia da IA',
      en: 'What the EU AI Act changes this year',
    },
  }),
  account('dr-noah-weiss', 'Dr. Noah Weiss', 'expert', {
    affiliation: 'Sports scientist',
    topics: [SPO, HEA],
    places: ['iso:CH', 'iso:DE'],
    languages: ['de', 'en'],
    followers: 14100,
    followedBy: 1,
    headline: {
      de: 'Warum Profis heute später müde werden',
      en: 'Why pros tire later than they used to',
    },
  }),
]

/** Look up an account by DID. */
export function accountByDid(did: string) {
  return ACCOUNTS.find(account => account.did === did)
}
