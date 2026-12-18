import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {useNewsLocation} from '#/features/newsLocation'
import {
  FinePrint,
  LocationArt,
  LocationDetails,
  PrivacyNote,
  ShareButton,
  TownsCredit,
  useLocationCopy,
} from '#/features/newsLocation/components/parts'
import {usePlaceNames} from '#/features/newsPreferences/names'
import {StepHeader} from './StepHeader'

/**
 * Setup's first step (Barry, 2026-12-18): why we would like the reader's
 * location and the promise that it stays on their device, before the
 * browser or phone asks. "Share my location" is the only thing that makes it
 * ask; "Not now" moves on. Once shared, what was found, and the country it
 * will suggest on the next step, unless the reader already follows it.
 */
export function LocationStep({
  places = [],
  onNotNow,
}: {
  /** The places the reader follows already. */
  places?: readonly string[]
  onNotNow: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const surfaces = useNewsSurfaces()
  const copy = useLocationCopy()
  const {placeName} = usePlaceNames()
  const {location, country, share} = useNewsLocation()
  const asking = location.status === 'asking'

  const problem =
    location.status === 'none' &&
    (location.note === 'noAnswer' || location.note === 'unavailable')
      ? copy.note(location.note)
      : undefined

  return (
    <View testID="todaySetupLocation" style={[a.gap_xl, {maxWidth: 640}]}>
      <LocationArt width={gtMobile ? 160 : 132} />
      <StepHeader title={copy.title} lead={copy.body} />

      {location.status === 'shared' ? (
        <View
          style={[
            a.gap_md,
            gtMobile ? a.p_xl : a.p_lg,
            {backgroundColor: surfaces.card, borderRadius: 22},
          ]}>
          <LocationDetails
            testID="todaySetupLocationDetails"
            location={location.location}
          />
          <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
            {!country
              ? l`We couldn’t tell the country from here, so pick your places on the next step.`
              : places.includes(country)
                ? l`${placeName(country)} is already one of your places.`
                : l`We’ll suggest ${placeName(country)} on the next step.`}
          </Text>
          <TownsCredit />
        </View>
      ) : (
        <View style={[a.gap_md]}>
          {location.status === 'blocked' && (
            <View style={[a.gap_xs]}>
              <Text
                style={[
                  a.text_md,
                  a.font_semi_bold,
                  a.leading_snug,
                  t.atoms.text,
                ]}>
                {location.turnedOff ? copy.note('turnedOff') : copy.blocked}
              </Text>
              <FinePrint>{copy.allowSteps}</FinePrint>
            </View>
          )}
          <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
            <ShareButton
              testID="todaySetupLocationShare"
              asking={asking}
              onPress={() => void share()}
            />
            <Button
              testID="todaySetupLocationNotNow"
              label={copy.notNow}
              size="large"
              color="secondary"
              disabled={asking}
              onPress={onNotNow}>
              <ButtonText>{copy.notNow}</ButtonText>
            </Button>
          </View>
          {problem ? (
            <FinePrint tone="warning">{problem}</FinePrint>
          ) : location.status !== 'blocked' ? (
            <FinePrint>{copy.asksNext}</FinePrint>
          ) : null}
        </View>
      )}
      <PrivacyNote text={copy.promise} />
    </View>
  )
}
