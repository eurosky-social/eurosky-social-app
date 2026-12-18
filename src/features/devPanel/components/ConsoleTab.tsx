import {useEffect, useState, useSyncExternalStore} from 'react'
import {Pressable, ScrollView, View} from 'react-native'
import {setStringAsync} from 'expo-clipboard'

import {atoms as a, useTheme, web} from '#/alf'
import {MONOSPACE_FONT_FAMILY} from '#/alf/fonts'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {
  clearEvents,
  clock,
  type DevEvent,
  eventsAsText,
  getEvents,
  subscribe,
  syncLogger,
} from '../capture'

type Filter = 'all' | 'errors' | 'news' | 'other'

const FILTERS: {id: Filter; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'errors', label: 'Errors'},
  {id: 'news', label: 'News service'},
  {id: 'other', label: 'Other'},
]

function matches(event: DevEvent, filter: Filter) {
  switch (filter) {
    case 'all':
      return true
    case 'errors':
      return event.kind === 'error' || !!event.failed
    case 'news':
      return event.kind === 'news'
    case 'other':
      return event.kind === 'other'
  }
}

/**
 * The app's console as it runs, newest first: errors, every request to the
 * news service with how it ended and how long it took, and everything else
 * the app logged. A row opens to show its stack, metadata or URL.
 */
export function ConsoleTab() {
  const t = useTheme()
  const events = useSyncExternalStore(subscribe, getEvents)
  const [filter, setFilter] = useState<Filter>('all')
  const [copied, setCopied] = useState(false)

  /* The logger keeps its own list: read what is new from it, every second. */
  useEffect(() => {
    syncLogger()
    const timer = setInterval(syncLogger, 1000)
    return () => clearInterval(timer)
  }, [])

  const shown = events.filter(event => matches(event, filter))
  const copy = async () => {
    await setStringAsync(eventsAsText(shown))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <View style={[a.flex_1]}>
      <View
        style={[
          a.flex_row,
          a.flex_wrap,
          a.align_center,
          a.gap_xs,
          a.px_md,
          a.py_sm,
          a.border_b,
          t.atoms.border_contrast_low,
        ]}>
        {FILTERS.map(f => {
          const n = events.filter(event => matches(event, f.id)).length
          const on = filter === f.id
          return (
            <Pressable
              key={f.id}
              testID={`devPanel-filter-${f.id}`}
              accessibilityRole="tab"
              accessibilityState={{selected: on}}
              accessibilityLabel={`${f.label}, ${n}`}
              accessibilityHint="Shows only these events"
              onPress={() => setFilter(f.id)}
              style={[
                a.flex_row,
                a.align_center,
                a.gap_xs,
                a.px_sm,
                a.py_2xs,
                a.rounded_full,
                on ? t.atoms.bg_contrast_900 : t.atoms.bg_contrast_50,
                web({cursor: 'pointer'}),
              ]}>
              <Text
                style={[
                  a.text_xs,
                  a.font_semi_bold,
                  on ? t.atoms.text_inverted : t.atoms.text,
                ]}>
                {f.label}
              </Text>
              <Text
                style={[
                  a.text_xs,
                  on ? t.atoms.text_inverted : t.atoms.text_contrast_medium,
                  f.id === 'errors' &&
                    n > 0 &&
                    !on && {
                      color: t.palette.negative_600,
                    },
                ]}>
                {n}
              </Text>
            </Pressable>
          )
        })}
        <View style={[a.flex_1]} />
        <Button
          testID="devPanel-copy"
          label="Copy these events as text"
          size="tiny"
          color="secondary"
          onPress={() => void copy()}>
          <ButtonText>{copied ? 'Copied' : 'Copy'}</ButtonText>
        </Button>
        <Button
          testID="devPanel-clear"
          label="Clear the list"
          size="tiny"
          color="secondary"
          onPress={clearEvents}>
          <ButtonText>Clear</ButtonText>
        </Button>
      </View>
      <ScrollView style={[a.flex_1]} contentContainerStyle={[a.py_xs]}>
        {shown.length === 0 ? (
          <Text style={[a.p_md, a.text_sm, t.atoms.text_contrast_medium]}>
            Nothing yet.
          </Text>
        ) : (
          shown.map(event => <Row key={event.id} event={event} />)
        )}
      </ScrollView>
    </View>
  )
}

function Row({event}: {event: DevEvent}) {
  const t = useTheme()
  const [open, setOpen] = useState(false)
  const bad = event.kind === 'error' || event.failed
  const warn = event.level === 'warn'
  /* A request shows how it ended; anything else, its level. */
  const tag = event.status ?? event.level ?? event.kind
  const tagColor = bad
    ? t.palette.negative_600
    : warn
      ? t.palette.yellow
      : event.kind === 'news'
        ? t.palette.primary_600
        : t.palette.contrast_500
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={event.title}
      accessibilityHint={
        event.detail ? 'Shows or hides the details' : 'No details'
      }
      disabled={!event.detail}
      onPress={() => setOpen(o => !o)}
      style={[
        a.px_md,
        a.py_xs,
        a.border_b,
        t.atoms.border_contrast_low,
        bad && {backgroundColor: t.palette.negative_25},
        !!event.detail && web({cursor: 'pointer'}),
      ]}>
      <View style={[a.flex_row, a.gap_sm, a.align_start]}>
        <Text style={[mono, t.atoms.text_contrast_medium]}>
          {clock(event.time)}
        </Text>
        <Text style={[mono, a.font_semi_bold, {color: tagColor, minWidth: 52}]}>
          {tag}
        </Text>
        <Text
          numberOfLines={open ? undefined : 2}
          style={[
            mono,
            a.flex_1,
            t.atoms.text,
            web({wordBreak: 'break-word'}),
          ]}>
          {event.title}
        </Text>
      </View>
      {open && event.detail && (
        <Text
          selectable
          style={[
            mono,
            a.mt_xs,
            a.p_sm,
            a.rounded_sm,
            t.atoms.bg_contrast_25,
            t.atoms.text_contrast_high,
            web({whiteSpace: 'pre-wrap', wordBreak: 'break-word'}),
          ]}>
          {event.detail}
        </Text>
      )}
    </Pressable>
  )
}

const mono = [a.text_2xs, {fontFamily: MONOSPACE_FONT_FAMILY, lineHeight: 16}]
