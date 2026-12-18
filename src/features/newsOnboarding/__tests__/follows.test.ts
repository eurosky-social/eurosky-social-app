import {AppLanguage} from '#/locale/languages'
import {suggestFollows} from '../logic/follows'
import {type Selection} from '../types'

const base: Selection = {
  appLanguage: AppLanguage.en,
  newsLanguages: ['de', 'en'],
  topics: ['medtop:15000000', 'medtop:11000000', 'medtop:04000000'],
  places: ['geonames:2867714'],
  follows: [],
}

it('orders topic groups by the reader’s topics, then place groups', () => {
  const {groups} = suggestFollows(base, [])
  const topicKeys = groups.filter(g => g.kind === 'topic').map(g => g.key)
  expect(topicKeys[0]).toBe('medtop:15000000')
  expect(topicKeys.indexOf('medtop:11000000')).toBeLessThan(
    topicKeys.indexOf('medtop:04000000'),
  )
  const firstPlace = groups.findIndex(g => g.kind === 'place')
  if (firstPlace !== -1) {
    expect(groups.slice(firstPlace).every(g => g.kind === 'place')).toBe(true)
  }
})

it('puts every account in exactly one group, six new ones at most per group', () => {
  const {groups} = suggestFollows(base, [])
  const dids = groups.flatMap(g => g.accounts.map(a => a.account.did))
  expect(new Set(dids).size).toBe(dids.length)
  for (const group of groups) {
    expect(group.accounts.filter(a => !a.following).length).toBeLessThanOrEqual(
      6,
    )
  }
})

it('acknowledges existing follows and lists them after new suggestions', () => {
  const existing = ['did:plc:fake-pub-der-spiegel']
  const {alreadyFollowing, groups} = suggestFollows(base, existing)
  expect(alreadyFollowing.map(a => a.did)).toEqual(existing)
  const group = groups.find(g =>
    g.accounts.some(a => a.account.did === existing[0]),
  )!
  const index = group.accounts.findIndex(a => a.account.did === existing[0])
  expect(group.accounts[index].following).toBe(true)
  expect(group.accounts.slice(index).every(a => a.following)).toBe(true)
})

it('never suggests an account that shares no news language', () => {
  const {groups} = suggestFollows({...base, newsLanguages: ['pl']}, [])
  for (const group of groups) {
    for (const a of group.accounts) {
      expect(a.account.languages).toContain('pl')
    }
  }
})

it('explains a local match with the place', () => {
  const {groups} = suggestFollows(base, [])
  const lena = groups
    .flatMap(g => g.accounts)
    .find(a => a.account.did === 'did:plc:fake-lena-hartwig')!
  expect(lena.reasons).toContainEqual({kind: 'place', id: 'geonames:2867714'})
  expect(lena.reasons).toContainEqual({kind: 'language', code: 'de'})
})

it('counts every existing follow, whatever its language', () => {
  const existing = ['did:plc:fake-pub-tagesschau', 'did:plc:fake-pub-guardian']
  const {alreadyFollowing} = suggestFollows(
    {...base, newsLanguages: ['en']},
    existing,
  )
  expect(alreadyFollowing.map(a => a.did).sort()).toEqual([...existing].sort())
})
