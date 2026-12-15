import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {SectionStack, useNewsSurfaces} from '#/components/news/section'
import {type VideoCardData} from '#/components/news/types'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {isWatchShelf} from '#/features/watch/plan'
import {useShelfTitle} from '#/features/watch/titles'
import {useWatch} from '#/features/watch/useWatch'
import {watchShortHref} from '#/features/watch/videos'

/** Videos shown at first, and added by each Show more. */
const PAGE = 12

/**
 * A Watch shelf's See all page: every video the shelf would show, in a grid,
 * a page at a time behind a Show more button, never loading by itself.
 */
export function WatchShelfScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'WatchShelf'>) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const id = isWatchShelf(route.params.shelf) ? route.params.shelf : 'latest'
  const {plan, home, isLoading} = useWatch()
  const shelfTitle = useShelfTitle()
  const title = shelfTitle(id, home)
  useSetTitle(title)
  const [count, setCount] = useState(PAGE)
  const [width, setWidth] = useState(0)

  const shorts = id === 'shorts'
  const all = (plan.shelves.find(s => s.id === id)?.all ?? []).map(video =>
    shorts
      ? {...video.card, href: watchShortHref(video.uri, 'all')}
      : video.card,
  )
  const shown = all.slice(0, count)
  const columns = shorts
    ? width >= 960
      ? 5
      : width >= 600
        ? 4
        : 2
    : width >= 960
      ? 3
      : width >= 600
        ? 2
        : 1
  const rows: VideoCardData[][] = []
  for (let i = 0; i < shown.length; i += columns) {
    rows.push(shown.slice(i, i + columns))
  }

  return (
    <Layout.Screen
      testID="watchShelfScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID={`watchShelfPage-${id}`}>
          <View style={[a.gap_sm, a.pt_2xl]}>
            <Link to="/watch" label={l`Back to Watch`} style={[a.self_start]}>
              <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
                <Trans context="news app navigation: videos">Watch</Trans>
              </Text>
            </Link>
            <Text
              accessibilityRole="header"
              style={[
                {fontWeight: '800', fontSize: 40, lineHeight: 44},
                t.atoms.text,
              ]}>
              {title}
            </Text>
          </View>
          <View
            onLayout={e => setWidth(e.nativeEvent.layout.width)}
            style={[{gap: 32}]}>
            {isLoading ? (
              <View style={[a.p_2xl, a.align_center]}>
                <Loader size="lg" />
              </View>
            ) : all.length === 0 ? (
              <Text style={[a.text_md, a.text_center, a.py_2xl]}>
                <Trans>No recent videos.</Trans>
              </Text>
            ) : (
              rows.map(row => (
                <View key={row[0].key} style={[a.flex_row, {gap: 20}]}>
                  {row.map(video => (
                    <View key={video.key} style={[a.flex_1]}>
                      <VideoCard video={video} />
                    </View>
                  ))}
                  {Array.from({length: columns - row.length}, (_, i) => (
                    <View key={`gap-${i}`} style={[a.flex_1]} />
                  ))}
                </View>
              ))
            )}
            {shown.length < all.length && (
              <View style={[a.align_center]}>
                <Button
                  testID="watchShowMore"
                  label={l`Show more videos`}
                  color="secondary"
                  size="large"
                  onPress={() => setCount(c => c + PAGE)}>
                  <ButtonText>
                    <Trans>Show more</Trans>
                  </ButtonText>
                </Button>
              </View>
            )}
          </View>
        </SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}
