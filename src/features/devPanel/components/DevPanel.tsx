import {useEffect, useSyncExternalStore} from 'react'
import {Pressable, View} from 'react-native'

import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {TimesLarge_Stroke2_Corner0_Rounded as CloseIcon} from '#/components/icons/TimesLarge'
import {Text} from '#/components/Typography'
import {getEvents, startCapture, subscribe} from '../capture'
import {type DevPanelTab, useDevPanelAllowed, useDevPanelState} from '../state'
import {ActionsTab} from './ActionsTab'
import {ConsoleTab} from './ConsoleTab'

/**
 * The dev panel: a floating window at the bottom right, over everything,
 * with Actions and Console tabs. Mounted once in the web shell. It starts
 * the console capture as the app loads, so the Console has the events from
 * before the panel was opened. Temporary: EUR-871 removes it.
 */
export function DevPanel() {
  const allowed = useDevPanelAllowed()
  const {open} = useDevPanelState()
  useEffect(() => {
    if (allowed) startCapture()
  }, [allowed])
  if (!allowed || !open) return null
  return <Panel />
}

function Panel() {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const {tab, setTab, close} = useDevPanelState()
  const events = useSyncExternalStore(subscribe, getEvents)
  const errors = events.filter(e => e.kind === 'error' || e.failed).length
  return (
    <View
      testID="devPanel"
      style={[
        a.overflow_hidden,
        a.rounded_lg,
        a.border,
        t.atoms.bg,
        t.atoms.border_contrast_medium,
        t.atoms.shadow_lg,
        web({
          position: 'fixed',
          right: gtMobile ? 16 : 8,
          bottom: gtMobile ? 16 : 8,
          width: gtMobile ? 460 : 'calc(100vw - 16px)',
          height: 'min(560px, calc(100vh - 32px))',
          /* Over dialogs, menus and toasts too. */
          zIndex: 100000,
        }),
      ]}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_sm,
          a.pl_md,
          a.pr_xs,
          a.py_xs,
          a.border_b,
          t.atoms.border_contrast_low,
          t.atoms.bg_contrast_25,
        ]}>
        <Text style={[a.text_sm, a.font_bold]}>Dev panel</Text>
        <View accessibilityRole="tablist" style={[a.flex_row, a.gap_2xs]}>
          <TabButton
            id="actions"
            label="Actions"
            selected={tab === 'actions'}
            onPress={setTab}
          />
          <TabButton
            id="console"
            label={
              errors > 0
                ? `Console · ${errors} ${errors === 1 ? 'error' : 'errors'}`
                : 'Console'
            }
            alert={errors > 0}
            selected={tab === 'console'}
            onPress={setTab}
          />
        </View>
        <View style={[a.flex_1]} />
        <Button
          testID="devPanel-close"
          label="Close the dev panel"
          size="small"
          shape="round"
          color="secondary"
          variant="ghost"
          onPress={close}>
          <ButtonIcon icon={CloseIcon} />
        </Button>
      </View>
      <View style={[a.flex_1]}>
        {tab === 'actions' ? (
          <View style={[a.flex_1, web({overflowY: 'auto'})]}>
            <ActionsTab />
          </View>
        ) : (
          <ConsoleTab />
        )}
      </View>
    </View>
  )
}

function TabButton({
  id,
  label,
  selected,
  alert = false,
  onPress,
}: {
  id: DevPanelTab
  label: string
  selected: boolean
  alert?: boolean
  onPress: (id: DevPanelTab) => void
}) {
  const t = useTheme()
  return (
    <Pressable
      testID={`devPanel-tab-${id}`}
      accessibilityRole="tab"
      accessibilityState={{selected}}
      accessibilityLabel={label}
      accessibilityHint="Shows this tab"
      onPress={() => onPress(id)}
      style={[
        a.px_sm,
        a.py_xs,
        a.rounded_sm,
        selected && t.atoms.bg_contrast_100,
        web({cursor: 'pointer'}),
      ]}>
      <Text
        style={[
          a.text_sm,
          selected ? a.font_semi_bold : a.font_normal,
          selected ? t.atoms.text : t.atoms.text_contrast_medium,
          alert && {color: t.palette.negative_600},
        ]}>
        {label}
      </Text>
    </Pressable>
  )
}
