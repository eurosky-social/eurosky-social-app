import {useEffect, useState} from 'react'
import {View} from 'react-native'
import Svg, {Circle, Path, Rect} from 'react-native-svg'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Lock_Stroke2_Corner2_Rounded as LockIcon} from '#/components/icons/Lock'
import {PinLocation_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/PinLocation'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {regionName} from '#/features/stories/components/StoryStats'
import {loadTowns, type NamedPlace, namePlace} from '../towns'
import {type NoLocationNote, type SharedLocation} from '../types'

/**
 * The words the location pieces share, for a browser or a phone: the same
 * promise wherever it is asked (Barry, 2026-12-18).
 */
export function useLocationCopy() {
  const {t: l} = useLingui()
  return {
    title: l`Weather and news from where you are`,
    body: l`Share your location to see your local weather and get your country suggested for local news.`,
    promise: IS_WEB
      ? l`Your exact location stays in this browser. It’s never saved to your account or shared.`
      : l`Your exact location stays on this phone. It’s never saved to your account or shared.`,
    share: l`Share my location`,
    sharing: l`Finding you…`,
    notNow: l`Not now`,
    asksNext: IS_WEB
      ? l`Your browser will ask next.`
      : l`Your phone will ask next.`,
    blocked: IS_WEB
      ? l`Location is blocked for Mu News in this browser.`
      : l`Location is turned off for Mu News on this phone.`,
    allowSteps: IS_WEB
      ? l`To share it, click the icon at the left of the address bar, set Location to Allow, then reload the page.`
      : l`To share it, open your phone’s Settings, find Mu News, and allow Location.`,
    note: (note: NoLocationNote) => {
      switch (note) {
        case 'noAnswer':
          return l`We couldn’t get your location. Try again, or skip this for now.`
        case 'unavailable':
          return l`Your device couldn’t find where you are. Check that location services are on, then try again.`
        case 'turnedOff':
          return IS_WEB
            ? l`Location is off in your browser, so we forgot the location you shared.`
            : l`Location is off on your phone, so we forgot the location you shared.`
        case 'removed':
          return IS_WEB
            ? l`Your browser still lets Mu News ask. To stop that, change it in your browser’s site settings.`
            : l`Your phone still lets Mu News ask. To stop that, change it in your phone’s settings.`
      }
    },
  }
}

/** The privacy promise, set apart in the accent with a lock. */
export function PrivacyNote({text}: {text: string}) {
  const surfaces = useNewsSurfaces()
  return (
    <View
      style={[
        a.flex_row,
        a.align_start,
        a.gap_sm,
        a.rounded_md,
        {
          paddingVertical: 10,
          paddingHorizontal: 12,
          backgroundColor: surfaces.accent.surface,
        },
      ]}>
      <View style={{paddingTop: 1}}>
        <LockIcon size="sm" fill={surfaces.accent.body} />
      </View>
      <Text
        style={[
          a.flex_1,
          a.text_sm,
          a.font_medium,
          a.leading_snug,
          {color: surfaces.accent.body},
        ]}>
        {text}
      </Text>
    </View>
  )
}

/** A short line under the buttons or the details, in a quieter colour. */
export function FinePrint({
  children,
  tone = 'muted',
}: {
  children: string
  /** `warning` for something that went wrong. */
  tone?: 'muted' | 'warning'
}) {
  const t = useTheme()
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={[
        a.text_sm,
        a.leading_snug,
        tone === 'warning'
          ? {color: t.palette.negative_600}
          : t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}

/**
 * A browser window with a pin and a lock: where you are, kept in the
 * browser. Decorative.
 */
export function LocationArt({width = 132}: {width?: number}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  const line = t.palette.contrast_200
  const ink = t.palette.primary_500
  const tint = surfaces.accent.surface
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Svg width={width} height={(width * 84) / 132} viewBox="0 0 132 84">
        <Rect
          x={2}
          y={2}
          width={128}
          height={80}
          rx={12}
          fill="none"
          stroke={line}
          strokeWidth={2}
        />
        <Path d="M2 18h128" stroke={line} strokeWidth={2} />
        <Circle cx={14} cy={10} r={2.5} fill={line} />
        <Circle cx={23} cy={10} r={2.5} fill={line} />
        <Circle cx={32} cy={10} r={2.5} fill={line} />
        <Circle cx={66} cy={50} r={22} fill={tint} />
        <Path
          d="M66 64s-11-9.6-11-17.6a11 11 0 0 1 22 0C77 54.4 66 64 66 64Z"
          fill={ink}
        />
        <Circle cx={66} cy={46} r={4} fill={tint} />
        <Rect x={98} y={52} width={20} height={16} rx={4} fill={ink} />
        <Path
          d="M102 52v-4a6 6 0 0 1 12 0v4"
          fill="none"
          stroke={ink}
          strokeWidth={3}
        />
      </Svg>
    </View>
  )
}

/**
 * The town list's name for a shared location, once the list has loaded.
 * Undefined while it loads; empty when it would not load.
 */
export function useNamedPlace(
  location: SharedLocation,
): NamedPlace | undefined {
  const [named, setNamed] = useState<{
    key: string
    place: NamedPlace
  }>()
  const key = `${location.lat},${location.lon}`
  useEffect(() => {
    let live = true
    void loadTowns()
      .then(towns => namePlace(towns, location.lat, location.lon))
      .catch(() => ({}))
      .then(place => {
        if (live) setNamed({key, place})
      })
    return () => {
      live = false
    }
  }, [key, location.lat, location.lon])
  return named?.key === key ? named.place : undefined
}

/**
 * A shared location as specifically as the town list allows: the nearest
 * town, its region and country, then the coordinates and how accurate they
 * are, and when it was shared and last found again.
 */
export function LocationDetails({
  location,
  testID,
}: {
  location: SharedLocation
  testID?: string
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  const named = useNamedPlace(location)
  const country = named?.country ?? location.country
  const countryName = country
    ? regionName(country.toUpperCase(), i18n.locale)
    : undefined

  const heading = (() => {
    if (!named) return l`Finding the nearest town…`
    if (named.town) {
      const place = [named.town.name, named.town.region, countryName]
        .filter(Boolean)
        .join(', ')
      return l({
        message: `Near ${place}`,
        comment: 'The reader’s shared location: nearest town, region, country',
      })
    }
    return countryName
      ? l({
          message: `In ${countryName}`,
          comment: 'The reader’s shared location',
        })
      : l`Your shared position`
  })()

  const degrees = (value: number) =>
    i18n.number(Math.abs(value), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  const lat = degrees(location.lat)
  const lon = degrees(location.lon)
  const ns =
    location.lat >= 0
      ? l({message: 'N', context: 'compass: north, after a latitude'})
      : l({message: 'S', context: 'compass: south, after a latitude'})
  const ew =
    location.lon >= 0
      ? l({message: 'E', context: 'compass: east, after a longitude'})
      : l({message: 'W', context: 'compass: west, after a longitude'})
  const coordinates = l`${lat}° ${ns}, ${lon}° ${ew}`
  const accuracy = location.accuracy
    ? l`accurate to about ${distance(location.accuracy, i18n.number.bind(i18n))}`
    : undefined

  const day = (ms: number) => i18n.date(new Date(ms), {dateStyle: 'long'})
  const time = (ms: number) => i18n.date(new Date(ms), {timeStyle: 'short'})
  const sharedDay = day(location.sharedAt)
  const sharedTime = time(location.sharedAt)
  const updatedTime = time(location.updatedAt)
  const updatedToday =
    new Date(location.updatedAt).toDateString() === new Date().toDateString()
  const updatedDay = day(location.updatedAt)
  const updated =
    location.updatedAt - location.sharedAt < 60 * 1000
      ? undefined
      : updatedToday
        ? l`Updated today at ${updatedTime}`
        : l`Updated ${updatedDay} at ${updatedTime}`

  const small = [a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]
  return (
    <View testID={testID} style={[a.flex_row, a.align_start, a.gap_sm]}>
      <View style={{paddingTop: 2}}>
        <PinIcon size="md" fill={surfaces.accent.meta} />
      </View>
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text
          accessibilityLiveRegion="polite"
          style={[a.text_md, a.font_semi_bold, a.leading_snug, t.atoms.text]}>
          {heading}
        </Text>
        <Text style={small}>
          {accuracy ? `${coordinates} · ${accuracy}` : coordinates}
        </Text>
        <Text style={small}>{l`Shared ${sharedDay} at ${sharedTime}`}</Text>
        {updated && <Text style={small}>{updated}</Text>}
      </View>
    </View>
  )
}

/** A distance in metres, rounded as a person would say it. */
function distance(
  metres: number,
  number: (value: number, format: Intl.NumberFormatOptions) => string,
) {
  if (metres >= 1000) {
    return number(metres / 1000, {
      style: 'unit',
      unit: 'kilometer',
      maximumFractionDigits: metres < 10000 ? 1 : 0,
    })
  }
  const step = metres < 100 ? 10 : 100
  return number(Math.max(step, Math.round(metres / step) * step), {
    style: 'unit',
    unit: 'meter',
  })
}

/**
 * "Share my location": the only thing that makes the browser or phone ask.
 * Shows that it is working while the question is open.
 */
export function ShareButton({
  testID,
  asking,
  onPress,
  size = 'large',
  color = 'primary',
}: {
  testID: string
  asking: boolean
  onPress: () => void
  size?: 'small' | 'large'
  color?: 'primary' | 'primary_subtle'
}) {
  const copy = useLocationCopy()
  return (
    <Button
      testID={testID}
      label={copy.share}
      size={size}
      color={color}
      disabled={asking}
      onPress={onPress}>
      <ButtonIcon icon={PinIcon} />
      <ButtonText>{asking ? copy.sharing : copy.share}</ButtonText>
    </Button>
  )
}

/** The credit the town list's licence asks for (GeoNames, CC BY 4.0). */
export function TownsCredit() {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <Text style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_low]}>
      {l`Town names from GeoNames (geonames.org), CC BY 4.0.`}
    </Text>
  )
}
