import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {
  Section,
  SectionColumns,
  type SectionLayout,
  SectionStack,
} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {type StoryCardModel, toStoryCardModel} from '#/features/stories/card'
import {renderStorySlot} from '#/features/stories/components/StoryGroup'
import {
  PREVIEW_MORE_STORIES,
  PREVIEW_STORIES,
} from '#/features/stories/preview/fixtures'

/*
 * Dev-only preview of every section layout with sample stories, for
 * reviewing at phone, tablet and desktop widths. Debug-only strings, so not
 * translated. Registered for development builds only.
 */
export function SectionsPreviewScreen() {
  const cards = [...PREVIEW_STORIES, ...PREVIEW_MORE_STORIES]
    .map(story => toStoryCardModel(story, ['en']))
    .filter((card): card is StoryCardModel => !!card)
  const pictured = cards.filter(card => !!card.imageUrl)
  /* Sample a story without a picture into most sections. */
  const mixed = (from: number, count: number) => {
    const slice = cards.slice(from, from + count)
    return [slice[0], {...slice[1], imageUrl: null}, ...slice.slice(2)]
  }
  const common = {
    keyExtractor: (card: StoryCardModel) => card.key,
    hasPicture: (card: StoryCardModel) => !!card.imageUrl,
    renderItem: renderStorySlot,
  }
  const sections: {
    note: string
    layout: SectionLayout
    title?: string
    titleSize?: 'display' | 'section' | 'label'
    description?: string
    items: StoryCardModel[]
    accentIndex?: number
    actions?: boolean
  }[] = [
    {
      note: 'Priority grid, display title, accent on the lead',
      layout: 'priority',
      title: 'Today',
      titleSize: 'display',
      description: 'The stories most European outlets are covering right now.',
      items: mixed(0, 10),
      accentIndex: 0,
      actions: true,
    },
    {
      note: 'Lead and list',
      layout: 'leadList',
      title: 'Politics',
      description: 'Elections, coalitions and the institutions of Europe.',
      items: mixed(4, 6),
      actions: true,
    },
    {
      note: 'Lead and a long list: the list runs in two columns under the lead',
      layout: 'leadList',
      title: 'Sport',
      items: mixed(2, 10),
      actions: true,
    },
    {
      note: 'Ranked list',
      layout: 'ranked',
      title: 'Most discussed',
      description: 'Ranked by posts on the open social web in the last day.',
      items: cards.slice(2, 12),
    },
    {
      note: 'Medium row',
      layout: 'mediumRow',
      title: 'Climate',
      items: pictured.slice(3, 7),
      actions: true,
    },
    {
      note: 'Small row',
      layout: 'smallRow',
      title: 'Sport',
      items: pictured.slice(5, 11),
    },
    {
      note: 'Grid',
      layout: 'grid',
      title: 'Picked for you',
      description: 'One to four columns by width; never scrolls sideways.',
      items: pictured.slice(0, 8),
    },
    {
      note: 'Single, label title',
      layout: 'single',
      title: 'In depth',
      titleSize: 'label',
      items: [pictured[2]],
    },
    {
      note: 'List column, no description',
      layout: 'list',
      title: 'More stories',
      items: cards.slice(8, 20),
      actions: true,
    },
  ]
  return (
    <Layout.Screen testID="sectionsPreviewScreen">
      <Layout.Content>
        <SectionStack testID="sectionsPreview">
          <View style={[a.pt_xl]} />
          {sections.map(section => (
            <View key={section.note}>
              <NoteText>{section.note}</NoteText>
              <Section
                {...common}
                layout={section.layout}
                title={section.title}
                titleSize={section.titleSize}
                description={section.description}
                items={section.items.filter(Boolean)}
                accentIndex={section.accentIndex}
                actions={
                  section.actions
                    ? [{label: 'More', text: 'More', to: '/stories'}]
                    : []
                }
              />
            </View>
          ))}
          <View>
            <NoteText>Topic columns</NoteText>
            <SectionColumns
              {...common}
              title="Around Europe"
              columns={[
                {key: 'a', title: 'Business', items: mixed(1, 4)},
                {key: 'b', title: 'Culture', items: mixed(5, 4)},
                {key: 'c', title: 'Technology', items: mixed(9, 4)},
                {key: 'd', title: 'Science', items: mixed(13, 4)},
              ]}
            />
          </View>
          <View style={[a.pb_5xl]} />
        </SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}

function NoteText({children}: {children: string}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.text_xs,
        a.font_semi_bold,
        a.pb_sm,
        {color: t.palette.primary_600},
      ]}>
      {children}
    </Text>
  )
}
