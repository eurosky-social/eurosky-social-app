import {type MessageDescriptor} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {
  HOSTED_MINIS_NAMED,
  JOURNEYS_ENABLED,
  WEATHER_ENABLED,
} from '#/features/embeddedMinis/config'
import {EXPERIMENTAL_WEB_ORIGIN} from '#/features/experimentalWeb/config'
import {router} from '#/routes'
import {TILES_AVAILABLE} from './availability'
import {canonicalTileUri} from './detect'

/**
 * The minis of the "anil official" section of the Minis tab: what mu makes
 * and runs itself. There are three kinds.
 *
 * A tile mini is an ordinary tile, published from mu's own account, and has
 * the card and the info sheet every tile has, so it can be installed and
 * posted.
 *
 * The other two are experimental and web only: they show only in the
 * experimental web build, and only those `EXPO_PUBLIC_HOSTED_MINIS` names
 * (`features/embeddedMinis/config.ts`).
 *
 * A hosted mini is a small web app of our own on an address of its own,
 * which opens as the website it is, in a new tab
 * (`components/OfficialMinis.tsx`). Unpacked is one, because it sends the
 * person away to sign in.
 *
 * A screen mini is a web app of ours that this app shows on a screen of its
 * own, under its own header: Journeys and Weather (`features/embeddedMinis`).
 * A tile has no network access, and they need live times and forecasts.
 *
 * The list below is the whole of it, kept by hand. Nothing a person, a post
 * or a record supplies can add to it, and a hosted mini is opened by its id
 * in this list, never by an address handed in from elsewhere. Nothing about
 * the person is passed to one: the address is opened exactly as written
 * here, with no handle, DID, token or parameter added.
 */

/**
 * The ids of our web apps this build shows (`EXPO_PUBLIC_HOSTED_MINIS`): none
 * outside the experimental web build. A name that is not in the list below
 * does nothing.
 */
export const HOSTED_MINIS_SHOWN: readonly string[] = HOSTED_MINIS_NAMED

/** The account official tiles are published from: mu.social. */
const OFFICIAL_TILES_DID = 'did:plc:fivmz34azxgjafrk6ogns7k5'

/**
 * A mini of ours that is a tile, published from mu's own account. The name
 * and description here are what its card shows until its record has been
 * read.
 */
export type TileMini = {
  kind: 'tile'
  /** A short word that names it for good, such as `advent`. */
  id: string
  /** Its name: a product's name as it is, a plain word to be translated. */
  name: string | MessageDescriptor
  /** What it is, in a sentence. */
  description: MessageDescriptor
  /**
   * The key of its record in mu's account. Undefined until it has been
   * published, and it is not shown before then.
   */
  rkey?: string
}

/** The picture an official mini goes by: one of the app's own glyphs. */
export type OfficialMiniGlyph = 'pin' | 'gift' | 'weather'

type OfficialMiniBase = {
  /** A short word that names it for good, such as `journeys`. */
  id: string
  /** Its name: a product's name as it is, a plain word to be translated. */
  name: string | MessageDescriptor
  /** What it is, in a sentence. */
  description: MessageDescriptor
  /** The glyph on its icon and its card. */
  glyph: OfficialMiniGlyph
  /** The colour behind the glyph. */
  colour: string
}

export type HostedMini = OfficialMiniBase & {
  kind: 'hosted'
  /** Where it lives: an https address of ours, with nothing after the host. */
  url: `https://${string}`
}

export type ScreenMini = OfficialMiniBase & {
  kind: 'screen'
  /** The screen it opens, by the name the navigator knows it by. */
  screen: string
  /** That screen's path, which is also what its link is made from. */
  path: `/${string}`
  /** Whether the feature behind the screen is switched on in this build. */
  inBuild: boolean
}

/** The official minis with no record of their own, which have a glyph. */
export type AppMini = HostedMini | ScreenMini

export type OfficialMini = AppMini | TileMini

