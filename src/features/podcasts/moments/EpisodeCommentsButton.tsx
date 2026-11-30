import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Bubble_Stroke2_Corner2_Rounded as BubbleIcon} from '#/components/icons/Bubble'
import {usePostedComments} from '#/features/mediaTime/postedComments'
import {PODCAST_MOMENTS_ENABLED} from '../config'
import {type PodcastTrack} from '../types'
import {episodeAnchorUri} from './anchor'
import {useEpisodeAnchorQuery} from './useEpisodeAnchor'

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
}) {
  if (!PODCAST_MOMENTS_ENABLED) return null
  return <Inner {...props} />
}

function Inner({
  track,
  wrapNavigate,
}: {
  track: PodcastTrack
  wrapNavigate?: (go: () => void) => void
}) {
  const {t: l, i18n} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const {data: anchor} = useEpisodeAnchorQuery({
    feedUrl: track.feedUrl,
    episodeId: track.id,
  })
  /*
   * Every reply to the episode's post, linked to a second or not. The count
   * is up to a minute old, so comments this app just posted are counted from
   * its own note of them until the AppView's number catches up.
   */
  const posted = usePostedComments(
    episodeAnchorUri(track.feedUrl, track.id) ?? '',
  )
  const count = Math.max(anchor?.replyCount ?? 0, posted.length)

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
        <ButtonText>{i18n.number(count, {notation: 'compact'})}</ButtonText>
      )}
    </Button>
  )
}
