import {topicIcon} from '../topicIcons'

/* Each icon stands in as its glyph name, so the test reads which one won. */
jest.mock('#/components/icons/TEMPLATE', () => ({
  createSinglePathSVG: ({glyph}: {glyph: string}) => glyph,
  createMultiPathSVG: ({glyph}: {glyph: string}) => glyph,
}))

describe('topicIcon', () => {
  it('gives transport a car, not the sport trophy', () => {
    expect(
      topicIcon({slug: 'traffic-transport', name: 'Traffic & transport'}),
    ).toBe('Car_Stroke2_Corner2_Rounded')
  })

  it('still gives sport the trophy', () => {
    expect(topicIcon({slug: 'sport', name: 'Sport'})).toBe(
      'Trophy_Stroke2_Corner2_Rounded',
    )
  })
})
