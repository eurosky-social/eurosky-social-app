import {measureTileInset} from './inset'

type FakeNode = {
  getBoundingClientRect: () => {
    left: number
    top: number
    right: number
    bottom: number
    width: number
    height: number
  }
  parentElement: FakeNode | null
  children: FakeNode[]
}

/** A view with a box in the window, and the views inside it. */
function view(
  [left, top, width, height]: [number, number, number, number],
  children: FakeNode[] = [],
): FakeNode {
  const node: FakeNode = {
    getBoundingClientRect: () => ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
    }),
    parentElement: null,
    children,
  }
  for (const child of children) child.parentElement = node
  return node
}

/*
 * A feed item on a 402pt phone: 12pt of padding, a 42pt avatar, 10pt of gap,
 * then the content column with the author line, the text and the embed.
 */
function feedItem(textHeight: number) {
  const embed = view([64, 120 + textHeight, 326, 300])
  const avatar = view([12, 112, 42, 42], [view([12, 112, 42, 42])])
  const content = view(
    [64, 112, 326, 400],
    [view([64, 112, 326, 20]), view([64, 132, 326, 300], [embed])],
  )
  const row = view(
    [0, 100, 402, 430],
    [view([12, 112, 42, 400], [avatar]), content],
  )
  view([0, 100, 402, 430], [row])
  return embed
}

describe('measureTileInset', () => {
  it('finds how far the embed sits in from the edges of its post', () => {
    expect(measureTileInset(feedItem(60))).toEqual({
      left: 64,
      right: 12,
      top: 0,
    })
  })

  it('moves the tile down past an avatar that is beside it', () => {
    // No text: the embed starts 8pt under the avatar's top edge.
    expect(measureTileInset(feedItem(0))).toEqual({
      left: 64,
      right: 12,
      top: 34,
    })
  })

  /*
   * A feed item that quotes a tile post: the embed sits in the quote's box,
   * which has a border, its own padding and the quoted author's small avatar.
   */
  it('spreads a tile in a quoted post across the post that quotes it', () => {
    const embed = view([77, 250, 300, 200])
    const quote = view(
      [64, 200, 326, 270],
      [view([77, 212, 16, 16]), view([77, 232, 300, 220], [embed])],
    )
    const avatar = view([12, 112, 42, 42])
    const content = view([64, 112, 326, 400], [view([64, 112, 326, 20]), quote])
    const row = view([0, 100, 402, 430], [avatar, content])
    view([0, 100, 402, 430], [row])
    expect(measureTileInset(embed)).toEqual({left: 77, right: 25, top: 0})
  })

  it('measures from the post, not from a padded row inside it', () => {
    const embed = view([64, 200, 316, 200])
    const inner = view(
      [10, 100, 370, 320],
      [view([10, 112, 42, 42]), view([64, 112, 316, 300], [embed])],
    )
    const post = view([0, 100, 402, 320], [inner])
    view([0, 100, 402, 320], [post])
    expect(measureTileInset(embed)).toEqual({left: 64, right: 22, top: 0})
  })

  it('goes by width alone where no avatar is to be found', () => {
    const embed = view([20, 100, 300, 200])
    const box = view([0, 80, 340, 260], [embed])
    view([0, 80, 340, 260], [box])
    expect(measureTileInset(embed)).toEqual({left: 20, right: 20, top: 0})
  })

  it('is nothing for an embed that already fills what it is in', () => {
    const embed = view([0, 0, 402, 300])
    view([0, 0, 402, 300], [embed])
    expect(measureTileInset(embed)).toBe(undefined)
  })

  it('is nothing for what cannot be measured', () => {
    expect(measureTileInset(null)).toBe(undefined)
    expect(measureTileInset({})).toBe(undefined)
    expect(measureTileInset(view([0, 0, 0, 0]))).toBe(undefined)
  })

  it('does not take a tall thin line beside the embed for an avatar', () => {
    const embed = view([64, 200, 326, 300])
    const line = view([32, 100, 2, 600])
    const row = view(
      [0, 100, 402, 600],
      [line, view([64, 100, 326, 600], [embed])],
    )
    view([0, 100, 402, 600], [row])
    expect(measureTileInset(embed)).toEqual({left: 64, right: 12, top: 0})
  })
})
