import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {useNewsPreferences} from '#/features/newsPreferences'
import {PreferencesForm} from '#/features/newsPreferences/components/PreferencesForm'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'TodaySettings'>

/**
 * The reader's news preferences in Settings: the same questions as the
 * first run and the sheet on Today. Each change saves at once.
 */
export function TodaySettingsScreen({}: Props) {
  const t = useTheme()
  const {t: l} = useLingui()
  useSetTitle(l`What’s in your Today`)
  const surfaces = useNewsSurfaces()
  const {preferences, update} = useNewsPreferences()
  return (
    <Layout.Screen
      testID="todaySettingsScreen"
      style={{backgroundColor: surfaces.page}}>
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            {l`What’s in your Today`}
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content style={{backgroundColor: surfaces.page}}>
        <View
          style={[
            a.w_full,
            a.self_center,
            a.px_lg,
            a.py_xl,
            a.gap_md,
            {maxWidth: 760},
          ]}>
          <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
            {l`Today is your daily news page. These choices decide its sections and whose stories come first. Changes save as you make them.`}
          </Text>
          <PreferencesForm
            preferences={preferences}
            update={update}
            answered={{
              topics: preferences.topics.length > 0,
            }}
          />
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}
