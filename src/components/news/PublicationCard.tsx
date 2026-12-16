import {StyleSheet, View} from 'react-native'
import {useReducedMotion} from 'react-native-reanimated'
import {Image} from 'expo-image'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {codeToLanguageName, regionName} from '#/locale/helpers'
import {formatCount} from '#/view/com/util/numeric/format'
import {atoms as a, ios, useTheme, web} from '#/alf'
import {Text} from '#/components/Typography'
import {CardSurface} from './CardSurface'
import {
  countryFlag,
  type PublicationCardData,
  type PublicationFact,
  publicationFacts,
} from './publication'
import {type CoverSize} from './section'

export {countryFlag, type PublicationCardData, publicationFacts}

/** The avatar's share of the cover's width. */
const AVATAR_SCALE = 0.55
/** The avatar squircle's corner radius, as a share of its width. */
const AVATAR_RADIUS = 0.24
const COVER_RADIUS = 12

/**
 * A publication as one portrait cover: its Bluesky banner, sharp and cropped
 * to the middle, fills the cover under a light scrim, with its avatar in a
 * squircle at the centre. The name and facts sit on the page below, like a
 * video card's. Larger sizes show more facts. A publication without a banner
 * fills the cover with its avatar, blurred, and a banner fades in over that
 * once it loads, so a cover is never an empty box.
 *
 * The card is one link. A follow button, if any, goes in `follow`, below it
 * and outside the link.
 */
export function PublicationCard({
  publication,
  size,
  follow,
  linked = true,
  testID,
}: {
  publication: PublicationCardData
  size: CoverSize
  follow?: React.ReactNode
  /** Off where leaving the page would lose the reader's place, as in setup. */
  linked?: boolean
  testID?: string
}) {
  const t = useTheme()
  const {i18n} = useLingui()
  const facts = publicationFacts(size, publication)
  const country = publication.country?.toUpperCase()
  const countryName = country ? regionName(country, i18n.locale) : undefined
  const language = publication.language
    ? codeToLanguageName(publication.language, i18n.locale)
    : undefined
  const followers =
    publication.followers != null
      ? `${formatCount(i18n, publication.followers)} ${plural(
          publication.followers,
          {one: 'follower', other: 'followers'},
        )}`
      : undefined
  const spoken: Record<PublicationFact, string | undefined> = {
    country: countryName,
    language,
    followers,
  }
  const label = [publication.name, ...facts.map(fact => spoken[fact])]
    .filter(Boolean)
    .join(', ')
  return (
    <View testID={testID} style={[a.flex_1, a.gap_sm]}>
      <CardSurface
        href={linked ? publication.href : undefined}
        label={label}
        surface="none"
        testID={`publicationCard-${size}-${publication.key}`}>
        {({width, hovered, pressed}) => (
          <View style={[a.gap_sm]}>
            <Cover
              publication={publication}
              width={width}
              lifted={hovered && !pressed}
            />
            <View style={[a.gap_2xs, {paddingHorizontal: 2}]}>
              <Text
                emoji
                numberOfLines={2}
                style={[
                  a.font_semi_bold,
                  size === 'large'
                    ? a.text_lg
                    : size === 'medium'
                      ? a.text_md
                      : a.text_sm,
                  a.leading_snug,
                  t.atoms.text,
                ]}>
                {publication.name}
              </Text>
              {facts.map(fact => (
                <Text
                  key={fact}
                  emoji={fact === 'country'}
                  numberOfLines={1}
                  style={[
                    size === 'large' ? a.text_sm : a.text_xs,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  {fact === 'country' && country
                    ? `${countryFlag(country)} ${country}`
                    : spoken[fact]}
                </Text>
              ))}
            </View>
          </View>
        )}
      </CardSurface>
      {follow && (
        /* At the foot, so a row's buttons line up whatever the names. */
        <View style={[a.flex_row, {marginTop: 'auto', paddingHorizontal: 2}]}>
          {follow}
        </View>
      )}
    </View>
  )
}

/**
 * The picture half: banner (or blurred avatar), scrim and avatar. Decorative.
 * Also the picture at the top of a publication's own page.
 */
export function Cover({
  publication,
  width,
  lifted,
}: {
  publication: PublicationCardData
  width: number
  lifted: boolean
}) {
  const t = useTheme()
  const reducedMotion = useReducedMotion()
  const avatarSize = Math.round(width * AVATAR_SCALE)
  return (
    <View
      aria-hidden
      style={[
        a.w_full,
        a.overflow_hidden,
        {aspectRatio: 3 / 4, borderRadius: COVER_RADIUS},
        ios({borderCurve: 'continuous'}),
        t.atoms.bg_contrast_100,
        web({
          transitionProperty: 'transform, box-shadow',
          transitionDuration: '180ms',
        }),
        lifted &&
          !reducedMotion &&
          web({
            transform: [{translateY: -2}],
            boxShadow: '0 10px 24px rgba(0,0,0,0.16)',
          }),
      ]}>
      {publication.avatar && (
        <Image
          source={{uri: publication.avatar}}
          blurRadius={24}
          contentFit="cover"
          accessible={false}
          aria-hidden
          accessibilityIgnoresInvertColors
          /* Past the edges, so the blur doesn't fade into a pale rim. */
          style={[a.absolute, {top: -24, left: -24, right: -24, bottom: -24}]}
        />
      )}
      {publication.banner && (
        <Image
          source={{uri: publication.banner}}
          transition={reducedMotion ? 0 : 400}
          contentFit="cover"
          accessible={false}
          aria-hidden
          accessibilityIgnoresInvertColors
          style={[a.absolute, a.inset_0]}
        />
      )}
      <View
        style={[
          a.absolute,
          a.inset_0,
          {backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: COVER_RADIUS},
          /* A dark cover on a dark page still needs an edge. */
          t.scheme === 'dark' && {
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(255,255,255,0.12)',
          },
          ios({borderCurve: 'continuous'}),
        ]}
      />
      {width > 0 && (
        <View style={[a.absolute, a.inset_0, a.align_center, a.justify_center]}>
          <View
            style={[
              a.overflow_hidden,
              a.align_center,
              a.justify_center,
              {
                width: avatarSize,
                height: avatarSize,
                borderRadius: avatarSize * AVATAR_RADIUS,
              },
              ios({borderCurve: 'continuous'}),
              {backgroundColor: t.palette.white},
            ]}>
            {publication.avatar ? (
              <Image
                source={{uri: publication.avatar}}
                contentFit="cover"
                accessible={false}
                aria-hidden
                accessibilityIgnoresInvertColors
                style={[a.w_full, a.h_full]}
              />
            ) : (
              <Text
                style={[
                  a.font_bold,
                  {fontSize: avatarSize * 0.42, color: t.palette.black},
                ]}>
                {publication.name.trim().charAt(0).toUpperCase()}
              </Text>
            )}
            {/* A fine edge, so a pale logo still stands off a pale banner. */}
            <View
              style={[
                a.absolute,
                a.inset_0,
                {
                  borderRadius: avatarSize * AVATAR_RADIUS,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: 'rgba(0,0,0,0.16)',
                },
                ios({borderCurve: 'continuous'}),
              ]}
            />
          </View>
        </View>
      )}
    </View>
  )
}
