import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {useCardInk} from './surfaces'
import {type StoryCardData} from './types'

/** The pieces of a story's meta, each its own line, in the order given. */
export type StoryMetaPart =
  /** "Politics · 2h" */
  | 'theme'
  /** "62 outlets · 6 countries · 96 mentions", or without countries. */
  | 'coverage'
  | 'coverageShort'
  /** "Politico, NOS, Le Monde +59" */
  | 'outlets'

/**
 * One grammar for what a story card says about its story. Relative times
 * ("2h") on cards; the story header writes dates out itself.
 */
export function StoryMeta({
  story,
  parts,
  size = 'sm',
  accent = false,
}: {
  story: StoryCardData
  parts: StoryMetaPart[]
  size?: 'sm' | 'xs'
  accent?: boolean
}) {
  const lines = parts.map(part => (
    <MetaLine
      key={part}
      part={part}
      story={story}
      size={size}
      accent={accent}
    />
  ))
  return <View style={[a.gap_2xs]}>{lines}</View>
}

function MetaLine({
  part,
  story,
  size,
  accent,
}: {
  part: StoryMetaPart
  story: StoryCardData
  size: 'sm' | 'xs'
  accent: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const timeAgo = useGetTimeAgo()
  const ink = useCardInk(accent)
  const textSize = size === 'sm' ? a.text_sm : a.text_xs
  const style = [textSize, a.leading_snug, {color: ink.meta}]

  switch (part) {
    case 'theme': {
      const bits = [
        ...(story.theme ? [story.theme] : []),
        ...(story.lastSeen ? [timeAgo(story.lastSeen, Date.now())] : []),
      ]
      if (bits.length === 0) return null
      return (
        <Text numberOfLines={1} style={style}>
          {bits.join(' · ')}
        </Text>
      )
    }
    case 'coverage':
    case 'coverageShort': {
      if (story.outlets === 0 && story.mentions === 0) return null
      const counts = [
        l`${plural(story.outlets, {one: '# outlet', other: '# outlets'})}`,
        ...(part === 'coverage' && story.countries > 0
          ? [
              l`${plural(story.countries, {
                one: '# country',
                other: '# countries',
              })}`,
            ]
          : []),
      ]
      return (
        <Text numberOfLines={2} style={style}>
          {counts.join(' · ')}
          {story.mentions > 0 && (
            <>
              {' · '}
              <Text
                style={[
                  textSize,
                  a.font_semi_bold,
                  {color: accent ? ink.headline : t.palette.primary_500},
                ]}>
                {l`${plural(story.mentions, {
                  one: '# mention',
                  other: '# mentions',
                })}`}
              </Text>
            </>
          )}
        </Text>
      )
    }
    case 'outlets': {
      if (story.outletNames.length === 0) return null
      const names = story.outletNames.join(', ')
      return (
        <Text emoji numberOfLines={1} style={style}>
          {story.moreOutlets > 0
            ? l({
                message: `${names} +${story.moreOutlets}`,
                comment:
                  'Outlet names covering a story, then how many more outlets cover it',
              })
            : names}
        </Text>
      )
    }
  }
}
