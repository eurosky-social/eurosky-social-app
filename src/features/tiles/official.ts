import {type MessageDescriptor} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {
  JOURNEYS_ENABLED,
  WEATHER_ENABLED,
} from '#/features/embeddedMinis/config'
import {router} from '#/routes'
import {TILES_AVAILABLE} from './availability'
import {canonicalTileUri} from './detect'

/**
 * The minis of the "mu official" section of the Minis tab: what mu makes
 * and runs itself. There are three kinds.
 *
 * A hosted mini is a small web app of our own on an address of its own,
 * which opens as the website it is, in the in-app browser on a phone and in
 * a new tab on the web (`components/OfficialMinis.tsx`). Unpacked is one,
 * because it sends the person away to sign in.
 *
 * A screen mini is a part of this app that the tab also lists, and opens
 * the screen it names. The podcast player is one. So are Journeys and
 * Weather: they are web apps of ours too, since a tile has no network
 * access and they need live times and forecasts, but this app shows them
 * under its own header (`features/embeddedMinis`).
 *
 * A tile mini is an ordinary tile, published from mu's own account.
 *
 * The list below is the whole of it, kept by hand. Nothing a person, a post
 * or a record supplies can add to it, and a hosted mini is opened by its id
 * in this list, never by an address handed in from elsewhere. Nothing about
 * the person is passed to one: the address is opened exactly as written
 * here, with no handle, DID, token or parameter added.
 */

/**
 * Build-time switch for our web apps: `EXPO_PUBLIC_HOSTED_MINIS` names the
 * ones this build shows, by id, with commas between them
 * (`journeys,unpacked,weather`). Unset, none shows and none can be opened.
 * A name that is not in the list below does nothing. Journeys and Weather
 * read the same setting through `features/embeddedMinis/config.ts`.
 */
export const HOSTED_MINIS_SHOWN: readonly string[] = String(
  process.env.EXPO_PUBLIC_HOSTED_MINIS ?? '',
)
  .split(',')
  .map(id => id.trim())
  .filter(Boolean)

/*
 * Whether this build has the podcast player. The same two settings its own
 * switch goes by (`PODCASTS_ENABLED` in features/podcasts/config.ts), read
 * here so that this list does not depend on the player being in the tree.
 */
const PODCASTS_IN_BUILD: boolean =
  process.env.EXPO_PUBLIC_ENABLE_PODCASTS === 'true' &&
  !!process.env.EXPO_PUBLIC_PODCAST_PROXY_URL

/** The account official tiles are published from: mu.social. */
const OFFICIAL_TILES_DID = 'did:plc:fivmz34azxgjafrk6ogns7k5'

/** The picture an official mini goes by: one of the app's own glyphs. */
export type OfficialMiniGlyph = 'pin' | 'gift' | 'sound' | 'weather'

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

/**
 * A mini of ours that is a tile, published from mu's own account. Unlike the
 * other two kinds it is shown, installed and posted as any tile is, and its
 * record has its icon and picture; the name and description here are what its
 * card shows until that has been read.
 */
export type TileMini = {
  kind: 'tile'
  id: string
  name: string | MessageDescriptor
  description: MessageDescriptor
  /**
   * The key of its record in mu's account. Undefined until it has been
   * published, and it is not shown before then.
   */
  rkey?: string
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
    kind: 'screen',
    id: 'podcasts',
    name: msg`Podcasts`,
    description: msg`Find and follow podcasts, and listen while you do something else.`,
    screen: 'Podcasts',
    path: '/podcasts',
    inBuild: PODCASTS_IN_BUILD,
    glyph: 'sound',
    colour: '#2a8f86',
  },
  {
    kind: 'tile',
    id: 'advent',
    name: 'mu advent',
    description: msg`Open a new door every day until 24 December.`,
    rkey: '3n3mp4jg26k2v',
  },
  {
    kind: 'tile',
    id: 'breathe',
    name: msg`Breathe with the mu cat`,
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
 * and its screen known to the router, which it is not in a build whose code
 * does not have the feature yet. A tile has to have been published.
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

/** The host a hosted mini lives on, to show under its name. */
export function hostedMiniHost(mini: HostedMini): string {
  return new URL(mini.url).host
}

/** The at-URI of an official tile; undefined until it has been published. */
export function officialTileUri(mini: TileMini): string | undefined {
  return mini.rkey ? canonicalTileUri(OFFICIAL_TILES_DID, mini.rkey) : undefined
}
