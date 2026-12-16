import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a} from '#/alf'
import {listedOfficialMinis, officialTileUri, type TileMini} from '../official'
import {tileColumnWidth, TileListCard, useTileColumns} from './TileCatalogue'

/**
 * The official minis in the Minis tab (`../official.ts`): the "mu official"
 * section. Each is a tile, with the card and the info sheet of any other
 * tile.
 */

/** An official mini's name, in the reader's language where it is a word. */
export function useOfficialMiniName(mini: TileMini): string {
  const {i18n} = useLingui()
  return typeof mini.name === 'string' ? mini.name : i18n._(mini.name)
}

/**
 * The "mu official" section: the official minis as cards, under the heading
 * it is given. Nothing at all, heading included, when there are none to
 * show.
 */
export function OfficialMinisSection({
  heading,
  onPreviewTile,
}: {
  heading: React.ReactNode
  /** Opens the info sheet of a tile, which the tab has one of for them all. */
  onPreviewTile: (uri: string) => void
}) {
  const minis = listedOfficialMinis()
  const columns = useTileColumns()
  if (minis.length === 0) return null
  return (
    <View testID="officialMinis">
      {heading}
      <View style={[a.flex_row, a.flex_wrap, a.px_sm]}>
        {minis.map(mini => (
          <OfficialTileCard
            key={mini.id}
            mini={mini}
            width={tileColumnWidth(columns)}
            onPreview={onPreviewTile}
          />
        ))}
      </View>
    </View>
  )
}

/** An official mini that is a tile: the card any tile has, with its install button. */
function OfficialTileCard({
  mini,
  width,
  onPreview,
}: {
  mini: TileMini
  width: `${number}%`
  onPreview: (uri: string) => void
}) {
  const {i18n} = useLingui()
  const title = useOfficialMiniName(mini)
  const uri = officialTileUri(mini)
  if (!uri) return null
  return (
    <TileListCard
      uri={uri}
      known={{title, description: i18n._(mini.description)}}
      width={width}
      onPreview={onPreview}
    />
  )
}
