import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {FollowedPeople} from '#/components/news/FollowedPeople'
import {type Slot} from '#/components/news/section'
import {StoryCard} from '#/components/news/StoryCard'
import {type StoryCardData} from '#/components/news/types'
import {type app} from '#/lexicons'

/**
 * A story in its section slot. On cards with a picture it can say who you
 * follow is discussing it, as a small face pile and their names over the
 * picture's corner, so the card stays one button and the signal stays light.
 */
export function TodayStorySlot({
  story,
  slot,
  discussing,
}: {
  story: StoryCardData
  slot: Slot
  /** People the reader follows on Bluesky who posted about it. */
  discussing?: readonly app.bsky.actor.defs.ProfileViewBasic[]
}) {
  const showSignal =
    !!discussing?.length && !!story.imageUrl && slot.size !== 'list'
  return (
    <View style={[a.flex_1]}>
      <StoryCard story={story} size={slot.size} accent={slot.accent} />
      {showSignal && <DiscussingLabel people={discussing} />}
    </View>
  )
}

function DiscussingLabel({
  people,
}: {
  people: readonly app.bsky.actor.defs.ProfileViewBasic[]
}) {
  const t = useTheme()
  return (
    <View
      pointerEvents="none"
      style={[
        a.absolute,
        a.rounded_full,
        {
          top: 12,
          left: 12,
          paddingVertical: 6,
          paddingHorizontal: 10,
          backgroundColor: t.atoms.bg.backgroundColor,
          maxWidth: '85%',
        },
      ]}>
      <FollowedPeople people={people} verb="discussing" />
    </View>
  )
}
