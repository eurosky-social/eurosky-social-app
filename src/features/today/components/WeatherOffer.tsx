import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {Lock_Stroke2_Corner2_Rounded as LockIcon} from '#/components/icons/Lock'
import {TimesLarge_Stroke2_Corner0_Rounded as CloseIcon} from '#/components/icons/TimesLarge'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {ShareButton} from '#/features/newsLocation/components/parts'
import {type NoLocationNote} from '#/features/newsLocation/types'
import {WeatherGlyph} from './WeatherCard'

/**
 * Where the weather goes in Today's header, until the reader shares their
 * location: what sharing gives them here, the promise that it stays on
 * their device, "Share my location", and a close button that hides it for
 * good. The same size as the weather, so sharing does not move the page.
 */
export function WeatherOffer({
  asking,
  note,
  onShare,
  onClose,
}: {
  asking: boolean
  /** Why the last try found nothing, when worth saying. */
  note?: NoLocationNote
  onShare: () => void
  onClose: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {gtMobile} = useBreakpoints()
  const problem =
    note === 'noAnswer'
      ? l`No answer from your browser. Try again.`
      : note === 'unavailable'
        ? l`Your device couldn’t find where you are.`
        : undefined
  const lineStyle = [a.text_md, a.leading_snug]

  const text = (
    <View style={[a.flex_shrink, a.gap_2xs]}>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <WeatherGlyph condition="partCloud" size={20} />
        <Text style={[lineStyle, a.font_semi_bold, t.atoms.text]}>
          {l`See your local weather here`}
        </Text>
      </View>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <View style={[a.align_center, {width: 20}]}>
          <LockIcon
            size="sm"
            fill={problem ? t.palette.negative_600 : surfaces.accent.body}
          />
        </View>
        <Text
          style={[
            a.flex_shrink,
            lineStyle,
            {color: problem ? t.palette.negative_600 : surfaces.accent.body},
          ]}>
          {problem ??
            (IS_WEB
              ? l`Your exact location stays in this browser.`
              : l`Your exact location stays on this phone.`)}
        </Text>
      </View>
    </View>
  )
  const share = (
    <ShareButton
      testID="todayLocationOfferShare"
      size="small"
      color="primary_subtle"
      asking={asking}
      onPress={onShare}
    />
  )
  const close = (
    <Button
      testID="todayLocationOfferClose"
      label={l`Close, and don’t offer this again`}
      size="small"
      shape="round"
      color="secondary"
      variant="ghost"
      onPress={onClose}>
      <ButtonIcon icon={CloseIcon} />
    </Button>
  )

  return (
    <View
      testID="todayLocationOffer"
      style={[
        {borderRadius: 18, backgroundColor: surfaces.card},
        gtMobile
          ? [
              a.flex_row,
              a.align_center,
              a.gap_md,
              {paddingVertical: 14, paddingLeft: 18, paddingRight: 8},
            ]
          : [a.gap_md, {paddingVertical: 14, paddingLeft: 16, paddingRight: 8}],
      ]}>
      {gtMobile ? (
        <>
          {text}
          <View style={[a.flex_row, a.align_center, a.gap_2xs]}>
            {share}
            {close}
          </View>
        </>
      ) : (
        <>
          <View style={[a.flex_row, a.align_start, a.gap_sm]}>
            <View style={[a.flex_1]}>{text}</View>
            {close}
          </View>
          <View style={[a.flex_row]}>{share}</View>
        </>
      )}
    </View>
  )
}
