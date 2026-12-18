import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {atoms as a, useTheme} from '#/alf'
import {AvatarStack} from '#/components/AvatarStack'
import {Text} from '#/components/Typography'
import {type app} from '#/lexicons'
import {followedPeople} from './socialProof'

export {followedPeople}

type Person = app.bsky.actor.defs.ProfileViewBasic

/** Faces shown in the pile before the rest become "N others". */
const SHOWN_FACES = 3

/** The name a person is shown by: their display name, else their handle. */
export function personName(person: Person) {
  return sanitizeDisplayName(person.displayName || '') || `@${person.handle}`
}

/**
 * "Anna and Jonas shared this", naming the first two people and counting the
 * rest. `verb` says what they did.
 */
export function useFollowedPeopleLine() {
  const {t: l} = useLingui()
  return (people: readonly Person[], verb: 'shared' | 'discussing') => {
    const [first, second] = people.map(personName)
    const others = people.length - 1
    if (verb === 'discussing') {
      return others === 0
        ? l`${first} is discussing this`
        : others === 1
          ? l`${first} and ${second} are discussing this`
          : l`${first} and ${others} others you follow are discussing this`
    }
    return others === 0
      ? l`${first} shared this`
      : others === 1
        ? l`${first} and ${second} shared this`
        : l`${first} and ${others} others you follow shared this`
  }
}

/**
 * A face pile and the names of the people the reader follows who shared or
 * are discussing something. Nothing when `people` is empty: pass only people
 * the reader follows (see `followedPeople`).
 */
export function FollowedPeople({
  people,
  verb = 'shared',
  size = 20,
}: {
  people: readonly Person[]
  verb?: 'shared' | 'discussing'
  size?: number
}) {
  const t = useTheme()
  const line = useFollowedPeopleLine()
  if (people.length === 0) return null
  return (
    <View style={[a.flex_row, a.align_center, a.gap_xs, a.flex_shrink]}>
      <AvatarStack profiles={people.slice(0, SHOWN_FACES)} size={size} />
      <Text
        emoji
        numberOfLines={1}
        style={[a.flex_shrink, a.text_xs, a.font_semi_bold, t.atoms.text]}>
        {line(people, verb)}
      </Text>
    </View>
  )
}
