import {View} from 'react-native'

import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {PlusLarge_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import {
  PublicationCard,
  type PublicationCardData,
} from '#/components/news/PublicationCard'
import {type CoverSize} from '#/components/news/section'
import {H1, H3} from '#/components/Typography'

const WIDTH: Record<CoverSize, number> = {small: 132, medium: 180, large: 260}

/** Every state a card can be in: pictures, missing pictures, missing facts. */
const STATES: {label: string; data: PublicationCardData}[] = [
  {
    label: 'Banner and avatar',
    data: {
      key: 'full',
      href: '/publisher/the-guardian',
      name: 'The Guardian',
      avatar: 'https://picsum.photos/seed/avatar/400',
      banner: 'https://picsum.photos/seed/banner/1500/500',
      country: 'gb',
      language: 'en',
      followers: 804500,
    },
  },
  {
    label: 'Avatar, no banner',
    data: {
      key: 'avatar',
      href: '/publisher/x',
      name: 'Kyiv Independent',
      avatar: 'https://picsum.photos/seed/kyiv/400',
      country: 'ua',
      language: 'en',
      followers: 120300,
    },
  },
  {
    label: 'No pictures, long name',
    data: {
      key: 'none',
      href: '/publisher/y',
      name: 'Frankfurter Allgemeine Sonntagszeitung',
      country: 'de',
      language: 'de',
      followers: 1,
    },
  },
  {
    label: 'Not in the outlet list',
    data: {key: 'unknown', href: '/publisher/z', name: 'Unlisted Outlet'},
  },
]

function Follow({size, following}: {size: CoverSize; following: boolean}) {
  const label = following ? 'Following' : 'Follow'
  return (
    <Button
      label={label}
      size="small"
      color={following ? 'secondary' : 'primary'}
      shape={size === 'small' ? 'round' : 'default'}>
      <ButtonIcon
        icon={following ? Check : Plus}
        position={size === 'small' ? undefined : 'left'}
      />
      {size !== 'small' && <ButtonText>{label}</ButtonText>}
    </Button>
  )
}

export function PublicationCards() {
  return (
    <View style={[a.gap_lg]}>
      <H1>Publication cards</H1>
      {(['large', 'medium', 'small'] as const).map(size => (
        <View key={size} style={[a.gap_sm]}>
          <H3>{size}</H3>
          <View style={[a.flex_row, a.flex_wrap, a.gap_md]}>
            {STATES.map((state, i) => (
              <View key={state.data.key} style={{width: WIDTH[size]}}>
                <PublicationCard
                  publication={state.data}
                  size={size}
                  follow={<Follow size={size} following={i % 2 === 1} />}
                />
              </View>
            ))}
            <View style={{width: WIDTH[size]}}>
              <PublicationCard publication={STATES[0].data} size={size} />
            </View>
          </View>
        </View>
      ))}
    </View>
  )
}
