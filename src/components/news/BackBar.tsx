import {View} from 'react-native'

import {atoms as a, useGutters} from '#/alf'
import * as Layout from '#/components/Layout'
import {SectionColumn} from '#/components/news/section'

/**
 * The slim bar with a back button at the top of a news page one level down,
 * such as a story, an article or a video. The bar spans the page like any
 * header, but its back button and title sit in the page column every news
 * page shares, so they line up with the content below.
 */
export function BackBar({title}: {title: string}) {
  const {paddingLeft, paddingRight} = useGutters([0, 'base'])
  return (
    <Layout.Header.Outer>
      <View
        style={[
          a.flex_1,
          {marginLeft: -paddingLeft, marginRight: -paddingRight},
        ]}>
        <SectionColumn>
          <View style={[a.flex_row, a.align_center, a.gap_sm]}>
            <Layout.Header.BackButton />
            <Layout.Header.Content>
              <Layout.Header.TitleText>{title}</Layout.Header.TitleText>
            </Layout.Header.Content>
            <Layout.Header.Slot />
          </View>
        </SectionColumn>
      </View>
    </Layout.Header.Outer>
  )
}
