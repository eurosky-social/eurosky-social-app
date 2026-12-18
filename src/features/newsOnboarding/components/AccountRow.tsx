import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {formatCount} from '#/view/com/util/numeric/format'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {displayName, languageByCode} from '../data/languages'
import {topicByCode} from '../data/topics'
import {placeById, placeFlag, placeName} from '../logic/places'
import {labelLanguage} from '../logic/selection'
import {type FakeAccount, type MatchReason, type Selection} from '../types'

/** Pick a stable colour per name from the theme's accent ramps. */
function monogramColor(name: string, palette: Record<string, string>) {
  const ramps = ['primary_500', 'positive_500', 'pink', 'negative_400']
  let sum = 0
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i)
  return palette[ramps[sum % ramps.length]] ?? palette.primary_500
}

/** Initials in a coloured circle, standing in for a fake account's avatar. */
export function Monogram({name, size = 44}: {name: string; size?: number}) {
  const t = useTheme()
  const initials = name
    .replace(/^(Dr\.|Prof\.)\s+/g, '')
    .split(/\s+/)
    .map(word => word.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        a.rounded_full,
        a.align_center,
        a.justify_center,
        {
          width: size,
          height: size,
          backgroundColor: monogramColor(name, t.palette),
        },
      ]}>
      <Text
        style={[a.font_bold, {color: t.palette.white, fontSize: size * 0.38}]}>
        {initials}
      </Text>
    </View>
  )
}

/**
 * One suggested account as a grid card: who they are, what they wrote
 * last, why they match, who else follows them, and Follow. Existing follows
 * are real and can't be toggled here.
 */
export function AccountRow({
  account,
  reasons,
  following,
  existing,
  hasFollows,
  selection,
  onToggle,
}: {
  account: FakeAccount
  reasons: MatchReason[]
  following: boolean
  existing: boolean
  /** Whether the reader follows anyone yet; social proof needs someone. */
  hasFollows: boolean
  selection: Selection
  onToggle: () => void
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const language = selection.appLanguage
  const german = labelLanguage(language) === 'de'

  const reasonLabels = reasons
    .map(reason => {
      if (reason.kind === 'topic') {
        const topic = topicByCode(reason.code)
        return topic && (german ? topic.shortLabel.de : topic.shortLabel.en)
      }
      if (reason.kind === 'place') {
        const place = placeById(reason.id)
        return place && `${placeFlag(place)} ${placeName(place, language)}`
      }
      if (selection.newsLanguages.length < 2) return undefined
      const lang = languageByCode(reason.code)
      return lang && l`Writes in ${displayName(lang)}`
    })
    .filter((label): label is string => !!label)
    .slice(0, 3)

  const headline =
    selection.newsLanguages
      .map(code => account.latestHeadline[code])
      .find(Boolean) ??
    account.latestHeadline[german ? 'de' : 'en'] ??
    Object.values(account.latestHeadline)[0]

  const proof =
    hasFollows && account.followedByCount > 0
      ? plural(account.followedByCount, {
          one: 'Followed by # person you follow',
          other: 'Followed by # people you follow',
        })
      : l`${formatCount(i18n, account.followerCount)} followers`

  return (
    <View testID={`account-${account.did}`} style={[a.flex_1, a.gap_md]}>
      <View style={[a.flex_row, a.align_center, a.gap_md]}>
        <Monogram name={account.displayName} />
        <View style={[a.flex_1, {minWidth: 0}]}>
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_md, a.font_bold, a.leading_tight]}>
            {account.displayName}
          </Text>
          {account.affiliation && (
            <Text
              emoji
              numberOfLines={1}
              style={[a.text_sm, t.atoms.text_contrast_medium]}>
              {account.affiliation}
            </Text>
          )}
        </View>
      </View>
      {headline && (
        <Text
          emoji
          numberOfLines={3}
          style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
          {headline}
        </Text>
      )}
      <View style={[a.flex_1]} />
      {reasonLabels.length > 0 && (
        <View style={[a.flex_row, a.flex_wrap, a.gap_xs]}>
          {reasonLabels.map(label => (
            <Text
              emoji
              key={label}
              style={[
                a.text_xs,
                a.font_semi_bold,
                a.px_xs,
                a.py_2xs,
                t.atoms.bg_contrast_50,
                t.atoms.text_contrast_high,
              ]}>
              {label}
            </Text>
          ))}
        </View>
      )}
      <View style={[a.flex_row, a.align_center, a.justify_between, a.gap_sm]}>
        <Text
          numberOfLines={1}
          style={[a.flex_1, a.text_xs, t.atoms.text_contrast_medium]}>
          {proof}
        </Text>
        <Button
          testID={`follow-${account.did}`}
          label={
            following
              ? l`Unfollow ${account.displayName}`
              : l`Follow ${account.displayName}`
          }
          color={following ? 'secondary' : 'primary'}
          size="small"
          disabled={existing}
          onPress={onToggle}>
          <ButtonText>{following ? l`Following` : l`Follow`}</ButtonText>
        </Button>
      </View>
    </View>
  )
}
