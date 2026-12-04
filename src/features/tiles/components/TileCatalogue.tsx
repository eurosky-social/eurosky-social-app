import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {useTileAuthor} from '../author'
import {
  type CatalogueTile,
  useTileCatalogueQuery,
  useTileSearchQuery,
} from '../catalogue'
import {useTileRecordQuery} from '../installs'
import {makeTileAppLink} from '../links'
import {TileIcon} from './TileIcon'

/*
 * A tile out of the catalogue, with what the catalogue does not hold: its
 * record, for the icon and the name it has now, and its author. Every tile
 * in the catalogue is by a verified author (`../catalogue.ts`).
 */
function useCatalogueTile(tile: CatalogueTile) {
  const {t: l} = useLingui()
  const {data: record, isLoading} = useTileRecordQuery(tile.uri)
  const author = useTileAuthor(tile.uri)
  const manifest = record?.manifest
  return {
    record,
    author,
    isLoading,
    name: manifest?.name || tile.title || l`Tile`,
    shortName: manifest?.short_name || manifest?.name || tile.title || l`Tile`,
    description: manifest?.description || tile.description,
    to: makeTileAppLink(
      {did: tile.did, handle: author?.profile.handle},
      tile.rkey,
    ),
  }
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
 * What a search found among the tiles that have been posted: one row per
 * tile, with its icon, its name, what it says of itself and who made it. A
 * row opens the tile on its own page.
 */
export function TileSearchResults({query}: {query: string}) {
  const {data, isLoading, isError} = useTileSearchQuery(query)
  if (isLoading || (!data && !isError)) {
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
  const {record, author, isLoading, name, description, to} =
    useCatalogueTile(tile)
  const profile = author?.profile
  return (
    <Link
      to={to}
      label={l`Open ${name}`}
      style={[a.flex_row, a.align_center, a.gap_md, a.px_lg, a.py_md]}>
      <TileIcon record={record} author={author} loading={isLoading} size={52} />
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text
          emoji
          numberOfLines={1}
          style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
          {name}
        </Text>
        {description ? (
          <Text
            emoji
            numberOfLines={2}
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {description}
          </Text>
        ) : null}
        {profile ? (
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}>
            {profile.displayName
              ? `${profile.displayName} @${profile.handle}`
              : `@${profile.handle}`}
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
 * with their names, the tile whose posts of the last week have fared best
 * first.
 */
export function TrendingTiles() {
  const {gtMobile} = useBreakpoints()
  const {data, isLoading} = useTileCatalogueQuery()
  const columns = gtMobile ? 5 : 4
  if (isLoading) {
    return (
      <View style={[a.p_2xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (!data || data.trending.length === 0) {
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
      {data.trending.map(tile => (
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
  const {record, author, isLoading, name, shortName, to} =
    useCatalogueTile(tile)
  return (
    <View style={[a.align_center, a.py_md, {width}]}>
      <View style={[a.align_center, {width: LABEL_WIDTH, maxWidth: '100%'}]}>
        <Link to={to} label={l`Open ${name}`} style={[a.w_full]}>
          {({hovered, pressed}) => (
            <View style={[a.w_full, a.align_center, a.gap_xs]}>
              <TileIcon
                record={record}
                author={author}
                loading={isLoading}
                size={ICON_SIZE}
                style={[(hovered || pressed) && t.atoms.border_contrast_high]}
              />
              <Text
                emoji
                numberOfLines={1}
                style={[a.text_xs, a.leading_snug, a.text_center]}>
                {shortName}
              </Text>
            </View>
          )}
        </Link>
      </View>
    </View>
  )
}
