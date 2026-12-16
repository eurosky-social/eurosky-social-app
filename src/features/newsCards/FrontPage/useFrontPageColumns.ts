import {createContext, use} from 'react'
import {useWindowDimensions} from 'react-native'

import {usePageGeometry} from '#/features/product/layout/usePageGeometry'
import {type Columns, columnsForWidth} from '../slotting'

/**
 * The width a page gives its front page, where the page lays it out in its
 * own column (Following, Latest). Elsewhere the grid runs edge to edge in the
 * shell, and the shell's width is used.
 */
export const FrontPageWidth = createContext<number | undefined>(undefined)

/**
 * Columns follow the width the front page actually gets, so a wider page adds
 * columns.
 */
export function useFrontPageColumns(): Columns {
  const pageWidth = use(FrontPageWidth)
  const {width: windowWidth} = useWindowDimensions()
  const {width} = usePageGeometry()
  return columnsForWidth(pageWidth ?? Math.min(width, windowWidth))
}
