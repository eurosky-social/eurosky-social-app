import {type MessageDescriptor} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {TILES_AVAILABLE} from './availability'
import {canonicalTileUri} from './detect'

/**
 * The minis of the "mu official" section of the Minis tab: what mu makes
 * and publishes itself. Each is an ordinary tile, published from mu's own
 * account, and has the card and the info sheet every tile has, so it can be
 * installed and posted.
 *
 * The list below is the whole of it, kept by hand. Nothing a person, a post
 * or a record supplies can add to it.
 */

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

export type OfficialMini = TileMini

/** Every official mini there is, in the order the section shows them. */
export const OFFICIAL_MINIS: readonly OfficialMini[] = [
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

/** Whether this build shows an official mini: a tile has to have been published. */
function isShown(mini: OfficialMini): boolean {
  return officialTileUri(mini) !== undefined
}

/**
 * The official minis this build shows, in the list's order: none in a build
 * that has no Minis tab to show them in.
 */
export function listedOfficialMinis(): OfficialMini[] {
  return TILES_AVAILABLE ? OFFICIAL_MINIS.filter(isShown) : []
}

/** The at-URI of an official tile; undefined until it has been published. */
export function officialTileUri(mini: TileMini): string | undefined {
  return mini.rkey ? canonicalTileUri(OFFICIAL_TILES_DID, mini.rkey) : undefined
}
