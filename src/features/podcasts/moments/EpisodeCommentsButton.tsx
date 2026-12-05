import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Bubble_Stroke2_Corner2_Rounded as BubbleIcon} from '#/components/icons/Bubble'
import {PODCAST_MOMENTS_ENABLED} from '../config'
import {type PodcastTrack} from '../types'
import {canComment} from './episodeLink'
import {useEpisodeComments} from './useEpisodeComments'

/**
 * The way to an episode's comments from wherever the episode is shown: a
 * speech bubble, with the number of comments beside it once there are any.
 * Renders nothing unless the build has episode comments.
 */
export function EpisodeCommentsButton(props: {
  track: PodcastTrack
  /**
   * Runs the navigation, for a caller that has to put something away first
   * (a dialog must close before the screen behind it changes).
   */
  wrapNavigate?: (go: () => void) => void
  /**
   * Look up how many comments there are. Each lookup is a search of its
   * own, so a long list asks only for its first rows; the rest show the
   * icon alone, which still opens the comments.
   */
  count?: boolean
}) {
  if (!PODCAST_MOMENTS_ENABLED) return null
  if (!canComment(props.track.feedUrl, props.track.id)) return null
  return <Inner {...props} />
}

function Inner({
  track,
  wrapNavigate,
  count: lookUp = true,
}: {
  track: PodcastTrack
  wrapNavigate?: (go: () => void) => void
  count?: boolean
}) {
  const {t: l, i18n} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  // Every post that links to the episode, linked to a second or not.
  const {comments, partial} = useEpisodeComments({
    feedUrl: track.feedUrl,
    episodeId: track.id,
    enabled: lookUp,
  })
  const count = comments.length

  const go = () =>
    navigation.navigate('PodcastEpisode', {feed: track.feedUrl, id: track.id})

  return (
    <Button
      testID="podcastEpisodeComments"
      label={
        count > 0
          ? plural(count, {
              one: `Open # comment on ${track.title}`,
              other: `Open # comments on ${track.title}`,
            })
          : l`Comment on ${track.title}`
      }
      size="small"
      color="secondary"
      variant="ghost"
      shape={count > 0 ? 'default' : 'round'}
      onPress={() => (wrapNavigate ? wrapNavigate(go) : go())}>
      <ButtonIcon icon={BubbleIcon} />
      {count > 0 && (
        <ButtonText>
          {i18n.number(count, {notation: 'compact'})}
          {partial ? '+' : ''}
        </ButtonText>
      )}
    </Button>
  )
}
