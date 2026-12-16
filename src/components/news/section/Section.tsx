import {Children, createContext, isValidElement, use, useState} from 'react'
import {type LayoutChangeEvent, useWindowDimensions, View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {ArrowRight_Stroke2_Corner0_Rounded as ArrowRight} from '#/components/icons/Arrow'
import {Link, type LinkProps} from '#/components/Link'
import {Text} from '#/components/Typography'
import {useNewsSurfaces} from '../surfaces'
import {
  type Block,
  coverGridCount,
  type CoverSize,
  gridColumns,
  planSection,
  type SectionLayout,
  type Slot,
  SPACING,
  splitColumns,
  widthClassFor,
} from './plan'

/** The page padding a shelf bleeds into, set by `SectionStack`. */
const PagePadding = createContext(0)

/**
 * The widest content of every news page, inside its side padding: the one
 * container width the pages share.
 */
export const PAGE_CONTENT_WIDTH = 1400

/**
 * A news page's column of sections: tinted, padded for its width, up to
 * 1,400px wide and centred, with the section spacing between children.
 */
export function SectionStack({
  children,
  testID,
}: {
  children: React.ReactNode
  testID?: string
}) {
  const surfaces = useNewsSurfaces()
  const window = useWindowDimensions()
  const [width, setWidth] = useState(window.width)
  const spacing = SPACING[widthClassFor(width)]
  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[a.flex_1, {backgroundColor: surfaces.page}]}>
      <PagePadding value={spacing.pagePadding}>
        <View
          style={[
            a.w_full,
            {
              maxWidth: PAGE_CONTENT_WIDTH + 2 * spacing.pagePadding,
              alignSelf: 'center',
              paddingHorizontal: spacing.pagePadding,
              gap: spacing.sectionGap,
            },
          ]}>
          {children}
        </View>
      </PagePadding>
    </View>
  )
}

/**
 * The padded, centred column one list item of a news page sits in, for
 * screens that render sections as separate list items rather than inside a
 * `SectionStack`. Pass `gap` to put the section spacing below it.
 */
export function SectionColumn({
  children,
  spaced = false,
}: {
  children: React.ReactNode
  spaced?: boolean
}) {
  const window = useWindowDimensions()
  const [width, setWidth] = useState(window.width)
  const spacing = SPACING[widthClassFor(width)]
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[a.w_full]}>
      <PagePadding value={spacing.pagePadding}>
        <View
          style={[
            a.w_full,
            {
              maxWidth: PAGE_CONTENT_WIDTH + 2 * spacing.pagePadding,
              alignSelf: 'center',
              paddingHorizontal: spacing.pagePadding,
              paddingBottom: spaced ? spacing.sectionGap : 0,
            },
          ]}>
          {children}
        </View>
      </PagePadding>
    </View>
  )
}

/**
 * A tinted, rounded band that holds sections on a page that is otherwise
 * plain, such as a story page's related stories, so white cards still lift
 * off a tint. Shelves inside scroll to the band's edges.
 */
export function SectionBand({
  children,
  testID,
}: {
  children: React.ReactNode
  testID?: string
}) {
  const surfaces = useNewsSurfaces()
  const window = useWindowDimensions()
  const [width, setWidth] = useState(window.width)
  const padding = widthClassFor(width) === 'phone' ? 16 : 24
  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[
        a.w_full,
        a.overflow_hidden,
        {borderRadius: 20, padding, paddingTop: padding + 4},
        {backgroundColor: surfaces.page},
      ]}>
      <PagePadding value={padding}>{children}</PagePadding>
    </View>
  )
}

/** The page padding around the current section column. */
export function useSectionPagePadding() {
  return use(PagePadding)
}

/**
 * The page padding and section spacing for a page of this width: what
 * `SectionStack` and `SectionColumn` use, for pages that space their own
 * blocks, so every page's header sits the same distance above its content.
 */
export function pageSpacing(width: number) {
  return SPACING[widthClassFor(width)]
}

/** Measures a view's width, starting from a guess so the first frame lays out. */
function useMeasuredWidth(guess: number) {
  const [width, setWidth] = useState(guess)
  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width)
    if (next > 0 && next !== width) setWidth(next)
  }
  return {width, onLayout}
}

export type SectionAction = {
  label: string
  text: string
  to: LinkProps['to']
}

export type SectionTitleSize = 'display' | 'section' | 'label'

