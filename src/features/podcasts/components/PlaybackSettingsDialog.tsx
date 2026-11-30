import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import * as Toggle from '#/components/forms/Toggle'
import {Text} from '#/components/Typography'
import {SKIP_BACK_OPTIONS, SKIP_FORWARD_OPTIONS} from '../config'
import {updateSettings, usePodcastSettings} from '../library'

/** How playback behaves: the skip buttons' steps and whether the queue runs on. */
export function PlaybackSettingsDialog({
  control,
}: {
  control: Dialog.DialogControlProps
}) {
  return (
    <Dialog.Outer control={control}>
      <Dialog.Handle />
      <Inner />
    </Dialog.Outer>
  )
}

function Inner() {
  const {hasSession} = useSession()
  const t = useTheme()
  const {t: l} = useLingui()
  const settings = usePodcastSettings()

  return (
    <Dialog.ScrollableInner
      label={l`Playback settings`}
      style={web({maxWidth: 440})}>
      <View style={[a.gap_xl]}>
        <Text style={[a.text_2xl, a.font_bold]}>
          <Trans>Playback</Trans>
        </Text>

        <Choice
          title={l`Skip back`}
          options={SKIP_BACK_OPTIONS}
          value={settings.skipBackSeconds}
          describe={seconds => l`Skip back ${seconds} seconds`}
          onChange={skipBackSeconds => updateSettings({skipBackSeconds})}
        />
        <Choice
          title={l`Skip forward`}
          options={SKIP_FORWARD_OPTIONS}
          value={settings.skipForwardSeconds}
          describe={seconds => l`Skip forward ${seconds} seconds`}
          onChange={skipForwardSeconds => updateSettings({skipForwardSeconds})}
        />

        <Toggle.Item
          name="continuous"
          label={l`Play the next episode in the queue when one ends`}
          value={settings.continuous}
          onChange={continuous => updateSettings({continuous})}
          style={[a.w_full]}>
          <Toggle.LabelText style={[a.flex_1]}>
            <Trans>Play the next episode in the queue when one ends</Trans>
          </Toggle.LabelText>
          <Toggle.Platform />
        </Toggle.Item>

        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {hasSession ? (
            <Trans>
              The shows you follow and these settings are saved privately to
              your account, so they follow you to your other devices. Your queue
              and listening history are kept on this device. None of it is part
              of your public profile.
            </Trans>
          ) : (
            <Trans>
              Your shows, queue and listening history are kept on this device.
              Sign in to keep the shows you follow with your account.
            </Trans>
          )}
        </Text>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}

function Choice({
  title,
  options,
  value,
  describe,
  onChange,
}: {
  title: string
  options: number[]
  value: number
  describe: (seconds: number) => string
  onChange: (seconds: number) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View style={[a.gap_sm]}>
      <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
        {title}
      </Text>
      <View style={[a.flex_row, a.gap_sm]}>
        {options.map(seconds => (
          <Button
            key={seconds}
            label={describe(seconds)}
            size="small"
            color={seconds === value ? 'primary' : 'secondary'}
            accessibilityState={{selected: seconds === value}}
            onPress={() => onChange(seconds)}>
            <ButtonText>{l`${seconds} s`}</ButtonText>
          </Button>
        ))}
      </View>
    </View>
  )
}
