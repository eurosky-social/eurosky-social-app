import {useEffect, useRef, useState} from 'react'
import {Pressable, View} from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme, web} from '#/alf'
import {CheckThick_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {
  ChevronBottom_Stroke2_Corner0_Rounded as ChevronDown,
  ChevronTop_Stroke2_Corner0_Rounded as ChevronUp,
} from '#/components/icons/Chevron'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'

export type ChecklistKey =
  'location' | 'places' | 'languages' | 'topics' | 'publications'

export type ChecklistStatus = 'waiting' | 'active' | 'done' | 'skipped'

export type ChecklistItem = {
  key: ChecklistKey
  title: string
  status: ChecklistStatus
  /** How many things the reader chose here; 0 until they choose. */
  count: number
  done: boolean
}

/**
 * The reader's news, set up as a checklist beside each step: every part ticks off with
 * a burst as it is done, shows what was chosen, and fills the bar.
 */
const KEYFRAMES = `
@keyframes todaySheen { 0% { left: -60px } 60%, 100% { left: 100% } }
@keyframes todayPulse { 0% { transform: scale(1); opacity: 0.35 } 100% { transform: scale(1.7); opacity: 0 } }
`

/** Adds the CSS animations the checklist uses, once, on web. */
function useKeyframes() {
  useEffect(() => {
    if (!IS_WEB || document.getElementById('today-setup-keyframes')) return
    const style = document.createElement('style')
    style.id = 'today-setup-keyframes'
    style.textContent = KEYFRAMES
    document.head.appendChild(style)
  }, [])
}

export function ChecklistPanel({
  items,
  current,
  sections,
  name,
  onJump,
}: {
  items: ChecklistItem[]
  current?: ChecklistKey
  sections: string[]
  name?: string
  onJump: (key: ChecklistKey) => void
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  useKeyframes()
  return (
    <View
      testID="todaySetupChecklist"
      style={[
        a.p_xl,
        a.gap_lg,
        {
          borderRadius: 28,
          backgroundColor: surfaces.card,
        },
      ]}>
      <ChecklistHeader items={items} name={name} />
      <View style={[a.gap_2xs]}>
        {items.map((item, i) => (
          <ChecklistRow
            key={item.key}
            item={item}
            number={i + 1}
            current={item.key === current}
            onPress={() => onJump(item.key)}
          />
        ))}
      </View>
      <View
        style={[
          a.gap_sm,
          a.pt_md,
          a.border_t,
          {borderColor: t.palette.contrast_50},
        ]}>
        <Text
          style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
          {plural(sections.length, {
            one: 'Your news opens with # section',
            other: 'Your news opens with # sections',
          })}
        </Text>
        <SectionChips sections={sections} />
      </View>
    </View>
  )
}

/** The heading, the share done as a big number, and the bar. */
function ChecklistHeader({
  items,
  name,
  compact = false,
}: {
  items: ChecklistItem[]
  name?: string
  compact?: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  /* Skipped steps count towards the bar: the reader has been through them. */
  const done = items.filter(i => i.done || i.status === 'skipped').length
  const percent = Math.round((done / items.length) * 100)
  const heading =
    done === items.length
      ? name
        ? l`${name}, your news is ready`
        : l`Your news is ready`
      : done === 0
        ? l`Let’s set up your news`
        : done >= items.length - 1
          ? l`Nearly there`
          : l`Your news is taking shape`
  return (
    <View style={[a.gap_md]}>
      <View style={[a.flex_row, a.align_end, a.justify_between, a.gap_md]}>
        <View style={[a.flex_1, a.gap_2xs]}>
          <Text
            style={[
              a.text_sm,
              a.font_bold,
              {color: t.palette.primary_600, letterSpacing: 0.6},
            ]}>
            {l({message: 'YOUR NEWS', context: 'checklist label, upper case'})}
          </Text>
          <Text
            emoji
            accessibilityRole="header"
            style={[
              compact ? a.text_lg : a.text_xl,
              a.font_bold,
              a.leading_tight,
              t.atoms.text,
            ]}>
            {heading}
          </Text>
        </View>
        <Animated.View key={percent} entering={ZoomIn.springify().damping(10)}>
          <Text
            style={[
              {
                fontSize: compact ? 28 : 40,
                lineHeight: compact ? 30 : 42,
                fontWeight: '800',
                letterSpacing: -1,
                color: t.palette.primary_500,
              },
            ]}>
            {`${percent}%`}
          </Text>
        </Animated.View>
      </View>
      <ProgressBar value={percent} label={heading} tall={!compact} />
      {!compact && (
        <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
          {l`${done} of ${items.length} done`}
        </Text>
      )}
      {done === items.length && !compact && (
        <Animated.View entering={FadeInDown}>
          <View
            style={[
              a.rounded_md,
              a.px_md,
              a.py_sm,
              {backgroundColor: surfaces.accent.surface},
            ]}>
            <Text
              style={[
                a.text_sm,
                a.font_semi_bold,
                {color: surfaces.accent.body},
              ]}>
              {l`Everything’s set. See your news when you’re ready.`}
            </Text>
          </View>
        </Animated.View>
      )}
    </View>
  )
}

/** A thick bar that fills with a spring and a moving sheen. */
function ProgressBar({
  value,
  label,
  tall,
}: {
  value: number
  label: string
  tall: boolean
}) {
  const t = useTheme()
  const reduceMotion = useReducedMotion()
  const height = tall ? 14 : 8
  const width = useSharedValue(value)
  useEffect(() => {
    width.set(
      reduceMotion ? value : withSpring(value, {damping: 16, stiffness: 120}),
    )
  }, [value, reduceMotion, width])
  const fill = useAnimatedStyle(() => ({
    width: `${Math.max(4, width.get())}%`,
  }))
  return (
    <View
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      style={[
        a.w_full,
        a.overflow_hidden,
        {height, borderRadius: height, backgroundColor: t.palette.primary_50},
      ]}>
      <Animated.View
        style={[
          a.overflow_hidden,
          {
            height,
            borderRadius: height,
            backgroundColor: t.palette.primary_500,
          },
          fill,
        ]}>
        {!reduceMotion && <Sheen height={height} />}
      </Animated.View>
    </View>
  )
}

/** A soft highlight that slides along the filled bar now and then. */
function Sheen({height}: {height: number}) {
  return (
    <View
      style={[
        a.absolute,
        {top: 0, bottom: 0, width: 60, height},
        web({
          backgroundImage:
            'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)',
          animation: 'todaySheen 2.6s ease-in-out infinite',
        }),
      ]}
    />
  )
}

function ChecklistRow({
  item,
  number,
  current,
  onPress,
}: {
  item: ChecklistItem
  number: number
  current: boolean
  onPress: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const statusLabel = {
    waiting: l({message: 'Waiting', context: 'onboarding step status'}),
    active: l({message: 'In progress', context: 'onboarding step status'}),
    done: l({message: 'Done', context: 'onboarding step status'}),
    skipped: l({message: 'Skipped', context: 'onboarding step status'}),
  }[item.status]
  const statusColor =
    item.status === 'done'
      ? t.palette.primary_600
      : item.status === 'active'
        ? t.atoms.text.color
        : t.atoms.text_contrast_medium.color
  return (
    <Pressable
      testID={`todaySetupChecklist-${item.key}`}
      accessibilityRole="button"
      accessibilityLabel={
        item.count > 0
          ? `${item.title}, ${statusLabel}, ${plural(item.count, {
              one: '# chosen',
              other: '# chosen',
            })}`
          : `${item.title}, ${statusLabel}`
      }
      accessibilityHint={l`Goes to this step`}
      accessibilityState={{selected: current}}
      onPress={onPress}
      style={({pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_md,
        {
          padding: 12,
          borderRadius: 18,
          backgroundColor: current
            ? surfaces.accent.surface
            : pressed
              ? surfaces.rowHover
              : 'transparent',
        },
        web({cursor: 'pointer', transition: 'background-color 0.2s ease'}),
      ]}>
      <CheckCircle done={item.done} current={current} number={number} />
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text
          style={[
            a.text_md,
            a.font_bold,
            {
              color: current
                ? surfaces.accent.headline
                : item.done
                  ? t.atoms.text.color
                  : t.atoms.text_contrast_high.color,
            },
          ]}>
          {item.title}
        </Text>
        <Text style={[a.text_sm, a.font_semi_bold, {color: statusColor}]}>
          {statusLabel}
        </Text>
      </View>
      {item.count > 0 && (
        <Animated.View
          key={item.count}
          entering={ZoomIn.springify().damping(9)}
          style={[
            a.align_center,
            a.justify_center,
            a.rounded_full,
            {
              minWidth: 30,
              height: 30,
              paddingHorizontal: 8,
              backgroundColor: t.palette.primary_500,
            },
          ]}>
          <Text style={[a.text_sm, a.font_bold, {color: t.palette.white}]}>
            {String(item.count)}
          </Text>
        </Animated.View>
      )}
    </Pressable>
  )
}

/**
 * The checkbox: a number while waiting, a pulsing ring for the step the
 * reader is on, and a solid tick, with a burst, once done.
 */
function CheckCircle({
  done,
  current,
  number,
}: {
  done: boolean
  current: boolean
  number: number
}) {
  const t = useTheme()
  const size = 36
  /* Burst only when the tick appears, not when the list first draws. */
  const wasDone = useRef(done)
  const [burst, setBurst] = useState(0)
  useEffect(() => {
    if (done && !wasDone.current) setBurst(b => b + 1)
    wasDone.current = done
  }, [done])
  return (
    <View
      style={[a.align_center, a.justify_center, {width: size, height: size}]}>
      {current && !done && <Pulse size={size} />}
      {burst > 0 && <Burst key={burst} />}
      {done ? (
        <Animated.View
          key="done"
          entering={ZoomIn.springify().damping(8)}
          style={[
            a.align_center,
            a.justify_center,
            a.rounded_full,
            {
              width: size,
              height: size,
              backgroundColor: t.palette.primary_500,
            },
          ]}>
          <Check width={18} fill={t.palette.white} />
        </Animated.View>
      ) : (
        <View
          style={[
            a.align_center,
            a.justify_center,
            a.rounded_full,
            {
              width: size,
              height: size,
              borderWidth: 2.5,
              borderColor: current
                ? t.palette.primary_500
                : t.palette.contrast_200,
              backgroundColor: t.palette.contrast_0,
            },
          ]}>
          <Text
            style={[
              a.text_sm,
              a.font_bold,
              {
                color: current ? t.palette.primary_600 : t.palette.contrast_500,
              },
            ]}>
            {String(number)}
          </Text>
        </View>
      )}
    </View>
  )
}

/** A ring that breathes around the current step. */
function Pulse({size}: {size: number}) {
  const t = useTheme()
  const reduceMotion = useReducedMotion()
  if (reduceMotion) return null
  return (
    <View
      style={[
        a.absolute,
        a.rounded_full,
        {
          width: size,
          height: size,
          backgroundColor: t.palette.primary_500,
        },
        web({animation: 'todayPulse 1.8s ease-out infinite'}),
      ]}
    />
  )
}

const BURST_DOTS = 10

/** Dots that fly out from a box as it is ticked. */
function Burst() {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) return null
  return (
    <>
      {Array.from({length: BURST_DOTS}, (_, i) => (
        <BurstDot key={i} angle={(i / BURST_DOTS) * Math.PI * 2} index={i} />
      ))}
    </>
  )
}

function BurstDot({angle, index}: {angle: number; index: number}) {
  const t = useTheme()
  const progress = useSharedValue(0)
  useEffect(() => {
    progress.set(
      withSequence(
        withTiming(1, {duration: 520, easing: Easing.out(Easing.cubic)}),
        withDelay(0, withTiming(1, {duration: 0})),
      ),
    )
  }, [progress])
  const distance = 30 + (index % 3) * 6
  const style = useAnimatedStyle(() => {
    const p = progress.get()
    return {
      opacity: 1 - p,
      transform: [
        {translateX: Math.cos(angle) * distance * p},
        {translateY: Math.sin(angle) * distance * p},
        {scale: 1 - p * 0.5},
      ],
    }
  })
  const colors = [
    t.palette.primary_500,
    t.palette.primary_300,
    t.palette.positive_500,
    t.palette.primary_700,
  ]
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        a.absolute,
        a.rounded_full,
        {
          width: index % 2 ? 6 : 8,
          height: index % 2 ? 6 : 8,
          backgroundColor: colors[index % colors.length],
        },
        style,
      ]}
    />
  )
}

function SectionChips({sections}: {sections: string[]}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  const reduceMotion = useReducedMotion()
  return (
    <View style={[a.flex_row, a.flex_wrap, a.gap_xs]}>
      {sections.map((section, i) => (
        <Animated.View
          key={section}
          entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}>
          <View
            style={[
              a.rounded_full,
              a.px_md,
              a.py_xs,
              {
                backgroundColor:
                  i === 0 ? t.palette.contrast_900 : surfaces.accent.surface,
              },
            ]}>
            <Text
              style={[
                a.text_sm,
                a.font_bold,
                {
                  color:
                    i === 0 ? t.palette.contrast_0 : surfaces.accent.headline,
                },
              ]}>
              {section}
            </Text>
          </View>
        </Animated.View>
      ))}
    </View>
  )
}

