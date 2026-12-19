import {describe, expect, it} from '@jest/globals'

import {
  atprotoTxtName,
  composeHandle,
  findDomainForHandle,
  isValidSubdomain,
} from './handle'

describe('composeHandle', () => {
  it('uses the bare domain when no subdomain is given', () => {
    expect(composeHandle('', 'alice.com')).toBe('alice.com')
    expect(composeHandle('  ', 'alice.com')).toBe('alice.com')
  })

  it('normalizes what the user typed', () => {
    expect(composeHandle(' .Blog. ', 'alice.com')).toBe('blog.alice.com')
  })
})

describe('isValidSubdomain', () => {
  it('accepts an empty subdomain and well-formed labels', () => {
    expect(isValidSubdomain('', 'alice.com')).toBe(true)
    expect(isValidSubdomain('me', 'alice.com')).toBe(true)
    expect(isValidSubdomain('a-b.c1', 'alice.com')).toBe(true)
  })

  it('rejects malformed labels', () => {
    expect(isValidSubdomain('-me', 'alice.com')).toBe(false)
    expect(isValidSubdomain('me-', 'alice.com')).toBe(false)
    expect(isValidSubdomain('a..b', 'alice.com')).toBe(false)
    expect(isValidSubdomain('a_b', 'alice.com')).toBe(false)
    expect(isValidSubdomain('a'.repeat(64), 'alice.com')).toBe(false)
  })

  it('rejects a handle longer than DNS allows', () => {
    const labels = Array.from({length: 5}, () => 'a'.repeat(60)).join('.')
    expect(isValidSubdomain(labels, 'alice.com')).toBe(false)
  })
})

describe('findDomainForHandle', () => {
  const domains = [{domain: 'alice.com'}, {domain: 'blog.alice.com'}]

  it('matches the domain itself and names under it', () => {
    expect(findDomainForHandle(domains, '@Alice.com')?.domain).toBe('alice.com')
    expect(findDomainForHandle(domains, 'me.alice.com')?.domain).toBe(
      'alice.com',
    )
  })

  it('prefers the most specific zone', () => {
    expect(findDomainForHandle(domains, 'me.blog.alice.com')?.domain).toBe(
      'blog.alice.com',
    )
  })

  it('does not match a domain that merely ends the same way', () => {
    expect(findDomainForHandle(domains, 'malice.com')).toBeUndefined()
  })
})

describe('atprotoTxtName', () => {
  it('is relative to the zone', () => {
    expect(atprotoTxtName('alice.com', 'alice.com')).toBe('_atproto')
    expect(atprotoTxtName('me.alice.com', 'alice.com')).toBe('_atproto.me')
    expect(atprotoTxtName('@A.B.alice.com', 'alice.com')).toBe('_atproto.a.b')
  })
})
