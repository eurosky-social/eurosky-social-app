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
 * Whether a box is the avatar of a post's author: a square about the size of
 * one. The small avatar in the header of a quoted post is not one.
 */
function isAvatarBox(box: Box): boolean {
  return (
    box.width >= 32 && box.width <= 72 && Math.abs(box.width - box.height) <= 2
  )
}

/** Whether a view holds an avatar, outside of the embed itself. */
function holdsAvatar(root: Node, el: Node): boolean {
  let seen = 0
  const walk = (node: Node, depth: number): boolean => {
    if (node === el || depth > MAX_DEPTH || seen >= MAX_NODES) return false
    seen++
    const box = boxOf(node)
    if (box && isAvatarBox(box)) return true
    const children = node.children
    if (!children) return false
    for (let i = 0; i < children.length; i++) {
      if (walk(children[i], depth + 1)) return true
    }
    return false
  }
  return walk(root, 0)
}

/**
 * The post an embed is in. First the nearest view around it that holds the
 * post's avatar: in a feed item the row with the avatar column and the
 * content column, in a thread's main post the post with its header. A
 * quote's box is passed over, as it has no avatar of that size: a tile in a
 * quoted post spreads across the post that quotes it. Then, from there
 * outwards, the nearest view that is wider than the embed and fills what it
 * is in: the row may itself sit in the post's padding.
 *
 * Where no view around the embed holds an avatar, the search for the view
 * that fills what it is in starts at the embed.
 */
function findPost(el: Node, own: Box): {node: Node; box: Box} | undefined {
  let from = el.parentElement
  let node = el.parentElement
  for (let i = 0; node && i < MAX_ANCESTORS; i++) {
    const box = boxOf(node)
    if (box && box.width >= own.width + 8 && holdsAvatar(node, el)) {
      from = node
      break
    }
    node = node.parentElement
  }
  node = from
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
