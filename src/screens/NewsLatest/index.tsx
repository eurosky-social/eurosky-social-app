import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {NewsStories} from '#/screens/NewsHome/Stories'
import * as Layout from '#/components/Layout'

/** Every publisher's stories, newest first: no ranking and no recommendations. */
export function NewsLatestScreen() {
  const {t: l} = useLingui()
  /* The same name as the navigation item that opens it. */
  const title = l({
    message: 'Latest',
    context: 'news app navigation: all news, latest first',
  })
  useSetTitle(title)
  return (
    <Layout.Screen testID="newsLatestScreen" noCenterBorders>
      <NewsStories
        mode="latest"
        header={{
          title,
          description: l`Every story from the publications on Mu News, newest first.`,
        }}
      />
    </Layout.Screen>
  )
}
