import {useEffect, useState} from 'react'
import {ScrollView, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useDebouncedValue} from '#/lib/hooks/useDebouncedValue'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {sanitizeHandle} from '#/lib/strings/handles'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {SearchInput} from '#/components/forms/SearchInput'
import {Apps_Stroke2_Corner0_Rounded as AppsIcon} from '#/components/icons/Apps'
import {CircleInfo_Stroke2_Corner0_Rounded as InfoIcon} from '#/components/icons/CircleInfo'
import {TimesLarge_Stroke2_Corner0_Rounded as RemoveIcon} from '#/components/icons/Times'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {useTabbedLayout} from '#/features/experimentalWeb/shell'
import {PageBackdrop} from '#/features/experimentalWeb/shell/Sheet'
import {useTileAuthor} from '../author'
import {
  isTileGone,
  MIN_SEARCH_LENGTH,
  TILE_POSTS_DOMAIN,
  tilesFromPosts,
  useCataloguePostsQuery,
} from '../catalogue'
import {useCategoryName} from '../categoryName'
import {useMinisStage} from '../components/MinisStage'
import {
  OfficialMiniIcon,
  OfficialMinisList,
  OfficialMinisSection,
  useOfficialMiniName,
} from '../components/OfficialMinis'
import {
  CategoryTiles,
  FeaturedTile,
  tileColumnWidth,
  TileSearchResults,
  TrendingTiles,
  useRaisedCard,
  useTileColumns,
} from '../components/TileCatalogue'
import {TileIcon} from '../components/TileIcon'
import {TileInfoDialog} from '../components/TileInfoDialog'
import {type TileCategory, useTilesCuration} from '../curation'
import {parseTileUri} from '../detect'
import {useIsScreenFocused} from '../focus'
import {
  installedTiles,
  type TileInstall,
  useTileInstallsQuery,
  useTileRecordQuery,
} from '../installs'
import {makeTileAppLink} from '../links'
import {noteTileLook, type TileLook, tileLooks, tileShortName} from '../looks'
import {setMinisView, useMinisView} from '../minisView'
import {type AppMini, hostedMiniUrl} from '../official'
import {removeOfficialMini, useAddedOfficialMinis} from '../officialAdded'
import {byRecentUse, tilesOpenedAt} from '../recent'
import {setMinisSearch, useMinisSearch} from '../search'

const ICON_SIZE = 48
/** How many rows of a category are shown before the whole of it is asked for. */
const CATEGORY_ROWS = 2
/** The height of the row of chips: a small button and the padding above it. */
const CHIPS_HEIGHT = 33 + a.pt_md.paddingTop

/**
 * The Minis tab.
 *
 * At the top a search field, whose results take the place of everything
 * else while there is something typed, and under it the categories as a row
 * of chips. With no category chosen the tab shows, in turn: the tiles the
 * account has installed, the one used last first, each opening on a page of
 * its own (`TileAppScreen`); the trending tiles; mu's own minis, under
 * "mu official" (`../official.ts`); and the first two rows of every
 * category, each with a button that leads to the rest. Choosing a category
 * shows the whole of it and nothing else.
 *
 * What the lists hold is decided in `../curation.ts` (the categories, which
 * are picked by hand, and what Trending leaves out) and `../catalogue.ts`
 * (the search, and how Trending is ordered). A tile in a list opens its
 * info sheet, not the tile: one sheet for the whole tab, opened here.
 *
 * Only what goes by the curation waits for it: the installed tiles and a
 * search are shown without it, and the tile posts Trending is worked out
 * from are asked for as the tab opens (`useCataloguePostsQuery`).
 *
 * EUROSKY: in the tabbed shell of the experimental web build, in a window
 * with a side menu, the tab is laid out on the stage (`MinisStage`): the
 * whole area beside the menu, with no right column. The page then opens
 * with the trending tile as a banner and mu's own minis as a list beside
 * it, and the lists under them are shelves of cards, as many to a row as
 * fit. Your minis are in the side menu (`MinisMenu`), whose last link shows
 * them all here in place of everything else. The search box is in the top
 * bar where there is room for it, and what is typed there arrives here.
 */
