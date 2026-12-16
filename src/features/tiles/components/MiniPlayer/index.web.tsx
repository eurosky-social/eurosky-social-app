import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {useWindowDimensions, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {
  ArrowsDiagonalIn_Stroke2_Corner0_Rounded as ShrinkIcon,
  ArrowsDiagonalOut_Stroke2_Corner0_Rounded as GrowIcon,
} from '#/components/icons/ArrowsDiagonal'
import {TimesLarge_Stroke2_Corner0_Rounded as CloseIcon} from '#/components/icons/Times'
import {Text} from '#/components/Typography'
import {embeddedMiniOf} from '#/features/embeddedMinis/config'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {useTileAuthor} from '../../author'
import {TILES_AVAILABLE} from '../../availability'
import {useTileLook} from '../../looks'
import {type AppMini} from '../../official'
import {officialMiniOfPin} from '../../officialAdded'
import {
  type MiniPlace,
  playMini,
  setSlotHeight,
  stopMini,
  useMiniPlayer,
} from '../../player'
import {type TileSizing} from '../../sizing'
import {
  firstWindow,
  fitWindow,
  largestWindow,
  moveWindow,
  resizeWindow,
  WINDOW_BAR,
  type WindowBox,
} from '../../window'
import {OfficialMiniIcon, useOfficialMiniName} from '../OfficialMinis'
import {TileIcon} from '../TileIcon'
import {EmbeddedBody, TileBody} from './MiniBody'

/** What a web app of ours gets as a window: it lays itself out as on a phone. */
const EMBEDDED_SIZING: TileSizing = {width: 480, height: 760, maxWidth: 620}

/**
 * The pinned mini that plays (`../../player.ts`), drawn once, at the top of
 * the shell, for as long as it plays. In the column it is laid over the room
 * its row keeps for it. In a window it floats over the page, can be moved by
 * its bar, resized by its corner and made larger at once, and stays as the
 * pages under it change. It never moves in the document, as that would start
 * it again.
 */
export function MiniPlayer(): React.ReactNode {
  const {hasSession, currentAccount} = useSession()
  const {key} = useMiniPlayer()
  const did = currentAccount?.did

  // What played for one account does not play on for the next.
  useEffect(() => () => stopMini(), [did])

  if (
    !EXPERIMENTAL_WEB_ENABLED ||
    !TILES_AVAILABLE ||
    !hasSession ||
    key === undefined
  ) {
    return null
  }
  const mini = officialMiniOfPin(key)
  return mini ? (
    <OfficialPlayer key={key} mini={mini} />
  ) : (
    <TilePlayer key={key} uri={key} />
  )
}

function OfficialPlayer({mini}: {mini: AppMini}) {
  const name = useOfficialMiniName(mini)
  const embedded = embeddedMiniOf(mini.id)
  if (!embedded) return null
  return (
    <PlayerBox
      name={name}
      icon={<OfficialMiniIcon mini={mini} size={24} />}
      sizing={EMBEDDED_SIZING}>
      {fill => <EmbeddedBody mini={embedded} title={name} fill={fill} />}
    </PlayerBox>
  )
}

function TilePlayer({uri}: {uri: string}) {
  const {t: l} = useLingui()
  const {record, isLoading, icon, name: known} = useTileLook(uri)
  const author = useTileAuthor(uri)
  const name = known || l`Mini`
  return (
    <PlayerBox
      name={name}
      icon={
        <TileIcon
          record={record}
          saved={icon}
          author={author}
          loading={isLoading && !icon}
          size={24}
        />
      }
      sizing={record?.manifest.sizing}>
      {fill => <TileBody uri={uri} title={name} fill={fill} />}
    </PlayerBox>
  )
}

type SlotBox = {
  left: number
  top: number
  width: number
  /** How much of it the column has scrolled out of sight, above and below. */
  hiddenAbove: number
  hiddenBelow: number
}

/**
 * Where the room in the column is, kept current as the column scrolls, its
 * rows change places and the window is resized.
 */
function useSlotBox(slot: HTMLElement | undefined): SlotBox | undefined {
  const [box, setBox] = useState<SlotBox | undefined>()

  useLayoutEffect(() => {
    if (!slot) return
    const column = slot.closest('[data-testid="rightColumnScroll"]')
    const measure = () => {
      const at = slot.getBoundingClientRect()
      const view = column?.getBoundingClientRect()
      const next = {
        left: at.left,
        top: at.top,
        width: at.width,
        hiddenAbove: view ? Math.max(0, view.top - at.top) : 0,
        hiddenBelow: view ? Math.max(0, at.bottom - view.bottom) : 0,
      }
      setBox(was =>
        was &&
        (Object.keys(next) as (keyof SlotBox)[]).every(k => was[k] === next[k])
          ? was
          : next,
      )
    }
    measure()
    const sizes = new ResizeObserver(measure)
    sizes.observe(slot)
    const rows = new MutationObserver(measure)
    if (column) {
      sizes.observe(column)
      rows.observe(column, {childList: true, subtree: true})
      column.addEventListener('scroll', measure, {passive: true})
    }
    window.addEventListener('resize', measure)
    return () => {
      sizes.disconnect()
      rows.disconnect()
      column?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [slot])

  return slot ? box : undefined
}

/** The box a mini plays in: plain in the column, with a bar in a window. */
function PlayerBox({
  name,
  icon,
  sizing,
  children,
}: {
  name: string
  icon: React.ReactNode
  /** The size it asks for, which its window starts out from. */
  sizing: TileSizing | undefined
  /** The mini, given the height it has to fill, if it has to fill one. */
  children: (fill: number | undefined) => React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {place, slot} = useMiniPlayer()
  const slotBox = useSlotBox(place === 'column' ? slot : undefined)
  const viewport = useWindowDimensions()
  // The window as it was last moved or resized; until then, the first one.
  const [moved, setMoved] = useState<WindowBox | undefined>()
  const [full, setFull] = useState(false)
  const [dragging, setDragging] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  const windowed = place === 'window'
  const box = full
    ? largestWindow(viewport)
    : fitWindow(moved ?? firstWindow(sizing, viewport), viewport)

  // The row in the column keeps as much room as the mini takes.
  useEffect(() => {
    const el = boxRef.current
    if (windowed || !el) return
    const note = () => setSlotHeight(el.offsetHeight)
    note()
    const sizes = new ResizeObserver(note)
    sizes.observe(el)
    return () => sizes.disconnect()
  }, [windowed])

  // The buttons of a window come next for the keyboard once it opens.
  useEffect(() => {
    if (windowed) boxRef.current?.focus({preventScroll: true})
  }, [windowed])

  /**
   * Follows the pointer from where it went down. While it does, the mini
   * takes no pointer events, or the frame would swallow them.
   */
  const follow = (
    e: React.PointerEvent<HTMLDivElement>,
    change: typeof moveWindow,
  ) => {
    if (e.button !== 0 || full) return
    if ((e.target as HTMLElement).closest('button, a')) return
    e.preventDefault()
    const handle = e.currentTarget
    const {pointerId, clientX, clientY} = e
    const start = box
    handle.setPointerCapture(pointerId)
    setDragging(true)
    const onMove = (ev: PointerEvent) =>
      setMoved(
        change(start, ev.clientX - clientX, ev.clientY - clientY, {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      )
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onEnd)
      handle.removeEventListener('pointercancel', onEnd)
      setDragging(false)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onEnd)
    handle.addEventListener('pointercancel', onEnd)
  }

  const style: React.CSSProperties = windowed
    ? {
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        borderRadius: 12,
        border: `1px solid ${t.atoms.border_contrast_medium.borderColor}`,
        boxShadow: '0 12px 40px rgba(0, 0, 0, 0.28)',
      }
    : slotBox
      ? {
          left: slotBox.left,
          top: slotBox.top,
          width: slotBox.width,
          clipPath: `inset(${slotBox.hiddenAbove}px 0 ${slotBox.hiddenBelow}px 0)`,
        }
      : // On its way back to the column, whose row is not there yet.
        {left: 0, top: 0, width: 300, visibility: 'hidden'}

  return (
    <div
      ref={boxRef}
      data-testid="miniPlayer"
      data-place={place}
      tabIndex={-1}
      role={windowed ? 'dialog' : undefined}
      aria-label={windowed ? name : undefined}
      style={{
        position: 'fixed',
        boxSizing: 'border-box',
        overflow: 'hidden',
        outline: 'none',
        backgroundColor: t.atoms.bg.backgroundColor,
        ...style,
      }}>
      {windowed ? (
        <div
          data-testid="miniWindowBar"
          onPointerDown={e => follow(e, moveWindow)}
          onDoubleClick={e => {
            if ((e.target as HTMLElement).closest('button, a')) return
            setFull(was => !was)
          }}
          style={{
            height: WINDOW_BAR,
            boxSizing: 'border-box',
            cursor: full ? 'default' : dragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            userSelect: 'none',
            borderBottom: `1px solid ${t.atoms.border_contrast_low.borderColor}`,
          }}>
          <WindowBar
            name={name}
            icon={icon}
            full={full}
            onFull={() => setFull(was => !was)}
          />
        </div>
      ) : null}
      <div
        key="mini"
        style={{
          height: windowed ? box.height - WINDOW_BAR - 2 : undefined,
          overflow: 'hidden',
          pointerEvents: dragging ? 'none' : undefined,
        }}>
        {children(windowed ? box.height - WINDOW_BAR - 2 : undefined)}
      </div>
      {windowed && !full ? (
        <div
          data-testid="miniWindowCorner"
          title={l`Drag to resize`}
          onPointerDown={e => follow(e, resizeWindow)}
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 22,
            height: 22,
            cursor: 'nwse-resize',
            touchAction: 'none',
            background: `linear-gradient(135deg, transparent 50%, ${t.palette.contrast_400} 50%)`,
            opacity: 0.7,
          }}
        />
      ) : null}
    </div>
  )
}

/** The bar of a window: what plays in it, and what can be done with it. */
function WindowBar({
  name,
  icon,
  full,
  onFull,
}: {
  name: string
  icon: React.ReactNode
  full: boolean
  onFull: () => void
}) {
  const {t: l} = useLingui()
  const {key, column} = useMiniPlayer()
  const go = (place: MiniPlace) => key !== undefined && playMini(key, place)
  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.h_full,
        a.pl_md,
        a.pr_sm,
      ]}>
      {icon}
      <Text
        emoji
        numberOfLines={1}
        style={[a.flex_1, a.text_sm, a.font_semi_bold, a.leading_snug]}>
        {name}
      </Text>
      {column ? (
        <Button
          testID="miniWindowBackBtn"
          label={l`Put ${name} back in the column`}
          size="tiny"
          variant="ghost"
          color="secondary"
          onPress={() => go('column')}>
          <ButtonText>
            <Trans context="action: move a mini from its window back to the column">
              Put back
            </Trans>
          </ButtonText>
        </Button>
      ) : null}
      <Button
        testID="miniWindowFullBtn"
        label={
          full
            ? l`Make ${name} smaller again`
            : l`Make ${name} as large as it goes`
        }
        size="tiny"
        variant="ghost"
        color="secondary"
        shape="round"
        onPress={onFull}>
        <ButtonIcon icon={full ? ShrinkIcon : GrowIcon} />
      </Button>
      <Button
        testID="miniWindowCloseBtn"
        label={l`Close ${name}`}
        size="tiny"
        variant="ghost"
        color="secondary"
        shape="round"
        onPress={() => stopMini()}>
        <ButtonIcon icon={CloseIcon} />
      </Button>
    </View>
  )
}
