import {View} from 'react-native'
import Svg, {Circle, Path} from 'react-native-svg'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
// HOOK(weather, EUR-774): swap the sample type for the weather client's type.
import {type SampleWeather, type WeatherCondition} from '../sample'

/**
 * The weather where the reader lives: now, today's high and low, and the
 * next few hours. `compact` sits in Today's header: a card under the
 * greeting on phones, a slim strip beside it on wider screens. Sample data
 * until EUR-774.
 */
export function WeatherCard({
  weather,
  now,
  compact = false,
}: {
  weather: SampleWeather
  now: Date
  compact?: boolean
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  const condition = useConditionName()
  const {gtMobile, gtTablet} = useBreakpoints()
  const hours = weather.hours.map(h => {
    const at = new Date(now)
    at.setMinutes(0, 0, 0)
    at.setHours(at.getHours() + h.hour)
    return {
      ...h,
      label: h.hour === 0 ? l`Now` : i18n.date(at, {hour: 'numeric'}),
    }
  })
  const label = l`Weather in ${weather.place}: ${weather.temperature} degrees, ${condition(weather.condition)}. High ${weather.high}, low ${weather.low}.`
  if (compact && gtMobile) {
    return (
      <View
        testID="todayWeather"
        accessible
        accessibilityHint=""
        accessibilityLabel={label}
        style={[
          a.flex_row,
          a.align_center,
          {
            gap: 20,
            paddingVertical: 12,
            paddingHorizontal: 18,
            borderRadius: 18,
            backgroundColor: surfaces.card,
          },
        ]}>
        {gtTablet && (
          <>
            <View style={[a.flex_row, {gap: 18}]}>
              {hours.slice(1).map(h => (
                <View
                  key={h.hour}
                  style={[a.align_center, a.gap_2xs, {minWidth: 32}]}>
                  <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                    {h.label}
                  </Text>
                  <WeatherGlyph condition={h.condition} size={20} />
                  <Text style={[a.text_xs, a.font_medium, t.atoms.text]}>
                    {`${h.temperature}°`}
                  </Text>
                </View>
              ))}
            </View>
            <View
              style={[
                a.self_stretch,
                {
                  width: 1,
                  backgroundColor: t.atoms.border_contrast_low.borderColor,
                },
              ]}
            />
          </>
        )}
        <View style={[a.flex_row, a.align_center, a.gap_sm]}>
          <WeatherGlyph condition={weather.condition} size={40} />
          <View>
            <Text
              style={[
                t.atoms.text,
                {fontSize: 26, lineHeight: 30, fontWeight: '700'},
              ]}>
              {`${weather.temperature}°`}
            </Text>
            <Text
              numberOfLines={1}
              style={[a.text_xs, t.atoms.text_contrast_medium]}>
              {weather.place}
            </Text>
          </View>
          <View style={[a.gap_2xs, a.pl_xs]}>
            <Text style={[a.text_xs, t.atoms.text]}>
              {condition(weather.condition)}
            </Text>
            <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
              {l`H ${weather.high}° · L ${weather.low}°`}
            </Text>
          </View>
        </View>
      </View>
    )
  }
  return (
    <View
      testID="todayWeather"
      accessible
      accessibilityHint=""
      accessibilityLabel={label}
      style={[
        {borderRadius: 20, backgroundColor: surfaces.card},
        compact ? {padding: 18, gap: 16} : {padding: 24, gap: 24},
      ]}>
      <View style={[a.flex_row, a.align_center, a.gap_lg]}>
        <WeatherGlyph condition={weather.condition} size={compact ? 44 : 56} />
        <View style={[a.flex_1, a.gap_2xs]}>
          <Text
            style={[a.text_sm, a.font_medium, t.atoms.text_contrast_medium]}>
            {weather.place}
          </Text>
          <Text
            style={[
              t.atoms.text,
              {fontWeight: '700'},
              compact
                ? {fontSize: 30, lineHeight: 34}
                : {fontSize: 40, lineHeight: 44, letterSpacing: -0.8},
            ]}>
            {`${weather.temperature}°`}
          </Text>
        </View>
        <View style={[a.align_end, a.gap_2xs]}>
          <Text style={[a.text_sm, t.atoms.text]}>
            {condition(weather.condition)}
          </Text>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {l`H ${weather.high}° · L ${weather.low}°`}
          </Text>
        </View>
      </View>
      <View style={[a.flex_row, a.justify_between]}>
        {hours.map(h => (
          <View key={h.hour} style={[a.align_center, a.gap_xs, {minWidth: 40}]}>
            <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
              {h.label}
            </Text>
            <WeatherGlyph condition={h.condition} size={22} />
            <Text style={[a.text_sm, a.font_medium, t.atoms.text]}>
              {`${h.temperature}°`}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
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
function WeatherGlyph({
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
