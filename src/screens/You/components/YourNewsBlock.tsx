import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {ButtonIcon, ButtonText} from '#/components/Button'
import {PencilLine_Stroke2_Corner0_Rounded as PencilIcon} from '#/components/icons/Pencil'
import {Link} from '#/components/Link'
import {SectionListPanel, useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {useThemeName} from '#/features/news/dutch/queries'
import {useNewsPreferences} from '#/features/newsPreferences'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {useListFormat, usePlaceNames} from '#/features/newsPreferences/names'
import {Block} from './parts'

/**
 * What the reader's news is made from: their home, the other places they
 * follow, their languages and their topics, with Edit to change them on
 * “What’s in your Today”.
 */
export function YourNewsBlock() {
  const {t: l} = useLingui()
  const {preferences} = useNewsPreferences()
  const languages = useNewsLanguages()
  const {placeName, placeIcon, languageName} = usePlaceNames()
  const listFormat = useListFormat()
  const themeName = useThemeName()
  const place = (id: string) =>
    [placeIcon(id), placeName(id)].filter(Boolean).join(' ')
  const places = preferences.places.filter(id => id !== preferences.home)
  return (
    <Block
      testID="youNews"
      title={l`Your news`}
      description={l`What Today, Videos and Latest are made from.`}
      trailing={
        <Link
          testID="youNewsEdit"
          to="/settings/today"
          label={l`Change what’s in your news`}
          color="secondary"
          size="small">
          <ButtonIcon icon={PencilIcon} />
          <ButtonText>
            <Trans context="change your news">Edit</Trans>
          </ButtonText>
        </Link>
      }>
      <SectionListPanel>
        <Row label={l`Home`}>
          <Value
            text={preferences.home ? place(preferences.home) : undefined}
          />
        </Row>
        <Row label={l`Places you follow`}>
          {places.length > 0 ? (
            <Chips items={places.map(id => ({key: id, text: place(id)}))} />
          ) : (
            <Value />
          )}
        </Row>
        <Row label={l`Languages`}>
          <Value text={listFormat(languages.map(languageName))} />
        </Row>
        <Row label={l`Topics`}>
          {preferences.topics.length > 0 ? (
            <Chips
              items={preferences.topics.map(slug => ({
                key: slug,
                text: themeName(slug),
              }))}
            />
          ) : (
            <Value />
          )}
        </Row>
      </SectionListPanel>
    </Block>
  )
}

/** One fact: its name, and beside it (under it on phones) the reader's choice. */
function Row({label, children}: {label: string; children: React.ReactNode}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  return (
    <View
      style={[
        gtMobile ? [a.flex_row, a.align_center, a.gap_lg] : a.gap_xs,
        a.px_lg,
        a.py_md,
        {minHeight: 56},
      ]}>
      <Text
        style={[
          a.text_md,
          a.leading_snug,
          a.font_medium,
          t.atoms.text_contrast_medium,
          gtMobile && {width: 180},
        ]}>
        {label}
      </Text>
      <View style={[a.flex_1]}>{children}</View>
    </View>
  )
}

/** A choice in words, or “None yet” where nothing is chosen. */
function Value({text}: {text?: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <Text
      emoji
      style={[
        a.text_md,
        a.leading_snug,
        text ? t.atoms.text : t.atoms.text_contrast_medium,
      ]}>
      {text || l({message: 'None yet', context: 'nothing chosen'})}
    </Text>
  )
}

function Chips({items}: {items: {key: string; text: string}[]}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <View role="list" style={[a.flex_row, a.flex_wrap, a.gap_xs]}>
      {items.map(item => (
        <View
          key={item.key}
          role="listitem"
          style={[
            a.px_md,
            a.rounded_full,
            {paddingVertical: 6, backgroundColor: surfaces.cardPressed},
          ]}>
          <Text emoji style={[a.text_sm, a.font_medium, t.atoms.text]}>
            {item.text}
          </Text>
        </View>
      ))}
    </View>
  )
}
