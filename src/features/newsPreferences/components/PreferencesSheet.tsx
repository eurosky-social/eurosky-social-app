import {useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Text} from '#/components/Typography'
import {useNewsPreferences} from '../index'
import {type NewsPreferences} from '../types'
import {PreferencesForm} from './PreferencesForm'

/**
 * The reader's news preferences over Today. Changes are a draft until the
 * reader saves them, so the dialog only closes from its own buttons: a stray
 * click outside would lose their work.
 */
export function PreferencesSheet({
  control,
}: {
  control: Dialog.DialogControlProps
}) {
  return (
    <Dialog.Outer
      control={control}
      preventDismiss
      webOptions={{fullScreenOnMobile: true}}>
      <Dialog.Handle />
      <PreferencesSheetInner />
    </Dialog.Outer>
  )
}

function PreferencesSheetInner() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const control = Dialog.useDialogContext()
  const {preferences, update} = useNewsPreferences()
  /* Taken when the dialog opens; nothing reaches the reader's news until saved. */
  const [draft, setDraft] = useState<NewsPreferences>(preferences)
  const change = (next: Partial<NewsPreferences>) =>
    setDraft(d => ({...d, ...next}))
  const save = () => {
    control.close(() => update(draft))
  }
  const pad = gtMobile ? a.px_2xl : a.px_lg
  /* On phones the buttons fill the row, or each its own row when narrow. */
  const grow = gtMobile ? undefined : {flexGrow: 1}
  const noWrap = web({whiteSpace: 'nowrap'})
  return (
    <Dialog.ScrollableInner
      label={l`What’s in your news`}
      style={[
        a.p_0,
        a.overflow_hidden,
        {maxWidth: 680, backgroundColor: t.palette.contrast_25},
        /*
         * A fixed height that scrolls inside, so the heading and the buttons
         * always show. Phones get the whole window.
         */
        gtMobile
          ? web({height: 'min(820px, 80vh)'})
          : web({
              height: '100dvh',
              maxWidth: '100%',
              borderRadius: 0,
              borderWidth: 0,
            }),
      ]}
      contentContainerStyle={[
        a.py_0,
        pad,
        web({flex: 1, minHeight: 0, overflowY: 'auto'}),
      ]}
      header={
        <View
          style={[
            pad,
            a.py_lg,
            a.border_b,
            {borderColor: t.palette.contrast_100},
          ]}>
          <Text
            accessibilityRole="header"
            style={[a.text_2xl, a.font_bold, t.atoms.text]}>
            {l`What’s in your news`}
          </Text>
        </View>
      }
      footer={
        /*
         * Reversed so Save comes first in the markup and stays on the first
         * line: when the two don't fit side by side, Exit wraps below it and
         * each takes the full width.
         */
        <View
          style={[
            a.flex_row_reverse,
            a.flex_wrap,
            a.justify_start,
            a.gap_sm,
            pad,
            a.py_md,
            a.border_t,
            {borderColor: t.palette.contrast_100},
          ]}>
          <Button
            testID="newsPrefsSave"
            style={grow}
            label={l`Save changes`}
            size="large"
            color="primary"
            onPress={save}>
            <ButtonText style={noWrap}>{l`Save changes`}</ButtonText>
          </Button>
          <Button
            testID="newsPrefsExit"
            style={grow}
            label={l`Exit without saving`}
            size="large"
            color="secondary"
            onPress={() => control.close()}>
            <ButtonText style={noWrap}>{l`Exit without saving`}</ButtonText>
          </Button>
        </View>
      }>
      <PreferencesForm
        preferences={draft}
        update={change}
        answered={{
          topics: draft.topics.length > 0,
        }}
      />
    </Dialog.ScrollableInner>
  )
}
