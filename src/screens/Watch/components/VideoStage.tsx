import {useState} from 'react'
import {View} from 'react-native'

import {parseEmbedPlayerFromUrl} from '#/lib/strings/embed-player'
import {type Shadow} from '#/state/cache/types'
import {atoms as a, useTheme} from '#/alf'
import {ExternalPlayer} from '#/components/Post/Embed/ExternalEmbed/ExternalPlayer'
import {VideoEmbed} from '#/components/Post/Embed/VideoEmbed'
import {youTubeLink} from '#/features/watch/videos'
import {type app} from '#/lexicons'
import {parseEmbed} from '#/types/bsky/post'

/** The stage's shape: every video plays in the same 16:9 frame. */
const STAGE = 16 / 9

/** The uploaded video a post carries, if any. */
function uploadOf(post: app.bsky.feed.defs.PostView) {
  const embed = parseEmbed(post.embed)
  const media = embed.type === 'post_with_media' ? embed.media : embed
  return media.type === 'video' ? media.view : undefined
}

/**
 * The video page's player, like YouTube's: a black 16:9 stage the width of
 * the main column. A square or tall upload sits centred in it at its own
 * shape; a YouTube link plays in the privacy-enhanced player after the
 * reader's consent, as posts do. Nothing plays until the reader presses
 * play.
 */
export function VideoStage({
  post,
}: {
  post: Shadow<app.bsky.feed.defs.PostView>
}) {
  const t = useTheme()
  const [width, setWidth] = useState(0)
  const upload = uploadOf(post)
  const youTube = upload ? undefined : youTubeLink(post)
  const params = youTube ? parseEmbedPlayerFromUrl(youTube.link.uri) : undefined

  if (youTube && params) {
    return (
      <View
        testID="watchVideoStage"
        style={[a.w_full, a.rounded_md, a.overflow_hidden]}>
        <ExternalPlayer link={youTube.link} params={params} post={post} />
      </View>
    )
  }
  if (!upload) return null

  const dims = upload.aspectRatio
  const ratio = dims && dims.height > 0 ? dims.width / dims.height : STAGE
  const height = width / STAGE
  const videoWidth = ratio >= STAGE ? width : height * ratio
  return (
    <View
      testID="watchVideoStage"
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={[
        a.w_full,
        a.rounded_md,
        a.overflow_hidden,
        a.align_center,
        a.justify_center,
        {aspectRatio: STAGE, backgroundColor: t.palette.black},
      ]}>
      {width > 0 && (
        <View style={{width: videoWidth}}>
          <VideoEmbed embed={upload} post={post} />
        </View>
      )}
    </View>
  )
}
