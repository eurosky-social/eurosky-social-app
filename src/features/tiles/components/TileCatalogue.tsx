import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'

import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {AppsPlus_Stroke2_Corner0_Rounded as InstallIcon} from '#/components/icons/Apps'
import {Check_Stroke2_Corner0_Rounded as CheckIcon} from '#/components/icons/Check'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {VerificationCheck} from '#/components/verification/VerificationCheck'
import {useShellColours} from '#/features/experimentalWeb/shell'
import {useTileInstallToggle} from '../actions'
import {type TileAuthor, useTileAuthor} from '../author'
import {
  type CatalogueTile,
  TRENDING_LENGTH,
  useTileCategoryQuery,
  useTileSearchQuery,
  useTrendingTilesQuery,
} from '../catalogue'
import {type TileCategory, type TilesHidden} from '../curation'
import {useTileRecordQuery} from '../installs'
import {makeTileAppLink} from '../links'
import {tileColour, tileScreenshotUrl} from '../manifest'
import {useMinisStage} from './MinisStage'
import {TileIcon} from './TileIcon'

/**
 * The lists of the Minis tab: what a search found, the trending tiles, and
 * the tiles of a category. A tile in any of them is shown with enough to
 * choose by (a picture, its name, who made it, what it says of itself), and
 * a tap opens its info sheet rather than the tile itself, so that looking
 * costs nothing and a large tile is not fetched by accident.
 */

/** What a list knows of a tile before its record has been read. */
type Known = {title?: string; description?: string}

/*
 * A tile with what a list shows of it: its record, for the icon, the
 * picture and the name it has now, and its author.
 */
