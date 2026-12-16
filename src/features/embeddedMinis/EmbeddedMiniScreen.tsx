import {useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useBreakpoints} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {ArrowRotateClockwise_Stroke2_Corner0_Rounded as ReloadIcon} from '#/components/icons/ArrowRotate'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as LeaveIcon} from '#/components/icons/SquareArrowTopRight'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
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
 * itself in a frame (`EmbeddedFrame`). The header's button opens the mini at
 * its own address, in a new tab; the other loads the frame afresh. Web only, in the experimental web build
 * (`config.ts`).
 */
function EmbeddedMiniScreen({id, name}: {id: EmbeddedMiniId; name: string}) {
  const mini = EMBEDDED_MINIS[id]
  const openLink = useOpenLink()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const [loading, setLoading] = useState(true)
  /*
   * Bumped by the reload button, so the frame mounts afresh. A frame gives
   * no sign that its page failed to load, so reloading is left to the
   * person rather than offered on an error that is never seen.
   */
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
        <View style={[a.flex_row, a.gap_xs]}>
          <Button
            testID="embeddedMiniReloadBtn"
            label={l`Reload ${name}`}
            size="small"
            color="secondary"
            shape="round"
            onPress={() => {
              setLoading(true)
              setAttempt(n => n + 1)
            }}>
            <ButtonIcon icon={ReloadIcon} />
          </Button>
          <Button
            testID="embeddedMiniOpenOutsideBtn"
            label={l`Open ${name} in a new tab`}
            size="small"
            color="secondary"
            shape="round"
            onPress={() => void openLink(mini.url, true)}>
            <ButtonIcon icon={LeaveIcon} />
          </Button>
        </View>
      </Layout.Header.Outer>
      <Layout.Center style={[a.flex_1]}>
        <View style={[a.flex_1, {height}]}>
          <EmbeddedFrame
            key={attempt}
            mini={mini}
            title={name}
            height={height}
            onLoad={() => setLoading(false)}
          />
          {loading ? (
            <View
              pointerEvents="none"
              style={[a.absolute, a.inset_0, a.align_center, a.pt_5xl]}>
              <Loader size="lg" />
            </View>
          ) : null}
        </View>
      </Layout.Center>
    </Layout.Screen>
  )
}
