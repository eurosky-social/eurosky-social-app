import {View} from 'react-native'

import {atoms as a} from '#/alf'
import {Text} from '#/components/Typography'
import {CardMedia, SideMedia} from './CardMedia'
import {CardSurface} from './CardSurface'
import {ListThumbnail} from './ListThumbnail'
import {OutletLogo} from './OutletLogo'
import {StoryMeta} from './StoryMeta'
import {useCardInk} from './surfaces'
import {type NewsCardSize, type StoryCardData} from './types'

/** From this card width up, a large card sets its picture beside the text. */
export const LARGE_SIDE_BY_SIDE_WIDTH = 600
/** Text-only large cards stop their lines here, for reading. */
const LARGE_TEXT_MAX_WIDTH = 960

/**
 * A news story as one button to its story page, in four sizes: `large` (the
 * lead of a section, with two other outlets' headlines), `medium`, `small`
 * and `list` (a row). Fills its slot's width and lays itself out from its
 * own width, never the screen's. Without a picture it goes text-only; a
 * list row shows the headline outlet's logo in the picture's place.
 */
export function StoryCard({
  story,
  size,
  accent = false,
  testID,
}: {
  story: StoryCardData
  size: NewsCardSize
  /** The section's one accented card: a tinted fill. */
  accent?: boolean
  testID?: string
}) {
  return (
    <CardSurface
      href={story.href}
      label={story.headline}
      accent={accent}
      surface={size === 'list' ? 'row' : 'card'}
      testID={testID ?? `storyCard-${size}-${story.key}`}>
      {state =>
        size === 'large' ? (
          <LargeStory story={story} accent={accent} {...state} />
        ) : size === 'list' ? (
          <ListStory story={story} accent={accent} {...state} />
        ) : (
          <GridStory
            story={story}
            size={size}
            accent={accent}
            hovered={state.hovered}
          />
        )
      }
    </CardSurface>
  )
}

function Headline({
  children,
  style,
  lines,
  accent,
}: {
  children: string
  style: React.ComponentProps<typeof Text>['style']
  lines?: number
  accent: boolean
}) {
  const ink = useCardInk(accent)
  return (
    <Text
      emoji
      numberOfLines={lines}
      style={[a.font_bold, a.leading_tight, {color: ink.headline}, style]}>
      {children}
    </Text>
  )
}

function LargeStory({
  story,
  accent,
  width,
  hovered,
}: {
  story: StoryCardData
  accent: boolean
  width: number
  hovered: boolean
}) {
  const wide = width >= LARGE_SIDE_BY_SIDE_WIDTH
  const picture = story.imageUrl
  const textOnly = !picture
  return (
    <View style={[a.flex_grow, wide && !textOnly ? a.flex_row : a.flex_col]}>
      {picture &&
        (wide ? (
          <SideMedia uri={picture} cardWidth={width} hovered={hovered} />
        ) : (
          <CardMedia uri={picture} ratio={16 / 9} hovered={hovered} />
        ))}
      <View
        style={[
          a.gap_sm,
          wide ? a.p_xl : a.p_lg,
          wide && !textOnly && {flex: 4},
          textOnly && {maxWidth: LARGE_TEXT_MAX_WIDTH},
        ]}>
        <Headline accent={accent} style={[wide ? a.text_4xl : a.text_3xl]}>
          {story.headline}
        </Headline>
        <StoryMeta
          story={story}
          parts={['theme', 'coverage', 'outlets']}
          accent={accent}
        />
        {story.siblings.length > 0 && (
          <View
            style={[
              a.pt_sm,
              a.gap_md,
              textOnly && wide && [a.flex_row, a.gap_xl],
            ]}>
            {story.siblings.map(sibling => (
              <Sibling
                key={sibling.uri}
                sibling={sibling}
                accent={accent}
                grow={textOnly && wide}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  )
}

/** Another outlet's headline on the story: part of the card, not a link. */
function Sibling({
  sibling,
  accent,
  grow,
}: {
  sibling: StoryCardData['siblings'][number]
  accent: boolean
  grow: boolean
}) {
  const ink = useCardInk(accent)
  return (
    <View style={[a.gap_2xs, grow && a.flex_1]}>
      <View style={[a.flex_row, a.align_center, a.gap_xs]}>
        <OutletLogo outlet={sibling.outlet} size={16} />
        <Text
          emoji
          numberOfLines={1}
          style={[
            a.flex_1,
            a.text_xs,
            a.font_semi_bold,
            {color: ink.headline},
          ]}>
          {sibling.outlet?.name}
        </Text>
      </View>
      <Text
        emoji
        numberOfLines={2}
        style={[a.text_sm, a.leading_snug, {color: ink.body}]}>
        {sibling.title}
      </Text>
    </View>
  )
}

function GridStory({
  story,
  size,
  accent,
  hovered,
}: {
  story: StoryCardData
  size: 'medium' | 'small'
  accent: boolean
  hovered: boolean
}) {
  const medium = size === 'medium'
  return (
    <View style={[a.flex_grow]}>
      {story.imageUrl && (
        <CardMedia uri={story.imageUrl} ratio={16 / 9} hovered={hovered} />
      )}
      <View
        style={[
          a.flex_grow,
          a.justify_between,
          medium ? [a.p_lg, a.gap_sm] : [a.p_md, a.gap_xs],
        ]}>
        <Headline
          accent={accent}
          lines={medium ? 4 : 3}
          style={[medium ? a.text_xl : a.text_md]}>
          {story.headline}
        </Headline>
        <StoryMeta
          story={story}
          parts={medium ? ['coverage', 'outlets'] : ['coverageShort']}
          size={medium ? 'sm' : 'xs'}
          accent={accent}
        />
      </View>
    </View>
  )
}

function ListStory({
  story,
  accent,
  width,
  hovered,
}: {
  story: StoryCardData
  accent: boolean
  width: number
  hovered: boolean
}) {
  return (
    <View style={[a.flex_row, a.align_start, a.gap_md, a.py_md, a.px_lg]}>
      <ListThumbnail
        imageUrl={story.imageUrl}
        outlet={story.outlet}
        cardWidth={width}
        hovered={hovered}
        accent={accent}
      />
      <View style={[a.flex_1, a.gap_xs]}>
        <Headline accent={accent} lines={3} style={[a.text_md]}>
          {story.headline}
        </Headline>
        <StoryMeta
          story={story}
          parts={['coverageShort']}
          size="xs"
          accent={accent}
        />
      </View>
    </View>
  )
}