/**
 * The checklist on phones: pinned to the bottom as a slim bar with the
 * bar and the share done, opening upwards into the full list.
 */
export function ChecklistDrawer({
  items,
  current,
  sections,
  name,
  onJump,
  children,
}: {
  items: ChecklistItem[]
  current?: ChecklistKey
  sections: string[]
  name?: string
  onJump: (key: ChecklistKey) => void
  /** The step's buttons, under the bar. */
  children: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const [open, setOpen] = useState(false)
  useKeyframes()
  /* Skipped steps count towards the bar: the reader has been through them. */
  const done = items.filter(i => i.done || i.status === 'skipped').length
  const Chevron = open ? ChevronDown : ChevronUp
  return (
    <View
      style={[
        a.p_md,
        a.gap_md,
        {
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          backgroundColor: surfaces.card,
          borderTopWidth: 1,
          borderColor: t.palette.contrast_100,
        },
      ]}>
      <Pressable
        testID="todaySetupChecklistToggle"
        accessibilityRole="button"
        accessibilityLabel={
          open ? l`Hide your news checklist` : l`Show your news checklist`
        }
        accessibilityHint=""
        accessibilityState={{expanded: open}}
        onPress={() => setOpen(o => !o)}
        style={[a.gap_sm, a.px_xs]}>
        <View
          style={[
            a.self_center,
            a.rounded_full,
            {width: 36, height: 4, backgroundColor: t.palette.contrast_100},
          ]}
        />
        <View style={[a.flex_row, a.align_center, a.gap_sm]}>
          <View style={[a.flex_row, a.gap_2xs]}>
            {items.map(item => (
              <View
                key={item.key}
                style={[
                  a.rounded_full,
                  {
                    width: 10,
                    height: 10,
                    backgroundColor: item.done
                      ? t.palette.primary_500
                      : item.key === current
                        ? t.palette.primary_200
                        : t.palette.contrast_100,
                  },
                ]}
              />
            ))}
          </View>
          <Text style={[a.flex_1, a.text_sm, a.font_bold, t.atoms.text]}>
            {l`Your news: ${done} of ${items.length} done`}
          </Text>
          <Text
            style={[a.text_sm, a.font_bold, {color: t.palette.primary_600}]}>
            {`${Math.round((done / items.length) * 100)}%`}
          </Text>
          <Chevron size="sm" fill={t.palette.contrast_500} />
        </View>
      </Pressable>
      {open && (
        <Animated.View
          entering={FadeInDown.duration(260)}
          exiting={FadeOutDown.duration(180)}
          style={[a.gap_md]}>
          <ChecklistHeader items={items} name={name} compact />
          <View style={[a.gap_2xs]}>
            {items.map((item, i) => (
              <ChecklistRow
                key={item.key}
                item={item}
                number={i + 1}
                current={item.key === current}
                onPress={() => {
                  setOpen(false)
                  onJump(item.key)
                }}
              />
            ))}
          </View>
          <SectionChips sections={sections} />
        </Animated.View>
      )}
      <Animated.View entering={FadeIn}>{children}</Animated.View>
    </View>
  )
}
