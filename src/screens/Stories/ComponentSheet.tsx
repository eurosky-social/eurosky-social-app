import {Children, useState} from 'react'
import {ScrollView, View} from 'react-native'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {LinkCard} from '#/components/news/LinkCard'
import {LinkSource} from '#/components/news/LinkSource'
import {OutletAvatarsPreviewProvider} from '#/components/news/OutletLogo'
import {StoryCard} from '#/components/news/StoryCard'
import {StoryHeader} from '#/components/news/StoryHeader'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {type StoryCardData, type VideoCardData} from '#/components/news/types'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {toLinkCardData, toStoryCardModel} from '#/features/stories/card'
import {
  gradient,
  PREVIEW_MORE_STORIES,
  PREVIEW_OUTLET_AVATARS,
  PREVIEW_STORIES,
  PREVIEW_STORY_PAGE,
} from '#/features/stories/preview/fixtures'
import {eventArticles, toStoryTopLine} from '#/features/stories/storyPage'

/*
 * Dev-only sheet of the news cards (EUR-773): every size, with and without a
 * picture, accented, and the video family, on the tinted page. Debug-only
 * strings, so not translated. Registered for development builds only.
 */

const THEME_NAMES: Record<string, string> = {
  'crime-law-and-justice': 'Crime, law and justice',
  politics: 'Politics',
  economy: 'Economy',
  sport: 'Sport',
}
const themeName = (slug: string) => THEME_NAMES[slug] ?? slug

const STORIES = [...PREVIEW_STORIES, ...PREVIEW_MORE_STORIES]
  .map(story => toStoryCardModel(story, ['en'], themeName))
  .filter((card): card is StoryCardData => !!card)
const PICTURED = STORIES.filter(card => !!card.imageUrl)
const noPicture = (card: StoryCardData) => ({...card, imageUrl: null})

const LINKS = PREVIEW_STORY_PAGE.events
  .flatMap(eventArticles)
  .map(toLinkCardData)
const LINKS_PICTURED = LINKS.filter(link => !!link.imageUrl)
const LINKS_BARE = LINKS.filter(link => !link.imageUrl)

const HOUR = 60 * 60 * 1000
const AGO = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString()
const VIDEOS: VideoCardData[] = [
  {
    key: 'v1',
    href: '/dev/news-components',
    kind: 'video',
    title: 'How the energy deal was done, in four minutes',
    thumbnail: gradient('#3a4a5c', '#1d2733'),
    channel: {
      name: 'Reuters',
      avatar: PREVIEW_OUTLET_AVATARS.get('did:plc:dddddddddddddddddddddddd'),
    },
    durationSeconds: 252,
    at: AGO(2),
  },
  {
    key: 's1',
    href: '/dev/news-components',
    kind: 'short',
    title: 'Lava reaches the road at Grindavík',
    thumbnail: gradient('#c0612b', '#3b1a0e'),
    channel: {name: 'RÚV'},
    at: AGO(1),
  },
  {
    key: 'l1',
    href: '/dev/news-components',
    kind: 'live',
    title: 'EU summit: leaders arrive for the second day',
    thumbnail: gradient('#25408f', '#0e1a40'),
    channel: {name: 'Euronews'},
    viewers: 3100,
    at: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
  },
  {
    key: 'v2',
    href: '/dev/news-components',
    kind: 'video',
    title: 'Video with no known length (what Bluesky gives us today)',
    thumbnail: gradient('#5e9a5c', '#2b4a2a'),
    channel: {name: 'NOS'},
    at: AGO(5),
  },
  {
    key: 's2',
    href: '/dev/news-components',
    kind: 'short',
    title: 'Farmers block the ring road for a third day',
    thumbnail: gradient('#8e4f78', '#3a1d31'),
    channel: {name: 'Le Monde'},
    at: AGO(3),
  },
]

