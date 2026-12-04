/**
 * Navigation icons from Oso's design (oso-about-raw-docs/navigation.svg),
 * copied as drawn. Each glyph sits in a 12x12 box inside a 16x16 circle; the
 * active variant fills the circle with the icon colour and draws the glyph in
 * the background colour, the inactive variant draws only the glyph.
 */
import {forwardRef} from 'react'
import type Svg from 'react-native-svg'
import {Circle, Path, Svg as SvgRoot} from 'react-native-svg'

import {useTheme} from '#/alf'
import {type Props, useCommonSVGProps} from '#/components/icons/common'
import {
  createSinglePathSVG,
  type IconWithSvgMeta,
} from '#/components/icons/TEMPLATE'

function createOsoNavIcon({
  path,
  x,
  y,
  active,
}: {
  path: string
  /** Top-left corner of the glyph's 12x12 box in the design. */
  x: number
  y: number
  active: boolean
}) {
  return forwardRef<Svg, Props>(function OsoNavIcon(props, ref) {
    const t = useTheme()
    const {fill, width, height, style, gradient, ...rest} =
      useCommonSVGProps(props)
    return (
      <SvgRoot
        fill="none"
        {...rest}
        ref={ref}
        viewBox={`${x - 2} ${y - 2} 16 16`}
        width={width}
        height={height}
        style={[style]}>
        {gradient}
        {active && <Circle cx={x + 6} cy={y + 6} r={8} fill={fill} />}
        <Path fill={active ? t.atoms.bg.backgroundColor : fill} d={path} />
      </SvgRoot>
    )
  })
}

const NEWS_PATH =
  'M14.375 134.592C14.7609 134.392 15.1497 134.244 15.5414 134.15C15.933 134.057 16.3359 134.01 16.75 134.01C17.05 134.01 17.3317 134.031 17.5953 134.075C17.8587 134.119 18.109 134.181 18.3461 134.261C18.3846 134.278 18.4199 134.275 18.4519 134.254C18.484 134.233 18.5 134.201 18.5 134.156V129.427C18.5 129.398 18.492 129.372 18.476 129.35C18.4599 129.328 18.4327 129.308 18.3942 129.292C18.1193 129.185 17.8515 129.108 17.5909 129.061C17.3303 129.014 17.05 128.99 16.75 128.99C16.3359 128.99 15.9244 129.048 15.5154 129.162C15.1064 129.276 14.7263 129.448 14.375 129.677V134.592ZM14 135.692C13.5968 135.395 13.1619 135.165 12.6953 135.003C12.2286 134.841 11.7468 134.76 11.25 134.76C10.9449 134.76 10.6453 134.793 10.351 134.861C10.0568 134.929 9.77308 135.028 9.5 135.16C9.32183 135.242 9.15229 135.229 8.99137 135.121C8.83046 135.013 8.75 134.86 8.75 134.661V129.233C8.75 129.125 8.77775 129.024 8.83325 128.929C8.88867 128.835 8.96862 128.767 9.07312 128.725C9.41671 128.565 9.77071 128.445 10.1351 128.363C10.4995 128.281 10.8712 128.24 11.25 128.24C11.7365 128.24 12.2118 128.307 12.676 128.44C13.1401 128.573 13.5814 128.769 14 129.029C14.4186 128.769 14.8599 128.573 15.324 128.44C15.7882 128.307 16.2635 128.24 16.75 128.24C17.1288 128.24 17.5005 128.281 17.8649 128.363C18.2293 128.445 18.5833 128.565 18.9269 128.725C19.0314 128.767 19.1113 128.835 19.1668 128.929C19.2223 129.024 19.25 129.125 19.25 129.233V134.661C19.25 134.86 19.1663 135.011 18.999 135.116C18.8317 135.221 18.6557 135.232 18.4711 135.15C18.2013 135.022 17.9217 134.925 17.6323 134.859C17.3428 134.793 17.0487 134.76 16.75 134.76C16.2532 134.76 15.7714 134.841 15.3047 135.003C14.8381 135.165 14.4032 135.395 14 135.692Z'
