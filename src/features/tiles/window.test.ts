import {
  firstWindow,
  fitWindow,
  largestWindow,
  MAX_SHARE,
  moveWindow,
  resizeWindow,
  WINDOW_BAR,
} from './window'

const page = {width: 1440, height: 900}

describe("a mini's window", () => {
  it('starts larger than the mini asks for, in its shape, in the middle', () => {
    const box = firstWindow({width: 420, height: 560}, page)
    expect(box.width).toBeGreaterThan(420)
    expect((box.height - WINDOW_BAR) / box.width).toBeCloseTo(560 / 420, 1)
    expect(box.x * 2 + box.width).toBeCloseTo(page.width, -1)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(page.height)
  })

  it('is no wider than the mini goes', () => {
    const box = firstWindow({width: 420, height: 300, maxWidth: 560}, page)
    expect(box.width).toBe(560)
  })

  it('keeps the width of a mini taller than the page', () => {
    const box = firstWindow({width: 400, height: 1480}, page)
    expect(box.width).toBe(400)
    expect(box.height).toBeLessThanOrEqual(page.height)
  })

  it('has a size for a mini that asks for none', () => {
    const box = firstWindow(undefined, page)
    expect(box.width).toBeGreaterThan(600)
    expect(box.height).toBeGreaterThan(300)
  })

  it('cannot be moved out of reach', () => {
    const box = firstWindow({width: 420, height: 560}, page)
    const left = moveWindow(box, -5000, -5000, page)
    expect(left.x + left.width).toBeGreaterThan(0)
    expect(left.y).toBe(0)
    const right = moveWindow(box, 5000, 5000, page)
    expect(right.x).toBeLessThan(page.width)
    expect(right.y + WINDOW_BAR).toBeLessThanOrEqual(page.height)
  })

  it('is resized between a smallest size and the edges of the page', () => {
    const box = {x: 100, y: 100, width: 500, height: 500}
    expect(resizeWindow(box, 50, -20, page)).toEqual({
      x: 100,
      y: 100,
      width: 550,
      height: 480,
    })
    const small = resizeWindow(box, -5000, -5000, page)
    expect(small.width).toBeGreaterThan(200)
    expect(small.height).toBeGreaterThan(200)
    const far = {...box, x: 1000, y: 500}
    const large = resizeWindow(far, 5000, 5000, page)
    expect(large.x + large.width).toBe(page.width)
    expect(large.y + large.height).toBe(page.height)
  })

  it('comes along when the page gets smaller, and is left alone otherwise', () => {
    const box = {x: 900, y: 400, width: 500, height: 500}
    expect(fitWindow(box, page)).toBe(box)
    const fitted = fitWindow(box, {width: 800, height: 450})
    expect(fitted.x).toBeLessThan(800)
    expect(fitted.height).toBeLessThanOrEqual(450)
  })

  it('never covers the page, however it gets its size', () => {
    const box = {x: 0, y: 0, width: 500, height: 500}
    const huge = {x: 0, y: 0, width: 9000, height: 9000}
    for (const viewport of [page, {width: 1100, height: 600}]) {
      for (const sized of [
        largestWindow(viewport),
        firstWindow({width: 2000, height: 2000}, viewport),
        firstWindow({width: 400, height: 1480}, viewport),
        resizeWindow(box, 9000, 9000, viewport),
        fitWindow(huge, viewport),
      ]) {
        expect(sized.width).toBeLessThanOrEqual(viewport.width * MAX_SHARE)
        expect(sized.height).toBeLessThanOrEqual(viewport.height * MAX_SHARE)
      }
    }
  })
})
