import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {FollowingNews} from '#/screens/NewsHome/Following'
import * as Layout from '#/components/Layout'

/** Stories from the publishers you follow: Top stories, then Latest. */
export function NewsFollowingScreen() {
  const {t: l} = useLingui()
  const title = l`Following`
  useSetTitle(title)
  return (
    <Layout.Screen testID="newsFollowingScreen" noCenterBorders>
      <FollowingNews
        header={{
          title,
          description: l`Stories from the publications you follow: the top stories first, then the latest.`,
        }}
      />
    </Layout.Screen>
  )
}