function useListedTile(uri: string, known?: Known) {
  const {t: l} = useLingui()
  const {data: record, isLoading} = useTileRecordQuery(uri)
  const author = useTileAuthor(uri)
  const manifest = record?.manifest
  return {
    record,
    author,
    isLoading,
    name: manifest?.name || known?.title || l`Mini`,
    description: manifest?.description || known?.description || '',
    screenshot: record
      ? tileScreenshotUrl(record.manifest, record.pds, record.did)
      : undefined,
    colour: manifest ? tileColour(manifest) : undefined,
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

/** A list that could not be put together, with the way to ask for it again. */
function LoadError({message, onRetry}: {message: string; onRetry: () => void}) {
  const {t: l} = useLingui()
  return (
    <View style={[a.p_2xl, a.align_center, a.gap_md]}>
      <Text style={[a.text_md, a.leading_snug, a.text_center]}>{message}</Text>
      <Button
        label={l`Try again`}
        size="small"
        color="secondary"
        onPress={onRetry}>
        <ButtonText>
          <Trans>Try again</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}

/** Who made a tile, on one line: the name, and the check that lets it run. */
function ByLine({author}: {author: TileAuthor | undefined}) {
  const t = useTheme()
  const profile = author?.profile
  if (!profile) {
    // The line keeps its height while the profile loads, so nothing jumps.
    return <View style={{height: 17}} />
  }
  const name =
    sanitizeDisplayName(profile.displayName || '') ||
    sanitizeHandle(profile.handle, '@')
  return (
    <View style={[a.flex_row, a.align_center, a.gap_2xs]}>
      <Text
        emoji
        numberOfLines={1}
        style={[
          a.flex_shrink,
          a.text_xs,
          a.leading_snug,
          t.atoms.text_contrast_medium,
        ]}>
        {name}
      </Text>
      {author.trusted && (
        <VerificationCheck
          width={11}
          fill={t.palette.primary_500}
          verifier={false}
        />
      )}
    </View>
  )
}

/**
 * Whether the tile is installed, and the way to install it: a small button
 * while it is not, and a plain mark once it is. Uninstalling is left to the
 * info sheet, where a slip of the thumb cannot do it.
 */
function InstallState({uri, name}: {uri: string; name: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {installed, pending, toggle} = useTileInstallToggle(uri)
  if (installed) {
    return (
      <View style={[a.flex_row, a.align_center, a.gap_2xs, {height: 25}]}>
        <CheckIcon size="xs" fill={t.palette.primary_500} />
        <Text
          style={[a.text_xs, a.font_semi_bold, {color: t.palette.primary_500}]}>
          <Trans context="state: this mini is among the user's own">
            Installed
          </Trans>
        </Text>
      </View>
    )
  }
  return (
    <Button
      testID="tileCardInstallBtn"
      label={l`Install ${name}`}
      size="tiny"
      color="secondary"
      disabled={pending}
      onPress={toggle}>
      <ButtonIcon icon={InstallIcon} />
      <ButtonText>
        <Trans context="action: keep a mini at hand">Install</Trans>
      </ButtonText>
    </Button>
  )
}

/** The least room a card of the stage is given. */
const STAGE_CARD_WIDTH = 250

/**
 * How many tiles sit side by side: two on a phone, three where there is
 * room. EUROSKY: on the stage of the experimental web build's tabbed shell
 * (`MinisStage`) as many as fit, from three to five.
 */
export function useTileColumns(): number {
  const {gtMobile} = useBreakpoints()
  const stage = useMinisStage()
  if (stage) {
    return Math.min(5, Math.max(3, Math.floor(stage.width / STAGE_CARD_WIDTH)))
  }
  return gtMobile ? 3 : 2
}

/**
 * The look of a card that stands on the page by itself, which is what a
 * tile's card is on the stage: there is no sheet under it there. Undefined
 * in the center column, where the cards lie flat on the column's sheet.
 */
export function useRaisedCard() {
  const stage = useMinisStage()
  const colours = useShellColours()
  return stage
    ? [
        a.border,
        {
          borderRadius: 16,
          borderColor: colours.line,
          backgroundColor: colours.sheet,
        },
        web({boxShadow: colours.cardShadow}),
      ]
    : undefined
}

/**
 * The width of one of so many columns. Rounded down to a hundredth of a
 * percent: three widths of a third each, as a float, can come to more than
 * the row on native, where the last card then wraps onto a line of its own.
 */
export function tileColumnWidth(columns: number): `${number}%` {
  return `${Math.floor(10000 / columns) / 100}%`
}

/**
 * A tile as a card of a grid: its screenshot (or, when it has none, its
 * icon on its own colour), then the icon, the name and the author, two
 * lines of what it says of itself, and whether it is installed. The card
 * opens the tile's info sheet.
 */
export function TileListCard({
  uri,
  known,
  width,
  onPreview,
}: {
  uri: string
  known?: Known
  width: `${number}%`
  onPreview: (uri: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {record, author, isLoading, name, description, screenshot, colour} =
    useListedTile(uri, known)
  const raised = useRaisedCard()
  return (
    <View style={[a.p_sm, {width}]}>
      <View style={[a.gap_sm, raised && [a.flex_1, a.p_md, raised]]}>
        <Button
          testID="tileListCard"
          label={l`About ${name}`}
          onPress={() => onPreview(uri)}
          style={[a.flex_col, a.align_stretch, a.justify_start, a.gap_sm]}>
          {({hovered, pressed}) => (
            <>
              <View
                style={[
                  a.w_full,
                  a.aspect_card,
                  a.rounded_md,
                  a.overflow_hidden,
                  a.border,
                  a.align_center,
                  a.justify_center,
                  t.atoms.bg_contrast_25,
                  hovered || pressed
                    ? t.atoms.border_contrast_high
                    : t.atoms.border_contrast_low,
                  !screenshot && colour ? {backgroundColor: colour} : null,
                ]}>
                {screenshot ? (
                  <Image
                    source={{uri: screenshot}}
                    style={[a.w_full, a.h_full]}
                    contentFit="cover"
                    accessibilityIgnoresInvertColors
                    loading="lazy"
                  />
                ) : (
                  <TileIcon
                    record={record}
                    author={author}
                    loading={isLoading}
                    size={56}
                  />
                )}
              </View>
              <View style={[a.flex_row, a.align_center, a.gap_sm]}>
                <TileIcon
                  record={record}
                  author={author}
                  loading={isLoading}
                  size={36}
                />
                <View style={[a.flex_1]}>
                  <Text
                    emoji
                    numberOfLines={1}
                    style={[a.text_sm, a.font_semi_bold, a.leading_snug]}>
                    {name}
                  </Text>
                  <ByLine author={author} />
                </View>
              </View>
              <Text
                emoji
                numberOfLines={2}
                style={[
                  a.text_xs,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                  // Two lines' worth, so that the cards of a row line up.
                  {minHeight: 32},
                ]}>
                {description}
              </Text>
            </>
          )}
        </Button>
        <View style={[a.flex_row]}>
          <InstallState uri={uri} name={name} />
        </View>
      </View>
    </View>
  )
}

/**
 * The tile doing best right now, as a banner across the top of the stage:
 * its name and what it says of itself, large, with its picture beside them.
 * One button opens the tile's page and the other its info sheet. Nothing
 * until there is a trending tile to show.
 */
export function FeaturedTile({
  hidden,
  onPreview,
}: {
  hidden: TilesHidden
  onPreview: (uri: string) => void
}) {
  const {data} = useTrendingTilesQuery(hidden)
  const tile = data?.[0]
  if (!tile) return null
  return <FeaturedTileBanner tile={tile} onPreview={onPreview} />
}

function FeaturedTileBanner({
  tile,
  onPreview,
}: {
  tile: CatalogueTile
  onPreview: (uri: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const raised = useRaisedCard()
  const {record, author, isLoading, name, description, screenshot, colour} =
    useListedTile(tile.uri, tile)
  return (
    <View
      testID="featuredTile"
      style={[a.flex_1, a.flex_row, a.overflow_hidden, raised]}>
      <View style={[a.flex_1, a.justify_center, a.gap_sm, a.p_2xl]}>
        <Text style={[a.text_sm, a.font_bold, {color: t.palette.primary_500}]}>
          <Trans context="label: the mini that is most popular right now">
            Trending now
          </Trans>
        </Text>
        <Text
          emoji
          numberOfLines={2}
          style={[a.text_3xl, a.font_bold, a.leading_tight]}>
          {name}
        </Text>
        <ByLine author={author} />
        {description ? (
          <Text
            emoji
            numberOfLines={3}
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
            {description}
          </Text>
        ) : null}
        <View style={[a.flex_row, a.flex_wrap, a.gap_sm, a.pt_sm]}>
          <Link
            testID="featuredTileOpenBtn"
            to={makeTileAppLink(
              {did: tile.did, handle: author?.profile.handle},
              tile.rkey,
            )}
            label={l`Open ${name}`}
            size="large"
            color="primary">
            <ButtonText>
              <Trans context="action: open a mini">Open</Trans>
            </ButtonText>
          </Link>
          <Button
            testID="featuredTileAboutBtn"
            label={l`About ${name}`}
            size="large"
            color="secondary"
            onPress={() => onPreview(tile.uri)}>
            <ButtonText>
              <Trans context="action: read what a mini is">About</Trans>
            </ButtonText>
          </Button>
        </View>
      </View>
      <View style={[a.justify_center, a.p_lg, a.pl_0, {width: '46%'}]}>
        <View
          style={[
            a.w_full,
            a.aspect_card,
            a.rounded_md,
            a.overflow_hidden,
            a.border,
            a.align_center,
            a.justify_center,
            t.atoms.bg_contrast_25,
            t.atoms.border_contrast_low,
            !screenshot && colour ? {backgroundColor: colour} : null,
          ]}>
          {screenshot ? (
            <Image
              source={{uri: screenshot}}
              style={[a.w_full, a.h_full]}
              contentFit="cover"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <TileIcon
              record={record}
              author={author}
              loading={isLoading}
              size={96}
            />
          )}
        </View>
      </View>
    </View>
  )
}

/** Tiles in a grid of cards, with a button for the rest when there are more. */
function TileGrid({
  tiles,
  first,
  onPreview,
  onShowAll,
}: {
  tiles: {uri: string; known?: Known}[]
  /** How many are shown before the rest are asked for; all when undefined. */
  first?: number
  onPreview: (uri: string) => void
  /** What the button does instead of showing the rest here. */
  onShowAll?: () => void
}) {
  const {t: l} = useLingui()
  const columns = useTileColumns()
  const [all, setAll] = useState(false)
  const shown = first === undefined || all ? tiles : tiles.slice(0, first)
  return (
    <View>
      <View style={[a.flex_row, a.flex_wrap, a.px_sm]}>
        {shown.map(tile => (
          <TileListCard
            key={tile.uri}
            uri={tile.uri}
            known={tile.known}
            width={tileColumnWidth(columns)}
            onPreview={onPreview}
          />
        ))}
      </View>
      {shown.length < tiles.length && (
        <View style={[a.px_lg, a.pt_xs, a.pb_sm, a.align_start]}>
          <Button
            testID="tileShowMoreBtn"
            label={l`Show more minis`}
            size="small"
            color="secondary"
            onPress={() => (onShowAll ? onShowAll() : setAll(true))}>
            <ButtonText>
              <Trans>Show more</Trans>
            </ButtonText>
          </Button>
        </View>
      )}
    </View>
  )
}

/**
 * What a search found among the tiles that have been posted: one row per
 * tile, with its icon, its name, what it says of itself and who made it.
 * Every tile by a verified author can be found here, the ones the lists
 * leave out included.
 */
export function TileSearchResults({
  query,
  onPreview,
}: {
  query: string
  onPreview: (uri: string) => void
}) {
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
        <Trans>No minis found for “{query.trim()}”.</Trans>
      </MessageText>
    )
  }
  return (
    <View testID="tileSearchResults" style={[a.py_sm]}>
      {data.map(tile => (
        <SearchResult key={tile.uri} tile={tile} onPreview={onPreview} />
      ))}
    </View>
  )
}

function SearchResult({
  tile,
  onPreview,
}: {
  tile: CatalogueTile
  onPreview: (uri: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {record, author, isLoading, name, description} = useListedTile(
    tile.uri,
    tile,
  )
  return (
    <View style={[a.flex_row, a.align_center, a.gap_md, a.px_lg, a.py_md]}>
      <Button
        testID="tileSearchResult"
        label={l`About ${name}`}
        onPress={() => onPreview(tile.uri)}
        style={[
          a.flex_1,
          a.flex_row,
          a.align_center,
          a.justify_start,
          a.gap_md,
        ]}>
        <TileIcon
          record={record}
          author={author}
          loading={isLoading}
          size={52}
        />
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
          <ByLine author={author} />
        </View>
      </Button>
      <InstallState uri={tile.uri} name={name} />
    </View>
  )
}

/**
 * The trending tiles, as cards: the tiles doing best right now among those
 * that may be listed (`../catalogue.ts`). Half of them to begin with, and
 * the rest on request.
 */
export function TrendingTiles({
  hidden,
  onPreview,
}: {
  hidden: TilesHidden
  onPreview: (uri: string) => void
}) {
  const {t: l} = useLingui()
  const {data, isLoading, isError, isFetching, refetch} =
    useTrendingTilesQuery(hidden)
  const staged = !!useMinisStage()
  const columns = useTileColumns()
  // Trying again shows the wait, not the error it is trying to get past.
  if (isLoading || (isError && isFetching)) {
    return (
      <View style={[a.p_2xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (isError || !data) {
    return (
      <LoadError
        message={l`The trending minis could not be loaded.`}
        onRetry={() => void refetch()}
      />
    )
  }
  if (data.length === 0) {
    return (
      <MessageText>
        <Trans>Nothing is trending right now.</Trans>
      </MessageText>
    )
  }
  return (
    <View testID="tileTrending">
      <TileGrid
        tiles={data.map(tile => ({uri: tile.uri, known: tile}))}
        // On the stage one whole row, however many that is.
        first={staged ? columns : TRENDING_LENGTH / 2}
        onPreview={onPreview}
      />
    </View>
  )
}

/**
 * The tiles of a category, as cards, in the order the curation has them.
 * With `first`, only so many, and a button that asks for the whole
 * category. Nothing at all, heading included, for a category none of whose
 * tiles can be shown; one that could not be checked says so, and offers to
 * try again.
 */
export function CategoryTiles({
  category,
  hidden,
  heading,
  first,
  onPreview,
  onShowAll,
}: {
  category: TileCategory
  hidden: TilesHidden
  /** Put above the tiles once there are some to show. */
  heading?: React.ReactNode
  first?: number
  onPreview: (uri: string) => void
  onShowAll?: () => void
}) {
  const {t: l} = useLingui()
  const {data, isLoading, isError, isFetching, refetch} = useTileCategoryQuery(
    category,
    hidden,
    first,
  )
  if (isLoading || (isError && isFetching)) {
    return (
      <>
        {heading}
        <View style={[a.p_2xl, a.align_center]}>
          <Loader size="lg" />
        </View>
      </>
    )
  }
  if (isError || !data) {
    return (
      <>
        {heading}
        <LoadError
          message={l`These minis could not be loaded.`}
          onRetry={() => void refetch()}
        />
      </>
    )
  }
  if (data.length === 0) {
    return first === undefined ? (
      <MessageText>
        <Trans>There is nothing here right now.</Trans>
      </MessageText>
    ) : null
  }
  return (
    <View testID={`tileCategory-${category.id}`}>
      {heading}
      <TileGrid
        tiles={data.map(uri => ({uri}))}
        first={first}
        onPreview={onPreview}
        onShowAll={onShowAll}
      />
    </View>
  )
}
