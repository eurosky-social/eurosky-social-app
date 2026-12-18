import {View} from 'react-native'
import Svg, {Circle, Path} from 'react-native-svg'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
// HOOK(weather, EUR-774): swap the sample type for the weather client's type.
import {type SampleWeather, type WeatherCondition} from '../sample'

/**
 * The weather where the reader shared their location, in Today's header:
 * now first, then the next hours, so it reads in time order left to right.
 * Beside the greeting on wider screens, no taller than the date line and
 * greeting together. On tablets and phones only now, under the greeting
 * (Barry, 2026-12-18). Sample data until EUR-774.
 */
export function WeatherCard({
  weather,
  now,
}: {
  weather: SampleWeather
  now: Date
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  const condition = useConditionName()
  const {gtTablet} = useBreakpoints()
  const hours = weather.hours
    .filter(h => h.hour > 0)
    .slice(0, 4)
    .map(h => {
      const at = new Date(now)
      at.setMinutes(0, 0, 0)
      at.setHours(at.getHours() + h.hour)
      return {...h, label: i18n.date(at, {hour: 'numeric'})}
    })
  const label = l`Weather in ${weather.place}: ${weather.temperature} degrees, ${condition(weather.condition)}. High ${weather.high}, low ${weather.low}.`
  const labelStyle = [a.text_md, a.leading_snug, t.atoms.text_contrast_medium]

  /*
   * Every column has its label on the same top line, so now and the hours
   * read as one row of times.
   */
  const current = (
    <View style={[a.gap_2xs]}>
      <Text numberOfLines={1} style={[labelStyle, a.font_medium]}>
        {l({
          message: `Now in ${weather.place}`,
          context: 'Weather, e.g. Now in Amsterdam',
        })}
      </Text>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <WeatherGlyph condition={weather.condition} size={44} />
        <Text
          style={[
            t.atoms.text,
            {
              fontSize: 40,
              lineHeight: 48,
              fontWeight: '700',
              letterSpacing: -0.8,
            },
          ]}>
          {degrees(weather.temperature)}
        </Text>
        <View style={[a.pl_2xs]}>
          <Text
            style={[a.text_md, a.leading_snug, a.font_medium, t.atoms.text]}>
            {condition(weather.condition)}
          </Text>
          <Text
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
            {l`High ${degrees(weather.high)} · Low ${degrees(weather.low)}`}
          </Text>
        </View>
      </View>
    </View>
  )

  return (
    <View
      testID="todayWeather"
      accessible
      accessibilityHint=""
      accessibilityLabel={label}
      style={[
        a.flex_row,
        a.align_start,
        {
          gap: 24,
          paddingVertical: 10,
          paddingHorizontal: 20,
          borderRadius: 18,
          backgroundColor: surfaces.card,
        },
        !gtTablet && a.self_start,
      ]}>
      {current}
      {gtTablet && (
        <>
          <View
            style={[
              a.self_stretch,
              {
                width: 1,
                backgroundColor: t.atoms.border_contrast_low.borderColor,
              },
            ]}
          />
          <View style={[a.flex_row, {gap: 20}]}>
            {hours.map(h => (
              <View
                key={h.hour}
                style={[a.align_center, a.gap_2xs, {minWidth: 40}]}>
                <Text style={[labelStyle, a.font_medium]}>{h.label}</Text>
                <WeatherGlyph condition={h.condition} size={28} />
                <Text
                  style={[
                    a.text_lg,
                    a.leading_snug,
                    a.font_semi_bold,
                    t.atoms.text,
                  ]}>
                  {degrees(h.temperature)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  )
}

/** A temperature in degrees, with a true minus sign below zero. */
function degrees(value: number) {
  return `${value < 0 ? '\u2212' : ''}${Math.abs(value)}°`
}

function useConditionName() {
  const {t: l} = useLingui()
  return (condition: WeatherCondition) => {
    switch (condition) {
      case 'sun':
        return l({message: 'Sunny', context: 'weather'})
      case 'partCloud':
        return l({message: 'Partly cloudy', context: 'weather'})
      case 'cloud':
        return l({message: 'Cloudy', context: 'weather'})
      case 'rain':
        return l({message: 'Rain', context: 'weather'})
      case 'snow':
        return l({message: 'Snow', context: 'weather'})
    }
  }
}

/** A small drawn sun, cloud, rain or snow. */
export function WeatherGlyph({
  condition,
  size,
}: {
  condition: WeatherCondition
  size: number
}) {
  const t = useTheme()
  const sun = '#F5B83D'
  const cloud =
    t.scheme === 'light' ? t.palette.contrast_300 : t.palette.contrast_500
  const drop = t.palette.primary_500
  const cloudPath =
    'M7 19h10.5a4 4 0 0 0 .4-7.98A5.5 5.5 0 0 0 7.3 10.2 4.4 4.4 0 0 0 7 19z'
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {(condition === 'sun' || condition === 'partCloud') && (
        <Circle
          cx={condition === 'sun' ? 12 : 9}
          cy={condition === 'sun' ? 12 : 9}
          r={condition === 'sun' ? 5.5 : 4.5}
          fill={sun}
        />
      )}
      {condition !== 'sun' && <Path d={cloudPath} fill={cloud} />}
      {condition === 'rain' && (
        <Path
          d="M9 21l-1 2M13 21l-1 2M17 21l-1 2"
          stroke={drop}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      )}
      {condition === 'snow' && (
        <>
          <Circle cx={9} cy={22} r={1} fill={drop} />
          <Circle cx={13} cy={22.5} r={1} fill={drop} />
          <Circle cx={17} cy={22} r={1} fill={drop} />
        </>
      )}
    </Svg>
  )
}
