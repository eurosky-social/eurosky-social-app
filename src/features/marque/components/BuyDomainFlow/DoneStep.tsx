import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Check_Stroke2_Corner0_Rounded as CheckIcon} from '#/components/icons/Check'
import {Text} from '#/components/Typography'
import {SetHandleForm} from '../SetHandleForm'

export function DoneStep({
  domain,
  onHandleSet,
  onSkip,
}: {
  domain: string
  onHandleSet: (handle: string) => void
  onSkip: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()

  return (
    <View style={[a.gap_xl]}>
      <View style={[a.align_center, a.gap_md, a.pt_md]}>
        <View
          style={[
            a.align_center,
            a.justify_center,
            a.rounded_full,
            {width: 64, height: 64, backgroundColor: t.palette.positive_50},
          ]}>
          <CheckIcon size="xl" fill={t.palette.positive_500} />
        </View>
        <View style={[a.gap_xs]}>
          <Text
            style={[a.text_2xl, a.font_bold, a.leading_tight, a.text_center]}>
            <Trans>{domain} is yours</Trans>
          </Text>
          <Text
            style={[
              a.text_md,
              a.leading_snug,
              a.text_center,
              t.atoms.text_contrast_medium,
            ]}>
            <Trans>
              Use it as your handle, or put a name in front of it. We’ll take
              care of the DNS.
            </Trans>
          </Text>
        </View>
      </View>

      <SetHandleForm domain={domain} onSuccess={onHandleSet} />

      <Button
        label={l`Keep my current handle for now`}
        color="secondary"
        size="large"
        onPress={onSkip}>
        <ButtonText>
          <Trans>Not now</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
