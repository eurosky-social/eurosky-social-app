import {View} from 'react-native'

import {atoms as a} from '#/alf'
import {Text} from '#/components/Typography'
import {CardMedia, SideMedia} from './CardMedia'
import {CardSurface} from './CardSurface'
import {LinkSource} from './LinkSource'
import {ListThumbnail} from './ListThumbnail'
import {LARGE_SIDE_BY_SIDE_WIDTH} from './StoryCard'
import {useCardInk} from './surfaces'
import {type LinkCardData, type NewsCardSize} from './types'

/**
 * One article as one button, in the same four sizes as `StoryCard`:
 * picture, title, byline, then its summary on the bigger sizes. Articles
 * don't borrow pictures: without one the card is text-only, and a list row
 * shows the outlet's logo in the picture's place.
 */
export function LinkCard({
  article,
  size,
  accent = false,
  source = true,
  testID,
}: {
  article: LinkCardData
  size: NewsCardSize
  accent?: boolean
  /**
   * Show the byline. Off under an outlet group's own `LinkSource`, where it
   * would repeat; the time still shows.
   */
  source?: boolean
  testID?: string
}) {
  const label = article.outlet?.name
    ? `${article.title} – ${article.outlet.name}`
    : article.title
  return (
    <CardSurface
      href={article.href}
      label={label}
      accent={accent}
      surface={size === 'list' ? 'row' : 'card'}
      testID={testID ?? `linkCard-${size}-${article.uri}`}>
      {({width, hovered}) => {
        const byline = (
          <LinkSource
            article={source ? article : {...article, outlet: null}}
            size={size === 'large' || size === 'medium' ? 'sm' : 'xs'}
            accent={accent}
          />
        )
        if (size === 'list') {
          return (
            <View
              style={[a.flex_row, a.align_start, a.gap_md, a.py_md, a.px_lg]}>
              <ListThumbnail
                imageUrl={article.imageUrl}
                outlet={article.outlet}
                cardWidth={width}
                hovered={hovered}
                accent={accent}
              />
              <View style={[a.flex_1, a.gap_xs]}>
                <Title accent={accent} lines={3} style={[a.text_md]}>
                  {article.title}
                </Title>
                {byline}
              </View>
            </View>
          )
        }
        const large = size === 'large'
        const wide = large && width >= LARGE_SIDE_BY_SIDE_WIDTH
        const sideBySide = wide && !!article.imageUrl
        return (
          <View style={[a.flex_grow, sideBySide ? a.flex_row : a.flex_col]}>
            {article.imageUrl &&
              (sideBySide ? (
                <SideMedia
                  uri={article.imageUrl}
                  cardWidth={width}
                  hovered={hovered}
                />
              ) : (
                <CardMedia
                  uri={article.imageUrl}
                  ratio={16 / 9}
                  hovered={hovered}
                />
              ))}
            <View
              style={[
                size === 'small' ? [a.p_md, a.gap_xs] : [a.gap_sm],
                large ? (wide ? a.p_xl : a.p_lg) : size === 'medium' && a.p_lg,
                sideBySide && {flex: 4},
              ]}>
              <Title
                accent={accent}
                lines={size === 'small' ? 3 : undefined}
                style={[
                  large
                    ? wide
                      ? a.text_4xl
                      : a.text_3xl
                    : size === 'medium'
                      ? a.text_xl
                      : a.text_md,
                ]}>
                {article.title}
              </Title>
              {byline}
              {size !== 'small' && article.summary && (
                <Summary accent={accent} lines={large ? 4 : 2}>
                  {article.summary}
                </Summary>
              )}
            </View>
          </View>
        )
      }}
    </CardSurface>
  )
}

function Title({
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

function Summary({
  children,
  lines,
  accent,
}: {
  children: string
  lines: number
  accent: boolean
}) {
  const ink = useCardInk(accent)
  return (
    <Text
      emoji
      numberOfLines={lines}
      style={[a.text_md, a.leading_snug, {color: ink.body}]}>
      {children}
    </Text>
  )
}