export const OsoNewsIcon = createOsoNavIcon({
  path: NEWS_PATH,
  x: 8,
  y: 126,
  active: false,
})
export const OsoNewsActiveIcon = createOsoNavIcon({
  path: NEWS_PATH,
  x: 8,
  y: 126,
  active: true,
})

const EXPLORE_PATH =
  'M12.127 170.298L14.0001 169.448L15.8732 170.298L16.003 170.168L14.0001 165.327L11.9972 170.168L12.127 170.298ZM14.001 172.75C13.344 172.75 12.7265 172.625 12.1484 172.376C11.5703 172.127 11.0675 171.788 10.6399 171.361C10.2123 170.933 9.87375 170.431 9.62425 169.853C9.37483 169.275 9.25012 168.658 9.25012 168.001C9.25012 167.344 9.37479 166.726 9.62412 166.148C9.87346 165.57 10.2118 165.067 10.6392 164.64C11.0667 164.212 11.5693 163.874 12.1471 163.624C12.725 163.375 13.3423 163.25 13.9992 163.25C14.6562 163.25 15.2738 163.375 15.8519 163.624C16.43 163.873 16.9328 164.212 17.3604 164.639C17.788 165.066 18.1265 165.569 18.376 166.147C18.6254 166.725 18.7501 167.342 18.7501 167.999C18.7501 168.656 18.6255 169.274 18.3761 169.852C18.1268 170.43 17.7884 170.933 17.361 171.36C16.9336 171.788 16.431 172.126 15.8531 172.376C15.2753 172.625 14.6579 172.75 14.001 172.75Z'
export const OsoExploreIcon = createOsoNavIcon({
  path: EXPLORE_PATH,
  x: 8,
  y: 162,
  active: false,
})
export const OsoExploreActiveIcon = createOsoNavIcon({
  path: EXPLORE_PATH,
  x: 8,
  y: 162,
  active: true,
})

const CHAT_PATH =
  'M14.0001 208.75L12.7587 206.875H10.154C9.90541 206.875 9.69262 206.786 9.51562 206.609C9.33862 206.432 9.25012 206.22 9.25012 205.971V200.154C9.25012 199.905 9.33862 199.692 9.51562 199.515C9.69262 199.338 9.90541 199.25 10.154 199.25H17.8462C18.0948 199.25 18.3076 199.338 18.4846 199.515C18.6616 199.692 18.7501 199.905 18.7501 200.154V205.971C18.7501 206.22 18.6616 206.432 18.4846 206.609C18.3076 206.786 18.0948 206.875 17.8462 206.875H15.2415L14.0001 208.75Z'
export const OsoChatIcon = createOsoNavIcon({
  path: CHAT_PATH,
  x: 8,
  y: 198,
  active: false,
})
export const OsoChatActiveIcon = createOsoNavIcon({
  path: CHAT_PATH,
  x: 8,
  y: 198,
  active: true,
})

const FEEDS_PATH =
  'M11.2838 243.769L11.7838 241.769H9.88L10.0675 241.019H11.9713L12.4809 238.981H10.5771L10.7646 238.231H12.6684L13.1684 236.231H13.9088L13.4088 238.231H15.4761L15.9761 236.231H16.7165L16.2165 238.231H18.1203L17.9328 238.981H16.029L15.5194 241.019H17.4231L17.2356 241.769H15.3319L14.8319 243.769H14.0915L14.5915 241.769H12.5241L12.0241 243.769H11.2838ZM12.7116 241.019H14.779L15.2886 238.981H13.2213L12.7116 241.019Z'
export const OsoFeedsIcon = createOsoNavIcon({
  path: FEEDS_PATH,
  x: 8,
  y: 234,
  active: false,
})
export const OsoFeedsActiveIcon = createOsoNavIcon({
  path: FEEDS_PATH,
  x: 8,
  y: 234,
  active: true,
})

