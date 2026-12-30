import {msg} from '@lingui/core/macro'

import {type PetClip, type Species} from '../types'
import {type AtmochiSheet} from './sheet'

export const ATMOCHI_SPECIES_ID = 'atmochi'

/** Sheet rows of the `actor.rpg.sprite` layout. */
const DOWN = 0
const LEFT = 1
const RIGHT = 2

/** Largest on-screen side; small frames scale up to it in whole pixels. */
const MAX_SIZE = 72

/**
 * A companion species drawn from the sheet an Atmochi owner shared. The sheet
 * only has walk cycles in four directions, so resting is the still frame of a
 * direction and the tap reaction lifts the front-facing pose.
 */
export function atmochiSpecies(sheet: AtmochiSheet): Species {
  const {rows, columns, frame} = sheet
  // Standard 24px sprites have one transparent row beneath their feet.
  // Keep the extra lift in the walking frames.
  const pad = frame === 24 ? 1 : 0
  // A sheet with fewer rows only faces the viewer.
  const row = (facing: number) => (facing < rows ? facing : DOWN)
  // The layout's walk cycle is frames 0, 1, 2, 1, with 1 the standing frame.
  const full = columns >= 3
  const still = full ? 1 : 0
  const cycle = full ? [0, 1, 2, 1] : Array.from({length: columns}, (_, i) => i)
  const fps = 1000 / sheet.speed

  const stand = (facing: number): PetClip => ({
    row: row(facing),
    col: still,
    frames: 1,
    fps,
    pad,
  })
  const walk = (facing: number): PetClip => ({
    row: row(facing),
    frames: cycle.length,
    order: cycle,
    fps,
    pad,
  })
  const hop = [0, 2, 4, 5, 5, 4, 2, 0].map(y => (y * frame) / 24)

  return {
    id: ATMOCHI_SPECIES_ID,
    label: msg`Atmochi`,
    description: msg`Your Atmochi pet walks along the bottom of the screen. Tap it to say hello.`,
    frame,
    cols: columns,
    rows,
    size: frame <= MAX_SIZE ? frame * Math.floor(MAX_SIZE / frame) : MAX_SIZE,
    variants: ['default'],
    variantLabels: {default: msg`Atmochi`},
    defaultVariant: 'default',
    sheets: {default: {uri: sheet.url}},
    clips: {
      Idle: stand(DOWN),
      LookLeft: stand(LEFT),
      LookRight: stand(RIGHT),
      WalkLeft: walk(LEFT),
      WalkRight: walk(RIGHT),
      Hop: {
        ...stand(DOWN),
        frames: hop.length,
        order: hop.map(() => 0),
        lift: hop,
        fps: 24,
      },
    },
    loopStates: ['Idle', 'LookLeft', 'LookRight', 'WalkLeft', 'WalkRight'],
    behavior: {
      idle: 'Idle',
      ambient: [
        {state: 'Idle', min: 3000, max: 7000},
        {state: 'LookLeft', min: 1500, max: 3000},
        {state: 'LookRight', min: 1500, max: 3000},
      ],
      walk: 'WalkRight',
      // The sheet draws both directions, so nothing is mirrored.
      walkLeft: rows > RIGHT ? 'WalkLeft' : undefined,
      walkSpeed: 40,
      reactions: ['Hop'],
    },
  }
}
