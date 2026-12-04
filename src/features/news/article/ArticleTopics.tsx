import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useGlobalLabelStrings} from '#/lib/moderation/useGlobalLabelStrings'
import {getDefinition, getLabelStrings} from '#/lib/moderation/useLabelInfo'
import {useLabelDefinitions} from '#/state/preferences'
import {atoms as a, useTheme} from '#/alf'
import {Hashtag_Stroke2_Corner0_Rounded as HashtagIcon} from '#/components/icons/Hashtag'
import {Text} from '#/components/Typography'
import {type NewsTopic} from '../labeler'

/**
 * The article's topics from the news labeler, shown large above the headline.
 * The most common topic leads in the primary color; the rest follow quieter.
 */
export function ArticleTopics({topics}: {topics: NewsTopic[]}) {
  if (!topics.length) return null
  return (
    <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
      {topics.map((topic, index) => (
        <TopicPill key={topic.label.val} topic={topic} lead={index === 0} />
      ))}
    </View>
  )
}

function TopicPill({topic, lead}: {topic: NewsTopic; lead: boolean}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {labelDefs} = useLabelDefinitions()
  const globalLabelStrings = useGlobalLabelStrings()
  const def = getDefinition(labelDefs, topic.label)
  const name = getLabelStrings(i18n.locale, globalLabelStrings, def).name
  const color = lead ? t.palette.primary_600 : t.atoms.text_contrast_high.color

  return (
    <View
      accessible
      accessibilityLabel={l({
        message: `Topic: ${name}`,
        comment: 'Accessibility label for a topic tag on a news article',
      })}
      accessibilityHint={l({
        message: 'Tagged by the Eurosky news labeler',
        comment: 'Accessibility hint for a topic tag on a news article',
      })}
      style={[
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.px_md,
        a.py_sm,
        a.rounded_full,
        lead ? {backgroundColor: t.palette.primary_50} : t.atoms.bg_contrast_50,
      ]}>
      <HashtagIcon size="md" fill={color} />
      <Text emoji style={[a.text_lg, a.font_bold, {color}]}>
        {name}
      </Text>
    </View>
  )
}
