/**
 * Brand theme configuration - palette + gradients.
 *
 * Sibling to `src/config/brand.ts` (service / brand-string config). Strategy:
 * keep every ALF *atom* (spacing, radius, type scale, button shape) on
 * `@bsky.app/alf` and override only the colour palette + gradients. That is
 * enough for a distinct identity without forking the design system, and it
 * means exactly two upstream files carry a 2-line redirect to this module
 * (`src/alf/themes.ts`, `src/alf/tokens.ts`) - every other upstream file stays
 * untouched, so it can never conflict on merge.
 *
 * Raw colour values live in `src/config/brand.json` (the one source
 * shared with the native build in app.config.js and the web pre-boot codegen).
 * This module composes them into ALF `Palette`s. Export symbol names
 * (BRAND_PALETTE etc.) are brand-agnostic, so a rebrand only changes the JSON.
 *
 * ---------------------------------------------------------------------------
 * HOW THE LOOK IS CHOSEN
 *
 * Two swappable axes (from the mu brand kit, `mu-brandguidelines.pdf`,
 * recoloured for this fork):
 *   NEUTRAL  - the contrast_ (background -> text) ramp. Cool greys at mu's
 *              lightness steps, white (#ffffff) up to ink (#202124).
 *   ACCENT   - the primary_ ramp. Every themed affordance (buttons, links,
 *              toggles, focus rings, spinners) derives from this. The kit
 *              supplies pink / blue / orange; the picker extends these into
 *              a full rainbow with Tailwind-inspired families.
 *              `brand.json#colors.accents` holds them in spectrum order;
 *              `#colors.defaultAccent` picks the one this build ships.
 *
 * `buildPalettes(accentKey)` composes neutral + a chosen accent at runtime,
 * which is what a per-user accent picker uses; the module-level
 * BRAND_PALETTE / BRAND_SUBDUED_PALETTE are just `buildPalettes(DEFAULT_ACCENT)`.
 * ---------------------------------------------------------------------------
 */

import {
  DEFAULT_PALETTE,
  DEFAULT_SUBDUED_PALETTE,
  type Palette,
} from '@bsky.app/alf'

import brand from '#/config/brand.json'

// Colours live under `colors` in the single brand.json (see brand.schema.json).
const brandColors = brand.colors

type ContrastRamp = Pick<
  Palette,
  | 'contrast_0'
  | 'contrast_25'
  | 'contrast_50'
  | 'contrast_100'
  | 'contrast_200'
  | 'contrast_300'
  | 'contrast_400'
  | 'contrast_500'
  | 'contrast_600'
  | 'contrast_700'
  | 'contrast_800'
  | 'contrast_900'
  | 'contrast_950'
  | 'contrast_975'
  | 'contrast_1000'
>

type PrimaryRamp = Pick<
  Palette,
  | 'primary_25'
  | 'primary_50'
  | 'primary_100'
  | 'primary_200'
  | 'primary_300'
  | 'primary_400'
  | 'primary_500'
  | 'primary_600'
  | 'primary_700'
  | 'primary_800'
  | 'primary_900'
  | 'primary_950'
  | 'primary_975'
>

/**
 * NEUTRAL (contrast_ ramp). contrast_0 stays pure white; contrast_25 is the mu
 * base off-white; contrast_950 = ink.
 *
 * !! SYNC: ALF derives the page background from this ramp (light = contrast_0,
 * dark = contrast_1000, dim = subdued contrast_1000). The static <style> blocks
 * in public/index.html + bskyweb/templates/base.html hardcode the same body
 * backgrounds (they can't import TS) - they are regenerated from the same JSON
 * by `pnpm brand:sync-web`, so edit brand.json and re-run that, never
 * the HTML by hand.
 */
const muNeutral = brandColors.neutral

/**
 * Subdued variant for the `dim` theme. ALF builds `dim` from
 * invertPalette(SUBDUED), so its background is this ramp's contrast_1000. The
 * deep end is lifted to a soft-black (#1A1A1A) instead of pure #000000 - that
 * lift is the entire reason `dim` looks softer than `dark`.
 */
const muNeutralSubdued: ContrastRamp = {
  ...muNeutral,
  ...brandColors.neutralSubduedOverrides,
}