/**
 * A titled block of cards on a news page: an optional title in one of three
 * weights, an optional description, the cards laid out by `layout` for the
 * section's own width, and up to two buttons at the foot.
 *
 * Cards are rendered by `renderItem` at the slot size they are given, and
 * fill their slot. The section owns columns, spacing and the white panel
 * that holds list rows; a card draws no outer margin or border.
 */
export function Section<T>({
  title,
  titleSize = 'section',
  description,
  layout,
  items: allItems,
  keyExtractor,
  hasPicture,
  renderItem,
  accentIndex,
  actions = [],
  maxRows,
  coverSize,
  wholeRowsNear,
  testID,
}: {
  title?: string
  titleSize?: SectionTitleSize
  description?: string
  layout: SectionLayout
  items: readonly T[]
  keyExtractor: (item: T) => string
  /** Picture slots (medium, small) only take items with a picture. */
  hasPicture: (item: T) => boolean
  renderItem: (item: T, slot: Slot) => React.ReactNode
  /** The one item to accent, such as a breaking lead. */
  accentIndex?: number
  actions?: SectionAction[]
  /**
   * In a `grid`, `coverRow` or `coverGrid`, show no more than this many
   * rows at the section's width; the rest belong on its See all page.
   */
  maxRows?: number
  /** The one card size of a cover layout (`coverRow`, `coverGrid`). */
  coverSize?: CoverSize
  /**
   * In a `coverGrid`, show only as many items as make whole rows, as near
   * to this many as whole rows allow: a single full row on a wide page,
   * reflowed onto more rows on a narrow one, never a part-filled last row.
   */
  wholeRowsNear?: number
  testID?: string
}) {
  const window = useWindowDimensions()
  const {width, onLayout} = useMeasuredWidth(
    Math.min(window.width - 32, PAGE_CONTENT_WIDTH),
  )
  const capped =
    layout === 'coverGrid' && wholeRowsNear
      ? allItems.slice(
          0,
          coverGridCount(width, coverSize ?? 'medium', wholeRowsNear),
        )
      : allItems
  const items = maxRows
    ? capped.slice(0, maxRows * gridColumns(layout, width, coverSize))
    : capped
  if (items.length === 0) return null
  const widthClass = widthClassFor(width)
  const {gap} = SPACING[widthClass]
  const blocks = planSection({
    layout,
    width,
    hasPicture: items.map(hasPicture),
    coverSize,
  })
  const slotFor = (index: number, size: Slot['size'], rank?: number): Slot => ({
    size,
    accent: index === accentIndex,
    rank,
  })
  const cell = (index: number, size: Slot['size']) => (
    <View key={keyExtractor(items[index])} style={[a.flex_1]}>
      {renderItem(items[index], slotFor(index, size))}
    </View>
  )

  return (
    <View testID={testID} onLayout={onLayout} style={[a.w_full]}>
      <SectionHeader
        title={title}
        titleSize={titleSize}
        description={description}
        widthClass={widthClass}
        trailing={null}
      />
      <View style={{gap}}>
        {blocks.map((block, blockIndex) => (
          <BlockView
            key={blockIndex}
            block={block}
            gap={gap}
            cell={cell}
            renderRow={(index, rank) =>
              renderItem(items[index], slotFor(index, 'list', rank))
            }
            keyFor={index => keyExtractor(items[index])}
          />
        ))}
      </View>
      {actions.length > 0 && <SectionActions actions={actions} />}
    </View>
  )
}

function BlockView({
  block,
  gap,
  cell,
  renderRow,
  keyFor,
}: {
  block: Block
  gap: number
  cell: (index: number, size: Slot['size']) => React.ReactNode
  renderRow: (index: number, rank?: number) => React.ReactNode
  keyFor: (index: number) => string
}) {
  switch (block.type) {
    case 'large':
      return <View>{cell(block.index, 'large')}</View>
    case 'grid':
      return (
        <View style={[{gap}]}>
          {splitRows(block.indices, block.columns).map(row => (
            <View
              key={keyFor(row[0])}
              style={[a.flex_row, a.align_stretch, {gap}]}>
              {row.map(index => cell(index, block.size))}
              {block.fill &&
                Array.from({length: block.columns - row.length}, (_, i) => (
                  <View key={`space-${i}`} style={[a.flex_1]} />
                ))}
            </View>
          ))}
        </View>
      )
    case 'rows':
      return (
        <View style={[a.flex_row, a.align_start, {gap}]}>
          {splitColumns(block.indices, block.columns).map(column => (
            <View key={keyFor(column[0])} style={[a.flex_1]}>
              <ListPanel
                indices={column}
                keyFor={keyFor}
                rankFor={
                  block.ranked
                    ? index => block.indices.indexOf(index) + 1
                    : undefined
                }
                renderRow={index =>
                  renderRow(
                    index,
                    block.ranked ? block.indices.indexOf(index) + 1 : undefined,
                  )
                }
              />
            </View>
          ))}
        </View>
      )
  }
}

