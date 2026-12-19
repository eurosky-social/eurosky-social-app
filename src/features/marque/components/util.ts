import {useLingui} from '@lingui/react/macro'

/**
 * Which neighbours a `Toggle.Panel` has in a stacked group, so the corners
 * that touch another panel are squared off.
 */
export function panelAdjacency(index: number, count: number) {
  if (count <= 1) return undefined
  if (index === 0) return 'trailing'
  if (index === count - 1) return 'leading'
  return 'both'
}

/** Formats Marque's prices, which are whole US dollars. */
export function useFormatPrice() {
  const {i18n} = useLingui()
  return (dollars: number) =>
    i18n.number(dollars, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    })
}