/** Every official mini there is, in the order the section shows them. */
export const OFFICIAL_MINIS: readonly OfficialMini[] = [
  {
    kind: 'screen',
    id: 'journeys',
    name: 'Journeys',
    description: msg`Plan a journey by public transport, with live times and delays.`,
    screen: 'Journeys',
    path: '/journeys',
    inBuild: JOURNEYS_ENABLED,
    glyph: 'pin',
    colour: '#db4aa6',
  },
  {
    kind: 'hosted',
    id: 'unpacked',
    name: 'Unpacked',
    description: msg`See an analysis of the public data in your account, and make a card to share it.`,
    url: 'https://unpacked.mu.social',
    glyph: 'gift',
    colour: '#7a5cd6',
  },
  {
    kind: 'screen',
    id: 'weather',
    name: msg`Weather`,
    description: msg`See the sky now and what is coming, for any town in the world.`,
    screen: 'Weather',
    path: '/weather',
    inBuild: WEATHER_ENABLED,
    glyph: 'weather',
    colour: '#3b7dd8',
  },
  {
    kind: 'tile',
    id: 'advent',
    name: 'anil advent',
    description: msg`Open a new door every day until 24 December.`,
    rkey: '3n3mp4jg26k2v',
  },
  {
    kind: 'tile',
    id: 'breathe',
    name: msg`Breathe with the anil cat`,
    description: msg`Follow the dot and breathe along with the cat, for a minute or for as long as you like.`,
    rkey: '3n4qe3bv6g224',
  },
  {
    kind: 'tile',
    id: 'bubble-wrap',
    name: msg`Bubble Wrap`,
    description: msg`Every bubble plays a soft note as it pops, and dragging a finger plays a tune.`,
    rkey: '3n4qe3bvaek24',
  },
  {
    kind: 'tile',
    id: 'rake-the-sand',
    name: msg`Rake the Sand`,
    description: msg`Rake patterns round the stones and listen to the sand, then call a wave to smooth it.`,
    rkey: '3n4qe3bvael24',
  },
  {
    kind: 'tile',
    id: 'kirigami',
    name: msg`Kirigami Snowflake`,
    description: msg`Cut a folded piece of paper, then unfold it to see your snowflake.`,
    rkey: '3n4qe3bvaem24',
  },
]

/**
 * Whether this build shows an official mini. A hosted one has to be named
 * by the switch. A screen has to be there to open: its feature switched on,
 * and its screen known to the router. A tile has to have been published.
 */
function isShown(mini: OfficialMini): boolean {
  if (mini.kind === 'hosted') return HOSTED_MINIS_SHOWN.includes(mini.id)
  if (mini.kind === 'tile') return officialTileUri(mini) !== undefined
  return mini.inBuild && router.matchName(mini.screen) !== undefined
}

/**
 * The official minis this build shows, in the list's order: none in a build
 * that has no Minis tab to show them in.
 */
export function listedOfficialMinis(): OfficialMini[] {
  return TILES_AVAILABLE ? OFFICIAL_MINIS.filter(isShown) : []
}

/**
 * The address a hosted mini opens at, by its id. Undefined for an id that
 * is not a hosted mini this build shows, which is what keeps anything else
 * from being opened this way.
 */
export function hostedMiniUrl(id: string): string | undefined {
  const mini = listedOfficialMinis().find(m => m.id === id)
  return mini?.kind === 'hosted' ? mini.url : undefined
}

/**
 * The link to give out for an official mini that is not a tile: a hosted
 * one's own address, or the page of a screen in the experimental web build,
 * the only build that has those pages.
 */
export function officialMiniShareUrl(mini: AppMini): string {
  return mini.kind === 'hosted'
    ? mini.url
    : `${EXPERIMENTAL_WEB_ORIGIN}${mini.path}`
}

/** The host a hosted mini lives on, to show under its name. */
export function hostedMiniHost(mini: HostedMini): string {
  return new URL(mini.url).host
}

/** The at-URI of an official tile; undefined until it has been published. */
export function officialTileUri(mini: TileMini): string | undefined {
  return mini.rkey ? canonicalTileUri(OFFICIAL_TILES_DID, mini.rkey) : undefined
}
