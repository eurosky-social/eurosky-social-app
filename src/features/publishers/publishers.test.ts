import {isDidString} from '@atproto/lex'

import {router} from '#/routes'
import {discoverPublisherDids} from './discover'
import {MAX_SOURCES_PER_PAGE} from './feed'
import {PUBLISHERS} from './publishers'
import {
  createPublisherRegistry,
  findPublisher,
  findPublisherByDid,
  getPublisherRegistry,
  setPublisherRegistry,
} from './registry'
import {publishersFromOutlets} from './source'

jest.mock('#/features/news/dutch/queries', () => ({}))
jest.mock('#/state/session', () => ({}))

const outlet = {
  slug: 'liberation',
  did: 'did:plc:liberation',
  name: 'Libération',
  country: 'fr',
  language: 'fr',
  kind: null,
  domains: ['liberation.fr', 'libe.fr'],
  articles: 3,
  sources: {accounts: ['did:plc:liberation', 'did:plc:journalist']},
}

afterEach(() => setPublisherRegistry(createPublisherRegistry()))

it('has unique stable IDs and valid account DIDs', () => {
  expect(new Set(PUBLISHERS.map(publisher => publisher.id)).size).toBe(
    PUBLISHERS.length,
  )
  expect(new Set(PUBLISHERS.map(publisher => publisher.did)).size).toBe(
    PUBLISHERS.length,
  )
  expect(PUBLISHERS.every(publisher => isDidString(publisher.did))).toBe(true)
})
it('is the bundled list until the API answers, by ID and by DID', () => {
  expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
  for (const publisher of PUBLISHERS) {
    expect(findPublisherByDid(publisher.did)).toBe(publisher)
    expect(findPublisher(publisher.id)).toBe(publisher)
  }
  expect(findPublisherByDid('did:plc:unknown')).toBeUndefined()
  expect(findPublisher(outlet.slug)).toBeUndefined()
})
it('requires explicit selection rather than silently opening the first publisher', () => {
  expect(findPublisher()).toBeUndefined()
  expect(findPublisher('unknown')).toBeUndefined()
  expect(findPublisher('')).toBeUndefined()
})
it('keeps only outlets with an account, as their own account alone', () => {
  expect(
    publishersFromOutlets([
      outlet,
      {...outlet, slug: 'no-account', did: null},
      {...outlet, slug: 'same-account'},
    ]),
  ).toEqual([
    {
      id: 'liberation',
      name: 'Libération',
      domain: 'liberation.fr',
      did: 'did:plc:liberation',
      language: 'fr',
      country: 'fr',
    },
  ])
})
it('carries the kind of outlet and what it covers, when the service has them', () => {
  const [publisher] = publishersFromOutlets([
    {...outlet, kind: '  national daily ', themes: {climate: 3}},
  ])
  expect(publisher.kind).toBe('national daily')
  expect(publisher.themes).toEqual({climate: 3})
  expect(
    publishersFromOutlets([{...outlet, kind: ' '}])[0].kind,
  ).toBeUndefined()
})
it('skips a slug listed twice and a malformed DID', () => {
  expect(
    publishersFromOutlets([
      outlet,
      {...outlet, did: 'did:plc:other'},
      {...outlet, slug: 'malformed', did: 'not-a-did'},
    ]).map(publisher => publisher.did),
  ).toEqual([outlet.did])
})
it('lets an API outlet take a bundled slug rather than listing the slug twice', () => {
  const taken = {
    id: PUBLISHERS[0].id,
    name: 'Another account',
    domain: 'other.test',
    did: 'did:plc:other',
  }
  const registry = createPublisherRegistry([taken])
  expect(registry.publishers).toHaveLength(PUBLISHERS.length)
  expect(new Set(registry.publishers.map(publisher => publisher.id)).size).toBe(
    PUBLISHERS.length,
  )
  expect(registry.find(PUBLISHERS[0].id)).toBe(taken)
  expect(registry.findByDid(PUBLISHERS[0].did)).toBeUndefined()
})
it("takes the API's outlets and slugs, keeping bundled accounts it does not list", () => {
  const renamed = {...PUBLISHERS[0], id: 'wired-us', name: 'Wired'}
  setPublisherRegistry(
    createPublisherRegistry([...publishersFromOutlets([outlet]), renamed]),
  )
  const registry = getPublisherRegistry()
  expect(registry.publishers).toHaveLength(PUBLISHERS.length + 1)
  expect(findPublisher('liberation')?.did).toBe(outlet.did)
  expect(findPublisherByDid(PUBLISHERS[0].did)).toBe(renamed)
  expect(findPublisher(PUBLISHERS[0].id)).toBeUndefined()
  expect(findPublisher(PUBLISHERS[1].id)).toBe(PUBLISHERS[1])
  expect(
    registry.sort([PUBLISHERS[1].did, 'did:plc:reader', outlet.did]),
  ).toEqual([outlet.did, PUBLISHERS[1].did])
})
it("falls back to the bundled list when the API's answer goes", () => {
  setPublisherRegistry(createPublisherRegistry(publishersFromOutlets([outlet])))
  expect(findPublisher('liberation')).toBeDefined()
  setPublisherRegistry(createPublisherRegistry(undefined))
  expect(findPublisher('liberation')).toBeUndefined()
  expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
})
it("bundles no more publishers than Discover's first page can ask", () => {
  expect(PUBLISHERS.length).toBeLessThanOrEqual(MAX_SOURCES_PER_PAGE)
})
it('reads Discover from the featured set, whatever else the registry holds', () => {
  const featured = PUBLISHERS.map(publisher => publisher.did)
  expect(discoverPublisherDids()).toEqual(featured)
  setPublisherRegistry(createPublisherRegistry(publishersFromOutlets([outlet])))
  expect(discoverPublisherDids()).toEqual(featured)
})
it('registers separate directory and publisher-detail URLs', () => {
  expect(router.matchName('Shorts')?.build()).toBe('/shorts')
  expect(router.matchPath('/shorts')).toEqual(['Shorts', {}])
  expect(router.matchName('PublisherDirectory')?.build()).toBe('/publications')
  expect(router.matchPath('/publications')).toEqual(['PublisherDirectory', {}])
  expect(router.matchName('PublicationsAll')?.build()).toBe('/publications/all')
  expect(router.matchPath('/publications/all')).toEqual(['PublicationsAll', {}])
  expect(router.matchName('Publisher')?.build({publisher: 'the-verge'})).toBe(
    '/publisher/the-verge',
  )
  expect(router.matchPath('/publishers')).toEqual(['PublisherDirectory', {}])
  expect(router.matchPath('/publisher')).toEqual(['PublisherDirectory', {}])
  expect(router.matchPath('/publisher/the-verge')).toEqual([
    'Publisher',
    {publisher: 'the-verge'},
  ])
})
