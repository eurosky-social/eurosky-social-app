import {useState} from 'react'
import {type LayoutChangeEvent, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {
  pageSpacing,
  SectionListPanel,
  useNewsSurfaces,
} from '#/components/news/section'
import {planSection, splitColumns} from '#/components/news/section/plan'
import {Text} from '#/components/Typography'

/**
 * Items in rows of as many columns as `columns` gives for the measured
 * width, no more than `maxRows` rows. Never sideways.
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

/**
 * A tab's list laid out as a news section lays out a list: one column on
 * phones and tablets, more side by side on wider screens, each its own
 * panel, filled down one column before the next. Lines stay short enough to
 * read rather than running the page's width.
 */
export function ListColumns<T>({
  items,
  keyExtractor,
  renderRow,
  testID,
}: {
  items: readonly T[]
  keyExtractor: (item: T) => string
  renderRow: (item: T) => React.ReactNode
  testID?: string
}) {
  const [width, setWidth] = useState(0)
  const {gap} = pageSpacing(width)
  const [block] = planSection({
    layout: 'list',
    width,
    hasPicture: items.map(() => true),
  })
  const columns = block?.type === 'rows' ? block.columns : 1
  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[a.w_full, a.flex_row, a.align_start, {gap}]}>
      {width > 0 &&
        splitColumns(items, columns).map(column => (
          <View key={keyExtractor(column[0])} style={[a.flex_1, {minWidth: 0}]}>
            <SectionListPanel>{column.map(renderRow)}</SectionListPanel>
          </View>
        ))}
    </View>
  )
}

type EmptyAction =
  | {text: string; label: string; to: string}
  | {text: string; label: string; onPress: () => void}

/**
 * What an empty tab on You shows: one short line and one button, on the
 * card surface.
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

/**
 * The line that opens a tab on You: what it holds and in what order, with
 * an action at its end where the tab has one, such as Clear.
 */
export function TabIntro({
  text,
  trailing,
}: {
  text: string
  trailing?: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.flex_row,
        a.flex_wrap,
        a.align_center,
        a.justify_between,
        a.gap_md,
        a.mb_lg,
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
      {trailing}
    </View>
  )
}

/**
 * The foot of a tab's list: Load more while there is more, a spinner while
 * the next page comes in, and a way to try again if it failed.
 */
export function LoadMore({
  label,
  loading = false,
  failed = false,
  hasMore,
  onLoadMore,
  onRetry,
  testID,
}: {
  /** What Load more loads, for screen readers. */
  label: string
  loading?: boolean
  failed?: boolean
  hasMore: boolean
  onLoadMore: () => void
  onRetry?: () => void
  testID: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  if (loading) {
    return (
      <View style={[a.py_lg, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (failed && onRetry) {
    return (
      <View style={[a.align_center, a.gap_md]}>
        <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
          <Trans>Couldn’t load more.</Trans>
        </Text>
        <Button
          testID={`${testID}-retry`}
          label={l`Try loading more again`}
          color="secondary"
          size="large"
          onPress={onRetry}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      </View>
    )
  }
  if (!hasMore) return null
  return (
    <View style={[a.align_center]}>
      <Button
        testID={testID}
        label={label}
        color="secondary"
        size="large"
        onPress={onLoadMore}>
        <ButtonText>
          <Trans>Load more</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
