import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Headphones_Stroke2_Corner0_Rounded as HeadphonesIcon} from '#/components/icons/Headphones'
import * as Layout from '#/components/Layout'
import {Text} from '#/components/Typography'
import {updateSettings, usePodcastSettings} from '../library'

/**
 * Asks once before anything is loaded from a podcast publisher. Episodes and
 * covers come straight from publishers' servers, which is how podcasts work
 * and also means those servers see the listener's connection, so the listener
 * is told first, as with the app's other outside players.
 */
export function ConsentGate({children}: {children: React.ReactNode}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {consented} = usePodcastSettings()

  if (consented) return children

  return (
    <Layout.Screen testID="podcastsConsentScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Podcasts</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <View style={[a.gap_lg, a.px_xl, a.py_2xl]}>
          <HeadphonesIcon size="xl" fill={t.palette.primary_500} />
          <Text style={[a.text_2xl, a.font_bold, a.leading_snug]}>
            <Trans>Before you listen</Trans>
          </Text>
          <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
            <Trans>
              Podcasts are played straight from their publishers. When you open
              a show or play an episode, your device connects to the publisher’s
              servers, which see your IP address as they would from any podcast
              app.
            </Trans>
          </Text>
          <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
            <Trans>
              Publishers may put their own adverts in episodes. mu adds none.
              What you have listened to is kept on this device. When you are
              signed in, the shows you follow are saved privately to your
              account.
            </Trans>
          </Text>
          <Button
            label={l`Continue to podcasts`}
            size="large"
            color="primary"
            onPress={() => updateSettings({consented: true})}>
            <ButtonText>
              <Trans>Continue</Trans>
            </ButtonText>
          </Button>
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}
