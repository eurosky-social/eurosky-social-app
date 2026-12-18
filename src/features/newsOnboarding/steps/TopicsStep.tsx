import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import * as Toggle from '#/components/forms/Toggle'
import {Text} from '#/components/Typography'
import {CELL_PADDING} from '#/features/newsCards/FrontPage/BoxGrid'
import {SelectIndicator} from '../components/CellGrid'
import {FrontPagePreview, StoryStrip} from '../components/FrontPagePreview'
import {type StepProps, StepShell} from '../components/StepShell'
import {TOPICS} from '../data/topics'
import {frontPageBlocks} from '../logic/frontPage'
import {placeById, placeName} from '../logic/places'
import {CONFIRM_BELOW, labelLanguage, NUDGE_TARGET} from '../logic/selection'
import {sampleHeadline, topicTags} from '../logic/stories'
import {suggestPlaces} from '../logic/suggest'
import {dispatchOnboarding, useOnboardingState} from '../state'
import {type Topic} from '../types'

/**
 * Step 3: the 17 IPTC topics as a plain list beside the reader's front page,
 * which starts empty and gains a block of stories with each pick. On narrow
 * screens each pick opens its stories right under it instead.
 */
export function TopicsStep({
  device,
  onBack,
  onContinue,
  devControls,
}: StepProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const {selection} = useOnboardingState()
  const count = selection.topics.length
  const devicePlaces = suggestPlaces(device)
  const deviceCountry = devicePlaces
    .map(placeById)
    .find(place => place?.kind === 'country')
  const language = labelLanguage(selection.appLanguage)
  /* Places come next; until then the device's stand in for “local”. */
  const blocks = frontPageBlocks(
    selection,
    selection.places.length ? selection.places : devicePlaces,
  )

  const tagsFor = (topic: Topic) =>
    topicTags(topic.code, deviceCountry?.id).map(tag =>
      tag === 'popular' && deviceCountry
        ? l`Popular in ${placeName(deviceCountry, selection.appLanguage)}`
        : l`Trending`,
    )

  return (
    <StepShell
      step="topics"
      title={l`What do you want to follow?`}
      subtitle={l`Pick ${NUDGE_TARGET} or more for a richer front page.`}
      header={
        <Text
          testID="topicCounter"
          accessibilityLiveRegion="polite"
          style={[
            a.text_md,
            a.font_semi_bold,
            count >= NUDGE_TARGET
              ? {color: t.palette.positive_500}
              : t.atoms.text_contrast_high,
          ]}>
          {count >= NUDGE_TARGET
            ? plural(count, {
                one: '# selected – great start',
                other: '# selected – great start',
              })
            : plural(count, {one: '# selected', other: '# selected'})}
        </Text>
      }
      count={count}
      confirmDescription={l`Fewer than ${CONFIRM_BELOW} topics makes for a thin front page.`}
      onBack={onBack}
      onContinue={onContinue}
      split
      aside={<FrontPagePreview blocks={blocks} labelLanguage={language} />}
      devControls={devControls}>
      <View
        accessibilityRole="list"
        accessibilityLabel={l`Topics`}
        accessibilityHint={l`Select the topics you want on your front page`}
        style={[a.border, t.atoms.border_contrast_low]}>
        {TOPICS.map((topic, i) => {
          const selected = selection.topics.includes(topic.code)
          const block = blocks.find(b => b.topic === topic.code)
          return (
            <View
              key={topic.code}
              style={[i > 0 && a.border_t, t.atoms.border_contrast_low]}>
              <Toggle.Item
                testID={`topic-${topic.code}`}
                name={topic.code}
                label={topic.shortLabel[language]}
                value={selected}
                onChange={() =>
                  dispatchOnboarding({
                    type: 'toggle',
                    field: 'topics',
                    value: topic.code,
                  })
                }>
                <TopicRow
                  label={topic.shortLabel[language]}
                  headline={sampleHeadline(topic.code, selection)}
                  tags={tagsFor(topic)}
                />
              </Toggle.Item>
              {!gtMobile && selected && block && block.stories.length > 0 && (
                <StoryStrip block={block} labelLanguage={language} />
              )}
            </View>
          )
        })}
      </View>
    </StepShell>
  )
}

function TopicRow({
  label,
  headline,
  tags,
}: {
  label: string
  headline?: string
  tags: string[]
}) {
  const t = useTheme()
  const ctx = Toggle.useItemContext()
  const interacted = ctx.hovered || ctx.focused || ctx.pressed
  return (
    <View
      style={[
        a.flex_1,
        a.flex_row,
        a.align_center,
        a.gap_md,
        {padding: CELL_PADDING},
        interacted && t.atoms.bg_contrast_25,
        ctx.selected && {backgroundColor: t.palette.primary_25},
      ]}>
      <View style={[a.flex_1, a.gap_2xs, {minWidth: 0}]}>
        <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
          <Text style={[a.text_lg, a.font_bold, a.leading_tight]}>{label}</Text>
          {tags.map(tag => (
            <Text
              key={tag}
              style={[
                a.text_2xs,
                a.font_semi_bold,
                a.px_xs,
                a.py_2xs,
                t.atoms.bg_contrast_50,
                t.atoms.text_contrast_high,
              ]}>
              {tag}
            </Text>
          ))}
        </View>
        {headline && (
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {headline}
          </Text>
        )}
      </View>
      <SelectIndicator selected={ctx.selected} />
    </View>
  )
}
