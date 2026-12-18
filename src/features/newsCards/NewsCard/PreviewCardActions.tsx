import {useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme, web} from '#/alf'
import {
  Bookmark_Filled_Corner0_Rounded as Bookmarked,
  Bookmark_Stroke2_Corner0_Rounded as Bookmark,
} from '#/components/icons/Bookmark'
import {
  Heart2_Filled_Stroke2_Corner0_Rounded as Liked,
  Heart2_Stroke2_Corner0_Rounded as Like,
} from '#/components/icons/Heart2'
import {Repost_Stroke2_Corner2_Rounded as Repost} from '#/components/icons/Repost'
import {
  PostControlButton,
  PostControlButtonIcon,
} from '#/components/PostControls/PostControlButton'
import {Text} from '#/components/Typography'
import {type app} from '#/lexicons'
import {useCardTime} from './CardActions'

const ICON_SLOP = {top: 10, bottom: 10, left: 6, right: 0}

/**
 * The card's time and actions for a preview card: like, repost and bookmark
 * toggle on screen and update the counts, but nothing is written and nothing
 * links anywhere.
 */
export function PreviewCardActions({
  post,
  createdAt,
}: {
  post: app.bsky.feed.defs.PostView
  createdAt: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const time = useCardTime(createdAt)
  const [liked, setLiked] = useState(false)
  const [reposted, setReposted] = useState(false)
  const [saved, setSaved] = useState(false)

  const countStyle = [
    a.text_sm,
    t.atoms.text_contrast_medium,
    {fontVariant: ['tabular-nums' as const]},
  ]
  const count = (testID: string, value: number) => (
    <View
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        a.pr_sm,
        {minHeight: 24, minWidth: 16, justifyContent: 'center'},
      ]}>
      <Text testID={testID} style={countStyle}>
        {value}
      </Text>
    </View>
  )

  return (
    <View
      testID="newsCardActions"
      pointerEvents="box-none"
      style={[a.flex_row, a.align_center, a.justify_between, a.gap_sm]}>
      <View pointerEvents="none" style={{flexShrink: 0}}>
        <Text
          testID="newsCardTime"
          title={time.full}
          numberOfLines={1}
          style={[
            a.text_sm,
            t.atoms.text_contrast_medium,
            {fontVariant: ['tabular-nums']},
          ]}>
          {time.label}
        </Text>
      </View>
      <View
        pointerEvents="box-none"
        style={[a.flex_row, a.align_center, web({zIndex: 2})]}>
        <PostControlButton
          testID="newsCardRepost"
          active={reposted}
          activeColor={t.palette.positive_500}
          label={
            reposted
              ? l`Undo repost`
              : l({message: 'Repost', context: 'action'})
          }
          accessibilityState={{selected: reposted}}
          hitSlop={ICON_SLOP}
          onPress={() => setReposted(!reposted)}>
          <PostControlButtonIcon icon={Repost} />
        </PostControlButton>
        {count(
          'newsCardRepostCount',
          (post.repostCount ?? 0) + (post.quoteCount ?? 0) + (reposted ? 1 : 0),
        )}
        <PostControlButton
          testID="newsCardLike"
          active={liked}
          activeColor={t.palette.pink}
          label={liked ? l`Unlike` : l`Like`}
          accessibilityState={{selected: liked}}
          hitSlop={ICON_SLOP}
          onPress={() => setLiked(!liked)}>
          <PostControlButtonIcon icon={liked ? Liked : Like} />
        </PostControlButton>
        {count('newsCardLikeCount', (post.likeCount ?? 0) + (liked ? 1 : 0))}
        <PostControlButton
          testID="newsCardBookmark"
          active={saved}
          activeColor={t.palette.primary_500}
          label={saved ? l`Remove from saved posts` : l`Add to saved posts`}
          accessibilityState={{selected: saved}}
          hitSlop={ICON_SLOP}
          onPress={() => setSaved(!saved)}>
          <PostControlButtonIcon icon={saved ? Bookmarked : Bookmark} />
        </PostControlButton>
      </View>
    </View>
  )
}
