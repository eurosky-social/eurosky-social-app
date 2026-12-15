import {describe, expect, it} from '@jest/globals'

import {pageOfTlds, parseSearch, rankTlds} from './search'

const tld = (name: string, popular = false) => ({
  tld: name,
  popular,
  registerPrice: 10,
  renewPrice: 10,
  transferPrice: 10,
})

describe('parseSearch', () => {
  it('splits a typed domain into name and TLD', () => {
    expect(parseSearch(' Alice ')).toEqual({name: 'alice'})
    expect(parseSearch('alice.dev')).toEqual({name: 'alice', tld: '.dev'})
    expect(parseSearch('alice.co.uk')).toEqual({name: 'alice', tld: '.co.uk'})
    expect(parseSearch('@alice smith')).toEqual({name: 'alicesmith'})
  })
})

describe('rankTlds', () => {
  const tlds = [tld('.xyz'), tld('.com', true), tld('.app'), tld('.dev', true)]

  it('puts popular TLDs first, then sorts by name', () => {
    expect(rankTlds(tlds)).toEqual(['.com', '.dev', '.app', '.xyz'])
  })

  it('puts the TLD the user asked for at the top', () => {
    expect(rankTlds(tlds, '.xyz')).toEqual(['.xyz', '.com', '.dev', '.app'])
  })
})

describe('pageOfTlds', () => {
  const ranked = Array.from({length: 30}, (_, i) => `.t${i}`)

  it('shows a larger first page, then pages of ten', () => {
    expect(pageOfTlds(ranked, 1)).toEqual(ranked.slice(0, 15))
    expect(pageOfTlds(ranked, 2)).toEqual(ranked.slice(15, 25))
    expect(pageOfTlds(ranked, 3)).toEqual(ranked.slice(25))
    expect(pageOfTlds(ranked, 4)).toEqual([])
  })
})
