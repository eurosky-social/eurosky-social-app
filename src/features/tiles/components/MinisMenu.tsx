import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {PressableWithHover} from '#/view/com/util/PressableWithHover'
import {atoms as a, useTheme} from '#/alf'
import {
  Apps_Filled_Corner0_Rounded as AppsFilledIcon,
  Apps_Stroke2_Corner0_Rounded as AppsIcon,
} from '#/components/icons/Apps'
import {Text} from '#/components/Typography'
import {useCategoryName} from '../categoryName'
import {chooseCategory, useChosenCategory} from '../chosenCategory'
import {useTilesCuration} from '../curation'
import {listedOfficialMinis, type ScreenMini} from '../official'
import {OfficialMiniIcon, useOfficialMiniName} from './OfficialMinis'

/**
 * EUROSKY: the side menu of the Minis tab, in the experimental web build
 * (`#/features/experimentalWeb/shell`): the whole tab, mu's own minis that
 * open as a page, and the categories, which the tab then leaves out of its
 * own header (`AppsScreen`).
 */
export function MinisMenu({routeName}: {routeName: string}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const curation = useTilesCuration()
  const chosen = useChosenCategory()
  const categoryName = useCategoryName()
  const onTab = routeName === 'Apps'
  const categories = curation?.categories ?? []
  const pages = listedOfficialMinis().filter(
    (mini): mini is ScreenMini => mini.kind === 'screen',
  )

  const show = (category: string | undefined) => {
    chooseCategory(category)
    if (!onTab) navigation.navigate('Apps', undefined, {pop: true})
  }
  const all = onTab && chosen === undefined
  const AllIcon = all ? AppsFilledIcon : AppsIcon

  return (
    <View testID="minisMenu">
      <Row
        testID="minisMenuAll"
        label={l`Show all minis`}
        selected={all}
        onPress={() => show(undefined)}>
        <AllIcon aria-hidden={true} width={28} style={t.atoms.text} />
        <RowText selected={all} large>
          <Trans context="menu item: every mini there is">All minis</Trans>
        </RowText>
      </Row>
      {pages.map(mini => (
        <PageRow
          key={mini.id}
          mini={mini}
          selected={routeName === mini.screen}
          onPress={() =>
            // @ts-expect-error a screen mini names its screen as the navigator knows it
            navigation.navigate(mini.screen, undefined, {pop: true})
          }
        />
      ))}
      {categories.length > 0 ? (
        <>
          <View
            style={[a.my_sm, a.mx_md, a.border_t, t.atoms.border_contrast_low]}
          />
          <Text
            style={[
              a.px_md,
              a.pt_xs,
              a.pb_xs,
              a.text_sm,
              a.font_semi_bold,
              t.atoms.text_contrast_medium,
            ]}>
            <Trans context="heading: the kinds of minis">Categories</Trans>
          </Text>
          {categories.map(category => {
            const name = categoryName(category)
            const selected = onTab && chosen === category.id
            return (
              <Row
                key={category.id}
                testID={`minisMenuCategory-${category.id}`}
                label={l`Show the minis in ${name}`}
                selected={selected}
                onPress={() => show(category.id)}>
                <RowText selected={selected}>{name}</RowText>
              </Row>
            )
          })}
        </>
      ) : null}
    </View>
  )
}

function PageRow({
  mini,
  selected,
  onPress,
}: {
  mini: ScreenMini
  selected: boolean
  onPress: () => void
}) {
  const name = useOfficialMiniName(mini)
  return (
    <Row
      testID={`minisMenuPage-${mini.id}`}
      label={name}
      selected={selected}
      onPress={onPress}>
      <View style={[a.align_center, {width: 28}]}>
        <OfficialMiniIcon mini={mini} size={24} />
      </View>
      <RowText selected={selected} large>
        {name}
      </RowText>
    </Row>
  )
}

function Row({
  testID,
  label,
  selected,
  onPress,
  children,
}: {
  testID: string
  label: string
  selected: boolean
  onPress: () => void
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <PressableWithHover
      testID={testID}
      style={[
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.px_md,
        a.py_sm,
        a.rounded_full,
        a.outline_inset_1,
        a.transition_color,
        {minHeight: 44},
      ]}
      hoverStyle={t.atoms.bg_contrast_25}
      onPress={onPress}
      role="button"
      aria-pressed={selected}
      accessibilityLabel={label}
      accessibilityHint="">
      {children}
    </PressableWithHover>
  )
}

function RowText({
  selected,
  large = false,
  children,
}: {
  selected: boolean
  /** The size of the side menu's main items; the smaller one is for a list under a heading. */
  large?: boolean
  children: React.ReactNode
}) {
  return (
    <Text
      numberOfLines={1}
      style={[
        a.flex_1,
        large ? a.text_xl : a.text_md,
        selected ? a.font_bold : a.font_normal,
      ]}>
      {children}
    </Text>
  )
}