const SETTINGS_PATH =
  'M12.846 388.75L12.6556 387.227C12.5217 387.182 12.3844 387.119 12.2436 387.039C12.103 386.958 11.9772 386.871 11.8663 386.779L10.4556 387.375L9.30188 385.375L10.522 384.453C10.5105 384.379 10.5023 384.304 10.4975 384.229C10.4927 384.154 10.4903 384.079 10.4903 384.005C10.4903 383.934 10.4927 383.862 10.4975 383.788C10.5023 383.715 10.5105 383.634 10.522 383.547L9.30188 382.625L10.4556 380.635L11.8614 381.226C11.982 381.131 12.1107 381.043 12.2475 380.964C12.3843 380.885 12.5188 380.821 12.6509 380.773L12.846 379.25H15.1538L15.3441 380.778C15.4941 380.833 15.6298 380.896 15.7513 380.969C15.8728 381.042 15.9954 381.127 16.1191 381.226L17.5441 380.635L18.6979 382.625L17.4585 383.562C17.4764 383.642 17.4862 383.718 17.4879 383.788C17.4895 383.858 17.4903 383.929 17.4903 384C17.4903 384.068 17.4886 384.137 17.4854 384.207C17.4822 384.278 17.4707 384.358 17.4509 384.448L18.6806 385.375L17.5268 387.375L16.1191 386.774C15.9954 386.873 15.8691 386.96 15.7403 387.036C15.6114 387.112 15.4794 387.174 15.3441 387.222L15.1538 388.75H12.846ZM14.0056 385.5C14.4216 385.5 14.7756 385.354 15.0676 385.062C15.3596 384.77 15.5056 384.416 15.5056 384C15.5056 383.584 15.3596 383.23 15.0676 382.938C14.7756 382.646 14.4216 382.5 14.0056 382.5C13.5845 382.5 13.2292 382.646 12.9398 382.938C12.6503 383.23 12.5056 383.584 12.5056 384C12.5056 384.416 12.6503 384.77 12.9398 385.062C13.2292 385.354 13.5845 385.5 14.0056 385.5Z'
export const OsoSettingsIcon = createOsoNavIcon({
  path: SETTINGS_PATH,
  x: 8,
  y: 378,
  active: false,
})
export const OsoSettingsActiveIcon = createOsoNavIcon({
  path: SETTINGS_PATH,
  x: 8,
  y: 378,
  active: true,
})

/**
 * The "+" on the New post button, cropped to its own edges so its height is
 * the icon size (the design's 22x22 box pads it).
 */
export const OsoPlusIcon = createSinglePathSVG({
  path: 'M22.3125 457.687H17.0416V456.312H22.3125V451.041H23.6875V456.312H28.9583V457.687H23.6875V462.958H22.3125V457.687Z',
  viewBox: '17.0416 451.041 11.9167 11.917',
})

/**
 * Inactive and active ("negative") nav icons from an existing app icon, for
 * items the design has no icon for. The glyph is drawn 11/16 of the box so a
 * square glyph's corners stay inside the active circle and it matches the
 * size of the design's icons.
 */
export function createOsoNavIconsFrom(Icon: IconWithSvgMeta) {
  const [minX, minY, width, height] = Icon.svgViewBox.split(' ').map(Number)
  const box = (Math.max(width, height) * 16) / 11
  const viewBox = [
    minX - (box - width) / 2,
    minY - (box - height) / 2,
    box,
    box,
  ].join(' ')

  function create(active: boolean) {
    return forwardRef<Svg, Props>(function OsoNavIconFrom(props, ref) {
      const t = useTheme()
      const {fill, width, height, style, gradient, ...rest} =
        useCommonSVGProps(props)
      return (
        <SvgRoot
          fill="none"
          {...rest}
          ref={ref}
          viewBox={viewBox}
          width={width}
          height={height}
          style={[style]}>
          {gradient}
          {active && (
            <Circle
              cx={minX + width / 2}
              cy={minY + height / 2}
              r={box / 2}
              fill={fill}
            />
          )}
          {Icon.svgPaths.map(d => (
            <Path
              key={d}
              fill={active ? t.atoms.bg.backgroundColor : fill}
              fillRule="evenodd"
              clipRule="evenodd"
              d={d}
            />
          ))}
        </SvgRoot>
      )
    })
  }

  return {inactive: create(false), active: create(true)}
}
