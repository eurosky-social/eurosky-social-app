import {View} from 'react-native'
import {Image} from 'expo-image'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {type StoryHeaderData} from './types'

/**
 * The top of the story page: headline, theme and time span, picture,
 * summary, then its figures. A page title rather than a card: the headline
 * leads and the picture follows. Without a picture the text leads on its
 * own; no empty frame.
 */
export function StoryHeader({
  story,
  stats,
  action,
}: {
  story: StoryHeaderData
  /** The figures under the summary: `StoryStats`. */
  stats?: React.ReactNode
  /** Between the headline and the image: the page's call to action. */
  action?: React.ReactNode
}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const {t: l, i18n} = useLingui()
  const date = (iso: string) =>
    i18n.date(new Date(iso), {day: 'numeric', month: 'short'})
  const time = (iso: string) =>
    i18n.date(new Date(iso), {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  const meta = [
    ...(story.theme ? [story.theme] : []),
    ...(story.firstSeen
      ? [
          l({
            message: `began ${date(story.firstSeen)}`,
            comment: 'When a news story began, e.g. began 3 Dec',
          }),
        ]
      : []),
    ...(story.lastSeen
      ? [
          l({
            message: `updated ${time(story.lastSeen)}`,
            comment: 'When a news story last had a new article',
          }),
        ]
      : []),
  ]
  return (
    <View testID="storyHeader" style={[a.gap_lg]}>
      <Text
        emoji
        accessibilityRole="header"
        style={[
          gtMobile ? a.text_5xl : a.text_3xl,
          a.font_bold,
          a.leading_tight,
          t.atoms.text,
        ]}>
        {story.headline}
      </Text>
      {meta.length > 0 && (
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          {meta.join(' · ')}
        </Text>
      )}
      {action}
      {story.imageUrl && (
        <View
          style={[
            a.w_full,
            a.rounded_md,
            a.overflow_hidden,
            t.atoms.bg_contrast_50,
            {aspectRatio: 16 / 9},
          ]}>
          <Image
            source={{uri: story.imageUrl}}
            style={[a.flex_1]}
            contentFit="cover"
            accessibilityIgnoresInvertColors
            accessible={false}
            aria-hidden
          />
        </View>
      )}
      {story.summary && (
        <Text
          emoji
          style={[
            gtMobile ? a.text_xl : a.text_lg,
            a.leading_snug,
            t.atoms.text,
            {maxWidth: 760},
          ]}>
          {story.summary}
        </Text>
      )}
      {stats}
    </View>
  )
}
