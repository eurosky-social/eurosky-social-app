import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {PressableWithHover} from '#/view/com/util/PressableWithHover'
import {atoms as a, useTheme, web} from '#/alf'
import {Apps_Stroke2_Corner0_Rounded as AllIcon} from '#/components/icons/Apps'
import {
  Sparkle_Stroke2_Corner0_Rounded as DiscoverIcon,
  Sparkle_Stroke2_Corner0_Rounded_Filled as DiscoverFilledIcon,
} from '#/components/icons/Sparkle'
import {Text} from '#/components/Typography'
import {useShellColours} from '#/features/experimentalWeb/shell'
import {router} from '#/routes'
import {useTileAuthor} from '../author'
import {tilesFromPosts, useCataloguePostsQuery} from '../catalogue'
import {parseTileUri} from '../detect'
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
import {useAddedOfficialMinis} from '../officialAdded'
import {byRecentUse, tilesOpenedAt} from '../recent'
import {OfficialMiniIcon, useOfficialMiniName} from './OfficialMinis'
import {TileIcon} from './TileIcon'

/** How many of your minis the menu lists before it links to the rest. */
const LISTED = 8
/** The size of a mini's icon in the menu. */
const ICON_SIZE = 24

/**
 * EUROSKY: the side menu of the Minis tab, in the experimental web build
 * (`#/features/experimentalWeb/shell`). Discover is the Minis page as it
 * opens. Under it are your minis, the one used last first, each opening on
 * its own page: mu's own that you have added, then the tiles you have
 * installed. A link at the foot leads to all of them.
 *
 * In a window too narrow for the labels the same rows are icons alone.
 */