export function NewsComponentsPreviewScreen() {
  const s = useNewsSurfaces()
  const {gtMobile, gtTablet} = useBreakpoints()
  const smallColumns = gtTablet ? 6 : gtMobile ? 3 : 2
  const mediumColumns = gtMobile ? 3 : 1
  return (
    <OutletAvatarsPreviewProvider value={PREVIEW_OUTLET_AVATARS}>
      <Layout.Screen
        testID="newsComponentsPreview"
        noCenterBorders
        style={{backgroundColor: s.page}}>
        <Layout.Content>
          <View
            style={[
              gtMobile ? a.px_2xl : a.px_lg,
              a.py_2xl,
              a.gap_5xl,
              a.w_full,
              {maxWidth: 1400, alignSelf: 'center'},
            ]}>
            <Heading
              title="News cards (EUR-773)"
              note="Every card is one button: hover, focus and pressed states are live in the app. The accented card is the section's one call-out, chosen by the layout. Section titles and spacing here are stand-ins for the section layouts."
            />

            <Group
              title="StoryCard · large"
              note="With a picture; without one (no story on the page had any); accented.">
              <StoryCard story={PICTURED[0]} size="large" />
              <StoryCard story={noPicture(STORIES[1])} size="large" />
              <StoryCard story={PICTURED[2]} size="large" accent />
            </Group>

            <Group
              title="StoryCard · medium"
              note="Three across on wide screens, one on phones.">
              <Grid columns={mediumColumns}>
                <StoryCard story={PICTURED[1]} size="medium" />
                <StoryCard story={noPicture(STORIES[3])} size="medium" />
                <StoryCard story={PICTURED[3]} size="medium" accent />
              </Grid>
            </Group>

            <Group
              title="StoryCard · small"
              note="Six across on wide screens, three on tablets, two on phones.">
              <Grid columns={smallColumns}>
                {PICTURED.slice(4, 8).map(card => (
                  <StoryCard key={card.key} story={card} size="small" />
                ))}
                <StoryCard story={noPicture(STORIES[8])} size="small" />
                <StoryCard
                  story={PICTURED[8] ?? PICTURED[0]}
                  size="small"
                  accent
                />
              </Grid>
            </Group>

            <Group
              title="StoryCard · list"
              note="Thumbnail on the left; without a picture the outlet's logo takes its place so every headline starts at the same edge.">
              <Grid columns={gtMobile ? 2 : 1}>
                <Panel>
                  <StoryCard story={PICTURED[5]} size="list" />
                  <StoryCard story={noPicture(STORIES[9])} size="list" />
                  <StoryCard story={noPicture(STORIES[10])} size="list" />
                </Panel>
                <Panel>
                  <StoryCard story={PICTURED[6]} size="list" accent />
                  <StoryCard story={PICTURED[7]} size="list" />
                </Panel>
              </Grid>
            </Group>

            <Group
              title="LinkCard · large"
              note="An event's main article: title, byline, summary. Articles never borrow pictures.">
              <LinkCard article={LINKS_PICTURED[0]} size="large" />
              <LinkCard article={LINKS_BARE[0]} size="large" />
            </Group>

            <Group title="LinkCard · medium and small">
              <Grid columns={mediumColumns}>
                <LinkCard
                  article={LINKS_PICTURED[1] ?? LINKS[1]}
                  size="medium"
                />
                <LinkCard article={LINKS_BARE[1]} size="medium" />
                <LinkCard
                  article={LINKS_PICTURED[2] ?? LINKS[2]}
                  size="medium"
                  accent
                />
              </Grid>
              <Grid columns={smallColumns}>
                {[...LINKS_PICTURED.slice(0, 3), ...LINKS_BARE.slice(2, 5)].map(
                  link => (
                    <LinkCard key={link.uri} article={link} size="small" />
                  ),
                )}
              </Grid>
            </Group>

            <Group
              title="LinkCard · list, and an outlet group"
              note="One outlet with several articles: its byline once (LinkSource), then each article as its own list card without the byline.">
              <Grid columns={gtMobile ? 2 : 1}>
                <Panel>
                  {[
                    ...LINKS_PICTURED.slice(0, 2),
                    ...LINKS_BARE.slice(0, 2),
                  ].map(link => (
                    <LinkCard key={link.uri} article={link} size="list" />
                  ))}
                </Panel>
                <Panel>
                  <View style={[a.px_lg, a.pt_md]}>
                    <LinkSource article={LINKS[0]} when={false} />
                  </View>
                  {LINKS.slice(0, 3).map(link => (
                    <LinkCard
                      key={link.uri}
                      article={link}
                      size="list"
                      source={false}
                    />
                  ))}
                </Panel>
              </Grid>
            </Group>

            <Group
              title="VideoCard · video, short, live"
              note="Its own family: no card, the picture carries it. Length and viewer counts only where known; Bluesky doesn't give length.">
              <ScrollView
                horizontal
                contentContainerStyle={[a.gap_lg, a.align_start]}>
                {VIDEOS.map(video => (
                  <View
                    key={video.key}
                    style={{width: video.kind === 'short' ? 170 : 340}}>
                    <VideoCard video={video} />
                  </View>
                ))}
              </ScrollView>
            </Group>

            <Group
              title="StoryHeader"
              note="The top of the story page: a page title, so the headline leads and the picture follows.">
              <View style={{maxWidth: 920}}>
                <StoryHeader
                  story={{
                    ...toStoryTopLine(PREVIEW_STORY_PAGE, ['en']),
                    theme: 'Economy',
                  }}
                />
              </View>
            </Group>
          </View>
        </Layout.Content>
      </Layout.Screen>
    </OutletAvatarsPreviewProvider>
  )
}

