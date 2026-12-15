import {type app} from '#/lexicons'
import {followedPeople} from '../socialProof'

function person(
  did: string,
  following = true,
): app.bsky.actor.defs.ProfileViewBasic {
  return {
    did: did as `did:${string}:${string}`,
    handle: `${did}.test`,
    viewer: following ? {following: `at://me/follow/${did}`} : {},
  } as unknown as app.bsky.actor.defs.ProfileViewBasic
}

describe('followedPeople', () => {
  it('keeps only people the reader follows, each once', () => {
    const people = followedPeople([
      person('did:plc:anna'),
      person('did:plc:stranger', false),
      person('did:plc:anna'),
      person('did:plc:jonas'),
    ])
    expect(people.map(p => p.did)).toEqual(['did:plc:anna', 'did:plc:jonas'])
  })

  it('never counts a publication, even one the reader follows', () => {
    const people = followedPeople(
      [person('did:plc:paper'), person('did:plc:anna')],
      ['did:plc:paper'],
    )
    expect(people.map(p => p.did)).toEqual(['did:plc:anna'])
  })

  it('is empty when the reader follows no one there', () => {
    expect(followedPeople([person('did:plc:stranger', false)])).toEqual([])
  })
})
