import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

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
import {VIEWPORT_HEIGHT} from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {
  MinisStageSheet,
  STAGE_HEADER_HEIGHT,
  useMinisStage,
} from '#/features/tiles/components/MinisStage'
import {OfficialMiniIcon} from '#/features/tiles/components/OfficialMinis'
import {PinMiniButton} from '#/features/tiles/components/PinMiniButton'
import {type AppMini, listedOfficialMinis} from '#/features/tiles/official'
import {officialPinKey} from '#/features/tiles/officialAdded'
import {EMBEDDED_MINIS, type EmbeddedMiniId} from './config'
import {EmbeddedFrame} from './EmbeddedFrame'

/** The header's height on the web, which the frame leaves room for. */
const HEADER_HEIGHT = 52
/** The stage's header and the edge under it, which the frame leaves room for. */
const STAGE_CHROME_HEIGHT = STAGE_HEADER_HEIGHT + 2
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
  const stage = useMinisStage()
  const official = listedOfficialMinis().find(
    (m): m is AppMini => m.kind !== 'tile' && m.id === id,
  )
  const height = `calc(${VIEWPORT_HEIGHT} - ${
    stage
      ? STAGE_CHROME_HEIGHT
      : HEADER_HEIGHT + (gtMobile ? 0 : BOTTOM_BAR_HEIGHT)
  }px)`
  const reload = () => {
    setLoading(true)
    setAttempt(n => n + 1)
  }
  const frame = (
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
  )

  /*
   * EUROSKY: in the tabbed shell the mini is on the stage (`MinisStage`):
   * the whole area beside the side menu, with no right column.
   */
  if (stage) {
    let host = ''
    try {
      host = new URL(mini.url).host
    } catch {}
    return (
      <Layout.Screen testID={`embeddedMiniScreen-${id}`} noCenterBorders>
        <MinisStageSheet
          testID="embeddedMiniStage"
          icon={
            official ? <OfficialMiniIcon mini={official} size={36} /> : null
          }
          title={name}
          bylineText={
            host ? (
              <Trans>mu official · {host}</Trans>
            ) : (
              <Trans>mu official</Trans>
            )
          }
          actions={
            <>
              {official ? (
                <PinMiniButton
                  pinKey={officialPinKey(official.id)}
                  name={name}
                />
              ) : null}
              <Button
                testID="embeddedMiniReloadBtn"
                label={l`Reload ${name}`}
                size="small"
                color="secondary"
                shape="round"
                onPress={reload}>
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
            </>
          }>
          {frame}
        </MinisStageSheet>
      </Layout.Screen>
    )
  }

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
            onPress={reload}>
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
      <Layout.Center style={[a.flex_1]}>{frame}</Layout.Center>
    </Layout.Screen>
  )
}
