/**
 * Pure planning for news sections: which item goes in which slot, at which
 * size, for a given section width. Rendering lives in `Section.tsx`.
 *
 * Two rules make every layout responsive. Grids hand the stories that don't
 * fit down a size until they become list rows, so nothing disappears. Rows
 * that can't fit their cards at a readable width become shelves that scroll
 * sideways. Picture slots (medium, small) only take items with a picture, in
 * order; the rest become list rows. The lead keeps its place either way.
 */

/** The sizes a card is asked to render at. */
export type SlotSize = 'large' | 'medium' | 'small' | 'list'

/** The sizes of a cover card, such as a publication's, one size a section. */
export type CoverSize = 'small' | 'medium' | 'large'

/** What a card is told about the slot it fills. */
export type Slot = {
  size: SlotSize
  /** The section's one accented item, if any. */
  accent: boolean
  /** 1-based position in a ranked list; undefined elsewhere. */
  rank?: number
}

export type SectionLayout =
  /** Large, medium row, small row, then list rows. */
  | 'priority'
  /** Large on its own row, then list rows below it. */
  | 'leadList'
  /**
   * Three (or four, when wide) medium cards in a row; on phones and tablets
   * they wrap into one or two columns.
   */
  | 'mediumRow'
  /** Six small cards in a row; fewer columns and more rows when narrow. */
  | 'smallRow'
  /** Numbered list rows, in two columns from tablet width. */
  | 'ranked'
  /** Medium cards in rows: one to four columns by width, every item shown. */
  | 'grid'
  /** List rows in one to three columns. */
  | 'list'
  /** One large card. */
  | 'single'
  /** One small card, then list rows: a column of a topic grid. */
  | 'column'
  /**
   * Cover cards of one size in a row of up to five, wrapping onto more rows
   * when there are more than fit at a readable width.
   */
  | 'coverRow'
  /** Cover cards of one size in rows of up to five; every item shown. */
  | 'coverGrid'

/** The section's own width class, not the screen's. */
export type WidthClass = 'phone' | 'tablet' | 'desktop' | 'wide'

export function widthClassFor(width: number): WidthClass {
  if (width < 600) return 'phone'
  if (width < 960) return 'tablet'
  if (width < 1440) return 'desktop'
  return 'wide'
}

/** Space between cards. Page padding and section spacing are in `SPACING`. */
export const SPACING: Record<
  WidthClass,
  {pagePadding: number; gap: number; sectionGap: number}
> = {
  phone: {pagePadding: 16, gap: 12, sectionGap: 40},
  tablet: {pagePadding: 24, gap: 16, sectionGap: 56},
  desktop: {pagePadding: 32, gap: 20, sectionGap: 64},
  wide: {pagePadding: 32, gap: 20, sectionGap: 64},
}

/** The narrowest a cover card of each size gets in a row or grid. */
export const COVER_MIN_WIDTH: Record<CoverSize, number> = {
  small: 100,
  medium: 160,
  large: 260,
}

/**
 * No more than this many covers of each size sit side by side, however wide
 * the page. Small covers go further, so a wide page fits a row of them.
 */
export const MAX_COVER_COLUMNS: Record<CoverSize, number> = {
  small: 8,
  medium: 5,
  large: 5,
}

/** Below this, a small card is too narrow to read; a row wraps. */
export const MIN_SMALL_WIDTH = 170

/**
 * Medium cards side by side in a grid, by width. News sections never
 * scroll sideways: what does not fit wraps onto another row.
 */
export const GRID_COLUMNS: Record<WidthClass, number> = {
  phone: 1,
  tablet: 2,
  desktop: 3,
  wide: 4,
}

/** One block of a planned section, top to bottom. Indices are item indices. */
export type Block =
  | {type: 'large'; index: number}
  | {
      type: 'grid'
      size: 'medium' | 'small' | 'large'
      columns: number
      indices: number[]
      /**
       * A short last row keeps its cards at the width of a full one rather
       * than stretching them.
       */
      fill?: boolean
    }
  | {type: 'rows'; columns: number; indices: number[]; ranked: boolean}

