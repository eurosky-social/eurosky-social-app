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
import {sanitizeHandle} from '#/lib/strings/handles'
import {logger} from '#/logger'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {CircleInfo_Stroke2_Corner0_Rounded as InfoIcon} from '#/components/icons/CircleInfo'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {useShellColours} from '#/features/experimentalWeb/shell'
import {usePostTile} from '../actions'
import {fetchIsTrustedTile, useTileAuthor} from '../author'
import {MinisStageSheet, useMinisStage} from '../components/MinisStage'
import {TileActions} from '../components/TileActions'
import {TileAuthorRow} from '../components/TileAuthor'
import {TileIcon} from '../components/TileIcon'
import {TileInvite} from '../components/TileInvite'
import {TileRunner} from '../components/TileRunner'
import {useIsScreenFocused} from '../focus'
import {useTileRecordQuery} from '../installs'
import {tileUriFromAppRoute} from '../links'
import {useTilesPolicy} from '../policy'
import {noteTileOpened} from '../recent'
import {type TileRecord} from '../resolve'

/** How wide the stage's "About this mini" panel is, at the most. */
const ABOUT_WIDTH = 320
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
 * EUROSKY: in the tabbed shell of the experimental web build the tile is on
 * the stage (`MinisStage`) and has all of it: the whole area beside the
 * side menu, under the stage's header, which holds what can be done with
 * the tile. What the tile says of itself is in a panel that the header's
 * "About" button brings out.
 */
