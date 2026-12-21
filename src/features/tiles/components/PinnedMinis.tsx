import {useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {type NavigationProp} from '#/lib/routes/types'
import {useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {
  ArrowsDiagonalIn_Stroke2_Corner0_Rounded as PutBackIcon,
  ArrowsDiagonalOut_Stroke2_Corner0_Rounded as DetachIcon,
} from '#/components/icons/ArrowsDiagonal'
import {DotGrid3x1_Stroke2_Corner0_Rounded as EllipsisIcon} from '#/components/icons/DotGrid'
import {Pause_Filled_Corner0_Rounded as StopIcon} from '#/components/icons/Pause'
import {Pin_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/Pin'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as OpenIcon} from '#/components/icons/SquareArrowTopRight'
import * as Menu from '#/components/Menu'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {embeddedMiniOf} from '#/features/embeddedMinis/config'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {useShellColours, useTabbedShell} from '#/features/experimentalWeb/shell'
import {useTileAuthor} from '../author'
import {TILES_AVAILABLE} from '../availability'
import {parseTileUri} from '../detect'
import {installedTiles, useTileInstallsQuery} from '../installs'
import {tileAppAuthorName} from '../links'
import {useTileLook} from '../looks'
import {
  type AppMini,
  hostedMiniUrl,
  listedOfficialMinis,
  officialTileUri,
} from '../official'
import {
  canAddOfficialMini,
  officialIdFromPinKey,
  officialMiniOfPin,
  officialPinKey,
} from '../officialAdded'
import {
  MAX_PINNED,
  movePinnedTile,
  pinnedTiles,
  pinTile,
  unpinTile,
  usePinnedTiles,
} from '../pinned'
import {playMini, setColumn, setSlot, stopMini, useMiniPlayer} from '../player'
import {OfficialMiniIcon, useOfficialMiniName} from './OfficialMinis'
import {TileIcon} from './TileIcon'

/**
 * The pinned minis of the right column (`../pinned.ts`).
 *
 * Each is a row: its icon and name, a button that plays it right there in
 * the column, and a menu. One that plays can be detached into a window of
 * its own over the page, larger, and put back. Nothing plays until it is
 * asked to. What plays is drawn elsewhere (`MiniPlayer`), over the room its
 * row keeps for it here.
 *
 * The rows can be dragged into another order, or moved from their menus.
 *
 * What can be pinned is the tiles the account has installed and the official
 * minis. The button at the heading lists those.
 */
export function PinnedMinis() {
  const t = useTheme()
  const {hasSession} = useSession()
  const pinned = usePinnedTiles()
  // The pinned mini being dragged to a new place, if one is.
  const [dragged, setDragged] = useState<string | undefined>()

  // A window can be put back only where there is a column to put it in.
  useEffect(() => {
    setColumn(true)
    return () => setColumn(false)
  }, [])

  // In the tabbed shell the list is a card that stands on the page.
  const raised = useTabbedShell()
  const colours = useShellColours()

  if (!EXPERIMENTAL_WEB_ENABLED || !TILES_AVAILABLE || !hasSession) return null

  return (
    <View
      testID="pinnedMinis"
      style={[
        a.border,
        raised
          ? [
              {
                borderRadius: 18,
                borderColor: colours.line,
                backgroundColor: colours.sheet,
              },
              web({boxShadow: colours.cardShadow}),
            ]
          : [a.rounded_md, t.atoms.border_contrast_low],
      ]}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_xs,
          a.px_lg,
          a.pt_md,
          a.pb_sm,
        ]}>
        <PinIcon width={16} height={16} fill={t.atoms.text.color} />
        <Text style={[a.flex_1, a.text_md, a.font_semi_bold]}>
          <Trans context="heading: the minis someone keeps in the right column">
            Pinned minis
          </Trans>
        </Text>
        <PinMenu pinned={pinned} />
      </View>
      {pinned.length === 0 ? (
        <Text
          style={[
            a.px_lg,
            a.pb_lg,
            a.text_sm,
            a.leading_snug,
            t.atoms.text_contrast_medium,
          ]}>
          <Trans>
            Pin a mini to keep it here and play it beside whatever you are
            reading.
          </Trans>
        </Text>
      ) : (
        <View style={[a.pb_sm]}>
          {pinned.map(key => {
            const mini = officialMiniOfPin(key)
            // Pinned in a build that showed it, and kept for one that does.
            if (!mini && officialIdFromPinKey(key) !== undefined) return null
            return (
              <ReorderItem
                key={key}
                id={key}
                dragged={dragged}
                onDragged={setDragged}>
                {mini ? (
                  <PinnedOfficialMini pinKey={key} mini={mini} />
                ) : (
                  <PinnedTile uri={key} />
                )}
              </ReorderItem>
            )
          })}
        </View>
      )}
    </View>
  )
}

/**
 * A pinned mini that can be dragged to another's place, on the web, where
 * the column is. The browser's own drag and drop does the work: the row is
 * marked draggable on its element, since a `View` passes no such prop on.
 * While one is dragged, the row it is over shows a line where it would go:
 * above when the move is upwards, below when downwards.
 */
function ReorderItem({
  id,
  dragged,
  onDragged,
  children,
}: {
  id: string
  dragged: string | undefined
  onDragged: (id: string | undefined) => void
  children: React.ReactNode
}) {
  const t = useTheme()
  const ref = useRef<React.ComponentRef<typeof View>>(null)
  const [over, setOver] = useState(false)
  const draggedRef = useRef(dragged)
  useEffect(() => {
    draggedRef.current = dragged
  })

  useEffect(() => {
    if (!IS_WEB) return
    const el = ref.current as unknown as HTMLElement | null
    if (!el) return
    el.setAttribute('draggable', 'true')
    const onStart = (e: DragEvent) => {
      e.dataTransfer?.setData('text/plain', '')
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
      onDragged(id)
    }
    const onOver = (e: DragEvent) => {
      const from = draggedRef.current
      if (!from || from === id) return
      // Saying so is what makes this row a place to drop on.
      e.preventDefault()
      setOver(true)
    }
    const onLeave = () => setOver(false)
    const onDrop = (e: DragEvent) => {
      const from = draggedRef.current
      setOver(false)
      if (!from || from === id) return
      e.preventDefault()
      movePinnedTile(from, id)
    }
    const onEnd = () => {
      setOver(false)
      onDragged(undefined)
    }
    el.addEventListener('dragstart', onStart)
    el.addEventListener('dragover', onOver)
    el.addEventListener('dragleave', onLeave)
    el.addEventListener('drop', onDrop)
    el.addEventListener('dragend', onEnd)
    return () => {
      el.removeEventListener('dragstart', onStart)
      el.removeEventListener('dragover', onOver)
      el.removeEventListener('dragleave', onLeave)
      el.removeEventListener('drop', onDrop)
      el.removeEventListener('dragend', onEnd)
    }
  }, [id, onDragged])

  const pinned = pinnedTiles()
  const movingUp =
    dragged !== undefined && pinned.indexOf(dragged) > pinned.indexOf(id)
  return (
    <View
      ref={ref}
      testID="pinnedMiniReorderItem"
      style={[
        web({cursor: 'grab'}),
        {borderTopWidth: 2, borderBottomWidth: 2, borderColor: 'transparent'},
        over &&
          (movingUp
            ? {borderTopColor: t.palette.primary_500}
            : {borderBottomColor: t.palette.primary_500}),
        dragged === id && {opacity: 0.5},
      ]}>
      {children}
    </View>
  )
}

/**
 * The button at the heading: the minis that can be pinned, each to pin or
 * unpin. The installed tiles first, then the official minis.
 */
function PinMenu({pinned}: {pinned: string[]}) {
  const {t: l} = useLingui()
  const {data} = useTileInstallsQuery()
  const installed: string[] = (data ? installedTiles(data) : []).map(
    i => i.tile.uri,
  )
  const full = pinned.length >= MAX_PINNED
  const official = listedOfficialMinis()

  return (
    <Menu.Root>
      <Menu.Trigger label={l`Choose the minis to pin`}>
        {({props}) => (
          <Button
            {...props}
            testID="pinnedMinisChooseBtn"
            label={props.accessibilityLabel}
            size="tiny"
            color="secondary"
            shape="round">
            <ButtonIcon icon={PlusIcon} />
          </Button>
        )}
      </Menu.Trigger>
      <Menu.Outer>
        {full ? (
          <Menu.LabelText>
            <Trans>The column is full. Unpin one to pin another.</Trans>
          </Menu.LabelText>
        ) : null}
        {installed.length > 0 ? (
          <>
            <Menu.LabelText>
              <Trans>Your minis</Trans>
            </Menu.LabelText>
            <Menu.Group>
              {installed.map(uri => (
                <TilePinItem key={uri} uri={uri} pinned={pinned} full={full} />
              ))}
            </Menu.Group>
          </>
        ) : null}
        {official.length > 0 ? (
          <>
            <Menu.LabelText>
              <Trans context="heading: minis made and run by mu itself">
                mu official
              </Trans>
            </Menu.LabelText>
            <Menu.Group>
              {official.map(mini => {
                if (canAddOfficialMini(mini)) {
                  return (
                    <OfficialPinItem
                      key={mini.id}
                      mini={mini}
                      pinned={pinned}
                      full={full}
                    />
                  )
                }
                // One that is a tile, and not already listed above.
                const uri =
                  mini.kind === 'tile' ? officialTileUri(mini) : undefined
                return uri && !installed.includes(uri) ? (
                  <TilePinItem
                    key={mini.id}
                    uri={uri}
                    pinned={pinned}
                    full={full}
                  />
                ) : null
              })}
            </Menu.Group>
          </>
        ) : null}
      </Menu.Outer>
    </Menu.Root>
  )
}

function TilePinItem({
  uri,
  pinned,
  full,
}: {
  uri: string
  pinned: string[]
  full: boolean
}) {
  const {t: l} = useLingui()
  const {name: known, isLoading} = useTileLook(uri)
  // One that says nothing of itself yet, or ever, is not there to choose.
  if (!known && (isLoading || !pinned.includes(uri))) return null
  const name = known || l`Mini`
  return <PinItem pinKey={uri} name={name} pinned={pinned} full={full} />
}

function OfficialPinItem({
  mini,
  ...rest
}: {
  mini: AppMini
  pinned: string[]
  full: boolean
}) {
  const name = useOfficialMiniName(mini)
  return <PinItem pinKey={officialPinKey(mini.id)} name={name} {...rest} />
}

function PinItem({
  pinKey,
  name,
  pinned,
  full,
}: {
  pinKey: string
  name: string
  pinned: string[]
  full: boolean
}) {
  const {t: l} = useLingui()
  const isPinned = pinned.includes(pinKey)
  return (
    <Menu.Item
      label={isPinned ? l`Unpin ${name}` : l`Pin ${name}`}
      disabled={full && !isPinned}
      onPress={() => {
        if (isPinned) {
          unpinTile(pinKey)
        } else {
          pinTile(pinKey)
        }
      }}>
      <Menu.ItemText numberOfLines={1}>{name}</Menu.ItemText>
      <Menu.ItemRadio selected={isPinned} />
    </Menu.Item>
  )
}

/**
 * A pinned official mini. Journeys and Weather play in the column, as they
 * do on their own screens (`features/embeddedMinis`). Unpacked, which signs
 * the person in, and the podcast player, which is a screen of this app, have
 * nothing to play here: their rows open them.
 */
function PinnedOfficialMini({pinKey, mini}: {pinKey: string; mini: AppMini}) {
  const name = useOfficialMiniName(mini)
  const navigation = useNavigation<NavigationProp>()
  const openLink = useOpenLink()
  const onOpen = () => {
    if (mini.kind === 'screen') {
      // As in its sheet (`OfficialMinis.tsx`): the router knows the screen.
      const go = navigation.navigate as (screen: string) => void
      go(mini.screen)
    } else {
      const url = hostedMiniUrl(mini.id)
      if (url) void openLink(url, true)
    }
  }
  return (
    <PinnedRow
      pinKey={pinKey}
      name={name}
      icon={<OfficialMiniIcon mini={mini} size={28} />}
      playable={embeddedMiniOf(mini.id) !== undefined}
      onOpen={onOpen}
    />
  )
}

function PinnedTile({uri}: {uri: string}) {
  const {t: l} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const {record, isLoading, icon, name: known} = useTileLook(uri)
  const author = useTileAuthor(uri)
  const parsed = parseTileUri(uri)
  const name = known || l`Mini`
  return (
    <PinnedRow
      pinKey={uri}
      name={name}
      icon={
        <TileIcon
          record={record}
          saved={icon}
          author={author}
          loading={isLoading && !icon}
          size={28}
        />
      }
      playable
      onOpen={
        parsed
          ? () =>
              navigation.navigate('TileApp', {
                name: tileAppAuthorName({
                  did: parsed.repo,
                  handle: author?.profile.handle,
                }),
                rkey: parsed.rkey,
              })
          : undefined
      }
    />
  )
}

function PinnedRow({
  pinKey,
  name,
  icon,
  playable,
  onOpen,
}: {
  pinKey: string
  name: string
  icon: React.ReactNode
  /** Whether it can play in the column. One that cannot is only opened. */
  playable: boolean
  /** Opens it on a page of its own. */
  onOpen: (() => void) | undefined
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {key, place, height} = useMiniPlayer()
  const playing = key === pinKey
  const here = playing && place === 'column'
  const pinned = pinnedTiles()
  const at = pinned.indexOf(pinKey)
  const above = pinned[at - 1]
  const below = pinned[at + 1]

  // Two of the same mini would both play, sound and all.
  const open = () => {
    stopMini(pinKey)
    onOpen?.()
  }

  return (
    <View testID="pinnedMini">
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_xs,
          a.pl_lg,
          a.pr_md,
          a.py_2xs,
        ]}>
        {icon}
        <View style={[a.flex_1, a.pl_xs]}>
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_sm, a.font_medium, a.leading_snug]}>
            {name}
          </Text>
          {playing && !here ? (
            <Text
              numberOfLines={1}
              style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}>
              <Trans context="a pinned mini that plays in a window over the page">
                In its own window
              </Trans>
            </Text>
          ) : null}
        </View>
        {playable && playing ? (
          <Button
            testID="pinnedMiniDetachBtn"
            label={
              here
                ? l`Open ${name} in a larger window`
                : l`Put ${name} back in the column`
            }
            size="tiny"
            color="primary_subtle"
            shape="round"
            onPress={() => playMini(pinKey, here ? 'window' : 'column')}>
            <ButtonIcon icon={here ? DetachIcon : PutBackIcon} />
          </Button>
        ) : null}
        {playable ? (
          <Button
            testID="pinnedMiniPlayBtn"
            label={playing ? l`Stop ${name}` : l`Play ${name} here`}
            size="tiny"
            color={playing ? 'secondary' : 'primary_subtle'}
            shape="round"
            onPress={() => (playing ? stopMini(pinKey) : playMini(pinKey))}>
            <ButtonIcon icon={playing ? StopIcon : PlayIcon} />
          </Button>
        ) : onOpen ? (
          <Button
            testID="pinnedMiniOpenBtn"
            label={l`Open ${name}`}
            size="tiny"
            color="primary_subtle"
            shape="round"
            onPress={open}>
            <ButtonIcon icon={OpenIcon} />
          </Button>
        ) : null}
        <Menu.Root>
          <Menu.Trigger label={l`More for ${name}`}>
            {({props}) => (
              <Button
                {...props}
                testID="pinnedMiniMoreBtn"
                label={props.accessibilityLabel}
                size="tiny"
                variant="ghost"
                color="secondary"
                shape="round">
                <ButtonIcon icon={EllipsisIcon} />
              </Button>
            )}
          </Menu.Trigger>
          <Menu.Outer>
            <Menu.Group>
              {playable && !playing ? (
                <Menu.Item
                  testID="pinnedMiniWindowItem"
                  label={l`Open ${name} in a larger window`}
                  onPress={() => playMini(pinKey, 'window')}>
                  <Menu.ItemText>
                    <Trans>Open in a window</Trans>
                  </Menu.ItemText>
                </Menu.Item>
              ) : null}
              {onOpen ? (
                <Menu.Item label={l`Open the page of ${name}`} onPress={open}>
                  <Menu.ItemText>
                    <Trans>Open its page</Trans>
                  </Menu.ItemText>
                </Menu.Item>
              ) : null}
              {above ? (
                <Menu.Item
                  label={l`Move ${name} up`}
                  onPress={() => movePinnedTile(pinKey, above)}>
                  <Menu.ItemText>
                    <Trans>Move up</Trans>
                  </Menu.ItemText>
                </Menu.Item>
              ) : null}
              {below ? (
                <Menu.Item
                  label={l`Move ${name} down`}
                  onPress={() => movePinnedTile(pinKey, below)}>
                  <Menu.ItemText>
                    <Trans>Move down</Trans>
                  </Menu.ItemText>
                </Menu.Item>
              ) : null}
              <Menu.Item
                label={l`Unpin ${name}`}
                onPress={() => {
                  unpinTile(pinKey)
                }}>
                <Menu.ItemText>
                  <Trans context="action: take a mini out of the right column">
                    Unpin
                  </Trans>
                </Menu.ItemText>
              </Menu.Item>
            </Menu.Group>
          </Menu.Outer>
        </Menu.Root>
      </View>
      {here ? (
        <View
          ref={slotRef}
          testID="pinnedMiniSlot"
          style={[a.my_xs, {height: height || 200}]}
        />
      ) : null}
    </View>
  )
}

/** Tells the player where the room for it is. On the web a view is an element. */
function slotRef(view: unknown) {
  setSlot((view as HTMLElement | null) ?? undefined)
}