/**
 * ACCENT families (the primary_ ramp). ALF pins *_500 across its light/dark
 * inversion and uses primary_500 as the solid-button fill / link colour, so
 * each ramp anchors _500 on the family's link/accent tone. All families share
 * an OKLCH lightness curve: .98/.95/.90/.84/.77/.70/.55/.50/.44/.38/.32/.26/.20
 * for stops 25 through 975. The .55 anchor balances the picker swatches while
 * retaining WCAG AA contrast for white button text; _400 supplies brighter
 * dark-mode links. Chroma is reduced to fit sRGB without shifting lightness
 * or hue. Blue stays distinct from cyan.
 *
 * Yellow is the exception and this fork's default: its _500 is the brand
 * yellow #FFD200, far too bright for white text or for text on white. So a
 * fill in primary_500 takes its content color from `onPrimary()`
 * (`#/alf/util/onPrimary`), and the accent used as text, icon or outline on
 * the page ground is primary_700, which every family keeps legible on white
 * (and which the dark themes' inversion turns into a light tint).
 * `brand-theme.test.ts` guards lightness and contrast after hex quantization.
 * `DEFAULT_ACCENT` is what this build ships.
 */
export const ACCENTS = brandColors.accents as Record<string, PrimaryRamp>
export type AccentKey = keyof typeof brandColors.accents
export const DEFAULT_ACCENT = brandColors.defaultAccent as AccentKey

function composeWith(
  base: Palette,
  neutral: ContrastRamp,
  accent: PrimaryRamp,
): Palette {
  return {
    ...base,
    ...neutral,
    ...accent,
  }
}

/**
 * Compose the default + subdued palettes for a given accent family. The
 * module-level palettes below use DEFAULT_ACCENT; a runtime accent picker calls
 * this with the user's choice and feeds the result to ALF via `themesOverride`.
 */
export function buildPalettes(accentKey: AccentKey): {
  default: Palette
  subdued: Palette
} {
  const accent = ACCENTS[accentKey]
  return {
    default: composeWith(DEFAULT_PALETTE, muNeutral, accent),
    subdued: composeWith(DEFAULT_SUBDUED_PALETTE, muNeutralSubdued, accent),
  }
}

const defaultPalettes = buildPalettes(DEFAULT_ACCENT)
export const BRAND_PALETTE: Palette = defaultPalettes.default
export const BRAND_SUBDUED_PALETTE: Palette = defaultPalettes.subdued

/**
 * Gradient overrides for `src/alf/tokens.ts`. Mostly decorative (avatar
 * fallbacks, occasional accent fills). The `primary` gradient is yellow to
 * match the default accent; the named gradients each stay within a single
 * brand family (pink / blue / orange) per the "don't mix colours" rule, while
 * giving default avatars some variety across the palette.
 */
export const BRAND_GRADIENTS = {
  primary: {
    values: [
      [0, '#FFE770'],
      [1, '#FFD200'],
    ],
    hover_value: '#FFDF4D',
  },
  sky: {
    values: [
      [0, '#87D1E8'],
      [1, '#4796C7'],
    ],
    hover_value: '#4796C7',
  },
  midnight: {
    values: [
      [0, '#463600'],
      [1, '#FFD200'],
    ],
    hover_value: '#796003',
  },
  sunrise: {
    values: [
      [0, '#FFE8D6'],
      [0.6, '#FF8F36'],
      [1, '#F2571F'],
    ],
    hover_value: '#FF8F36',
  },
  sunset: {
    values: [
      [0, '#FFD200'],
      [1, '#FFE770'],
    ],
    hover_value: '#FFDF4D',
  },
  summer: {
    values: [
      [0, '#FF8F36'],
      [0.5, '#FFA86A'],
      [1, '#FFD3B5'],
    ],
    hover_value: '#FF8F36',
  },
  nordic: {
    values: [
      [0, '#1A5470'],
      [1, '#87D1E8'],
    ],
    hover_value: '#4796C7',
  },
  bonfire: {
    values: [
      [0, '#853600'],
      [0.5, '#F2571F'],
      [1, '#FF8F36'],
    ],
    hover_value: '#F2571F',
  },
} as const
