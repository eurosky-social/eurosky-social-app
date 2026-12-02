/**
 * Where a tile's embed sits inside its post, on iOS and Android: what a
 * running tile has to cancel out to spread across the post from edge to
 * edge, as it does on the web (`components/TileEmbed/index.web.tsx`, which
 * measures the same thing in the page).
 *
 * `left` and `right` are how far the embed is from the post's edges (the
 * avatar column, the post's padding). `top` is how far the tile has to move
 * down first: an avatar beside the embed, in the margin it is about to take,
 * reaches that far below the embed's top edge when the post's text is short
 * or missing, and the tile goes under it, not over it.
 */
export type TileInset = {left: number; right: number; top: number}

type Box = {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

/*
 * What a native view's ref offers of the DOM: its box in the window, its
 * parent and its children. (React Native's own element type is not exported
 * in a form that types these.)
 */
type Node = {
  getBoundingClientRect?: () => Box
  parentElement?: Node | null
  children?: ArrayLike<Node>
}

/** How far up to look for the post, and how much of it to look through. */
const MAX_ANCESTORS = 12
const MAX_DEPTH = 8
const MAX_NODES = 400

function boxOf(node: Node | null | undefined): Box | undefined {
  if (!node || typeof node.getBoundingClientRect !== 'function') {
    return undefined
  }
  const box = node.getBoundingClientRect()
  return box && box.width > 0 ? box : undefined
}

/**
 * The post an embed is in: the nearest view around it that is wider than
 * the embed and fills what it is in. In a feed item or a thread post that
 * is the post's row, which holds the avatar column and the content column;
 * the views between it and the embed are no wider than the embed.
 */
function findPost(el: Node, own: Box): {node: Node; box: Box} | undefined {
  let node = el.parentElement
  for (let i = 0; node && i < MAX_ANCESTORS; i++) {
    const box = boxOf(node)
    if (box && box.width >= own.width + 8) {
      const around = boxOf(node.parentElement)
      if (!around || around.width <= box.width + 1) return {node, box}
    }
    node = node.parentElement
  }
  return undefined
}

/** Whether a box is an avatar's: a square about the size of one. */
function isAvatarBox(box: Box): boolean {
  return (
    box.width >= 24 && box.width <= 72 && Math.abs(box.width - box.height) <= 2
  )
}

/**
 * Measures where the embed sits inside its post. Undefined when it is not
 * in one, already fills it, or cannot be measured: the tile then keeps its
 * column.
 */
export function measureTileInset(ref: unknown): TileInset | undefined {
  const el = ref as Node | null
  const own = boxOf(el)
  if (!el || !own) return undefined
  const post = findPost(el, own)
  if (!post) return undefined
  const left = Math.round(own.left - post.box.left)
  const right = Math.round(post.box.right - own.right)
  if (left < 0 || right < 0 || left + right === 0) return undefined

  /*
   * An avatar of the post's that is beside the embed, wholly in the margin
   * it is about to take, and that reaches below its top edge.
   */
  let top = 0
  let seen = 0
  const walk = (node: Node, depth: number) => {
    if (node === el || depth > MAX_DEPTH || seen >= MAX_NODES) return
    seen++
    const box = boxOf(node)
    if (box && isAvatarBox(box)) {
      const beside = box.right <= own.left + 0.5 || box.left >= own.right - 0.5
      if (beside && box.bottom > own.top && box.top < own.bottom) {
        top = Math.max(top, Math.ceil(box.bottom - own.top))
      }
    }
    const children = node.children
    if (!children) return
    for (let i = 0; i < children.length; i++) walk(children[i], depth + 1)
  }
  walk(post.node, 0)
  return {left, right, top}
}
