import {View} from 'react-native'

import {atoms as a, web} from '#/alf'
import {useShellColours} from './index'
import {SHEET_GAP, SHEET_RADIUS, TOP_BAR_HEIGHT} from './tabs'

/**
 * EUROSKY: the page of the tabbed shell (`./tabs`), for a screen whose
 * columns lie on sheets or stand on it as cards: the colour the sheets are
 * set off from, behind everything the screen draws. A screen is the app's
 * background all over unless it lays this down first.
 */
export function PageBackdrop() {
  const colours = useShellColours()
  return (
    <View
      pointerEvents="none"
      style={[a.fixed, a.inset_0, {backgroundColor: colours.page}]}
    />
  )
}

/**
 * EUROSKY: a sheet of the tabbed shell (`./tabs`): the raised surface a
 * column of the page lies on, from under the top bar to the foot of the
 * window, with round corners at its top.
 *
 * It is fixed to the window and the page scrolls over it, so it comes in
 * two pieces. This one goes before what the screen draws, with the page
 * laid down under it (`PageBackdrop`). The other, `SheetCover`, goes after.
 */
export function Sheet({width, translateX}: SheetProps) {
  const colours = useShellColours()
  return (
    <>
      <PageBackdrop />
      <View
        style={[
          a.fixed,
          a.border,
          sheetPosition({width, translateX}),
          {
            top: TOP_BAR_HEIGHT + SHEET_GAP,
            bottom: 0,
            borderBottomWidth: 0,
            borderTopLeftRadius: SHEET_RADIUS,
            borderTopRightRadius: SHEET_RADIUS,
            borderColor: colours.line,
            backgroundColor: colours.sheet,
          },
          web({boxShadow: colours.sheetShadow}),
        ]}
      />
    </>
  )
}

type SheetProps = {
  /** The sheet's width, its two edges included. */
  width: number
  /** How far its middle sits from the middle of the window. */
  translateX: number
}

function sheetPosition({width, translateX}: SheetProps) {
  return web({
    left: '50%',
    width,
    transform: [
      {translateX: '-50%'},
      {translateX},
      ...a.scrollbar_offset.transform,
    ],
  })
}

/**
 * EUROSKY: the piece of a `Sheet` that lies over what the screen draws,
 * along the sheet's top edge: it hides what scrolls up past the edge, and
 * cuts the corners of whatever is stuck to it, a header for one, to the
 * sheet's own curve. It goes after the screen's content, which it has to
 * be drawn over.
 */
export function SheetCover({width, translateX}: SheetProps) {
  const colours = useShellColours()
  const position = sheetPosition({width, translateX})
  const corner = (at: 'left' | 'right') =>
    web({
      width: SHEET_RADIUS,
      height: SHEET_RADIUS,
      backgroundImage: `radial-gradient(circle at ${
        at === 'left' ? '100%' : '0%'
      } 100%, transparent ${SHEET_RADIUS - 1}px, ${colours.line} ${
        SHEET_RADIUS - 1
      }px, ${colours.line} ${SHEET_RADIUS}px, ${colours.page} ${SHEET_RADIUS}px)`,
    })
  return (
    <View
      pointerEvents="none"
      style={[a.fixed, a.z_10, position, {top: TOP_BAR_HEIGHT}]}>
      <View style={{height: SHEET_GAP, backgroundColor: colours.page}} />
      <View style={[a.flex_row]}>
        <View style={corner('left')} />
        <View style={[a.flex_1, a.border_t, {borderTopColor: colours.line}]} />
        <View style={corner('right')} />
      </View>
    </View>
  )
}
