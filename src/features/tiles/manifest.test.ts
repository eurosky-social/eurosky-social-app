import {parseCid} from '@atproto/lex'

import {
  tileBlobUrl,
  tileColour,
  tileIcon,
  tileIconUrl,
  type TileManifest,
  tileResourceCid,
  tileScreenshotUrl,
  tileTotalBytes,
} from './manifest'

const manifest = {
  name: 'Minesweeper',
  resources: {
    '/': {src: {$link: 'bafyroot'}, 'content-type': 'text/html'},
    '/shot.png': {
      src: {
        $type: 'blob',
        ref: {$link: 'bafyshot'},
        mimeType: 'image/png',
        size: 1,
      },
      'content-type': 'image/png',
    },
  },
  screenshots: [{src: '/shot.png'}],
} as unknown as TileManifest

// The app's jest setup stubs multiformats' CID; these tests need the real one.
jest.unmock('multiformats/cid')

/*
 * What the same record looks like after the lex client has parsed it: every
 * `{$link}` is a `Cid` instance. Real CIDs, since `parseCid` checks them.
 */
const ROOT_CID = 'bafkreicbdlije3hee3wjricfxvt74iptpxbuuy2enuddujwgz7n6mqm5eq'
const SHOT_CID = 'bafkreidardgm3sprwbh2xbgvdbdok6wqwncg3psjbt5yrb3da2z2536one'
const parsedManifest = {
  name: 'Roller Coaster',
  resources: {
    '/': {src: parseCid(ROOT_CID), 'content-type': 'text/html'},
    '/banner.png': {
      src: {
        $type: 'blob',
        ref: parseCid(SHOT_CID),
        mimeType: 'image/png',
        size: 327421,
      },
      'content-type': 'image/png',
    },
  },
  screenshots: [{src: '/banner.png'}],
} as unknown as TileManifest

describe('tileResourceCid', () => {
  it('reads cid-link and blob-ref sources, with or without the leading slash', () => {
    expect(tileResourceCid(manifest, '/')).toBe('bafyroot')
    expect(tileResourceCid(manifest, '/shot.png')).toBe('bafyshot')
    expect(tileResourceCid(manifest, 'shot.png')).toBe('bafyshot')
    expect(tileResourceCid(manifest, '/missing.png')).toBe(undefined)
  })

  it('reads the Cid instances a lex-parsed record carries', () => {
    expect(tileResourceCid(parsedManifest, '/')).toBe(ROOT_CID)
    expect(tileResourceCid(parsedManifest, '/banner.png')).toBe(SHOT_CID)
    expect(tileResourceCid(parsedManifest, 'banner.png')).toBe(SHOT_CID)
  })
})

describe('tileBlobUrl', () => {
  it('builds a getBlob URL on the PDS when there is no CDN', () => {
    expect(tileBlobUrl('https://pds.test', 'did:plc:a', 'bafyshot', '')).toBe(
      'https://pds.test/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Aa&cid=bafyshot',
    )
  })

  it('points at the CDN when one is configured, with or without a slash', () => {
    expect(
      tileBlobUrl(
        'https://pds.test',
        'did:plc:a',
        'bafyshot',
        'https://t.test',
      ),
    ).toBe('https://t.test/blob/did:plc:a/bafyshot')
    expect(
      tileBlobUrl(
        'https://pds.test',
        'did:plc:a',
        'bafyshot',
        'https://t.test/cdn/',
      ),
    ).toBe('https://t.test/cdn/blob/did:plc:a/bafyshot')
  })

  it('keeps a did:web readable and escapes anything else', () => {
    expect(
      tileBlobUrl(
        'https://pds.test',
        'did:web:a.test',
        'bafy',
        'https://t.test',
      ),
    ).toBe('https://t.test/blob/did:web:a.test/bafy')
    expect(
      tileBlobUrl(
        'https://pds.test',
        'did:web:a.test%3A8443',
        'bafy',
        'https://t.test',
      ),
    ).toBe('https://t.test/blob/did:web:a.test%253A8443/bafy')
  })
})

describe('tileScreenshotUrl', () => {
  it('points at the first screenshot blob, or nothing', () => {
    expect(
      tileScreenshotUrl(manifest, 'https://pds.test', 'did:plc:a', ''),
    ).toBe(
      'https://pds.test/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Aa&cid=bafyshot',
    )
    expect(
      tileScreenshotUrl(
        {...manifest, screenshots: []},
        'https://p.test',
        'd',
        '',
      ),
    ).toBe(undefined)
  })

  it('finds the screenshot in a lex-parsed record', () => {
    expect(
      tileScreenshotUrl(parsedManifest, 'https://pds.test', 'did:plc:a', ''),
    ).toBe(
      `https://pds.test/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Aa&cid=${SHOT_CID}`,
    )
  })
})

