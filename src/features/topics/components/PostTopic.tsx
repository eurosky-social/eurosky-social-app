import {type StyleProp, View, type ViewStyle} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {InlineLinkText} from '#/components/Link'
import {Text} from '#/components/Typography'
import {TOPICS_ENABLED} from '../config'
import {topicLink} from '../links'
import {topicOfTags} from '../tag'

/**
 * "› Photo of the Day" after a post's author: the topic the post chose, as
 * its author spelled it, linking to the topic's page. Only first posts of a
 * thread carry a topic; on a reply it is ignored, as the topics service does.
 */
export function PostTopic({
  record,
  disabled = false,
  style,
}: {
  record: {tags?: string[]; reply?: unknown} | undefined
  /** Shown without a link, as where the post itself can't be opened. */
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  if (!TOPICS_ENABLED || !record || record.reply) return null
  const topic = topicOfTags(record.tags)
  if (!topic) return null

  const textStyle = [
    a.text_md,
    a.font_semi_bold,
    a.leading_tight,
    t.atoms.text,
    a.flex_shrink,
  ]
  return (
    <View
      testID="postTopic"
      style={[a.flex_row, a.align_end, a.flex_shrink, a.gap_xs, style]}>
      <Text
        accessible={false}
        style={[a.text_md, a.leading_tight, t.atoms.text_contrast_medium]}>
        ›
      </Text>
      {disabled ? (
        <Text emoji numberOfLines={1} style={textStyle}>
          {topic.display}
        </Text>
      ) : (
        <InlineLinkText
          to={topicLink(topic.display)}
          label={l`Topic: ${topic.display}`}
          emoji
          numberOfLines={1}
          disableMismatchWarning
          style={textStyle}>
          {topic.display}
        </InlineLinkText>
      )}
    </View>
  )
}
