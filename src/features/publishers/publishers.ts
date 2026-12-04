/**
 * The bundled accounts: the registry when the news API cannot be read (signed
 * out, refused, offline, not configured) and the featured set Discover reads.
 * English-language publications only, and no more than the feed asks in one
 * page (`MAX_SOURCES_PER_PAGE`), so Discover's first page reaches all of them.
 * IDs are the news API's outlet slugs, so a link works on either registry.
 * Expected to go once the news service has public endpoints; read publishers
 * through `./registry`, not from here.
 */
export const PUBLISHERS = [
  {
    id: 'wired',
    name: 'WIRED',
    domain: 'wired.com',
    did: 'did:plc:inz4fkbbp7ms3ixufw6xuvdi',
    language: 'en',
  },
  {
    id: 'the-verge',
    name: 'The Verge',
    domain: 'theverge.com',
    did: 'did:plc:7exlcsle4mjfhu3wnhcgizz6',
    language: 'en',
  },
  {
    id: 'financial-times',
    name: 'Financial Times',
    domain: 'ft.com',
    did: 'did:plc:5u54z2qgkq43dh2nzwzdbbhb',
    language: 'en',
  },
  {
    id: 'euractiv',
    name: 'Euractiv',
    domain: 'euractiv.com',
    did: 'did:plc:npdxsw4zvih4gcyqppoql7qk',
    language: 'en',
  },
  {
    id: '404-media',
    name: '404 Media',
    domain: '404media.co',
    did: 'did:plc:vcepp6trx4vpe5ourxso4tjl',
    language: 'en',
  },
  {
    id: 'reuters',
    name: 'Reuters',
    domain: 'reuters.com',
    did: 'did:plc:jbvnehrrdqoulco4rf5gxg5r',
    language: 'en',
  },
  {
    id: 'associated-press',
    name: 'The Associated Press',
    domain: 'apnews.com',
    did: 'did:plc:a67zdrt4nl2tv2qojpngogbq',
    language: 'en',
  },
  {
    id: 'the-guardian',
    name: 'The Guardian',
    domain: 'theguardian.com',
    did: 'did:plc:vovinwhtulbsx4mwfw26r5ni',
    language: 'en',
  },
  {
    id: 'cnn',
    name: 'CNN',
    domain: 'cnn.com',
    did: 'did:plc:dzezcmpb3fhcpns4n4xm4ur5',
    language: 'en',
  },
  {
    id: 'npr',
    name: 'NPR',
    domain: 'npr.org',
    did: 'did:plc:ln72v57ivz2g46uqf4xxqiuh',
    language: 'en',
  },
  {
    id: 'politico-europe',
    name: 'POLITICO Europe',
    domain: 'politico.eu',
    did: 'did:plc:bak7f4b3jsiqlpyo6o4ejaji',
    language: 'en',
  },
  {
    id: 'new-york-times',
    name: 'The New York Times',
    domain: 'nytimes.com',
    did: 'did:plc:eclio37ymobqex2ncko63h4r',
    language: 'en',
  },
  {
    id: 'the-economist',
    name: 'The Economist',
    domain: 'economist.com',
    did: 'did:plc:mhzk3blh4pfxo3fqh2meowbb',
    language: 'en',
  },
  {
    id: 'euronews',
    name: 'Euronews',
    domain: 'euronews.com',
    did: 'did:plc:6uybbvnd3pfjh5oztjngzdss',
    language: 'en',
  },
  {
    id: 'irish-times',
    name: 'The Irish Times',
    domain: 'irishtimes.com',
    did: 'did:plc:465tbrqfeduj3lhludc6nbog',
    language: 'en',
  },
  {
    id: 'kyiv-independent',
    name: 'The Kyiv Independent',
    domain: 'kyivindependent.com',
    did: 'did:plc:yazbevg3wkzp5llnzb44tqgh',
    language: 'en',
  },
  {
    id: 'propublica',
    name: 'ProPublica',
    domain: 'propublica.org',
    did: 'did:plc:k4jt6heuiamymgi46yeuxtpt',
    language: 'en',
  },
  {
    id: 'bellingcat',
    name: 'Bellingcat',
    domain: 'bellingcat.com',
    did: 'did:plc:sb54dpdfefflykmf5bcfvr7t',
    language: 'en',
  },
] as const
