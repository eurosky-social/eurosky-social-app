import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {Trans, useLingui} from '@lingui/react/macro'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {logger} from '#/logger'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {usePostTile} from '../actions'
import {fetchIsTrustedTile, useTileAuthor} from '../author'
import {TileActions} from '../components/TileActions'
import {TileAuthorRow} from '../components/TileAuthor'
import {TileInvite} from '../components/TileInvite'
import {TileRunner} from '../components/TileRunner'
import {parseSpaceTileUri} from '../detect'
import {useIsScreenFocused} from '../focus'
import {useTileRecordQuery} from '../installs'
import {tileUriFromAppRoute} from '../links'
import {type TileManifest} from '../manifest'
import {useTilesPolicy} from '../policy'
import {noteTileOpened} from '../recent'
import {
  isTileForbidden,
  SPACE_TILES_SUPPORTED,
  type TileViewer,
  useTileViewer,
} from '../space'

/** The author row's height: its 42px avatar and the padding around it. */
const AUTHOR_HEIGHT = 42 + 2 * a.py_md.paddingTop

/**
 * A tile running by itself, at `/<author>/app/<rkey>`: where an installed
 * tile opens from the Apps tab. There is no post here, but the page is laid
 * out like one: the tile's author above it, where a post's would be, and
 * under it, where a post has its controls, the row of what can be done with
 * it (install or uninstall, post, take its link: `TileActions`), then what
 * the tile says of itself. The page can be reached for any tile, installed
 * or not, and its address is the link that row hands out.
 *
 * The same rules decide whether the tile runs as in a post: not while tiles
 * are paused, and only if its author is one of our verified accounts, which
 * is checked afresh every time the page is opened.
 *
 * With `?space=<authority>/<type>/<key>` the page is that of a tile in a
 * space (`space.ts`), which only those the space lets in can read.
 */
export function TileAppScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'TileApp'>) {
  const {name, rkey, space} = route.params
  const uri = tileUriFromAppRoute(name, rkey, space)
  return space === undefined ? (
    <PublicTilePage uri={uri} />
  ) : (
    <SpaceTilePage uri={uri} />
  )
}

function PublicTilePage({uri}: {uri: string}) {
  const {t: l} = useLingui()
  const {data: record, isLoading, isError} = useTileRecordQuery(uri)
  const title = record?.manifest.name || record?.manifest.short_name || l`Mini`
  useSetTitle(record ? title : undefined)

  return (
    <TilePage title={title}>
      {isLoading ? (
        <View style={[a.p_2xl, a.align_center]}>
          <Loader size="lg" />
        </View>
      ) : isError || !record ? (
        <NotFoundNotice />
      ) : (
        <TileApp
          key={record.ref.uri}
          uri={record.ref.uri}
          title={title}
          description={record.manifest.description}
        />
      )}
    </TilePage>
  )
}

/**
 * The page of a tile in a space. Nothing of such a tile is public, so
 * nothing is read ahead of running it: what the page says of the tile (its
 * name, its description) is what the loader read, once it was let in.
 *
 * It has no row of actions and no invitation. An install record and a post
 * are public, and would say of a tile in a space what its space keeps to
 * those it lets in; and the invitation asks to be returned to this page
 * after signing in, by a path that cannot carry the space.
 *
 * iOS and Android cannot run one yet (`SPACE_TILES_SUPPORTED`), and say so.
 */
function SpaceTilePage({uri}: {uri: string}) {
  const {t: l} = useLingui()
  const tile = parseSpaceTileUri(uri)
  const [manifest, setManifest] = useState<TileManifest | undefined>()
  const title = manifest?.name || manifest?.short_name || l`Mini`
  useSetTitle(manifest ? title : undefined)

  return (
    <TilePage title={title}>
      {!tile ? (
        <NotFoundNotice />
      ) : !SPACE_TILES_SUPPORTED ? (
        <Notice>
          <NoticeText>
            <Trans>
              This mini is in a space, and minis in spaces can't be opened in
              the app yet. It opens on the web.
            </Trans>
          </NoticeText>
        </Notice>
      ) : (
        <TileApp
          key={tile.uri}
          uri={tile.uri}
          title={title}
          description={manifest?.description}
          inSpace
          onLoaded={setManifest}
        />
      )}
    </TilePage>
  )
}

