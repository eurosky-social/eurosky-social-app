import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {ColumnMenu} from '#/view/shell/desktop/ColumnMenu'
import {useColumnParts} from '#/view/shell/desktop/columnParts'
import {DesktopFeeds} from '#/view/shell/desktop/Feeds'
import {atoms as a, web} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {TimesLarge_Stroke2_Corner0_Rounded as CloseIcon} from '#/components/icons/Times'
import {Text} from '#/components/Typography'
import {useShellColours, useTabbedShell} from '#/features/experimentalWeb/shell'
import {PinnedMinis} from '#/features/tiles/components/PinnedMinis'

/**
 * EUROSKY: the signed-in right column of the experimental web build
 * (`#/features/experimentalWeb`): pinned minis and the feeds, either of
 * which can be put away. Donate, Feedback, Privacy and Terms are at the foot
 * of the side menu there (`NavFooterLinks`). The search box stays in sight
 * above while this scrolls.
 *
 * In the tabbed shell (`#/features/experimentalWeb/shell`) each part is a
 * card that stands on the page, and the search box and those four links
 * are in the top bar.
 */
export function ExperimentalColumn() {
  const {t: l} = useLingui()
  const parts = useColumnParts()
  const tabbed = useTabbedShell()
  const colours = useShellColours()
  const card = tabbed
    ? [
        a.p_md,
        a.border,
        {
          borderRadius: 18,
          borderColor: colours.line,
          backgroundColor: colours.sheet,
        },
        web({boxShadow: colours.cardShadow}),
      ]
    : undefined
  return (
    <View
      testID="rightColumnScroll"
      style={[
        a.gap_lg,
        a.flex_shrink,
        web({minHeight: 0, overflowY: 'auto', scrollbarWidth: 'none'}),
        // Room for the cards' shadows, which the scrolling would cut off.
        tabbed && [a.px_2xs, a.pb_lg],
      ]}>
      {parts.shows('minis') && <PinnedMinis />}
      {parts.shows('feeds') && (
        <View testID="rightColumnFeeds" style={card}>
          <View style={[a.flex_row, a.align_center, a.pl_sm, a.pb_2xs]}>
            <Text style={[a.flex_1, a.text_md, a.font_semi_bold]}>
              <Trans>Feeds</Trans>
            </Text>
            <Button
              testID="hideColumnFeedsBtn"
              label={l`Hide the list of feeds`}
              size="tiny"
              variant="ghost"
              color="secondary"
              shape="round"
              onPress={() => parts.toggle('feeds')}>
              <ButtonIcon icon={CloseIcon} />
            </Button>
          </View>
          <DesktopFeeds />
        </View>
      )}
      <ColumnMenu parts={parts} />
    </View>
  )
}
