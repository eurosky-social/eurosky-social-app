import {useWindowDimensions, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {TimesLarge_Stroke2_Corner0_Rounded as CloseIcon} from '#/components/icons/Times'
import {VIEWPORT_HEIGHT} from '#/components/Layout'
import {Text} from '#/components/Typography'
import {
  SHEET_RADIUS,
  useShellColours,
  useTabbedLayout,
} from '#/features/experimentalWeb/shell'
import {PageBackdrop} from '#/features/experimentalWeb/shell/Sheet'

/** The space between the side menu and the stage. */
const STAGE_LEFT = 4
/** The space between the stage and the window's right edge. */
const STAGE_RIGHT = 20
/** How tall the stage's header is, at the least. */
export const STAGE_HEADER_HEIGHT = 60

/**
 * EUROSKY: where the pages of the Minis tab are laid out in the tabbed
 * shell of the experimental web build
 * (`#/features/experimentalWeb/shell`), in a window with a side menu: the
 * stage, which is everything beside the menu. The Minis tab has no right
 * column, so a mini gets the room.
 *
 * Undefined anywhere else, where the pages keep to the center column.
 */
export function useMinisStage():
  | {
      /** Where the stage starts, from the window's left edge. */
      left: number
      /** How far the stage stops from the window's right edge. */
      right: number
      width: number
    }
  | undefined {
  const layout = useTabbedLayout()
  const {width: windowWidth} = useWindowDimensions()
  if (!layout || layout.menu === 'none') return undefined
  const left = layout.menuWidth + STAGE_LEFT
  return {left, right: STAGE_RIGHT, width: windowWidth - left - STAGE_RIGHT}
}

/**
 * An open mini on the stage: a sheet that fills it, with a header that says
 * which mini this is and who it is by, and holds what can be done with it.
 * The header is the app's own, like the top bar above it, so that whatever
 * the mini draws under it cannot pass for the app.
 */
export function MinisStageSheet({
  testID,
  icon,
  title,
  bylineText,
  actions,
  fill = false,
  children,
}: {
  testID?: string
  /** The mini's icon, 36 px. */
  icon: React.ReactNode
  title: string
  /** Who the mini is by, or where it is hosted. */
  bylineText?: React.ReactNode
  /** What can be done with the mini, before the button that closes it. */
  actions?: React.ReactNode
  /**
   * The sheet is exactly as tall as the window leaves, and not taller with
   * what is on it, so that a mini under the header can be given all of the
   * rest (`flex_1`) and never sets the page scrolling.
   */
  fill?: boolean
  children: React.ReactNode
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const colours = useShellColours()
  const stage = useMinisStage()
  const navigation = useNavigation<NavigationProp>()
  if (!stage) return null
  return (
    <>
      <PageBackdrop />
      <View
        testID={testID}
        style={[
          a.border,
          a.overflow_hidden,
          {
            marginLeft: stage.left,
            marginRight: stage.right,
            borderBottomWidth: 0,
            borderTopLeftRadius: SHEET_RADIUS,
            borderTopRightRadius: SHEET_RADIUS,
            borderColor: colours.line,
            backgroundColor: colours.sheet,
          },
          web({
            [fill ? 'height' : 'minHeight']: VIEWPORT_HEIGHT,
            boxShadow: colours.sheetShadow,
          }),
        ]}>
        <View
          style={[
            a.flex_row,
            a.flex_wrap,
            a.align_center,
            a.gap_md,
            a.px_lg,
            a.py_sm,
            a.border_b,
            t.atoms.border_contrast_low,
            {minHeight: STAGE_HEADER_HEIGHT},
          ]}>
          <View style={[a.flex_1, a.flex_row, a.align_center, a.gap_md]}>
            {icon}
            <View style={[a.flex_1, {minWidth: 120}]}>
              <Text
                emoji
                numberOfLines={1}
                style={[a.text_md, a.font_bold, a.leading_snug]}>
                {title}
              </Text>
              {bylineText ? (
                <Text
                  numberOfLines={1}
                  style={[
                    a.text_xs,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  {bylineText}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
            {actions}
            <Button
              testID="minisStageCloseBtn"
              label={l`Close ${title}`}
              size="small"
              color="secondary"
              variant="ghost"
              shape="round"
              onPress={() =>
                navigation.navigate('Apps', undefined, {pop: true})
              }>
              <ButtonIcon icon={CloseIcon} />
            </Button>
          </View>
        </View>
        {children}
      </View>
    </>
  )
}