export function AppsScreen(
  _props: NativeStackScreenProps<CommonNavigatorParams, 'Apps'>,
) {
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const curation = useTilesCuration()
  useCataloguePostsQuery()
  const columns = useTileColumns()
  const stage = useMinisStage()
  // The top bar has the search box in a window with room for the right column.
  const searchInBar = !!useTabbedLayout()?.rightColumnWidth
  const [typedHere, setTypedHere] = useState('')
  const typedInBar = useMinisSearch()
  const query = searchInBar ? typedInBar : typedHere
  const setQuery = searchInBar ? setMinisSearch : setTypedHere
  const view = useMinisView()
  const [chosen, setChosen] = useState<string | undefined>()
  const [previewed, setPreviewed] = useState<string | undefined>()
  const preview = Dialog.useDialogControl()
  // What is searched for trails what is typed, so not every key is a request.
  const settled = useDebouncedValue(query, 300)
  const searching =
    !!TILE_POSTS_DOMAIN &&
    query.trim().length >= MIN_SEARCH_LENGTH &&
    settled.trim().length >= MIN_SEARCH_LENGTH
  const categories = curation?.categories ?? []
  const category = categories.find(c => c.id === chosen)

  const onPreview = (uri: string) => {
    setPreviewed(uri)
    preview.open()
  }

  if (stage) {
    const yours = view === 'yours' && hasSession
    // The banner and the list go one over the other in a narrow stage.
    const beside = stage.width >= 900
    return (
      <Layout.Screen testID="appsScreen" noCenterBorders>
        <PageBackdrop />
        <View
          style={[
            a.w_full,
            a.pb_5xl,
            {
              paddingLeft: stage.left,
              paddingRight: stage.right - a.p_sm.padding,
              maxWidth: stage.left + 1320,
            },
          ]}>
          <View
            style={[
              a.flex_row,
              a.flex_wrap,
              a.align_center,
              a.justify_between,
              a.gap_md,
              a.px_sm,
              a.pb_md,
              {minHeight: 44},
            ]}>
            <Text
              style={[a.text_3xl, a.font_bold]}
              role="heading"
              aria-level={1}>
              {searching ? (
                <Trans context="heading: what a search among the minis found">
                  Search results
                </Trans>
              ) : yours ? (
                <Trans>Your minis</Trans>
              ) : (
                <Trans context="menu item: find new minis">Discover</Trans>
              )}
            </Text>
            {searching ? null : yours ? (
              <Button
                testID="minisBackToDiscoverBtn"
                label={l`Discover minis`}
                size="small"
                color="secondary"
                onPress={() => setMinisView('discover')}>
                <ButtonText>
                  <Trans context="menu item: find new minis">Discover</Trans>
                </ButtonText>
              </Button>
            ) : categories.length > 0 ? (
              <View style={[a.flex_shrink]}>
                <CategoryChips
                  categories={categories}
                  chosen={category?.id}
                  onChoose={setChosen}
                  inline
                />
              </View>
            ) : null}
          </View>
          {TILE_POSTS_DOMAIN && !searchInBar ? (
            <View style={[a.px_sm, a.pb_lg, {maxWidth: 480}]}>
              <SearchInput
                testID="tileSearchInput"
                value={query}
                onChangeText={setQuery}
                onClearText={() => setQuery('')}
                label={l`Search minis`}
                placeholder={l`Search minis`}
              />
            </View>
          ) : null}
          {searching ? (
            <StageCard>
              <TileSearchResults query={settled} onPreview={onPreview} />
            </StageCard>
          ) : yours ? (
            <StageCard>
              <InstalledTiles onPreview={onPreview} />
            </StageCard>
          ) : curation && category ? (
            <CategoryTiles
              key={category.id}
              category={category}
              hidden={curation.hidden}
              onPreview={onPreview}
            />
          ) : !curation ? (
            <View style={[a.p_2xl, a.align_center]}>
              <Loader size="lg" />
            </View>
          ) : (
            <>
              <View
                style={[
                  a.gap_lg,
                  a.px_sm,
                  a.pb_sm,
                  beside && [a.flex_row, a.align_stretch],
                ]}>
                {TILE_POSTS_DOMAIN ? (
                  <View style={[beside && {flex: 1.7}]}>
                    <FeaturedTile
                      hidden={curation.hidden}
                      onPreview={onPreview}
                    />
                  </View>
                ) : null}
                <View style={[beside && a.flex_1]}>
                  <OfficialMinisList onPreviewTile={onPreview} />
                </View>
              </View>
              {TILE_POSTS_DOMAIN ? (
                <>
                  <ShelfTitleText>
                    <Trans context="heading: minis that are popular right now">
                      Trending
                    </Trans>
                  </ShelfTitleText>
                  <TrendingTiles
                    hidden={curation.hidden}
                    onPreview={onPreview}
                  />
                </>
              ) : null}
              {categories.map(c => (
                <CategoryTiles
                  key={c.id}
                  category={c}
                  hidden={curation.hidden}
                  heading={
                    <ShelfTitleText>
                      <CategoryName category={c} />
                    </ShelfTitleText>
                  }
                  first={columns}
                  onPreview={onPreview}
                  onShowAll={() => setChosen(c.id)}
                />
              ))}
            </>
          )}
        </View>
        <TileInfoDialog control={preview} uri={previewed} />
      </Layout.Screen>
    )
  }

  return (
    <Layout.Screen testID="appsScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans context="screen title: small apps that play inside posts">
              Minis
            </Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content keyboardShouldPersistTaps="handled">
        {TILE_POSTS_DOMAIN ? (
          <View style={[a.px_lg, a.pt_lg]}>
            <SearchInput
              testID="tileSearchInput"
              value={query}
              onChangeText={setQuery}
              onClearText={() => setQuery('')}
              label={l`Search minis`}
              placeholder={l`Search minis`}
            />
          </View>
        ) : null}
        {searching ? (
          <TileSearchResults query={settled} onPreview={onPreview} />
        ) : (
          <>
            {!curation ? (
              // Room for the chips, so that what is under them does not jump.
              <View style={{height: CHIPS_HEIGHT}} />
            ) : categories.length > 0 ? (
              <CategoryChips
                categories={categories}
                chosen={category?.id}
                onChoose={setChosen}
              />
            ) : null}
            {curation && category ? (
              <CategoryTiles
                key={category.id}
                category={category}
                hidden={curation.hidden}
                onPreview={onPreview}
              />
            ) : (
              <>
                {hasSession ? (
                  <>
                    <SectionTitleText>
                      <Trans>Your minis</Trans>
                    </SectionTitleText>
                    <InstalledTiles onPreview={onPreview} />
                  </>
                ) : null}
                {!curation ? (
                  <View style={[a.p_2xl, a.align_center]}>
                    <Loader size="lg" />
                  </View>
                ) : (
                  <>
                    {TILE_POSTS_DOMAIN ? (
                      <>
                        <SectionTitleText>
                          <Trans context="heading: minis that are popular right now">
                            Trending
                          </Trans>
                        </SectionTitleText>
                        <TrendingTiles
                          hidden={curation.hidden}
                          onPreview={onPreview}
                        />
                      </>
                    ) : null}
                    <OfficialMinisSection
                      heading={
                        <SectionTitleText>
                          <Trans context="heading: minis made and run by mu itself">
                            mu official
                          </Trans>
                        </SectionTitleText>
                      }
                      onPreviewTile={onPreview}
                    />
                    {categories.map(c => (
                      <CategoryTiles
                        key={c.id}
                        category={c}
                        hidden={curation.hidden}
                        heading={
                          <SectionTitleText>
                            <CategoryName category={c} />
                          </SectionTitleText>
                        }
                        first={columns * CATEGORY_ROWS}
                        onPreview={onPreview}
                        onShowAll={() => setChosen(c.id)}
                      />
                    ))}
                  </>
                )}
              </>
            )}
          </>
        )}
        <View style={[a.pb_2xl]} />
      </Layout.Content>
      <TileInfoDialog control={preview} uri={previewed} />
    </Layout.Screen>
  )
}