function Heading({title, note}: {title: string; note?: string}) {
  const t = useTheme()
  return (
    <View style={[a.gap_xs]}>
      <Text style={[a.text_3xl, a.font_bold, t.atoms.text]}>{title}</Text>
      {note && (
        <Text
          style={[
            a.text_md,
            a.leading_snug,
            t.atoms.text_contrast_medium,
            {maxWidth: 760},
          ]}>
          {note}
        </Text>
      )}
    </View>
  )
}

function Group({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.gap_lg]}>
      <View style={[a.gap_2xs]}>
        <Text style={[a.text_xl, a.font_bold, t.atoms.text]}>{title}</Text>
        {note && (
          <Text
            style={[
              a.text_sm,
              a.leading_snug,
              t.atoms.text_contrast_medium,
              {maxWidth: 760},
            ]}>
            {note}
          </Text>
        )}
      </View>
      {children}
    </View>
  )
}

/**
 * A stand-in for the section layouts' list panel: one white surface, rows
 * divided by hairlines inset 16px from the left.
 */
function Panel({children}: {children: React.ReactNode}) {
  const t = useTheme()
  const s = useNewsSurfaces()
  const rows = Children.toArray(children)
  return (
    <View
      style={[a.overflow_hidden, {borderRadius: 14, backgroundColor: s.card}]}>
      {rows.map((row, index) => (
        <View
          key={index}
          style={[
            index > 0 && [
              {marginLeft: 16, borderTopWidth: 1},
              t.atoms.border_contrast_low,
            ],
          ]}>
          <View style={[index > 0 && {marginLeft: -16}]}>{row}</View>
        </View>
      ))}
    </View>
  )
}

/** A stand-in for the section layouts: equal columns, cells stretched. */
function Grid({
  columns,
  children,
}: {
  columns: number
  children: React.ReactNode
}) {
  const [width, setWidth] = useState(0)
  const gap = 16
  const cell = width > 0 ? (width - (columns - 1) * gap) / columns : 0
  const items = Children.toArray(children)
  return (
    <View
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={[a.flex_row, a.flex_wrap, a.align_stretch, {gap}]}>
      {cell > 0 &&
        items.map((child, index) => (
          <View key={index} style={{width: cell}}>
            {child}
          </View>
        ))}
    </View>
  )
}