function splitRows(indices: number[], columns: number) {
  const rows: number[][] = []
  for (let i = 0; i < indices.length; i += columns) {
    rows.push(indices.slice(i, i + columns))
  }
  return rows
}

/**
 * List rows in one white panel, with hairlines inset from the left. Ranked
 * lists put the rank before each row.
 */
function ListPanel({
  indices,
  keyFor,
  renderRow,
  rankFor,
}: {
  indices: number[]
  keyFor: (index: number) => string
  renderRow: (index: number) => React.ReactNode
  rankFor?: (index: number) => number
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <View
      style={[
        a.overflow_hidden,
        {borderRadius: 14, backgroundColor: surfaces.card},
      ]}>
      {indices.map((index, position) => (
        <View key={keyFor(index)}>
          {position > 0 && (
            <View
              style={[
                {height: 1, marginLeft: 16},
                {backgroundColor: t.atoms.border_contrast_low.borderColor},
              ]}
            />
          )}
          {rankFor ? (
            <View style={[a.flex_row, a.align_start]}>
              <Text
                aria-hidden
                style={[
                  {
                    width: 40,
                    marginLeft: 16,
                    paddingTop: 12,
                    fontSize: 28,
                    lineHeight: 30,
                    fontWeight: '800',
                    letterSpacing: -1,
                    fontVariant: ['tabular-nums'],
                    color: t.palette.primary_500,
                  },
                ]}>
                {rankFor(index)}
              </Text>
              <View style={[a.flex_1]}>{renderRow(index)}</View>
            </View>
          ) : (
            renderRow(index)
          )}
        </View>
      ))}
    </View>
  )
}

/**
 * A section's title and description on their own, for blocks that are not a
 * card layout, such as a story's coverage by event. Matches `Section`'s
 * header; `trailing` sits at its end.
 */
export function SectionHeading({
  title,
  titleSize = 'section',
  description,
  trailing = null,
}: {
  title?: string
  titleSize?: SectionTitleSize
  description?: string
  trailing?: React.ReactNode
}) {
  const {width, onLayout} = useMeasuredWidth(0)
  return (
    <View onLayout={onLayout} style={[a.w_full]}>
      <SectionHeader
        title={title}
        titleSize={titleSize}
        description={description}
        widthClass={widthClassFor(width)}
        trailing={trailing}
      />
    </View>
  )
}

/**
 * A white panel of list rows with inset hairlines, for blocks a layout can't
 * express, such as rows grouped under small sub-headings. Each child is one
 * row. Wrap a row in `SectionListPanel.Plain` to leave out the line above
 * it, for example the first row under a sub-heading.
 */