function SectionTitleText({children}: {children: React.ReactNode}) {
  return (
    <Text style={[a.px_lg, a.pt_xl, a.pb_xs, a.text_lg, a.font_bold]}>
      {children}
    </Text>
  )
}

/** The heading of a shelf on the stage. */
function ShelfTitleText({children}: {children: React.ReactNode}) {
  return (
    <Text
      role="heading"
      aria-level={2}
      style={[a.px_sm, a.pt_2xl, a.pb_xs, a.text_xl, a.font_bold]}>
      {children}
    </Text>
  )
}

/** A card of the stage that holds a list, which would otherwise lie on the bare page. */
function StageCard({children}: {children: React.ReactNode}) {
  const raised = useRaisedCard()
  return (
    <View style={[a.mx_sm, a.py_sm, a.overflow_hidden, raised]}>
      {children}
    </View>
  )
}

function CategoryName({category}: {category: TileCategory}) {
  const categoryName = useCategoryName()
  return <>{categoryName(category)}</>
}

/**
 * The categories as a row of chips, with one before them for the whole tab.
 * The row scrolls sideways when it does not fit.
 */
function CategoryChips({
  categories,
  chosen,
  onChoose,
  inline = false,
}: {
  categories: TileCategory[]
  chosen: string | undefined
  onChoose: (id: string | undefined) => void
  /** Beside a heading, without the row's own padding. */
  inline?: boolean
}) {
  const {t: l} = useLingui()
  const categoryName = useCategoryName()
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[a.gap_sm, !inline && [a.px_lg, a.pt_md]]}>
      <Button
        testID="tileCategoryChip-all"
        label={l`Show all minis`}
        size="small"
        color={chosen === undefined ? 'primary' : 'secondary'}
        onPress={() => onChoose(undefined)}>
        <ButtonText>
          <Trans context="filter: every category of minis">All</Trans>
        </ButtonText>
      </Button>
      {categories.map(category => {
        const name = categoryName(category)
        return (
          <Button
            key={category.id}
            testID={`tileCategoryChip-${category.id}`}
            label={l`Show the minis in ${name}`}
            size="small"
            color={chosen === category.id ? 'primary' : 'secondary'}
            onPress={() => onChoose(category.id)}>
            <ButtonText>{name}</ButtonText>
          </Button>
        )
      })}
    </ScrollView>
  )
}

