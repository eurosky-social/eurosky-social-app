import {describe, expect, it} from '@jest/globals'

import {LINKING} from '#/lib/routes/linking'
import {PANEL_ALL, panelAddress, panelMomentSeconds} from '../panelAddress'

const VIDEO = {name: 'alice.test', rkey: '3lvideo'}

function pathOf(name: string, params: object) {
  return LINKING.getPathFromState({index: 0, routes: [{name, params}]})
}

describe('the address of a video screen with its moments panel', () => {
  it("is the moment's own address while the panel shows it", () => {
    expect(pathOf('PostVideo', {...VIDEO, panel: '41'})).toBe(
      '/profile/alice.test/post/3lvideo/moment/41',
    )
    // switched to another moment from a moment's address
    expect(pathOf('PostMoment', {...VIDEO, t: '12', panel: '41'})).toBe(
      '/profile/alice.test/post/3lvideo/moment/41',
    )
  })

  it("is the video's address while the panel shows all moments", () => {
    expect(pathOf('PostMoment', {...VIDEO, t: '12', panel: PANEL_ALL})).toBe(
      '/profile/alice.test/post/3lvideo/video',
    )
    expect(pathOf('PostVideo', {...VIDEO, t: '30', panel: PANEL_ALL})).toBe(
      '/profile/alice.test/post/3lvideo/video',
    )
  })

  it('stays as it was until the panel changes', () => {
    expect(pathOf('PostVideo', {...VIDEO, t: '30'})).toBe(
      '/profile/alice.test/post/3lvideo/video?t=30',
    )
    expect(pathOf('PostMoment', {...VIDEO, t: '12'})).toBe(
      '/profile/alice.test/post/3lvideo/moment/12',
    )
  })
})

describe('panelAddress', () => {
  it('leaves other screens alone', () => {
    expect(panelAddress('PostThread', {...VIDEO, panel: '41'})).toBeUndefined()
    expect(panelAddress('PostVideo', undefined)).toBeUndefined()
  })
})

describe('panelMomentSeconds', () => {
  it("opens the moment at a moment's address", () => {
    expect(panelMomentSeconds('PostMoment', {t: '12'})).toBe(12)
    expect(panelMomentSeconds('PostMoment', {t: 'nope'})).toBe(0)
  })

  it("shows all moments at the video's address", () => {
    expect(panelMomentSeconds('PostVideo', {t: '30'})).toBeUndefined()
  })

  it('follows the panel once it changed', () => {
    expect(panelMomentSeconds('PostVideo', {panel: '41'})).toBe(41)
    expect(
      panelMomentSeconds('PostMoment', {t: '12', panel: PANEL_ALL}),
    ).toBeUndefined()
  })
})
