import {nextStoriesOffset} from '../paging'
import {story} from './fixtures'

describe('nextStoriesOffset', () => {
  it('asks for the page after the one it got', () => {
    expect(
      nextStoriesOffset({
        offset: 0,
        total: 45,
        threads: Array(20).fill(story()),
      }),
    ).toBe(20)
  })

  it('stops at the end', () => {
    expect(
      nextStoriesOffset({
        offset: 40,
        total: 45,
        threads: Array(5).fill(story()),
      }),
    ).toBeUndefined()
  })

  it('stops on an empty page', () => {
    expect(
      nextStoriesOffset({offset: 20, total: 45, threads: []}),
    ).toBeUndefined()
  })
})
