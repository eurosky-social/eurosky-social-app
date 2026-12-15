import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as LeaveIcon} from '#/components/icons/SquareArrowTopRight'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {usePolicyAgreement} from '#/components/PolicyUpdateBanner/agreement'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {AgreeFirst} from './AgreeFirst'
import {EMBEDDED_MINIS, type EmbeddedMiniId} from './config'
import {EmbeddedFrame} from './EmbeddedFrame'

/** The header's height on the web, which the frame leaves room for. */
const HEADER_HEIGHT = 52
/** The bottom bar's height on a narrow web page. */
const BOTTOM_BAR_HEIGHT = 58

/** Journeys, the public transport planner, as a screen. */
export function JourneysScreen({}: NativeStackScreenProps<
  CommonNavigatorParams,
  'Journeys'
>) {
  return <EmbeddedMiniScreen id="journeys" name="Journeys" />
}

/** Weather, the forecast for any town, as a screen. */
export function WeatherScreen({}: NativeStackScreenProps<
  CommonNavigatorParams,
  'Weather'
>) {
  const {t: l} = useLingui()
  return <EmbeddedMiniScreen id="weather" name={l`Weather`} />
}

/**
 * An embedded mini as a screen: the app's header, and under it the mini
 * itself (`EmbeddedFrame`: a frame on the web, a WebView on a phone). The
 * header's button opens the mini at its own address, in a new tab on the web
 * and in the in-app browser on a phone. Until the new Privacy Policy covers
 * the person, they are asked to agree before either of the two opens.
 */
function EmbeddedMiniScreen({id, name}: {id: EmbeddedMiniId; name: string}) {
  const mini = EMBEDDED_MINIS[id]
  const openLink = useOpenLink()
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const {needed: mustAgree, agree} = usePolicyAgreement()
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  // Bumped by "Try again", so the frame mounts afresh.
  const [attempt, setAttempt] = useState(0)
  /*
   * The mini scrolls inside its frame, so the frame takes exactly the
   * room under the header (and above the bottom bar on a narrow page).
   */
  const height = `calc(100dvh - ${
    HEADER_HEIGHT + (gtMobile ? 0 : BOTTOM_BAR_HEIGHT)
  }px)`

  return (
    <Layout.Screen testID={`embeddedMiniScreen-${id}`}>
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>{name}</Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot>
          {mustAgree ? null : (
            <Button
              testID="embeddedMiniOpenOutsideBtn"
              label={
                IS_WEB
                  ? l`Open ${name} in a new tab`
                  : l`Open ${name} in a browser`
              }
              size="small"
              color="secondary"
              shape="round"
              onPress={() => void openLink(mini.url, true)}>
              <ButtonIcon icon={LeaveIcon} />
            </Button>
          )}
        </Layout.Header.Slot>
      </Layout.Header.Outer>
      <Layout.Center style={[a.flex_1]}>
        {mustAgree ? (
          <AgreeFirst name={name} onAgree={agree} />
        ) : state === 'error' ? (
          <View style={[a.p_2xl, a.gap_md, a.align_center]}>
            <Text
              style={[
                a.text_md,
                a.text_center,
                a.leading_snug,
                t.atoms.text_contrast_medium,
              ]}>
              <Trans>{name} could not be loaded.</Trans>
            </Text>
            <Button
              label={l`Try again`}
              size="small"
              color="secondary"
              onPress={() => {
                setState('loading')
                setAttempt(n => n + 1)
              }}>
              <ButtonText>
                <Trans>Try again</Trans>
              </ButtonText>
            </Button>
          </View>
        ) : (
          <View style={[a.flex_1, IS_WEB && {height}]}>
            <EmbeddedFrame
              key={attempt}
              mini={mini}
              title={name}
              height={height}
              onLoad={() => setState('ready')}
              onError={() => setState('error')}
            />
            {state === 'loading' ? (
              <View
                pointerEvents="none"
                style={[a.absolute, a.inset_0, a.align_center, a.pt_5xl]}>
                <Loader size="lg" />
              </View>
            ) : null}
          </View>
        )}
      </Layout.Center>
    </Layout.Screen>
  )
}