type PlanInput = {
  layout: SectionLayout
  /** The section's content width in pixels. */
  width: number
  /** One entry per item, in importance order. */
  hasPicture: readonly boolean[]
  /** The card size of a cover layout. Medium unless given. */
  coverSize?: CoverSize
}

const range = (from: number, to: number) =>
  Array.from({length: Math.max(0, to - from)}, (_, i) => from + i)

/**
 * Fills picture tiers with the next items that have a picture, whole rows
 * only, and returns the blocks and the items left over, in order.
 */
function fillPictureTiers(
  candidates: number[],
  hasPicture: readonly boolean[],
  tiers: {size: 'medium' | 'small'; columns: number; max: number}[],
) {
  const pictured = candidates.filter(i => hasPicture[i])
  const used = new Set<number>()
  const blocks: Block[] = []
  let next = 0
  for (const tier of tiers) {
    const available = Math.min(tier.max, pictured.length - next)
    const count = Math.floor(available / tier.columns) * tier.columns
    if (count <= 0) continue
    const indices = pictured.slice(next, next + count)
    next += count
    indices.forEach(i => used.add(i))
    blocks.push({type: 'grid', size: tier.size, columns: tier.columns, indices})
  }
  return {blocks, rest: candidates.filter(i => !used.has(i))}
}

function listColumns(widthClass: WidthClass) {
  return widthClass === 'phone' ? 1 : widthClass === 'tablet' ? 1 : 2
}

/** Plans a section's blocks for its width. Every item appears exactly once. */
export function planSection({
  layout,
  width,
  hasPicture,
  coverSize = 'medium',
}: PlanInput): Block[] {
  const count = hasPicture.length
  if (count === 0) return []
  const widthClass = widthClassFor(width)
  const {gap} = SPACING[widthClass]
  const all = range(0, count)
  const grid = (
    size: 'medium' | 'small',
    columns: number,
    indices: number[],
  ): Block[] =>
    indices.length ? [{type: 'grid', size, columns, indices, fill: true}] : []
  const rows = (indices: number[], columns: number, ranked = false): Block[] =>
    indices.length ? [{type: 'rows', columns, indices, ranked}] : []

  switch (layout) {
    case 'single':
      return [{type: 'large', index: 0}, ...rows(range(1, count), 1)]

    case 'priority': {
      const tiers = {
        phone: [{size: 'small' as const, columns: 2, max: 4}],
        tablet: [
          {size: 'medium' as const, columns: 2, max: 2},
          {size: 'small' as const, columns: 3, max: 3},
        ],
        desktop: [
          {size: 'medium' as const, columns: 3, max: 3},
          {size: 'small' as const, columns: 3, max: 6},
        ],
        wide: [
          {size: 'medium' as const, columns: 3, max: 3},
          {size: 'small' as const, columns: 6, max: 6},
        ],
      }[widthClass]
      const {blocks, rest} = fillPictureTiers(all.slice(1), hasPicture, tiers)
      return [
        {type: 'large', index: 0},
        ...blocks,
        ...rows(rest, widthClass === 'phone' ? 1 : 2),
      ]
    }

    /* A large card is always the only card on its row, at every width. */
    case 'leadList':
      return [
        {type: 'large', index: 0},
        ...rows(range(1, count), widthClass === 'phone' ? 1 : 2),
      ]

    case 'mediumRow': {
      const pictured = all.filter(i => hasPicture[i])
      if (widthClass === 'phone' || widthClass === 'tablet') {
        const columns = GRID_COLUMNS[widthClass]
        const inGrid = pictured.slice(0, columns * 2)
        const left = all.filter(i => !inGrid.includes(i))
        return [...grid('medium', columns, inGrid), ...rows(left, 1)]
      }
      const columns = widthClass === 'wide' && pictured.length >= 4 ? 4 : 3
      const inGrid = pictured.slice(0, columns)
      const left = all.filter(i => !inGrid.includes(i))
      return [
        ...(inGrid.length
          ? [
              {
                type: 'grid' as const,
                size: 'medium' as const,
                columns,
                indices: inGrid,
              },
            ]
          : []),
        ...rows(left, listColumns(widthClass)),
      ]
    }

    case 'smallRow': {
      const pictured = all.filter(i => hasPicture[i])
      const fitsSix = (width - 5 * gap) / 6 >= MIN_SMALL_WIDTH
      if (fitsSix && pictured.length > 0) {
        const inGrid = pictured.slice(0, 6)
        const left = all.filter(i => !inGrid.includes(i))
        return [
          {type: 'grid', size: 'small', columns: 6, indices: inGrid},
          ...rows(left, listColumns(widthClass)),
        ]
      }
      const columns = Math.max(
        2,
        Math.floor((width + gap) / (MIN_SMALL_WIDTH + gap)),
      )
      return [
        ...grid('small', columns, pictured.slice(0, 6)),
        ...rows(
          all.filter(i => !pictured.slice(0, 6).includes(i)),
          1,
        ),
      ]
    }

    case 'grid':
      return grid('medium', GRID_COLUMNS[widthClass], all)

    case 'ranked':
      return rows(all, widthClass === 'phone' ? 1 : 2, true)

    case 'list':
      return rows(
        all,
        widthClass === 'wide' ? 3 : widthClass === 'desktop' ? 2 : 1,
      )

    case 'coverRow': {
      const columns = coverColumns(width, gap, coverSize)
      return [
        {type: 'grid', size: coverSize, columns, indices: all, fill: true},
      ]
    }

    case 'coverGrid':
      return [
        {
          type: 'grid',
          size: coverSize,
          columns: coverColumns(width, gap, coverSize),
          indices: all,
          fill: true,
        },
      ]

    case 'column': {
      const first = all.find(i => hasPicture[i])
      if (first === undefined) return rows(all, 1)
      return [
        {type: 'grid', size: 'small', columns: 1, indices: [first]},
        ...rows(
          all.filter(i => i !== first),
          1,
        ),
      ]
    }
  }
}

