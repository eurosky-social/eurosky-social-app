import {
  base64,
  fetchSvgIcon,
  looksLikeSvg,
  MAX_SVG_ICON_BYTES,
  svgDataUri,
} from './icon'

jest.mock('#/state/queries', () => ({STALE: {INFINITY: Infinity}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, args: unknown) => [root, args],
}))

const bytes = (text: string) => new Uint8Array(Buffer.from(text, 'utf8'))
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>'

describe('base64', () => {
  it('encodes every length of tail', () => {
    for (const text of ['', 'a', 'ab', 'abc', 'abcd', 'é☃ \u0000ÿ']) {
      expect(base64(bytes(text))).toBe(
        Buffer.from(text, 'utf8').toString('base64'),
      )
    }
  })

  it('encodes every byte value', () => {
    const all = Uint8Array.from({length: 256}, (_, i) => i)
    expect(base64(all)).toBe(Buffer.from(all).toString('base64'))
  })
})

describe('looksLikeSvg', () => {
  it('knows an SVG by its root element', () => {
    expect(looksLikeSvg(bytes(SVG))).toBe(true)
    expect(looksLikeSvg(bytes(`\n  ${SVG}`))).toBe(true)
    expect(looksLikeSvg(bytes('<svg>'))).toBe(true)
  })

  it('allows what may come before the root element', () => {
    expect(
      looksLikeSvg(bytes(`<?xml version="1.0" encoding="UTF-8"?>\n${SVG}`)),
    ).toBe(true)
    expect(looksLikeSvg(bytes(`<!-- made by hand -->\n${SVG}`))).toBe(true)
    expect(
      looksLikeSvg(
        bytes(
          `<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">${SVG}`,
        ),
      ),
    ).toBe(true)
    const withMark = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes(SVG)])
    expect(looksLikeSvg(withMark)).toBe(true)
  })

  it('refuses anything else', () => {
    expect(looksLikeSvg(bytes(''))).toBe(false)
    expect(looksLikeSvg(bytes('<html><svg></svg></html>'))).toBe(false)
    expect(looksLikeSvg(bytes('<svgx>'))).toBe(false)
    expect(looksLikeSvg(bytes('text first <svg>'))).toBe(false)
    expect(looksLikeSvg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false)
  })
})

describe('svgDataUri', () => {
  it('is a data URI that says what the bytes are', () => {
    expect(svgDataUri(bytes(SVG))).toBe(
      `data:image/svg+xml;base64,${Buffer.from(SVG).toString('base64')}`,
    )
  })

  it('is nothing for what is not an SVG, or is too large', () => {
    expect(svgDataUri(bytes('<html></html>'))).toBe(undefined)
    expect(svgDataUri(new Uint8Array(0))).toBe(undefined)
    const large = bytes(`${SVG}${' '.repeat(MAX_SVG_ICON_BYTES)}`)
    expect(svgDataUri(large)).toBe(undefined)
  })
})

describe('fetchSvgIcon', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })
  const answer = (
    body: string,
    {ok = true, headers = {}}: {ok?: boolean; headers?: Record<string, string>},
  ) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok,
      status: ok ? 200 : 404,
      headers: new Headers(headers),
      arrayBuffer: () => Promise.resolve(bytes(body).buffer),
    })
  }

  it('takes the type from the bytes, not from the answer', async () => {
    answer(SVG, {headers: {'content-type': 'application/octet-stream'}})
    await expect(fetchSvgIcon('https://tiles.test/blob/a/b')).resolves.toBe(
      `data:image/svg+xml;base64,${Buffer.from(SVG).toString('base64')}`,
    )
  })

  it('fails for a missing icon, a large one, and one that is no SVG', async () => {
    answer('', {ok: false})
    await expect(fetchSvgIcon('https://tiles.test/x')).rejects.toThrow()
    answer(SVG, {headers: {'content-length': String(MAX_SVG_ICON_BYTES + 1)}})
    await expect(fetchSvgIcon('https://tiles.test/x')).rejects.toThrow()
    answer('<html><script>alert(1)</script></html>', {})
    await expect(fetchSvgIcon('https://tiles.test/x')).rejects.toThrow()
  })
})