export function SectionListPanel({
  children,
  testID,
}: {
  children: React.ReactNode
  testID?: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  const rows = Children.toArray(children).filter(Boolean)
  return (
    <View
      testID={testID}
      style={[
        a.overflow_hidden,
        {borderRadius: 14, backgroundColor: surfaces.card},
      ]}>
      {rows.map((row, position) => (
        <View key={isValidElement(row) && row.key != null ? row.key : position}>
          {position > 0 && !isPlain(row) && (
            <View
              style={[
                {height: 1, marginLeft: 16},
                {backgroundColor: t.atoms.border_contrast_low.borderColor},
              ]}
            />
          )}
          {row}
        </View>
      ))}
    </View>
  )
}

/** A row of a `SectionListPanel` with no line above it, such as a sub-heading's first row. */
function PlainRow({children}: {children: React.ReactNode}) {
  return <>{children}</>
}
SectionListPanel.Plain = PlainRow

function isPlain(node: React.ReactNode) {
  return isValidElement(node) && node.type === PlainRow
}

function SectionHeader({
  title,
  titleSize,
  description,
  widthClass,
  trailing,
}: {
  title?: string
  titleSize: SectionTitleSize
  description?: string
  widthClass: ReturnType<typeof widthClassFor>
  trailing: React.ReactNode
}) {
  const t = useTheme()
  if (!title && !description && !trailing) return null
  const roomy = widthClass === 'desktop' || widthClass === 'wide'
  const titleStyle =
    titleSize === 'display'
      ? roomy
        ? {fontSize: 44, lineHeight: 48, letterSpacing: -1}
        : {fontSize: 32, lineHeight: 35, letterSpacing: -0.8}
      : titleSize === 'section'
        ? roomy
          ? {fontSize: 28, lineHeight: 32, letterSpacing: -0.4}
          : {fontSize: 22, lineHeight: 25, letterSpacing: -0.3}
        : {fontSize: 17, lineHeight: 22}
  return (
    <View
      style={[
        a.flex_row,
        a.align_end,
        a.gap_md,
        {marginBottom: titleSize === 'label' ? 12 : roomy ? 20 : 14},
      ]}>
      <View style={[a.flex_1, {gap: 6}]}>
        {title && (
          <Text
            emoji
            accessibilityRole="header"
            style={[
              titleSize === 'display'
                ? {fontWeight: '800'}
                : titleSize === 'section'
                  ? a.font_bold
                  : a.font_semi_bold,
              titleStyle,
              t.atoms.text,
            ]}>
            {title}
          </Text>
        )}
        {description && (
          <Text
            emoji
            style={[
              {fontSize: 16, lineHeight: 23},
              t.atoms.text_contrast_medium,
            ]}>
            {description}
          </Text>
        )}
      </View>
      {trailing}
    </View>
  )
}

/** One or two pill buttons under the cards. */
function SectionActions({actions}: {actions: SectionAction[]}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <View style={[a.flex_row, a.flex_wrap, a.gap_sm, {marginTop: 16}]}>
      {actions.slice(0, 2).map(action => (
        <Link
          key={action.text}
          to={action.to}
          label={action.label}
          style={[
            a.flex_row,
            a.align_center,
            a.gap_xs,
            a.rounded_full,
            {minHeight: 40, paddingHorizontal: 16},
            {backgroundColor: surfaces.card},
          ]}>
          {({hovered, pressed}) => (
            <>
              <Text
                style={[
                  a.font_semi_bold,
                  {fontSize: 15},
                  t.atoms.text,
                  (hovered || pressed) && {opacity: 0.75},
                ]}>
                {action.text}
              </Text>
              <ArrowRight size="xs" style={t.atoms.text} />
            </>
          )}
        </Link>
      ))}
    </View>
  )
}

/**
 * Topics side by side, each a small titled column (a picture card, then
 * rows). One under another on phones; three, or four when wide, otherwise.
 */
export function SectionColumns<T>({
  title,
  titleSize = 'section',
  description,
  columns,
  keyExtractor,
  hasPicture,
  renderItem,
  testID,
}: {
  title?: string
  titleSize?: SectionTitleSize
  description?: string
  columns: {key: string; title: string; items: readonly T[]}[]
  keyExtractor: (item: T) => string
  hasPicture: (item: T) => boolean
  renderItem: (item: T, slot: Slot) => React.ReactNode
  testID?: string
}) {
  const window = useWindowDimensions()
  const {width, onLayout} = useMeasuredWidth(
    Math.min(window.width - 32, PAGE_CONTENT_WIDTH),
  )
  const widthClass = widthClassFor(width)
  const {gap} = SPACING[widthClass]
  const shown = columns.filter(column => column.items.length > 0)
  if (shown.length === 0) return null
  const count =
    widthClass === 'phone'
      ? 1
      : widthClass === 'wide' && shown.length >= 4
        ? 4
        : 3
  return (
    <View testID={testID} onLayout={onLayout} style={[a.w_full]}>
      <SectionHeader
        title={title}
        titleSize={titleSize}
        description={description}
        widthClass={widthClass}
        trailing={null}
      />
      <View
        style={[
          a.flex_row,
          a.flex_wrap,
          {columnGap: gap, rowGap: count === 1 ? 32 : gap * 2},
        ]}>
        {shown.slice(0, count === 1 ? shown.length : count).map(column => (
          <View
            key={column.key}
            style={{width: (width - gap * (count - 1)) / count}}>
            <Section
              title={column.title}
              titleSize="label"
              layout="column"
              items={column.items}
              keyExtractor={keyExtractor}
              hasPicture={hasPicture}
              renderItem={renderItem}
            />
          </View>
        ))}
      </View>
    </View>
  )
}
