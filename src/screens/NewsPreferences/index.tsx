import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a} from '#/alf'
import * as Layout from '#/components/Layout'
import {PageHeader} from '#/components/news/PageHeader'
import {SectionStack, useNewsSurfaces} from '#/components/news/section'
import {useNewsPreferences} from '#/features/newsPreferences'
import {PreferencesForm} from '#/features/newsPreferences/components/PreferencesForm'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'NewsPreferences'>

/** The form's widest, so its chips and fields keep a readable line. */
const FORM_MAX_WIDTH = 760

/**
 * Edit News Preferences, one level down from You: the same questions as the
 * first run and the sheet on Today, then Moderation, the reader's muted and
 * blocked accounts in Mu Social. Each change saves at once.
 */
export function NewsPreferencesScreen({}: Props) {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {preferences, update} = useNewsPreferences()
  useSetTitle(l`Edit News Preferences`)
  return (
    <Layout.Screen
      testID="newsPreferencesScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID="newsPreferencesScreen-sections">
          <PageHeader
            back={{
              to: '/you',
              label: l`Back to You`,
              text: l({
                message: 'You',
                context: "news app: the reader's own page",
              }),
            }}
            title={l`Edit News Preferences`}
            description={l`What Today, News and Videos show you, and whose stories come first. Changes save as you make them.`}
          />
          <View style={[a.w_full, {maxWidth: FORM_MAX_WIDTH}]}>
            <PreferencesForm
              preferences={preferences}
              update={update}
              answered={{
                topics: preferences.topics.length > 0,
              }}
              moderation
            />
          </View>
        </SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}