export function MinisMenu({
  routeName,
  routeParams,
  minimal = false,
}: {
  routeName: string
  /** The params of the route that is open: a tile's page says which tile in them. */
  routeParams?: object
  /** Icons alone, for a menu with no room for labels. */
  minimal?: boolean
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const view = useMinisView()
  const official = useAddedOfficialMinis()
  const {data} = useTileInstallsQuery()
  // What each looked like last time, for the rows whose record is not here yet.
  const [looks] = useState(tileLooks)
  const {data: posts} = useCataloguePostsQuery()
  const posted = new Map(
    tilesFromPosts(posts ?? []).map(tile => [tile.uri as string, tile.title]),
  )
  /*
   * The order goes by when each tile was last opened. The menu is drawn
   * again whenever the page changes, which is when that can have changed.
   */
  const installs = data
    ? byRecentUse(installedTiles(data), tilesOpenedAt())
    : []
  const total = official.length + installs.length
  const tiles = installs.slice(0, Math.max(0, LISTED - official.length))
  const openTile =
    routeName === 'TileApp' && routeParams && 'rkey' in routeParams
      ? (routeParams as {name: string; rkey: string})
      : undefined

  const onPage = routeName === 'Apps'
  const show = (next: 'discover' | 'yours') => {
    setMinisView(next)
    if (!onPage) navigation.navigate('Apps', undefined, {pop: true})
  }
  const discover = onPage && view === 'discover'
  const yours = onPage && view === 'yours'

  return (
    <View testID="minisMenu" style={[minimal && a.align_center]}>
      <Row
        testID="minisMenuDiscover"
        label={l`Discover minis`}
        selected={discover}
        minimal={minimal}
        onPress={() => show('discover')}>
        <View style={[a.align_center, {width: ICON_SIZE}]}>
          {discover ? (
            <DiscoverFilledIcon
              aria-hidden={true}
              width={22}
              style={t.atoms.text}
            />
          ) : (
            <DiscoverIcon aria-hidden={true} width={22} style={t.atoms.text} />
          )}
        </View>
        {!minimal && (
          <RowText selected={discover} large>
            <Trans context="menu item: find new minis">Discover</Trans>
          </RowText>
        )}
      </Row>
      {total > 0 ? (
        minimal ? (
          <View
            style={[
              a.my_md,
              a.border_t,
              t.atoms.border_contrast_low,
              {width: 28},
            ]}
          />
        ) : (
          <Text
            style={[
              a.px_md,
              a.pt_lg,
              a.pb_xs,
              a.text_xs,
              a.font_bold,
              t.atoms.text_contrast_medium,
            ]}>
            <Trans>Your minis</Trans>
          </Text>
        )
      ) : null}
      {official.slice(0, LISTED).map(mini => (
        <OfficialRow
          key={mini.id}
          mini={mini}
          selected={mini.kind === 'screen' && routeName === mini.screen}
          minimal={minimal}
        />
      ))}
      {tiles.map(install => (
        <TileRow
          key={install.tile.uri}
          install={install}
          look={looks[install.tile.uri]}
          posted={posted.get(install.tile.uri)}
          open={openTile}
          minimal={minimal}
        />
      ))}
      {total > 0 ? (
        <Row
          testID="minisMenuAll"
          label={plural(total, {
            one: 'Show your mini',
            other: 'Show all # of your minis',
          })}
          selected={yours}
          minimal={minimal}
          onPress={() => show('yours')}>
          {minimal ? (
            <AllIcon aria-hidden={true} width={22} style={t.atoms.text} />
          ) : (
            <Text
              numberOfLines={1}
              style={[
                a.flex_1,
                a.text_sm,
                a.font_bold,
                {color: t.palette.primary_500},
              ]}>
              {plural(total, {one: 'Your mini', other: 'All # minis'})}
            </Text>
          )}
        </Row>
      ) : null}
    </View>
  )
}

/** One of mu's own minis that you have added. */
function OfficialRow({
  mini,
  selected,
  minimal,
}: {
  mini: AppMini
  selected: boolean
  minimal: boolean
}) {
  const {t: l} = useLingui()
  const name = useOfficialMiniName(mini)
  const href = mini.kind === 'screen' ? mini.path : hostedMiniUrl(mini.id)
  if (!href) return null
  return (
    <Row
      testID={`minisMenuOfficial-${mini.id}`}
      label={l`Open ${name}`}
      selected={selected}
      minimal={minimal}
      href={href}>
      <OfficialMiniIcon mini={mini} size={ICON_SIZE} />
      {!minimal && <RowText selected={selected}>{name}</RowText>}
    </Row>
  )
}

/**
 * A tile you have installed. Until its record has been read the row shows
 * how the tile looked last time, or else the name its posts give it.
 */
function TileRow({
  install,
  look,
  posted,
  open,
  minimal,
}: {
  install: TileInstall
  /** How it looked when its record was last read on this device. */
  look?: TileLook
  /** Its name on the cards of the posts that carry it. */
  posted?: string
  /** The tile whose page is open, as its address names it. */
  open?: {name: string; rkey: string}
  minimal: boolean
}) {
  const {t: l} = useLingui()
  const {data: record, isLoading} = useTileRecordQuery(install.tile.uri)
  useEffect(() => {
    if (record) noteTileLook(install.tile.uri, record)
  }, [record, install.tile.uri])
  const author = useTileAuthor(install.tile)
  // An install always names a tile by DID: `parseTileInstall` sees to it.
  const parsed = parseTileUri(install.tile.uri)!
  const handle = author?.profile.handle
  const name =
    (record ? tileShortName(record.manifest) : look?.name || posted) || l`Mini`
  const selected =
    !!open &&
    open.rkey === parsed.rkey &&
    (open.name === parsed.repo || open.name === handle)
  return (
    <Row
      testID="minisMenuTile"
      label={l`Open ${name}`}
      selected={selected}
      minimal={minimal}
      href={makeTileAppLink({did: parsed.repo, handle}, parsed.rkey)}>
      <TileIcon
        record={record}
        saved={look?.icon}
        author={author}
        loading={isLoading && !look}
        size={ICON_SIZE}
      />
      {!minimal && (
        <RowText selected={selected} emoji>
          {name}
        </RowText>
      )}
    </Row>
  )
}

/**
 * A row of the menu, in the look of the tabbed shell's side menu: the one
 * that is open is raised like a card. With `href` it is a link, to a page
 * of the app or to another site; without, a button.
 */
function Row({
  testID,
  label,
  selected,
  minimal,
  href,
  onPress,
  children,
}: {
  testID: string
  label: string
  selected: boolean
  minimal: boolean
  href?: string
  onPress?: () => void
  children: React.ReactNode
}) {
  const colours = useShellColours()
  const navigation = useNavigation<NavigationProp>()
  const external = !!href && !href.startsWith('/')
  const onLinkPress = (e: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => {
    // Another site, or a click that asks for a new tab, is the browser's.
    if (!href || external) return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault?.()
    if (selected) return
    const [screen, params] = router.matchPath(href)
    // @ts-expect-error matchPath is not typed well enough for navigate, as in the side menu
    navigation.navigate(screen, params, {pop: true})
  }
  return (
    <PressableWithHover
      testID={testID}
      style={[
        a.flex_row,
        a.align_center,
        a.outline_inset_1,
        a.transition_color,
        minimal ? [a.justify_center, {width: 44, height: 44}] : a.px_md,
        {minHeight: 40, gap: 12, borderRadius: 12},
        selected && [
          {backgroundColor: colours.sheet},
          web({boxShadow: colours.cardShadow}),
        ],
      ]}
      hoverStyle={selected ? undefined : {backgroundColor: colours.hover}}
      // @ts-expect-error the function signature differs on web, as in the side menu
      onPress={href ? onLinkPress : onPress}
      {...(href
        ? {
            href,
            hrefAttrs: external
              ? {target: '_blank', rel: 'noopener noreferrer'}
              : undefined,
            dataSet: {noUnderline: 1},
            role: 'link' as const,
            'aria-current': selected ? ('page' as const) : undefined,
          }
        : {role: 'button' as const, 'aria-pressed': selected})}
      accessibilityLabel={label}
      accessibilityHint="">
      {children}
    </PressableWithHover>
  )
}

function RowText({
  selected,
  large = false,
  emoji = false,
  children,
}: {
  selected: boolean
  /** The size of the side menu's main items; the smaller one is for the list of minis. */
  large?: boolean
  emoji?: boolean
  children: React.ReactNode
}) {
  return (
    <Text
      emoji={emoji}
      numberOfLines={1}
      style={[
        a.flex_1,
        large ? a.text_md : a.text_sm,
        selected ? a.font_bold : a.font_medium,
      ]}>
      {children}
    </Text>
  )
}
