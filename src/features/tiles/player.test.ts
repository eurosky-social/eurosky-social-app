/* A fresh copy each time: the module holds what plays. */
function load() {
  let mod!: typeof import('./player')
  jest.isolateModules(() => {
    mod = require('./player')
  })
  return mod
}

const slot = () => ({}) as HTMLElement

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

describe('the pinned mini that plays', () => {
  it('is one at a time', () => {
    const player = load()
    player.playMini('a')
    player.playMini('b', 'window')
    expect(player.playerState()).toMatchObject({key: 'b', place: 'window'})
    player.stopMini('a')
    expect(player.playerState().key).toBe('b')
    player.stopMini('b')
    expect(player.playerState()).toMatchObject({key: undefined})
  })

  it('plays on as it goes to a window and back', () => {
    const player = load()
    player.setSlot(slot())
    player.playMini('a')
    player.playMini('a', 'window')
    // Its row no longer keeps room for it.
    player.setSlot(undefined)
    jest.runAllTimers()
    expect(player.playerState()).toMatchObject({key: 'a', place: 'window'})
    player.playMini('a', 'column')
    player.setSlot(slot())
    jest.runAllTimers()
    expect(player.playerState()).toMatchObject({key: 'a', place: 'column'})
  })

  it('stops in the column when the column goes', () => {
    const player = load()
    player.setSlot(slot())
    player.playMini('a')
    player.setSlot(undefined)
    jest.runAllTimers()
    expect(player.playerState().key).toBeUndefined()
  })

  it('does not stop when the column is only drawn anew', () => {
    const player = load()
    player.setSlot(slot())
    player.playMini('a')
    player.setSlot(undefined)
    player.setSlot(slot())
    jest.runAllTimers()
    expect(player.playerState().key).toBe('a')
  })
})

// A module of its own, so that its names are not shared with other tests.
export {}
