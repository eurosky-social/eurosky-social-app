import {View} from 'react-native'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {atoms as a} from '#/alf'
import {Text} from '#/components/Typography'
import {OutletLogo} from './OutletLogo'
import {useCardInk} from './surfaces'
import {type LinkCardData} from './types'

/** "BE · EN · 3h": where, in what language, when. */
export function whereWhen(
  article: Pick<LinkCardData, 'outlet' | 'lang' | 'publishedAt'>,
  timeAgo: (date: string, now: number) => string,
) {
  const country = article.outlet?.country?.toUpperCase()
  const lang = article.lang?.toUpperCase()
  return [
    country,
    /* "FR · FR" says nothing twice: the language only when it differs. */
    lang !== country ? lang : undefined,
    article.publishedAt ? timeAgo(article.publishedAt, Date.now()) : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Who published an article: the outlet's logo and name, then where and when.
 * The one byline for every link, in cards and above outlet groups.
 */
export function LinkSource({
  article,
  when = true,
  size = 'sm',
  accent = false,
}: {
  article: Pick<LinkCardData, 'outlet' | 'lang' | 'publishedAt'>
  /** Show country, language and age after the name. */
  when?: boolean
  size?: 'sm' | 'xs'
  accent?: boolean
}) {
  const timeAgo = useGetTimeAgo()
  const ink = useCardInk(accent)
  const textSize = size === 'sm' ? a.text_sm : a.text_xs
  const detail = when ? whereWhen(article, timeAgo) : ''
  const name = article.outlet?.name
  if (!name && !detail) return null
  return (
    <View style={[a.flex_row, a.align_center, a.gap_xs]}>
      {name && (
        <OutletLogo outlet={article.outlet} size={size === 'sm' ? 18 : 16} />
      )}
      <Text
        emoji
        numberOfLines={1}
        style={[a.flex_1, textSize, a.leading_snug, {color: ink.meta}]}>
        {name && (
          <Text
            emoji
            style={[textSize, a.font_semi_bold, {color: ink.headline}]}>
            {name}
          </Text>
        )}
        {name && detail ? ' · ' : ''}
        {detail}
      </Text>
    </View>
  )
}
