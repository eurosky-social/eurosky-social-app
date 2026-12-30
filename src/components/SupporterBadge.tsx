import {useState} from 'react'
import {type Insets, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {HITSLOP_20} from '#/lib/constants'
import {type Shadow} from '#/state/cache/types'
import {atoms as a, useTheme} from '#/alf'
import {BrandLogo} from '#/components/icons/BrandLogo'
import {Pressable} from '#/components/Pressable'
import * as Tooltip from '#/components/Tooltip'
import {VerificationCheckButton} from '#/components/verification/VerificationCheckButton'
import {BRAND} from '#/config/brand'
import {useIsSupporter} from '#/features/supporter'
import type * as bsky from '#/types/bsky'

const appName = BRAND.name

/*
 * The check in VerificationCheck fills 19.5 of its 24-unit box. A square looks
 * larger than a circle of the same width, so the tile is slightly smaller than
 * the box. The logo is wide, so it gets most of the tile's width.
 */
const TILE_SCALE = 0.875
const LOGO_SCALE = 0.78

/**
 * The brand mark on a neutral tile, the same size as the verification check.
 * Square and neutral, so it cannot be mistaken for the round accent check.
 */
export function SupporterMark({width}: {width: number}) {
  const t = useTheme()
  const tile = width * TILE_SCALE
  return (
    <View
      style={[a.align_center, a.justify_center, {width, height: width}]}
      pointerEvents="none">
      <View
        testID="supporterMarkTile"
        style={[
          a.align_center,
          a.justify_center,
          {
            width: tile,
            height: tile,
            borderRadius: tile * 0.3,
            backgroundColor: t.atoms.text_contrast_medium.color,
          },
        ]}>
        <BrandLogo size={tile * LOGO_SCALE} fill={t.atoms.bg.backgroundColor} />
      </View>
    </View>
  )
}

/** Mark shown beside a supporter's name. Not identity verification. */
export function SupporterBadge({
  width,
  interactive = false,
  hitSlop,
}: {
  width: number
  interactive?: boolean
  hitSlop?: Insets
}) {
  const {t: l} = useLingui()
  const [visible, setVisible] = useState(false)
  const label = l`${appName} supporter`
  const explanation = l({
    message: `This person supports ${appName} – this mark is not identity verification.`,
    comment:
      'Tooltip for the small brand mark beside the name of someone who pays for a supporter subscription.',
  })

  if (!interactive) {
    return (
      <View
        testID="supporterBadge"
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        accessibilityHint="">
        <SupporterMark width={width} />
      </View>
    )
  }

  return (
    <Tooltip.Outer visible={visible} onVisibleChange={setVisible}>
      <Tooltip.Target>
        <Pressable
          testID="supporterBadge"
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={explanation}
          hitSlop={hitSlop}
          onPress={event => {
            event.preventDefault()
            event.stopPropagation()
            /*
             * Press only, like CakeDayBadge: on web the Radix trigger also
             * toggles on click, and a hover handler would fight it.
             */
            setVisible(value => !value)
          }}>
          <SupporterMark width={width} />
        </Pressable>
      </Tooltip.Target>
      <Tooltip.BubbleText label={explanation}>{explanation}</Tooltip.BubbleText>
    </Tooltip.Outer>
  )
}

/**
 * The interactive verification check followed by the supporter mark, for
 * headers that show the check on its own rather than through `ProfileBadges`.
 * Place it in a row with a gap; the two share the space between them as hit
 * area.
 */
export function VerificationAndSupporterBadges({
  profile,
  width,
}: {
  profile: Shadow<bsky.profile.AnyProfileView>
  width: number
}) {
  const isSupporter = useIsSupporter(profile.did)
  return (
    <>
      <VerificationCheckButton
        profile={profile}
        width={width}
        hitSlop={isSupporter ? {...HITSLOP_20, right: 4} : HITSLOP_20}
      />
      {isSupporter && (
        <SupporterBadge
          width={width}
          interactive
          hitSlop={{...HITSLOP_20, left: 4}}
        />
      )}
    </>
  )
}
