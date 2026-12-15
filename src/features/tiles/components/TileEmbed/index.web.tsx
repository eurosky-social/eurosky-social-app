import {useRef, useState} from 'react'
import {
  type LayoutChangeEvent,
  type StyleProp,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native'
import {type Tile} from '@dasl/tile-loader'
import {useLingui} from '@lingui/react/macro'

import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {type app} from '#/lexicons'
import {useTileAuthor} from '../../author'
import {getTileMothership} from '../../mothership'
import {useTilePlay} from '../../play'
import {type TileRef} from '../../record'
import {tileHeight, tileLimits} from '../../sizing'
import {TileCard} from '../TileCard'
import {TileFrame} from '../TileFrame'

/**
 * How far the embed sits in from the edges of the post it belongs to: the
 * avatar column on the left, the post's padding on both sides. A running
 * tile is given the whole post, so these are what it has to cancel out.
 *
 * `top` is how far the tile has to move down first: what is beside the embed
 * in the space it spreads into (the author's avatar, when the post's text is
 * short or missing) reaches that far below the embed's top edge, and the
 * tile goes under it, not over it.
 */
type Inset = {left: number; right: number; top: number}

/*
 * The posts a running tile may spread across, by the test ids upstream puts
 * on them: a feed item, and a thread post (the anchor included).
 */
const POST_SELECTOR =
  '[data-testid^="feedItem-by-"], [data-testid^="postThreadItem-by-"]'

/* The avatars a post shows, by the test ids upstream puts on them. */
const AVATAR_SELECTOR =
  '[data-testid="userAvatarImage"], [data-testid="userAvatarFallback"]'

/**
 * Measures where the embed sits inside its post. Undefined when it is not
 * in one (a DM, a preview), or already fills it; the tile then keeps its
 * column. On the web a View's ref is its DOM element.
 */
function measureInset(node: unknown): Inset | undefined {
  const el = node as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return undefined
  const post = el.closest(POST_SELECTOR)
  if (!post) return undefined
  const own = el.getBoundingClientRect()
  const outer = post.getBoundingClientRect()
  const left = Math.round(own.left - outer.left)
  const right = Math.round(outer.right - own.right)
  if (left < 0 || right < 0 || left + right === 0) return undefined
  /*
   * An avatar of the post's that is beside the embed, wholly in the margin
   * it is about to take, and that reaches below its top edge.
   */
  let top = 0
  for (const avatar of post.querySelectorAll(AVATAR_SELECTOR)) {
    if (el.contains(avatar)) continue
    const box = avatar.getBoundingClientRect()
    const beside = box.right <= own.left || box.left >= own.right
    if (!beside || box.bottom <= own.top || box.top >= own.bottom) continue
    top = Math.max(top, Math.ceil(box.bottom - own.top))
  }
  return {left, right, top}
}

/**
 * A tile post's embed: the link card until it is clicked, then the tile
 * itself, running in its sandboxed frame where the screenshot was. The card
 * never follows its link; on mu the post is where the tile plays.
 *
 * A tile only plays if its author is one of our verified accounts. The card
 * shows the verdict once it is known, and the click checks it afresh before
 * anything of the tile is loaded.
 *
 * A running tile spreads to the edges of its post (`fullWidth`): the card's
 * margins inside the post are measured when it is opened and cancelled out,
 * so the frame runs flush from edge to edge and its height follows the
 * manifest's sizing at that width. Where the author's avatar is beside the
 * card, the tile first moves down to clear it.
 *
 * As it runs, a tile can ask for another height over the size protocol
 * (https://dasl.ing/tp-size.html), and one whose manifest declares `fit`
 * follows its content. It gets what it asks for within mu's limits: the
 * width is the column's and nothing else, and the height stops where the
 * post's chrome above and below the tile would leave the screen.
 *
 * Shown as the post itself rather than as a feed item (`autoplay`), the tile
 * loads straight away, with no card to click.
 */
export function TileEmbed({
  link,
  tile,
  onOpen,
  style,
  preview = false,
  fullWidth = false,
  autoplay = false,
}: {
  link: app.bsky.embed.external.ViewExternal
  tile: TileRef
  onOpen?: () => void
  style?: StyleProp<ViewStyle>
  /** Composer preview: not interactive. */
  preview?: boolean
  /** Whether a running tile may spread to the edges of the post it is in. */
  fullWidth?: boolean
  /** Load the tile on mount instead of waiting for a click. */
  autoplay?: boolean
}) {
  const {t: l} = useLingui()
  const author = useTileAuthor(tile)
  const [width, setWidth] = useState(0)
  // The height the running tile last asked for, over the size protocol.
  const [asked, setAsked] = useState<number | undefined>()
  const [inset, setInset] = useState<Inset | undefined>()
  const rootRef = useRef<React.ComponentRef<typeof View>>(null)
  /*
   * The checks, the card and the tile's coming and going are `useTilePlay`'s;
   * what is the web's own is how a tile is loaded (by the loader, in this
   * page) and that it spreads across its post.
   */
  const {status, loaded, paused, activate, stop} = useTilePlay<Tile>({
    tile,
    preview,
    autoplay,
    onOpen,
    load: async () => {
      const started = await getTileMothership().loadTile(tile.uri)
      if (!started) throw new Error(`No loader matched ${tile.uri}`)
      return started
    },
    // Loaded for an embed that has since left the page: nothing shows it.
    discard: started => void started.close(),
    onStart: () => {
      setInset(fullWidth ? measureInset(rootRef.current) : undefined)
    },
    // Back to the card. Removing the frame tears the tile down.
    onStop: () => {
      setAsked(undefined)
      setInset(undefined)
    },
  })
  const title = link.title || l`Mini`
  const {height: viewportHeight} = useWindowDimensions()
  const limits = tileLimits(width, viewportHeight)
  const height = tileHeight(loaded?.manifest.sizing, width, asked, limits)

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width)
  }

  if (loaded) {
    const spread = inset && {
      marginLeft: -inset.left,
      marginRight: -inset.right,
      marginTop: inset.top,
    }
    return (
      <View
        ref={rootRef}
        style={[spread ? spread : a.w_full]}
        onLayout={onLayout}>
        <TileCard
          link={link}
          author={author}
          style={style}
          flush={!!spread}
          media={
            <TileFrame
              tile={loaded}
              title={title}
              height={height}
              limits={limits}
              onAsk={setAsked}
            />
          }
          action={
            <Button
              label={l`Close this mini`}
              size="tiny"
              color="secondary"
              onPress={stop}>
              <ButtonText>{l`Close mini`}</ButtonText>
            </Button>
          }
        />
      </View>
    )
  }

  return (
    <View ref={rootRef} style={[a.w_full]} onLayout={onLayout}>
      <Button
        label={l`Play ${title}`}
        onPress={() => void activate()}
        style={[a.rounded_md]}>
        {({hovered, pressed}) => (
          <TileCard
            link={link}
            author={author}
            hovered={hovered}
            pressed={pressed}
            loading={status === 'loading'}
            paused={paused}
            style={style}
          />
        )}
      </Button>
    </View>
  )
}
