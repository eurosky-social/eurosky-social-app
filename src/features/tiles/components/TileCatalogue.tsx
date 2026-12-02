import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'

import {useMuVerificationQuery} from '#/state/queries/verification/useMuVerificationQuery'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Window_Stroke2_Corner2_Rounded as PlaceholderIcon} from '#/components/icons/Window'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {
  type CatalogueTile,
  useTileSearchQuery,
  useTrendingTilesQuery,
} from '../catalogue'
import {makeTileAppLink} from '../links'
import {isTrustedTileAuthor} from '../permissions'

/**
 * A tile's icon as the index serves it, in the shape of an app icon. It is
 * only shown for a tile whose author is one of our verified accounts
 * (`show`): the index lists every tile on the network, and an icon is an
 * image anyone can publish. Anything else gets the generic tile mark.
 */
function CatalogueIcon({
  tile,
  size,
  show,
}: {
  tile: CatalogueTile
  size: number
  show: boolean
}) {
  const t = useTheme()
  const [broken, setBroken] = useState(false)
  return (
    <View
      style={[
        a.align_center,
        a.justify_center,
        a.overflow_hidden,
        a.border,
        t.atoms.bg_contrast_25,
        t.atoms.border_contrast_low,
        {width: size, height: size, borderRadius: Math.round(size * 0.22)},
      ]}>
      {show && tile.icon && !broken ? (
        <Image
          source={{uri: tile.icon}}
          style={{width: size, height: size}}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          onError={() => setBroken(true)}
        />
      ) : (
        <PlaceholderIcon
          width={Math.round(size * 0.5)}
          style={t.atoms.text_contrast_medium}
        />
      )}
    </View>
  )
}

function useTileLink(tile: CatalogueTile) {
  return makeTileAppLink({did: tile.did, handle: tile.author.handle}, tile.rkey)
}

function MessageText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.px_2xl,
        a.py_xl,
        a.text_md,
        a.leading_snug,
        a.text_center,
        t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}

/**
 * What a search of the tile index found: one row per tile, with its name,
 * what it says of itself and who made it. A row opens the tile on its own
 * page. A tile whose author is not verified is listed too, and says that it
 * will not run here, so that a search for it does not come back empty.
 */
export function TileSearchResults({query}: {query: string}) {
  const {data, isLoading, isError} = useTileSearchQuery(query)
  if (isLoading) {
    return (
      <View style={[a.p_2xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (isError || !data) {
    return (
      <MessageText>
        <Trans>The search could not be run. Try again in a moment.</Trans>
      </MessageText>
    )
  }
  if (data.length === 0) {
    return (
      <MessageText>
        <Trans>No apps found for "{query.trim()}".</Trans>
      </MessageText>
    )
  }
  return (
    <View testID="tileSearchResults" style={[a.py_sm]}>
      {data.map(tile => (
        <SearchResult key={tile.uri} tile={tile} />
      ))}
    </View>
  )
}

function SearchResult({tile}: {tile: CatalogueTile}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const verification = useMuVerificationQuery({did: tile.did})
  const trusted = verification.data
    ? isTrustedTileAuthor(tile.did, verification.data)
    : undefined
  const name = tile.name || l`Tile`
  const by = tile.author.displayName || tile.author.handle || tile.did
  const to = useTileLink(tile)
  return (
    <Link
      to={to}
      label={l`Open ${name}`}
      style={[a.flex_row, a.align_center, a.gap_md, a.px_lg, a.py_md]}>
      <CatalogueIcon tile={tile} size={52} show={trusted === true} />
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text
          emoji
          numberOfLines={1}
          style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
          {name}
        </Text>
        {tile.description ? (
          <Text
            emoji
            numberOfLines={2}
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {tile.description}
          </Text>
        ) : null}
        <Text
          emoji
          numberOfLines={1}
          style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}>
          {tile.author.handle && tile.author.displayName
            ? `${by} @${tile.author.handle}`
            : by}
        </Text>
        {trusted === false ? (
          <Text
            style={[
              a.text_xs,
              a.leading_snug,
              a.italic,
              t.atoms.text_contrast_medium,
            ]}>
            <Trans>Won't run here: its author isn't verified.</Trans>
          </Text>
        ) : null}
      </View>
    </Link>
  )
}

const ICON_SIZE = 64
const LABEL_WIDTH = ICON_SIZE + 24

/**
 * The trending tiles, laid out like the installed ones: a grid of icons
 * with their names. Every one of them is by a verified author, so every one
 * runs (`fetchTrendingTiles`). Nothing at all while there is none to show.
 */
export function TrendingTiles() {
  const {gtMobile} = useBreakpoints()
  const {data, isLoading} = useTrendingTilesQuery()
  const columns = gtMobile ? 5 : 4
  if (isLoading) {
    return (
      <View style={[a.p_2xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (!data || data.length === 0) {
    return (
      <MessageText>
        <Trans>Nothing is trending right now.</Trans>
      </MessageText>
    )
  }
  return (
    <View
      testID="tileTrending"
      style={[a.flex_row, a.flex_wrap, a.px_sm, a.pb_xl]}>
      {data.map(tile => (
        <TrendingTile key={tile.uri} tile={tile} width={`${100 / columns}%`} />
      ))}
    </View>
  )
}

function TrendingTile({
  tile,
  width,
}: {
  tile: CatalogueTile
  width: `${number}%`
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const name = tile.name || l`Tile`
  const to = useTileLink(tile)
  return (
    <View style={[a.align_center, a.py_md, {width}]}>
      <View style={[a.align_center, {width: LABEL_WIDTH, maxWidth: '100%'}]}>
        <Link to={to} label={l`Open ${name}`} style={[a.w_full]}>
          {({hovered, pressed}) => (
            <View style={[a.w_full, a.align_center, a.gap_xs]}>
              <View
                style={[
                  a.border,
                  {borderRadius: Math.round(ICON_SIZE * 0.22)},
                  hovered || pressed
                    ? t.atoms.border_contrast_high
                    : {borderColor: 'transparent'},
                ]}>
                <CatalogueIcon tile={tile} size={ICON_SIZE} show />
              </View>
              <Text
                emoji
                numberOfLines={1}
                style={[a.text_xs, a.leading_snug, a.text_center]}>
                {name}
              </Text>
            </View>
          )}
        </Link>
      </View>
    </View>
  )
}
