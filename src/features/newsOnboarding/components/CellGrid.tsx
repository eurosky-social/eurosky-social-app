import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import * as Toggle from '#/components/forms/Toggle'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {PlusSmall_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import {BoxGrid, CELL_PADDING} from '#/features/newsCards/FrontPage/BoxGrid'
import {type Columns, type PlannedRow} from '#/features/newsCards/slotting'

/**
 * Items in the front page's hairline grid: square cells sharing single lines,
 * closed by side lines of its own. A short last row is padded with empty
 * cells so every cell keeps the same width.
 */
export function CellGrid<T>({
  items,
  columns,
  renderItem,
  testID,
}: {
  items: readonly T[]
  /** Any count; the front page's own grid stops at four, this one needn't. */
  columns: number
  renderItem: (item: T, index: number) => React.ReactNode
  testID?: string
}) {
  const t = useTheme()
  const rows: Extract<PlannedRow, {type: 'cards'}>[] = []
  for (let start = 0; start < items.length; start += columns) {
    rows.push({
      type: 'cards',
      cells: Array.from({length: columns}, (_, i) => ({
        index: start + i,
        span: 1 as const,
      })),
    })
  }
  return (
    <View
      testID={testID}
      style={[a.border_l, a.border_r, t.atoms.border_contrast_low]}>
      <BoxGrid
        rows={rows}
        columns={columns as Columns}
        renderCell={cell =>
          cell.index < items.length
            ? renderItem(items[cell.index], cell.index)
            : null
        }
      />
    </View>
  )
}

/** Plus to add, check once added: the same footprint either way. */
export function SelectIndicator({selected}: {selected: boolean}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.rounded_full,
        a.align_center,
        a.justify_center,
        {width: 28, height: 28},
        selected
          ? {backgroundColor: t.palette.primary_500}
          : [a.border, t.atoms.border_contrast_medium],
      ]}>
      {selected ? (
        <Check size="xs" fill={t.palette.white} />
      ) : (
        <Plus size="sm" fill={t.palette.contrast_700} />
      )}
    </View>
  )
}

/**
 * A whole grid cell as a toggle: tinted with a check when chosen. The cell's
 * padding is part of the target, so the full square responds.
 */
export function ToggleCell({
  name,
  label,
  selected,
  onToggle,
  type = 'checkbox',
  testID,
  children,
}: {
  name: string
  label: string
  selected: boolean
  onToggle: () => void
  type?: 'checkbox' | 'radio'
  testID?: string
  children: React.ReactNode
}) {
  return (
    <Toggle.Item
      testID={testID}
      type={type}
      name={name}
      label={label}
      value={selected}
      onChange={onToggle}
      style={[a.flex_1, {margin: -CELL_PADDING}]}>
      <CellBody>{children}</CellBody>
    </Toggle.Item>
  )
}

function CellBody({children}: {children: React.ReactNode}) {
  const t = useTheme()
  const ctx = Toggle.useItemContext()
  const interacted = ctx.hovered || ctx.focused || ctx.pressed
  return (
    <View
      style={[
        a.flex_1,
        a.w_full,
        a.flex_row,
        a.align_start,
        a.gap_md,
        {padding: CELL_PADDING, minHeight: '100%'},
        interacted && t.atoms.bg_contrast_25,
        ctx.selected && {backgroundColor: t.palette.primary_25},
      ]}>
      <View style={[a.flex_1, {minWidth: 0}]}>{children}</View>
      <SelectIndicator selected={ctx.selected} />
    </View>
  )
}