function InstalledTiles({onPreview}: {onPreview: (uri: string) => void}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const columns = useTileColumns()
  // The official minis added on this device come first.
  const official = useAddedOfficialMinis()
  const {data, isLoading, isError, refetch} = useTileInstallsQuery()
  /*
   * The order goes by when each tile was last opened, which is read again
   * whenever the tab is come back to: this screen stays mounted under the
   * page a tile was opened on.
   */
  const focused = useIsScreenFocused()
  // What each looked like last time, for the rows whose record is not here yet.
  const [looks] = useState(tileLooks)
  const {data: posts} = useCataloguePostsQuery()
  const posted = new Map(
    tilesFromPosts(posts ?? []).map(tile => [tile.uri as string, tile.title]),
  )
  const [opened, setOpened] = useState(tilesOpenedAt)
  const [wasFocused, setWasFocused] = useState(focused)
  if (focused !== wasFocused) {
    setWasFocused(focused)
    if (focused) setOpened(tilesOpenedAt())
  }

  if (isLoading) {
    return (
      <View style={[a.p_2xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }

  if (isError || !data) {
    return (
      <View style={[a.p_2xl, a.align_center, a.gap_md]}>
        <Text style={[a.text_md, a.text_center]}>
          <Trans>Your minis could not be loaded.</Trans>
        </Text>
        <Button
          label={l`Try again`}
          size="small"
          color="secondary"
          onPress={() => void refetch()}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      </View>
    )
  }

  const installs = byRecentUse(installedTiles(data), opened)

  if (installs.length === 0 && official.length === 0) {
    return (
      <View style={[a.px_lg, a.py_md, a.flex_row, a.align_center, a.gap_md]}>
        <AppsIcon size="xl" style={t.atoms.text_contrast_low} />
        <Text
          style={[
            a.flex_1,
            a.text_sm,
            a.leading_snug,
            t.atoms.text_contrast_medium,
          ]}>
          <Trans>
            A mini is a small app that plays inside a post. Install one from the
            lists below, or with the button under a post that carries one, and
            you will find it here.
          </Trans>
        </Text>
      </View>
    )
  }

  return (
    <View>
      <View style={[a.flex_row, a.flex_wrap, a.px_sm]}>
        {official.map(mini => (
          <AddedOfficialMini
            key={mini.id}
            mini={mini}
            width={tileColumnWidth(columns)}
          />
        ))}
        {installs.map(install => (
          <InstalledTile
            key={install.tile.uri}
            install={install}
            look={looks[install.tile.uri]}
            posted={posted.get(install.tile.uri)}
            width={tileColumnWidth(columns)}
            onPreview={onPreview}
          />
        ))}
      </View>
      {installs.length > 0 ? (
        <Text
          style={[
            a.px_lg,
            a.pt_xs,
            a.text_xs,
            a.leading_snug,
            t.atoms.text_contrast_medium,
          ]}>
          <Trans>
            The minis you install are public: like your follows, they are part
            of your account's data, which anyone can read.
          </Trans>
        </Text>
      ) : null}
    </View>
  )
}

/**
 * An official mini added to your own, as a row like an installed tile's: it
 * opens the mini, and the button at its end takes it out again.
 */
function AddedOfficialMini({
  mini,
  width,
}: {
  mini: AppMini
  width: `${number}%`
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const name = useOfficialMiniName(mini)
  const to = mini.kind === 'screen' ? mini.path : hostedMiniUrl(mini.id)
  if (!to) return null
  return (
    <View style={[a.flex_row, a.align_center, a.p_sm, {width}]}>
      <Link
        testID="addedOfficialMini"
        to={to}
        label={l`Open ${name}`}
        style={[a.flex_1]}>
        <View style={[a.flex_1, a.flex_row, a.align_center, a.gap_sm]}>
          <OfficialMiniIcon mini={mini} size={ICON_SIZE} />
          <View style={[a.flex_1]}>
            <Text
              numberOfLines={1}
              style={[a.text_sm, a.font_semi_bold, a.leading_snug]}>
              {name}
            </Text>
            <Text
              numberOfLines={1}
              style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}>
              <Trans context="heading: minis made and run by mu itself">
                mu official
              </Trans>
            </Text>
          </View>
        </View>
      </Link>
      <Button
        testID="addedOfficialMiniRemoveBtn"
        label={l`Remove ${name} from your minis`}
        size="tiny"
        shape="round"
        variant="ghost"
        color="secondary"
        onPress={() => removeOfficialMini(mini.id)}>
        <ButtonIcon icon={RemoveIcon} />
      </Button>
    </View>
  )
}

/**
 * An installed tile: its icon with its name and its author beside it. The
 * row opens the tile, as an installed one is there to be played; the button
 * at its end opens the info sheet, where it can be posted, shared and
 * uninstalled.
 *
 * Until its record has been read the row shows how the tile looked last
 * time, or else the name its posts give it. One whose record cannot be read
 * keeps that and is dimmed; one that is gone says it is unavailable.
 */
function InstalledTile({
  install,
  look,
  posted,
  width,
  onPreview,
}: {
  install: TileInstall
  /** How it looked when its record was last read on this device. */
  look?: TileLook
  /** Its name on the cards of the posts that carry it. */
  posted?: string
  width: `${number}%`
  onPreview: (uri: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {
    data: record,
    error,
    isError,
    isLoading,
  } = useTileRecordQuery(install.tile.uri)
  useEffect(() => {
    if (record) noteTileLook(install.tile.uri, record)
  }, [record, install.tile.uri])
  const author = useTileAuthor(install.tile)
  // An install always names a tile by DID: `parseTileInstall` sees to it.
  const parsed = parseTileUri(install.tile.uri)!
  const known = record ? tileShortName(record.manifest) : look?.name || posted
  const isUnavailable = isError && (!known || isTileGone(error))
  const isNameless = isLoading && !known
  const name = isUnavailable ? l`Unavailable` : known || l`Mini`
  const handle = author?.profile.handle

  return (
    <View style={[a.flex_row, a.align_center, a.p_sm, {width}]}>
      <Link
        testID="installedTile"
        to={makeTileAppLink({did: parsed.repo, handle}, parsed.rkey)}
        label={l`Open ${name}`}
        style={[a.flex_1]}>
        {({hovered, pressed}) => (
          <View style={[a.flex_1, a.flex_row, a.align_center, a.gap_sm]}>
            <TileIcon
              record={record}
              saved={isUnavailable ? undefined : look?.icon}
              author={author}
              loading={isLoading && !look}
              size={ICON_SIZE}
              style={[
                (hovered || pressed) && t.atoms.border_contrast_high,
                isError && {opacity: 0.4},
              ]}
            />
            <View style={[a.flex_1]}>
              {isNameless ? (
                /*
                 * A bar where the name will be, rather than a stand-in word
                 * repeated down the list while the records are read.
                 */
                <View
                  style={[
                    a.rounded_xs,
                    t.atoms.bg_contrast_50,
                    {height: 12, width: '60%'},
                  ]}
                />
              ) : (
                <Text
                  emoji
                  numberOfLines={1}
                  style={[
                    a.text_sm,
                    a.font_semi_bold,
                    a.leading_snug,
                    isError && t.atoms.text_contrast_medium,
                  ]}>
                  {name}
                </Text>
              )}
              {handle ? (
                <Text
                  numberOfLines={1}
                  style={[
                    a.text_xs,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  {sanitizeHandle(handle, '@')}
                </Text>
              ) : null}
            </View>
          </View>
        )}
      </Link>
      <Button
        testID="installedTileInfoBtn"
        label={l`About ${name}`}
        size="tiny"
        shape="round"
        variant="ghost"
        color="secondary"
        onPress={() => onPreview(install.tile.uri)}>
        <ButtonIcon icon={InfoIcon} />
      </Button>
    </View>
  )
}