describe('tileIconUrl', () => {
  const blob = (cid: string) =>
    `https://pds.test/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Aa&cid=${cid}`
  const withIcons = (icons: TileManifest['icons']) =>
    ({
      resources: {
        '/small.png': {src: {$link: 'bafysmall'}},
        '/big.png': {src: {$link: 'bafybig'}},
        '/icon.svg': {src: {$link: 'bafysvg'}},
        '/mask.svg': {src: {$link: 'bafymask'}},
      },
      icons,
    }) as unknown as TileManifest
  const url = (icons: TileManifest['icons']) =>
    tileIconUrl(withIcons(icons), 'https://pds.test', 'did:plc:a', '')

  it('is nothing for a manifest without icons', () => {
    expect(url(undefined)).toBe(undefined)
    expect(url([])).toBe(undefined)
  })

  it('takes the biggest icon declared, a vector above all', () => {
    expect(
      url([
        {src: '/small.png', sizes: '48x48'},
        {src: '/big.png', sizes: '192x192 512x512'},
      ]),
    ).toBe(blob('bafybig'))
    expect(
      url([
        {src: '/big.png', sizes: '512x512'},
        {src: '/icon.svg', sizes: 'any'},
      ]),
    ).toBe(blob('bafysvg'))
  })

  it('keeps a monochrome mask for when there is nothing else', () => {
    expect(
      url([
        {src: '/mask.svg', sizes: 'any', purpose: 'monochrome'},
        {src: '/small.png', sizes: '48x48'},
      ]),
    ).toBe(blob('bafysmall'))
    expect(url([{src: '/mask.svg', purpose: 'monochrome'}])).toBe(
      blob('bafymask'),
    )
  })

  it('skips an icon that is not among the resources', () => {
    expect(
      url([
        {src: '/missing.png', sizes: '512x512'},
        {src: '/small.png', sizes: '48x48'},
      ]),
    ).toBe(blob('bafysmall'))
  })
})

describe('tileIcon', () => {
  const icon = (
    entry: {src: string; type?: string; sizes?: string},
    resource: Record<string, unknown> = {},
  ) =>
    tileIcon(
      {
        resources: {[entry.src]: {src: {$link: 'bafyicon'}, ...resource}},
        icons: [entry],
      },
      'https://pds.test',
      'did:plc:a',
      'https://tiles.test',
    )

  it('gives the blob URL, and says a raster icon is not an SVG', () => {
    expect(icon({src: '/icon.png'}, {'content-type': 'image/png'})).toEqual({
      url: 'https://tiles.test/blob/did:plc:a/bafyicon',
      svg: false,
    })
  })

  it('knows an SVG by the type of its resource or of the icon', () => {
    expect(icon({src: '/i'}, {'content-type': 'image/svg+xml'})?.svg).toBe(true)
    expect(
      icon({src: '/i'}, {'content-type': 'image/svg+xml; charset=utf-8'})?.svg,
    ).toBe(true)
    expect(icon({src: '/i', type: 'image/svg+xml'})?.svg).toBe(true)
    // What the blob itself was stored as says nothing either way.
    expect(
      icon(
        {src: '/i', type: 'image/svg+xml'},
        {
          src: {
            $type: 'blob',
            ref: {$link: 'bafyicon'},
            mimeType: 'application/octet-stream',
          },
          'content-type': 'image/svg+xml',
        },
      )?.svg,
    ).toBe(true)
  })

  it('goes by the file name only when no type is given', () => {
    expect(icon({src: '/icon.svg'})?.svg).toBe(true)
    expect(icon({src: '/icon.SVG?v=2'})?.svg).toBe(true)
    expect(icon({src: '/icon.svg'}, {'content-type': 'image/png'})?.svg).toBe(
      false,
    )
    expect(icon({src: '/svg.png'})?.svg).toBe(false)
  })
})

describe('tileTotalBytes', () => {
  it('adds up what the blob references say', () => {
    expect(tileTotalBytes(parsedManifest)).toBe(327421)
    expect(
      tileTotalBytes({
        resources: {
          '/': {src: {$type: 'blob', size: 1000}},
          '/a.js': {src: {$type: 'blob', size: 24}},
          '/b.js': {src: {$type: 'blob', size: -5}},
          '/c.js': {src: {$type: 'blob', size: 'big'}},
        },
      } as unknown as TileManifest),
    ).toBe(1024)
  })

  it('is unknown for a manifest whose resources are bare links', () => {
    expect(
      tileTotalBytes({resources: {'/': {src: {$link: 'bafyroot'}}}}),
    ).toBeUndefined()
  })
})

describe('tileColour', () => {
  const colour = (theme_color?: unknown, background_color?: unknown) =>
    tileColour({theme_color, background_color} as unknown as TileManifest)

  it('is the theme colour, or else the background colour, when a plain hex one', () => {
    expect(colour('#1a2b3c', '#fff')).toBe('#1a2b3c')
    expect(colour(undefined, ' #FFF ')).toBe('#FFF')
    expect(colour('rebeccapurple', '#000000')).toBe('#000000')
  })

  it('is nothing for what is not a plain hex colour', () => {
    expect(colour('url(https://example.com)', 'red')).toBeUndefined()
    expect(colour('#12345', 7)).toBeUndefined()
  })
})
