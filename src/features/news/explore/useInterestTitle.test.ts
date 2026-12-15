import {describe, expect, it, jest} from '@jest/globals'

import {shortInterestTitle} from './useInterestTitle'

/* The hooks are not under test; their module pulls in native-only state. */
jest.mock('../dutch/queries', () => ({}))

describe('shortInterestTitle', () => {
  it('shows nothing for no parts', () => {
    expect(shortInterestTitle([])).toEqual({shown: '', more: 0})
  })

  it('shows a single part as it is', () => {
    expect(shortInterestTitle(['Netherlands'])).toEqual({
      shown: 'Netherlands',
      more: 0,
    })
  })

  it('shows two parts in full', () => {
    expect(shortInterestTitle(['Belgium', 'Utrecht'])).toEqual({
      shown: 'Belgium · Utrecht',
      more: 0,
    })
  })

  it('counts the parts past the first two', () => {
    expect(shortInterestTitle(['Technology', 'Science', 'Politics'])).toEqual({
      shown: 'Technology · Science',
      more: 1,
    })
    expect(
      shortInterestTitle(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']),
    ).toEqual({shown: 'A · B', more: 6})
  })
})