function TilePage({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <Layout.Screen testID="tileAppScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>{title}</Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>{children}</Layout.Content>
    </Layout.Screen>
  )
}

function NotFoundNotice() {
  return (
    <Notice>
      <NoticeText>
        <Trans>This mini can't be found. Its author may have removed it.</Trans>
      </NoticeText>
    </Notice>
  )
}

function TileApp({
  uri,
  title,
  description,
  inSpace = false,
  onLoaded,
}: {
  /** The tile's address, its author a DID. */
  uri: string
  title: string
  description?: unknown
  /** The tile is in a space (`SpaceTilePage`). */
  inSpace?: boolean
  /** The runner read the tile's record (the web, see `TileRunner`). */
  onLoaded?: (manifest: TileManifest) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const appviewClient = useAppviewClient()
  const queryClient = useQueryClient()
  const policy = useTilesPolicy()
  const focused = useIsScreenFocused()
  const viewer = useTileViewer()
  const author = useTileAuthor(uri)
  const postTile = usePostTile()
  // What went wrong, if something did: the viewer is not let in, or the rest.
  const [error, setError] = useState<'forbidden' | 'failed' | undefined>()
  // Bumped by "Try again", so the runner mounts afresh.
  const [attempt, setAttempt] = useState(0)
  /*
   * Being let into a space means showing it who is asking: the viewer's own
   * server vouches for them to whoever hosts the space, and the address of
   * a tile can name any space at all. So an account that would be vouched
   * for is told, and opens the tile itself. Someone who is not signed in
   * that way is asked for as anyone would be, and is shown nothing first.
   */
  const [opened, setOpened] = useState(false)
  const mustOpen = inSpace && viewer.kind === 'oauth' && !opened

  /*
   * Whether the author is verified is asked every time the page is opened,
   * like the click on a tile post's card does, before anything of the tile
   * is loaded. A cached verdict from an earlier visit lets nothing run.
   */
  const trust = useQuery({
    queryKey: createQueryKey('tile-may-run', {uri}),
    queryFn: () =>
      fetchIsTrustedTile(queryClient, appviewClient, uri, {fresh: true}),
    staleTime: 0,
  })
  const trusted = trust.isFetchedAfterMount ? trust.data : undefined

  /*
   * Opening a tile is what the Minis tab orders the installed ones by. A
   * tile in a space is never installed, and what was opened in one is not
   * written down.
   */
  const running = policy.enabled && trusted === true
  useEffect(() => {
    if (running && !inSpace) noteTileOpened(uri)
  }, [running, inSpace, uri])

  const onError = (message: string, cause?: unknown) => {
    // The address of a tile in a space is not for the logs.
    logger.warn('tiles: could not load tile', {
      safeMessage: message,
      uri: inSpace ? 'at:space/…' : uri,
    })
    setError(isTileForbidden(cause) ? 'forbidden' : 'failed')
  }

  return (
    <View>
      {/*
       * Above the tile, where a post names its author. The row keeps its
       * height while the profile loads, so the tile does not jump.
       */}
      <View style={[a.flex_row, a.px_lg, a.py_md, {minHeight: AUTHOR_HEIGHT}]}>
        {author && <TileAuthorRow author={author} />}
      </View>
      {!policy.enabled ? (
        <Notice>
          <NoticeText>
            {policy.message ? (
              <Trans>Minis are paused for now: {policy.message}</Trans>
            ) : (
              <Trans>Minis are paused for now.</Trans>
            )}
          </NoticeText>
        </Notice>
      ) : trusted === undefined ? (
        <View style={[a.p_2xl, a.align_center]}>
          <Loader size="lg" />
        </View>
      ) : !trusted ? (
        <Notice>
          <NoticeText>
            <Trans>
              This mini can't be played here: its author isn't verified.
            </Trans>
          </NoticeText>
        </Notice>
      ) : mustOpen ? (
        <Notice
          action={
            <Button
              testID="tileOpenInSpaceBtn"
              label={l`Open ${title}`}
              size="small"
              color="primary"
              onPress={() => setOpened(true)}>
              <ButtonText>
                <Trans context="action: open a mini that is in a space">
                  Open
                </Trans>
              </ButtonText>
            </Button>
          }>
          <NoticeText>
            <Trans>
              This mini is in a space. Opening it tells whoever runs that space
              which account you are.
            </Trans>
          </NoticeText>
        </Notice>
      ) : error ? (
        <Notice
          action={
            <Button
              label={l`Try again`}
              size="small"
              color="secondary"
              onPress={() => {
                setError(undefined)
                setAttempt(n => n + 1)
              }}>
              <ButtonText>
                <Trans>Try again</Trans>
              </ButtonText>
            </Button>
          }>
          {error === 'forbidden' ? (
            <NotLetInText viewer={viewer} />
          ) : (
            <NoticeText>
              <Trans>Could not load this mini.</Trans>
            </NoticeText>
          )}
        </Notice>
      ) : !focused ? (
        /*
         * This page was left (another tab, a screen over it) and stays
         * mounted: the tile is taken down, so that it and its sound stop,
         * and starts again when the page is come back to.
         */
        <View style={[a.p_2xl, a.align_center]}>
          <Loader size="lg" />
        </View>
      ) : (
        <TileRunner
          key={`${uri}#${attempt}`}
          uri={uri}
          title={title}
          onError={onError}
          onLoaded={onLoaded}
        />
      )}

      {/*
       * Under the tile, where a post has its controls. Not for a tile in a
       * space: an install and a post are public (`SpaceTilePage`).
       */}
      {inSpace ? (
        <View style={[a.py_sm]} />
      ) : (
        <TileActions
          uri={uri}
          name={title}
          handle={author?.profile.handle}
          onPost={() => void postTile(uri)}
          style={[a.px_lg, a.py_md]}
        />
      )}
      {typeof description === 'string' && description.trim() ? (
        <Text
          emoji
          selectable
          style={[
            a.px_lg,
            a.pb_lg,
            a.text_md,
            a.leading_snug,
            t.atoms.text_contrast_high,
          ]}>
          {description.trim()}
        </Text>
      ) : null}

      {/* Someone who is not signed in is invited in, and asked nothing else. */}
      {!inSpace && (
        <TileInvite
          returnTo={`/app/${new AtUri(uri).rkey}`}
          style={[a.mx_lg, a.mb_lg]}
        />
      )}
    </View>
  )
}

/**
 * The viewer is not let into the space the tile is in, and what they can do
 * about it, which depends on how they are signed in (`TileViewer`). A
 * space's host does not say more than that: not whether the space exists,
 * nor who is in it.
 */
function NotLetInText({viewer}: {viewer: TileViewer}) {
  return (
    <>
      <NoticeText>
        <Trans>You are not let into the space this mini is in.</Trans>
      </NoticeText>
      <NoticeText>
        {viewer.kind === 'signed-out' ? (
          <Trans>If you are in that space, sign in to open it.</Trans>
        ) : viewer.kind === 'app-password' ? (
          <Trans>
            You are signed in with a password or an app password, which opens no
            spaces. If you are in that space, sign out, then sign in again
            through your hosting provider.
          </Trans>
        ) : (
          <Trans>
            If you are in that space, sign out and sign in again: a sign-in from
            before mu asked for access to spaces does not have it.
          </Trans>
        )}
      </NoticeText>
    </>
  )
}

/** A message where the tile would be, with room for a button under it. */
function Notice({
  children,
  action,
}: {
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <View style={[a.px_2xl, a.py_5xl, a.align_center, a.gap_md]}>
      {children}
      {action}
    </View>
  )
}

function NoticeText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.text_md,
        a.leading_snug,
        a.text_center,
        t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}
