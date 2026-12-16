import {useState} from 'react'
import {type LayoutChangeEvent, View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {ArrowRight_Stroke2_Corner0_Rounded as ArrowRight} from '#/components/icons/Arrow'
import {Link} from '#/components/Link'
import {
  pageSpacing,
  SectionHeading,
  useNewsSurfaces,
} from '#/components/news/section'
import {Text} from '#/components/Typography'

/** Sections on You show this many rows, then See all. */
export const YOU_ROWS = 3

/**
 * Items in rows of as many columns as `columns` gives for the measured
 * width, no more than `maxRows` rows. Never sideways: what does not fit is
 * left for the section's See all page.
 */
export function Rows<T>({
  items,
  keyExtractor,
  columns,
  maxRows,
  renderItem,
  testID,
}: {
  items: readonly T[]
  keyExtractor: (item: T) => string
  columns: (width: number) => number
  maxRows?: number
  renderItem: (item: T) => React.ReactNode
  testID?: string
}) {
  const [width, setWidth] = useState(0)
  const count = Math.max(1, columns(width))
  const {gap} = pageSpacing(width)
  const shown = maxRows ? items.slice(0, maxRows * count) : items
  const rows: T[][] = []
  for (let i = 0; i < shown.length; i += count) {
    rows.push(shown.slice(i, i + count))
  }
  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[a.w_full, {gap}]}>
      {width > 0 &&
        rows.map(row => (
          <View key={keyExtractor(row[0])} style={[a.flex_row, {gap}]}>
            {row.map(item => (
              <View key={keyExtractor(item)} style={[a.flex_1]}>
                {renderItem(item)}
              </View>
            ))}
            {Array.from({length: count - row.length}, (_, i) => (
              <View key={`gap-${i}`} style={[a.flex_1]} />
            ))}
          </View>
        ))}
    </View>
  )
}

export type BlockAction = {text: string; label: string; to: string}

/**
 * A titled block of You: a heading, what it holds, and up to two buttons at
 * its foot, the same pills as the publication page's blocks.
 */
export function Block({
  title,
  description,
  trailing,
  actions = [],
  children,
  testID,
}: {
  title: string
  description?: string
  /** Beside the heading, such as an Edit button. */
  trailing?: React.ReactNode
  actions?: BlockAction[]
  children: React.ReactNode
  testID?: string
}) {
  return (
    <View testID={testID} style={[a.w_full]}>
      <SectionHeading
        title={title}
        description={description}
        trailing={trailing}
      />
      {children}
      {actions.length > 0 && (
        <View style={[a.flex_row, a.flex_wrap, a.gap_sm, {marginTop: 16}]}>
          {actions.map(action => (
            <ActionPill key={action.to} action={action} />
          ))}
        </View>
      )}
    </View>
  )
}

function ActionPill({action}: {action: BlockAction}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <Link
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
  )
}

/**
 * A block of You whose items sit in up to three rows, then See all with the
 * count when more are there than fit, or `empty` when there are none.
 */
export function GridBlock<T>({
  title,
  description,
  items,
  total = items.length,
  hasMore = false,
  maxRows = YOU_ROWS,
  keyExtractor,
  columns,
  renderItem,
  seeAll,
  actions = [],
  empty,
  testID,
}: {
  title: string
  description?: string
  items: readonly T[]
  /** How many there are in all, where more are known than were loaded. */
  total?: number
  /** More are there than were loaded, so the count is not known. */
  hasMore?: boolean
  /** Rows shown before See all. */
  maxRows?: number
  keyExtractor: (item: T) => string
  columns: (width: number) => number
  renderItem: (item: T) => React.ReactNode
  /**
   * The page with all of them, and its button's words for a count, which
   * is undefined while not known.
   */
  seeAll?: {to: string; label: string; text: (count?: number) => string}
  /** More buttons after See all, such as Find publications. */
  actions?: BlockAction[]
  /** Shown in place of the rows when there are no items. */
  empty?: React.ReactNode
  testID?: string
}) {
  const [width, setWidth] = useState(0)
  const capacity = Math.max(1, columns(width)) * maxRows
  const more = width > 0 && (hasMore || total > capacity)
  return (
    <Block
      testID={testID}
      title={title}
      description={description}
      actions={
        items.length === 0
          ? []
          : [
              ...(more && seeAll
                ? [
                    {
                      to: seeAll.to,
                      label: seeAll.label,
                      text: seeAll.text(hasMore ? undefined : total),
                    },
                  ]
                : []),
              ...actions,
            ]
      }>
      <View
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(e.nativeEvent.layout.width)
        }>
        {items.length === 0 ? (
          empty
        ) : (
          <Rows
            items={items}
            keyExtractor={keyExtractor}
            columns={columns}
            maxRows={maxRows}
            renderItem={renderItem}
          />
        )}
      </View>
    </Block>
  )
}

type EmptyAction =
  | {text: string; label: string; to: string}
  | {text: string; label: string; onPress: () => void}

/**
 * What an empty section on You shows: one short line and one button, on the
 * section's card surface.
 */
export function EmptyLine({
  text,
  action,
  testID,
}: {
  text: string
  action?: EmptyAction
  testID?: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <View
      testID={testID}
      style={[
        a.flex_row,
        a.flex_wrap,
        a.align_center,
        a.justify_between,
        a.gap_md,
        a.px_lg,
        a.py_md,
        {borderRadius: 14, backgroundColor: surfaces.card},
      ]}>
      <Text
        style={[
          a.flex_1,
          a.text_md,
          a.leading_snug,
          t.atoms.text_contrast_medium,
          {minWidth: 200},
        ]}>
        {text}
      </Text>
      {action &&
        ('to' in action ? (
          <Link
            to={action.to}
            label={action.label}
            color="secondary"
            size="small">
            <ButtonText>{action.text}</ButtonText>
          </Link>
        ) : (
          <Button
            label={action.label}
            color="secondary"
            size="small"
            onPress={action.onPress}>
            <ButtonText>{action.text}</ButtonText>
          </Button>
        ))}
    </View>
  )
}
