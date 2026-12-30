import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {SettingsSliderVertical_Stroke2_Corner0_Rounded as ChooseIcon} from '#/components/icons/SettingsSlider'
import * as Menu from '#/components/Menu'
import {TILES_AVAILABLE} from '#/features/tiles/availability'
import {type ColumnParts} from './columnParts'

/**
 * EUROSKY: the button at the foot of the right column that chooses what the
 * column shows, and so what brings back a part that was put away.
 */
export function ColumnMenu({parts}: {parts: ColumnParts}) {
  const {t: l} = useLingui()
  return (
    <View style={[a.flex_row]}>
      <Menu.Root>
        <Menu.Trigger label={l`Choose what this column shows`}>
          {({props}) => (
            <Button
              {...props}
              testID="columnMenuBtn"
              label={props.accessibilityLabel}
              size="tiny"
              variant="ghost"
              color="secondary">
              <ButtonIcon icon={ChooseIcon} position="left" />
              <ButtonText>
                <Trans context="button: choose what the right column shows">
                  Customize
                </Trans>
              </ButtonText>
            </Button>
          )}
        </Menu.Trigger>
        <Menu.Outer>
          <Menu.LabelText>
            <Trans>Show in this column</Trans>
          </Menu.LabelText>
          <Menu.Group>
            {TILES_AVAILABLE ? (
              <Menu.Item
                testID="columnMenuMinis"
                label={
                  parts.shows('minis')
                    ? l`Hide pinned minis`
                    : l`Show pinned minis`
                }
                onPress={() => parts.toggle('minis')}>
                <Menu.ItemText>
                  <Trans context="heading: the minis someone keeps in the right column">
                    Pinned minis
                  </Trans>
                </Menu.ItemText>
                <Menu.ItemRadio selected={parts.shows('minis')} />
              </Menu.Item>
            ) : null}
            <Menu.Item
              testID="columnMenuFeeds"
              label={
                parts.shows('feeds')
                  ? l`Hide the list of feeds`
                  : l`Show the list of feeds`
              }
              onPress={() => parts.toggle('feeds')}>
              <Menu.ItemText>
                <Trans>Feeds</Trans>
              </Menu.ItemText>
              <Menu.ItemRadio selected={parts.shows('feeds')} />
            </Menu.Item>
          </Menu.Group>
        </Menu.Outer>
      </Menu.Root>
    </View>
  )
}
