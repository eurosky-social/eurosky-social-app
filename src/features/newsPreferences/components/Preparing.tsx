import {useEffect, useState} from 'react'
import {View} from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {Loader} from '#/components/Loader'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {useThemeName} from '#/features/news/dutch/queries'
import {useListFormat, usePlaceNames} from '../names'
import {placeSections} from '../today'
import {type NewsPreferences} from '../types'

/** How long each line of work stays the current one. */
const STEP_MS = 900
/** One loop of the page being made up. */
const BUILD_MS = 3200

/**
 * The one-time moment between the questions and Today. A news page is made
 * up on a loop while each thing the reader chose is worked through, under an
 * indeterminate activity bar. Then a full-screen “ready” in the brand colour,
 * which Today opens behind and lifts away (see TodayReveal).
 *
 * With reduced motion the page stands finished and nothing slides: the lines tick through faster
 * and the bar stands still.
 */
export function Preparing({
  preferences,
  follows,
  onDone,
}: {
  preferences: NewsPreferences
  follows: number
  onDone: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const surfaces = useNewsSurfaces()
  const reduceMotion = useReducedMotion()
  const {placeName, languageName} = usePlaceNames()
  const themeName = useThemeName()
  const list = useListFormat()

  const places = placeSections(preferences)
  const steps: string[] = [l`Reading today’s stories`]
  if (places.length > 0) {
    steps.push(l`Adding ${list(places.map(placeName))}`)
  }
  if (preferences.languages.length > 0) {
    steps.push(
      l`Keeping stories in ${list(preferences.languages.map(languageName))}`,
    )
  }
  if (preferences.topics.length > 0) {
    steps.push(l`Sorting ${list(preferences.topics.map(themeName))}`)
  }
  if (follows > 0) {
    steps.push(l`Putting the publications you follow first`)
  }
  steps.push(l`Laying out your sections`)

  const stepMs = reduceMotion ? 350 : STEP_MS
  const [current, setCurrent] = useState(0)
  const ready = current >= steps.length

  useEffect(() => {
    /* Once ready, the reader moves on with the button, in their own time. */
    if (ready) return
    const id = setTimeout(() => setCurrent(c => c + 1), stepMs)
    return () => clearTimeout(id)
    // onDone is stable for the life of this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, ready])

  if (ready) {
    return (
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(250)}
        role="status"
        aria-live="polite"
        style={[
          a.absolute,
          a.inset_0,
          a.align_center,
          a.justify_center,
          a.px_xl,
          {backgroundColor: t.palette.primary_500},
          web({position: 'fixed'}),
        ]}>
        <ReadyMessage onOpen={onDone} />
      </Animated.View>
    )
  }

  return (
    <View
      style={[
        a.flex_1,
        a.align_center,
        a.justify_center,
        a.px_xl,
        a.py_2xl,
        {backgroundColor: surfaces.page},
      ]}>
      <View style={[a.w_full, a.gap_xl, {maxWidth: 520}]}>
        <Text
          style={[
            t.atoms.text,
            {fontWeight: '800'},
            gtMobile
              ? {fontSize: 40, lineHeight: 44, letterSpacing: -1.2}
              : {fontSize: 30, lineHeight: 34, letterSpacing: -0.8},
          ]}>
          {l`Building your news`}
        </Text>
        <View
          style={[
            a.gap_lg,
            a.p_lg,
            a.border,
            {
              borderRadius: 20,
              borderColor: t.palette.contrast_100,
              backgroundColor: surfaces.card,
            },
          ]}>
          <PageBuilding still={reduceMotion} />
          <ActivityBar still={reduceMotion} label={l`Building your news`} />
        </View>
        <View role="status" aria-live="polite" style={[a.gap_md]}>
          {steps.map((step, i) => (
            <StepLine
              key={step}
              label={step}
              state={i < current ? 'done' : i === current ? 'active' : 'todo'}
            />
          ))}
        </View>
      </View>
    </View>
  )
}

/** The big “ready” line, shared with the curtain Today opens behind. */
export function ReadyMessage({
  animate = true,
  onOpen,
}: {
  animate?: boolean
  /** Shows the button that opens Today. Left out on the lifting curtain. */
  onOpen?: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const reduceMotion = useReducedMotion()
  return (
    <Animated.View
      entering={
        animate && !reduceMotion ? ZoomIn.springify().damping(14) : undefined
      }
      style={[a.align_center, a.gap_lg]}>
      <View
        style={[
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {width: 72, height: 72, backgroundColor: t.palette.white},
        ]}>
        <Check width={40} fill={t.palette.primary_500} />
      </View>
      <Text
        style={[
          a.text_center,
          {color: t.palette.white, fontWeight: '800', maxWidth: 900},
          gtMobile
            ? {fontSize: 64, lineHeight: 68, letterSpacing: -2}
            : {fontSize: 40, lineHeight: 44, letterSpacing: -1.2},
        ]}>
        {l`Your personal news app is ready!`}
      </Text>
      {onOpen && (
        <Animated.View
          entering={
            animate && !reduceMotion
              ? FadeIn.delay(500).duration(300)
              : undefined
          }
          style={[a.pt_md]}>
          <Button
            testID="todaySetupOpenNews"
            label={l`Open your news`}
            size="large"
            color="secondary"
            onPress={onOpen}
            style={[{backgroundColor: t.palette.white, paddingHorizontal: 32}]}
            hoverStyle={[{backgroundColor: t.palette.primary_25}]}>
            <ButtonText style={[a.text_lg, {color: t.palette.primary_700}]}>
              {l`Open your news`}
            </ButtonText>
          </Button>
        </Animated.View>
      )}
    </Animated.View>
  )
}

/**
 * A news page being made up, piece by piece: the masthead, then the lead
 * story's picture and headline, then the stories below, each line drawn in
 * left to right like type being set. It holds, clears and starts again.
 */
function PageBuilding({still}: {still: boolean}) {
  const t = useTheme()
  const p = useSharedValue(still ? 0.8 : 0)
  useEffect(() => {
    if (still) return
    p.set(
      withRepeat(
        withTiming(1, {duration: BUILD_MS, easing: Easing.linear}),
        -1,
      ),
    )
  }, [still, p])
  const ink = t.atoms.text.color
  const rule = t.palette.contrast_100
  const picture = t.palette.contrast_50
  const accent = t.palette.primary_500
  const tint = t.palette.primary_100
  /* Each piece: when it starts (0 to 1 of a loop), its colour and size. */
  const story = (at: number) => (
    <View style={[a.flex_1, a.gap_xs]}>
      <Piece p={p} at={at} color={picture} height={52} radius={8} />
      <Piece p={p} at={at + 0.04} color={accent} height={6} width="35%" />
      <Piece p={p} at={at + 0.06} color={ink} height={8} width="95%" />
      <Piece p={p} at={at + 0.08} color={ink} height={8} width="70%" />
    </View>
  )
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[a.gap_md, {height: 214}]}>
      <View style={[a.flex_row, a.align_center, a.justify_between]}>
        <Piece p={p} at={0} color={ink} height={14} width="32%" />
        <Piece p={p} at={0.04} color={tint} height={14} width="18%" />
      </View>
      <Piece p={p} at={0.06} color={rule} height={2} />
      <View style={[a.flex_row, a.gap_md]}>
        <View style={[{flex: 1.1}]}>
          <Piece p={p} at={0.1} color={picture} height={96} radius={10} />
        </View>
        <View style={[a.flex_1, a.gap_xs]}>
          <Piece p={p} at={0.16} color={accent} height={6} width="30%" />
          <Piece p={p} at={0.2} color={ink} height={12} width="100%" />
          <Piece p={p} at={0.24} color={ink} height={12} width="80%" />
          <View style={{height: 4}} />
          <Piece p={p} at={0.3} color={rule} height={7} width="100%" />
          <Piece p={p} at={0.33} color={rule} height={7} width="92%" />
          <Piece p={p} at={0.36} color={rule} height={7} width="60%" />
        </View>
      </View>
      <View style={[a.flex_row, a.gap_md]}>
        {story(0.42)}
        {story(0.5)}
        {story(0.58)}
      </View>
    </View>
  )
}

/** One piece of the page, drawn in from the left when its time comes. */
function Piece({
  p,
  at,
  color,
  height,
  width = '100%',
  radius = 4,
}: {
  p: SharedValue<number>
  at: number
  color: string
  height: number
  width?: `${number}%`
  radius?: number
}) {
  const style = useAnimatedStyle(() => {
    const v = p.get()
    /* Everything clears together near the end of each loop. */
    const clear = interpolate(v, [0.88, 0.97], [1, 0], 'clamp')
    const grow = interpolate(v, [at, at + 0.07], [0, 100], 'clamp')
    return {
      width: `${grow}%`,
      opacity: interpolate(v, [at, at + 0.03], [0, 1], 'clamp') * clear,
    }
  })
  return (
    <View style={{width, height}}>
      <Animated.View
        style={[{height, borderRadius: radius, backgroundColor: color}, style]}
      />
    </View>
  )
}

/** An indeterminate activity bar: a segment sliding along a track, forever. */
function ActivityBar({still, label}: {still: boolean; label: string}) {
  const t = useTheme()
  const [width, setWidth] = useState(0)
  const x = useSharedValue(0)
  useEffect(() => {
    if (still) return
    x.set(
      withRepeat(
        withTiming(1, {duration: 1300, easing: Easing.inOut(Easing.cubic)}),
        -1,
      ),
    )
  }, [still, x])
  const segment = useAnimatedStyle(() => ({
    transform: [{translateX: interpolate(x.get(), [0, 1], [-0.4, 1]) * width}],
  }))
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-busy
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={[
        a.overflow_hidden,
        a.rounded_full,
        {height: 6, backgroundColor: t.palette.primary_100},
      ]}>
      <Animated.View
        style={[
          a.absolute,
          a.rounded_full,
          {
            top: 0,
            bottom: 0,
            left: still ? '30%' : 0,
            width: '40%',
            backgroundColor: t.palette.primary_500,
          },
          still ? undefined : segment,
        ]}
      />
    </View>
  )
}

function StepLine({
  label,
  state,
}: {
  label: string
  state: 'done' | 'active' | 'todo'
}) {
  const t = useTheme()
  return (
    <View style={[a.flex_row, a.align_center, a.gap_md]}>
      <View
        style={[
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {
            width: 28,
            height: 28,
            backgroundColor:
              state === 'done' ? t.palette.primary_500 : 'transparent',
            borderWidth: state === 'todo' ? 2 : 0,
            borderColor: t.palette.contrast_100,
          },
        ]}>
        {state === 'done' && <Check size="sm" fill={t.palette.white} />}
        {state === 'active' && (
          <Loader size="md" fill={t.palette.primary_500} />
        )}
      </View>
      <Text
        style={[
          a.flex_1,
          a.text_lg,
          a.leading_snug,
          state === 'active'
            ? [a.font_bold, t.atoms.text]
            : state === 'done'
              ? t.atoms.text_contrast_high
              : t.atoms.text_contrast_low,
        ]}>
        {label}
      </Text>
    </View>
  )
}
