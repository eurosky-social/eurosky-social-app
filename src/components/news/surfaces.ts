import {useTheme} from '#/alf'

/**
 * The news pages' two surfaces: a tinted page with white cards in light
 * mode; in dark mode the page is the darkest ground and cards sit a step
 * lighter. Section layouts paint `page`, cards paint `card`.
 */
export function useNewsSurfaces() {
  const t = useTheme()
  const light = t.scheme === 'light'
  return {
    page: light ? t.palette.contrast_25 : t.palette.contrast_0,
    card: light ? t.palette.contrast_0 : t.palette.contrast_25,
    cardHover: light ? t.palette.contrast_0 : t.palette.contrast_50,
    /** A list row inside a white panel, hovered. */
    rowHover: light ? t.palette.contrast_25 : t.palette.contrast_50,
    cardPressed: light ? t.palette.contrast_50 : t.palette.contrast_100,
    /* The palette inverts in dark mode, so these read the same way there. */
    accent: {
      surface: t.palette.primary_50,
      surfaceHover: t.palette.primary_100,
      headline: t.palette.primary_900,
      body: t.palette.primary_700,
      meta: t.palette.primary_600,
    },
    focusRing: t.palette.primary_500,
  }
}

/** The colours a card's text takes: the accent's, or the theme's own. */
export function useCardInk(accent: boolean) {
  const t = useTheme()
  const s = useNewsSurfaces()
  return accent
    ? {headline: s.accent.headline, body: s.accent.body, meta: s.accent.meta}
    : {
        headline: t.atoms.text.color,
        body: t.atoms.text_contrast_high.color,
        meta: t.atoms.text_contrast_medium.color,
      }
}