export function TileAppScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'TileApp'>) {
  const {t: l} = useLingui()
  const {name, rkey} = route.params
  const uri = tileUriFromAppRoute(name, rkey)
  const {data: record, isLoading, isError} = useTileRecordQuery(uri)
  const title = record?.manifest.name || record?.manifest.short_name || l`Mini`
  useSetTitle(record ? title : undefined)
  const stage = useMinisStage()

  if (stage) {
    return (
      <Layout.Screen testID="tileAppScreen" noCenterBorders>
        {record ? (
          <TileApp key={record.ref.uri} record={record} title={title} staged />
        ) : (
          <MinisStageSheet icon={<TileIcon loading size={36} />} title={title}>
            {isLoading ? (
              <View style={[a.p_2xl, a.align_center]}>
                <Loader size="lg" />
              </View>
            ) : (
              <Notice>
                <NoticeText>
                  <Trans>
                    This mini can't be found. Its author may have removed it.
                  </Trans>
                </NoticeText>
              </Notice>
            )}
          </MinisStageSheet>
        )}
      </Layout.Screen>
    )
  }

  return (
    <Layout.Screen testID="tileAppScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>{title}</Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        {isLoading ? (
          <View style={[a.p_2xl, a.align_center]}>
            <Loader size="lg" />
          </View>
        ) : isError || !record ? (
          <Notice>
            <NoticeText>
              <Trans>
                This mini can't be found. Its author may have removed it.
              </Trans>
            </NoticeText>
          </Notice>
        ) : (
          <TileApp key={record.ref.uri} record={record} title={title} />
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}

function TileApp({
  record,
  title,
  staged = false,
}: {
  record: TileRecord
  title: string
  /** On the stage of the tabbed shell, and not in the center column. */
  staged?: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const appviewClient = useAppviewClient()
  const queryClient = useQueryClient()
  const policy = useTilesPolicy()
  const focused = useIsScreenFocused()
  const uri = record.ref.uri
  const author = useTileAuthor(record.ref)
  const postTile = usePostTile()
  const description = record.manifest.description
  const [error, setError] = useState(false)
  // Bumped by "Try again", so the runner mounts afresh.
  const [attempt, setAttempt] = useState(0)
  const stage = useMinisStage()
  const colours = useShellColours()
  /*
   * The panel that says what the tile is. It is put away to start with, so
   * that the tile has the whole stage.
   */
  const [about, setAbout] = useState(false)
  // How tall the stage is under its header, which the tile fills.
  const [room, setRoom] = useState(0)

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

  // Opening a tile is what the Minis tab orders the installed ones by.
  const running = policy.enabled && trusted === true
  useEffect(() => {
    if (running) noteTileOpened(uri)
  }, [running, uri])

  const onError = (message: string) => {
    logger.warn('tiles: could not load tile', {safeMessage: message, uri})
    setError(true)
  }

  const tile = (
    <>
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
      ) : error ? (
        <Notice
          action={
            <Button
              label={l`Try again`}
              size="small"
              color="secondary"
              onPress={() => {
                setError(false)
                setAttempt(n => n + 1)
              }}>
              <ButtonText>
                <Trans>Try again</Trans>
              </ButtonText>
            </Button>
          }>
          <NoticeText>
            <Trans>Could not load this mini.</Trans>
          </NoticeText>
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
          fill={staged && room > 0 ? room : undefined}
          onError={onError}
        />
      )}
    </>
  )
  const says =
    typeof description === 'string' && description.trim()
      ? description.trim()
      : undefined

  if (staged && stage) {
    const handle = author?.profile.handle
    /*
     * The panel stands beside the tile, which gives up that much width, and
     * lies over its corner in a stage too narrow for the two.
     */
    const beside = stage.width >= 800
    return (
      <MinisStageSheet
        fill
        testID="tileStage"
        icon={<TileIcon record={record} author={author} size={36} />}
        title={title}
        bylineText={handle ? sanitizeHandle(handle, '@') : undefined}
        actions={
          <>
            <TileActions
              uri={uri}
              name={title}
              handle={handle}
              onPost={() => void postTile(uri)}
            />
            <Button
              testID="tileStageAboutBtn"
              label={about ? l`Hide what ${title} is` : l`About ${title}`}
              size="small"
              color={about ? 'primary_subtle' : 'secondary'}
              shape="round"
              aria-pressed={about}
              onPress={() => setAbout(shown => !shown)}>
              <ButtonIcon icon={InfoIcon} />
            </Button>
          </>
        }>
        <View style={[a.flex_1, a.flex_row, t.atoms.bg_contrast_25]}>
          <View
            style={[a.flex_1, {minWidth: 0}]}
            onLayout={e => setRoom(Math.floor(e.nativeEvent.layout.height))}>
            {room > 0 ? tile : null}
          </View>
          {about ? (
            <View
              testID="tileStageAbout"
              style={[
                a.gap_md,
                a.p_lg,
                t.atoms.bg,
                t.atoms.border_contrast_low,
                beside
                  ? [a.border_l, {width: ABOUT_WIDTH}]
                  : [
                      a.absolute,
                      a.z_10,
                      a.border,
                      a.rounded_lg,
                      {
                        top: a.p_md.padding,
                        right: a.p_md.padding,
                        width: Math.min(
                          ABOUT_WIDTH,
                          stage.width - 2 * a.p_md.padding,
                        ),
                      },
                      web({boxShadow: colours.cardShadow}),
                    ],
              ]}>
              <Text style={[a.text_md, a.font_bold]}>
                <Trans>About this mini</Trans>
              </Text>
              {author ? (
                <View style={[a.flex_row]}>
                  <TileAuthorRow author={author} />
                </View>
              ) : null}
              {says ? (
                <Text
                  emoji
                  selectable
                  style={[
                    a.text_md,
                    a.leading_snug,
                    t.atoms.text_contrast_high,
                  ]}>
                  {says}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </MinisStageSheet>
    )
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
      {tile}

      {/* Under the tile, where a post has its controls. */}
      <TileActions
        uri={uri}
        name={title}
        handle={author?.profile.handle}
        onPost={() => void postTile(uri)}
        style={[a.px_lg, a.py_md]}
      />
      {says ? (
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
          {says}
        </Text>
      ) : null}

      {/* Someone who is not signed in is invited in, and asked nothing else. */}
      <TileInvite
        returnTo={`/app/${new AtUri(uri).rkey}`}
        style={[a.mx_lg, a.mb_lg]}
      />
    </View>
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
