import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {CELL_PADDING} from '#/features/newsCards/FrontPage/BoxGrid'
import {NewsCard} from '#/features/newsCards/NewsCard'
import {accountByDid} from '../data/accounts'
import {toPostArticle} from '../data/stories'
import {topicByCode} from '../data/topics'
import {promptSamples} from '../logic/forYou'
import {placeById, placeFlag, placeName} from '../logic/places'
import {labelLanguage} from '../logic/selection'
import {type InlinePrompt as Prompt, type Selection} from '../types'
import {Monogram} from './AccountRow'
import {CellGrid} from './CellGrid'

/**
 * A suggestion between sections that leads with content: a tinted band with
 * a few stories of the topic, place or account on offer, then the ask, with
 * its buttons on the left. Accepting adds a section below it.
 */
export function InlinePrompt({
  prompt,
  selection,
  onAccept,
  onDismiss,
}: {
  prompt: Prompt
  selection: Selection
  onAccept: () => void
  onDismiss: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const language = labelLanguage(selection.appLanguage)
  const samples = promptSamples(prompt, selection)

  let name = ''
  let why = ''
  let avatar: React.ReactNode = null
  if (prompt.kind === 'addTopic') {
    const topic = topicByCode(prompt.topic)
    name = topic ? topic.shortLabel[language] : ''
    why = l`Readers like you also follow ${name}.`
  } else if (prompt.kind === 'addPlace') {
    const place = placeById(prompt.placeId)
    name = place
      ? `${placeFlag(place)} ${placeName(place, selection.appLanguage)}`
      : ''
    why = l`Get more from ${name}, not only its top stories.`
  } else {
    const account = accountByDid(prompt.did)
    name = account?.displayName ?? ''
    why = account?.affiliation
      ? l`${account.affiliation} – covers what you follow.`
      : l`Covers what you follow.`
    avatar = account && <Monogram name={account.displayName} size={40} />
  }
  const action = prompt.kind === 'follow' ? l`Follow ${name}` : l`Add ${name}`

  return (
    <View
      testID={`inlinePrompt-${prompt.id}`}
      accessibilityRole="summary"
      style={[
        a.border_t,
        a.border_b,
        a.mt_2xl,
        t.atoms.border_contrast_low,
        {backgroundColor: t.palette.primary_25},
      ]}>
      <View
        style={[a.flex_row, a.align_center, a.gap_md, {padding: CELL_PADDING}]}>
        {avatar}
        <View style={[a.flex_1, a.gap_2xs]}>
          <Text
            style={[
              a.text_xs,
              a.font_bold,
              {color: t.palette.primary_500, letterSpacing: 0.6},
            ]}>
            {l`MORE FOR YOU`}
          </Text>
          <Text
            emoji
            accessibilityRole="header"
            style={[a.text_2xl, a.font_bold, a.leading_tight]}>
            {name}
          </Text>
          <Text emoji style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {why}
          </Text>
        </View>
      </View>
      {samples.length > 0 && (
        <View style={[t.atoms.bg]}>
          <CellGrid
            items={samples}
            columns={gtMobile ? samples.length : 1}
            renderItem={story => (
              <NewsCard
                article={toPostArticle(story, language)}
                size="compact"
              />
            )}
          />
        </View>
      )}
      <View
        style={[a.flex_row, a.flex_wrap, a.gap_sm, {padding: CELL_PADDING}]}>
        <Button
          testID={`inlinePromptAccept-${prompt.id}`}
          label={action}
          color="primary"
          size="large"
          onPress={onAccept}>
          <ButtonText>{action}</ButtonText>
        </Button>
        <Button
          testID={`inlinePromptDismiss-${prompt.id}`}
          label={l`Not now`}
          color="secondary"
          size="large"
          onPress={onDismiss}>
          <ButtonText>{l`Not now`}</ButtonText>
        </Button>
      </View>
    </View>
  )
}
