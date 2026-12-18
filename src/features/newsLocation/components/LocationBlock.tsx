import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {useNewsLocation} from '..'
import {
  FinePrint,
  LocationDetails,
  PrivacyNote,
  ShareButton,
  TownsCredit,
  useLocationCopy,
} from './parts'

/**
 * "Your location" in Settings and "What's in your news", in place of the old
 * "Where do you live?": what was shared, as specifically as the town list
 * allows, with Remove; or a way to share it, and what went wrong if it did.
 * Hidden where the browser cannot give a location at all.
 */
export function LocationBlock({
  announce,
}: {
  /** Says what a change did, for screen readers and the page's toast. */
  announce?: (message: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const copy = useLocationCopy()
  const {location, share, remove} = useNewsLocation()
  if (location.status === 'unsupported') return null

  const onRemove = () => {
    remove()
    announce?.(l`Location removed`)
  }
  const onShare = () => {
    void share()
  }

  return (
    <View
      testID="newsPrefs-location"
      role="group"
      aria-label={l`Your location`}
      style={[a.gap_md]}>
      <View style={[a.flex_row, a.align_start, a.justify_between, a.gap_md]}>
        <View style={[a.flex_1, a.gap_xs]}>
          <Text
            accessibilityRole="header"
            style={[
              a.text_xl,
              a.font_bold,
              a.leading_tight,
              t.atoms.text,
              {letterSpacing: -0.2},
            ]}>
            {l`Your location`}
          </Text>
          <Text
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {l`For your weather, and to suggest news from near you.`}
          </Text>
        </View>
        {location.status === 'shared' && (
          <Button
            testID="newsPrefs-location-remove"
            label={l`Remove your location`}
            size="small"
            color="secondary"
            onPress={onRemove}>
            <ButtonText>{l`Remove`}</ButtonText>
          </Button>
        )}
      </View>

      {location.status === 'shared' ? (
        <>
          <LocationDetails
            testID="newsPrefs-location-details"
            location={location.location}
          />
          <PrivacyNote text={copy.promise} />
          <TownsCredit />
        </>
      ) : (
        <>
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
          <View style={[a.flex_row]}>
            <ShareButton
              testID="newsPrefs-location-share"
              asking={location.status === 'asking'}
              onPress={onShare}
            />
          </View>
          {location.status === 'none' && location.note && (
            <FinePrint
              tone={
                location.note === 'noAnswer' || location.note === 'unavailable'
                  ? 'warning'
                  : 'muted'
              }>
              {copy.note(location.note)}
            </FinePrint>
          )}
          <PrivacyNote text={copy.promise} />
        </>
      )}
    </View>
  )
}
