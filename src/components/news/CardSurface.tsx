import {useState} from 'react'
import {View} from 'react-native'

import {atoms as a, useTheme, web} from '#/alf'
import {Link} from '#/components/Link'
import {useNewsSurfaces} from './surfaces'

/** A card's interaction state and measured width, for its contents. */
export type CardState = {
  /** The card's own width; 0 until it has been laid out. */
  width: number
  hovered: boolean
  pressed: boolean
}

/**
 * The one button every news card is: a white surface (or none, for video)
 * that leads to `href`, with hover, focus and pressed states. Nothing inside
 * it is interactive on its own. The focus ring is drawn inside the card's
 * edge so tight grids never clip it. Cards draw no outer margins or rules:
 * spacing and dividers belong to the section layout. A card grows to fill a
 * stretched cell, so cards in a row end together.
 */
export function CardSurface({
  href,
  label,
  accent = false,
  surface = 'card',
  testID,
  children,
}: {
  /** Where the card leads. Without one it is a plain, still surface. */
  href?: string
  /** What the card is called by assistive technology: usually its headline. */
  label: string
  accent?: boolean
  /**
   * `card`: its own white surface. `row`: transparent, for a list row
   * inside a section's white panel (the panel owns the surface and the
   * hairlines); tints on hover. `none`: video, which sits on the page.
   */
  surface?: 'card' | 'row' | 'none'
  testID?: string
  children: (state: CardState) => React.ReactNode
}) {
  const t = useTheme()
  const s = useNewsSurfaces()
  const [width, setWidth] = useState(0)
  if (href === undefined) {
    return (
      <View
        testID={testID}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        style={[
          a.flex_grow,
          a.w_full,
          a.rounded_md,
          surface !== 'none' && a.overflow_hidden,
          surface === 'card' && {backgroundColor: s.card},
        ]}>
        {children({width, hovered: false, pressed: false})}
      </View>
    )
  }
  return (
    <Link
      testID={testID}
      to={href}
      label={label}
      style={[
        a.flex_col,
        a.flex_grow,
        a.align_stretch,
        a.w_full,
        a.rounded_md,
        web({cursor: 'pointer', outline: 'none'}),
      ]}>
      {({hovered, pressed, focused}) => {
        const background =
          surface === 'none'
            ? undefined
            : accent
              ? hovered || pressed
                ? s.accent.surfaceHover
                : s.accent.surface
              : surface === 'row'
                ? pressed
                  ? s.cardPressed
                  : hovered
                    ? s.rowHover
                    : 'transparent'
                : pressed
                  ? s.cardPressed
                  : hovered
                    ? s.cardHover
                    : s.card
        return (
          <View
            onLayout={event => setWidth(event.nativeEvent.layout.width)}
            style={[
              a.flex_grow,
              a.w_full,
              a.rounded_md,
              surface !== 'none' && a.overflow_hidden,
              {backgroundColor: background},
              surface === 'card' && hovered && !pressed && t.atoms.shadow_md,
              web({
                transitionProperty: 'background-color, box-shadow, transform',
                transitionDuration: '150ms',
              }),
              pressed && {transform: [{scale: 0.985}]},
            ]}>
            {children({width, hovered, pressed})}
            {focused && (
              <View
                pointerEvents="none"
                style={[
                  a.absolute,
                  a.inset_0,
                  a.rounded_md,
                  {borderWidth: 2, borderColor: s.focusRing},
                ]}
              />
            )}
          </View>
        )
      }}
    </Link>
  )
}
