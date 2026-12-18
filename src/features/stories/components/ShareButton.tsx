import {Trans, useLingui} from '@lingui/react/macro'

import {shareUrl} from '#/lib/sharing'
import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowShareRight_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/ArrowShareRight'
import {IS_WEB} from '#/env'
import {shareableUrl} from '../links'

/**
 * Hands the link to the system share sheet: the browser's where it has one
 * (phones, Safari), else the platform's, else copies it with a toast. Shares
 * a link only: the news app creates no Bluesky post.
 */
async function shareLink(url: string, title: string) {
  if (IS_WEB && typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({url, title})
      return
    } catch (error) {
      /* The reader closed the sheet: nothing to do. */
      if (error instanceof Error && error.name === 'AbortError') return
    }
  }
  await shareUrl(url)
}

/** "Share story" or "Share article": shares the page's own news link. */
export function ShareButton({
  kind,
  href,
  title,
  prominent = false,
}: {
  kind: 'story' | 'article'
  /** The page's in-app address, e.g. `/stories/abc`. */
  href: string
  /** What the share sheet shows beside the link. */
  title: string
  /** A primary, large button: the page's main call to action. */
  prominent?: boolean
}) {
  const {t: l} = useLingui()
  return (
    <Button
      testID={kind === 'story' ? 'shareStory' : 'shareArticle'}
      label={kind === 'story' ? l`Share this story` : l`Share this article`}
      color={prominent ? 'primary' : 'secondary'}
      size={prominent ? 'large' : 'small'}
      style={[a.self_start]}
      onPress={() => void shareLink(shareableUrl(href), title)}>
      <ButtonIcon icon={ShareIcon} />
      <ButtonText>
        {kind === 'story' ? (
          <Trans>Share story</Trans>
        ) : (
          <Trans>Share article</Trans>
        )}
      </ButtonText>
    </Button>
  )
}
