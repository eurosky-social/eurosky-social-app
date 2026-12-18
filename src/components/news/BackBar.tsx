import {View} from 'react-native'

import {atoms as a, useBreakpoints} from '#/alf'
import {BackButton} from '#/components/news/BackButton'
import {DATE_LINE_HEIGHT, pageTopSpace} from '#/components/news/PageHeader'

/**
 * The top of a reading page (a story, an article, a video): only a button
 * back to wherever the reader came from. The page's headline is its title,
 * so there is no header to repeat it. The button sits where a main page's
 * date line does, so it never moves between pages. Put it first inside the
 * page column.
 */
export function BackBar() {
  const {gtMobile} = useBreakpoints()
  return (
    <View
      style={[
        a.justify_center,
        {
          height: DATE_LINE_HEIGHT,
          marginTop: pageTopSpace(gtMobile),
          marginBottom: gtMobile ? 32 : 20,
        },
      ]}>
      <BackButton testID="newsBackBar" />
    </View>
  )
}