/**
 * How many covers of a size fit side by side at their minimum width, from one
 * up to five.
 */
/**
 * How many covers of `size` make whole rows in a grid `width` wide, as near
 * to `target` as whole rows allow: one full row on a wide page, the same
 * covers reflowed onto more rows on a narrow one.
 */
export function coverGridCount(width: number, size: CoverSize, target: number) {
  const {gap} = SPACING[widthClassFor(width)]
  const columns = coverColumns(width, gap, size)
  return columns * Math.max(1, Math.round(target / columns))
}

/**
 * Cards side by side in a grid layout at this width: medium cards for
 * `grid`, covers for `coverRow` and `coverGrid`. Other layouts have no
 * single column count; they answer one.
 */
export function gridColumns(
  layout: SectionLayout,
  width: number,
  coverSize: CoverSize = 'medium',
) {
  const widthClass = widthClassFor(width)
  if (layout === 'grid') return GRID_COLUMNS[widthClass]
  if (layout === 'coverRow' || layout === 'coverGrid') {
    return coverColumns(width, SPACING[widthClass].gap, coverSize)
  }
  return 1
}

export function coverColumns(width: number, gap: number, size: CoverSize) {
  const fit = Math.floor((width + gap) / (COVER_MIN_WIDTH[size] + gap))
  return Math.max(1, Math.min(MAX_COVER_COLUMNS[size], fit))
}

/**
 * Splits indices into `columns` runs, filling each column before the next,
 * so a ranked list reads 1-5 then 6-10.
 */
export function splitColumns<T>(items: readonly T[], columns: number): T[][] {
  const per = Math.ceil(items.length / columns)
  return range(0, columns)
    .map(c => items.slice(c * per, (c + 1) * per))
    .filter(column => column.length > 0)
}
