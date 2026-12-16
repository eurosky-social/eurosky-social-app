import {useState} from 'react'
import {type LayoutChangeEvent, View} from 'react-native'
import {moderateProfile, type ModerationOpts} from '@bsky/sdk/moderation'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {codeToLanguageName} from '#/locale/helpers'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {ArrowRight_Stroke2_Corner0_Rounded as ArrowRight} from '#/components/icons/Arrow'
import {Link} from '#/components/Link'
import {CardMedia} from '#/components/news/CardMedia'
import {CardSurface} from '#/components/news/CardSurface'
import {
  pageSpacing,
  SectionHeading,
  useNewsSurfaces,
} from '#/components/news/section'
import * as ProfileCard from '#/components/ProfileCard'
import {Text} from '#/components/Typography'
import {useThemeName} from '#/features/news/dutch/queries'
import {
  publicationHref,
  publicationTopicHref,
} from '#/features/publication/usePublication'
import {articleHref} from '#/features/stories/links'
import {type app} from '#/lexicons'
import {muSocialProfileUrl} from './PublicationActions'

type Profile = app.bsky.actor.defs.ProfileViewDetailed

/**
 * Their topics as a row of chips that wraps, never scrolling sideways. Each
 * opens the publication's page for that topic. `counts` adds how many of
 * their current stories are on it.
 */
export function TopicChips({
  id,
  name,
  topics,
  counts = false,
  max,
}: {
  id: string
  name: string
  topics: readonly {slug: string; stories: number}[]
  counts?: boolean
  /**
   * At most this many chips; the rest are behind a last chip to the About
   * page, which lists every topic.
   */
  max?: number
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const themeName = useThemeName()
  if (topics.length === 0) return null
  const shown = max && topics.length > max ? topics.slice(0, max - 1) : topics
  const rest = topics.length - shown.length
  const chipStyle = (lit: boolean) => [
    a.flex_row,
    a.align_center,
    a.gap_xs,
    a.px_md,
    a.rounded_full,
    {
      paddingVertical: 7,
      backgroundColor: lit ? surfaces.cardPressed : surfaces.card,
    },
  ]
  return (
    <View
      testID="publicationTopics"
      accessibilityRole="list"
      style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
      {shown.map(topic => {
        const topicName = themeName(topic.slug)
        /* HOOK(counts, EUR-867): the service counts current stories, not articles. */
        const count = plural(topic.stories, {
          one: '# story now',
          other: '# stories now',
        })
        return (
          <Link
            key={topic.slug}
            testID={`publicationTopic-${topic.slug}`}
            to={publicationTopicHref(id, topic.slug)}
            label={l`${topicName} in ${name}`}
            style={[a.rounded_full]}>
            {({hovered, pressed}) => (
              <View style={chipStyle(hovered || pressed)}>
                <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
                  {topicName}
                </Text>
                {counts && (
                  <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                    {count}
                  </Text>
                )}
              </View>
            )}
          </Link>
        )
      })}
      {rest > 0 && (
        <Link
          testID="publicationTopicsMore"
          to={publicationHref(id, 'about')}
          label={l`All of ${name}’s topics`}
          style={[a.rounded_full]}>
          {({hovered, pressed}) => (
            <View style={chipStyle(hovered || pressed)}>
              <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
                {plural(rest, {one: '# more topic', other: '# more topics'})}
              </Text>
            </View>
          )}
        </Link>
      )}
    </View>
  )
}

/** What a wire row needs of an article. */
export type WireArticle = {
  uri: string
  title: string | null
  imageUrl?: string | null
  publishedAt: string
  /** Where the row leads; the article's page by default. */
  href?: string
}

/**
 * One of their articles as a line on the wire: when it came out (the time
 * today, else the date), the headline, and a small picture where it has one,
 * with no box where it hasn't.
 */
export function WireRow({article}: {article: WireArticle}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const when = useWireTime()
  const title = article.title || article.uri
  const time = (
    <Text
      style={[
        a.text_sm,
        a.leading_snug,
        a.font_medium,
        t.atoms.text_contrast_medium,
        gtMobile && {width: 56, flexShrink: 0, paddingTop: 1},
        web({fontVariantNumeric: 'tabular-nums'}),
      ]}>
      {when(article.publishedAt)}
    </Text>
  )
  const headline = (hovered: boolean) => (
    <Text
      emoji
      numberOfLines={3}
      style={[
        a.text_md,
        a.leading_snug,
        a.font_semi_bold,
        t.atoms.text,
        /* German runs long: a word wider than the column breaks. */
        web({overflowWrap: 'anywhere'}),
        hovered && web({textDecorationLine: 'underline'}),
      ]}>
      {title}
    </Text>
  )
  return (
    <CardSurface
      href={article.href ?? articleHref(article.uri)}
      label={title}
      surface="row"
      testID={`publicationWire-${article.uri}`}>
      {({hovered}) => (
        <View style={[a.flex_row, a.align_start, a.gap_md, a.py_md, a.px_lg]}>
          {/* On a phone the time goes under the headline, to leave it room. */}
          {gtMobile && time}
          <View style={[a.flex_1, a.gap_2xs, {minWidth: 0}]}>
            {headline(hovered)}
            {!gtMobile && time}
          </View>
          {article.imageUrl && (
            <View style={[{flexShrink: 0}]}>
              <CardMedia
                uri={article.imageUrl}
                ratio={3 / 2}
                width={84}
                hovered={hovered}
                rounded
              />
            </View>
          )}
        </View>
      )}
    </CardSurface>
  )
}

/** The time for today's articles, the date for older ones, the year for last year's. */
function useWireTime() {
  const {i18n} = useLingui()
  const now = new Date()
  return (iso: string) => {
    const date = new Date(iso)
    if (date.toDateString() === now.toDateString()) {
      return i18n.date(date, {hour: 'numeric', minute: '2-digit'})
    }
    return i18n.date(
      date,
      date.getFullYear() === now.getFullYear()
        ? {day: 'numeric', month: 'short'}
        : {day: 'numeric', month: 'short', year: 'numeric'},
    )
  }
}

/**
 * Cards in rows of equal columns, as many columns as the width allows, so a
 * row never scrolls sideways. `columns` picks the count from the width.
 */
export function CardRows<T>({
  items,
  keyExtractor,
  columns,
  renderItem,
  testID,
}: {
  items: readonly T[]
  keyExtractor: (item: T) => string
  columns: (width: number) => number
  renderItem: (item: T) => React.ReactNode
  testID?: string
}) {
  const [width, setWidth] = useState(0)
  const count = Math.max(1, columns(width))
  const {gap} = pageSpacing(width)
  const rows: T[][] = []
  for (let i = 0; i < items.length; i += count) {
    rows.push(items.slice(i, i + count))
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
 * A block of the page that is not one of `Section`'s layouts (videos, people):
 * the same heading, the block, and the same button at its foot.
 */
export function PageBlock({
  title,
  description,
  action,
  children,
  testID,
}: {
  title: string
  description?: string
  action?: {text: string; label: string; to: string}
  children: React.ReactNode
  testID?: string
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <View testID={testID} style={[a.w_full]}>
      <SectionHeading title={title} description={description} />
      {children}
      {action && (
        <View style={[a.flex_row, {marginTop: 16}]}>
          <Link
            to={action.to}
            label={action.label}
            style={[
              a.flex_row,
              a.align_center,
              a.gap_xs,
              a.rounded_full,
              {minHeight: 40, paddingHorizontal: 16},
              {backgroundColor: surfaces.card},
            ]}>
            {({hovered, pressed}) => (
              <>
                <Text
                  style={[
                    a.font_semi_bold,
                    {fontSize: 15},
                    t.atoms.text,
                    (hovered || pressed) && {opacity: 0.75},
                  ]}>
                  {action.text}
                </Text>
                <ArrowRight size="xs" style={t.atoms.text} />
              </>
            )}
          </Link>
        </View>
      )}
    </View>
  )
}

/** Five people to a row on wide pages, fewer as it narrows. */
export function peopleColumns(width: number) {
  return width >= 960 ? 5 : width >= 600 ? 3 : 2
}

/**
 * One of their journalists or desks: face, name and handle, opening their
 * Mu Social profile outside the app, with Follow below.
 */
export function PersonTile({
  profile,
  moderationOpts,
}: {
  profile: Profile
  moderationOpts: ModerationOpts
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const moderation = moderateProfile(profile, moderationOpts)
  const name = sanitizeDisplayName(
    profile.displayName || sanitizeHandle(profile.handle),
    moderation.ui('displayName'),
  )
  return (
    <View
      testID={`publicationPerson-${profile.handle}`}
      style={[
        a.flex_1,
        a.align_center,
        a.gap_md,
        a.p_lg,
        a.rounded_md,
        {backgroundColor: surfaces.card},
      ]}>
      <Link
        to={muSocialProfileUrl(profile)}
        label={l`${name} on Mu Social`}
        style={[a.w_full, a.align_center]}>
        {({hovered}) => (
          <View style={[a.w_full, a.align_center, a.gap_sm]}>
            <UserAvatar
              type={profile.associated?.labeler ? 'labeler' : 'user'}
              size={64}
              avatar={profile.avatar}
              moderation={moderation.ui('avatar')}
            />
            <View style={[a.w_full, a.align_center, a.gap_2xs]}>
              <Text
                emoji
                numberOfLines={2}
                style={[
                  a.text_md,
                  a.leading_snug,
                  a.font_semi_bold,
                  a.text_center,
                  t.atoms.text,
                  hovered && web({textDecorationLine: 'underline'}),
                ]}>
                {name}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  a.text_sm,
                  a.text_center,
                  t.atoms.text_contrast_medium,
                ]}>
                {sanitizeHandle(profile.handle, '@')}
              </Text>
            </View>
          </View>
        )}
      </Link>
      <View style={[a.flex_row, {marginTop: 'auto'}]}>
        <ProfileCard.FollowButton
          profile={profile}
          moderationOpts={moderationOpts}
          logContext="ProfileCard"
          size="small"
        />
      </View>
    </View>
  )
}

/** A white panel for a short message and what to do about it. */
export function NoticePanel({
  title,
  body,
  children,
  testID,
}: {
  title: string
  body?: string
  children?: React.ReactNode
  testID?: string
}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const surfaces = useNewsSurfaces()
  return (
    <View
      testID={testID}
      style={[
        a.gap_md,
        gtMobile ? a.p_2xl : a.p_xl,
        {borderRadius: 14, backgroundColor: surfaces.card},
      ]}>
      <View style={[a.gap_xs]}>
        <Text
          emoji
          style={[
            gtMobile ? a.text_2xl : a.text_xl,
            a.leading_snug,
            a.font_bold,
            t.atoms.text,
          ]}>
          {title}
        </Text>
        {body && (
          <Text
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
            {body}
          </Text>
        )}
      </View>
      {children && (
        <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
          {children}
        </View>
      )}
    </View>
  )
}

/**
 * For a title in a language the reader doesn't read news in: languages are
 * a strict filter, so its stories and articles stay off until they add it.
 */
export function LanguageOfferPanel({
  name,
  language,
  onAdd,
}: {
  name: string
  language: string
  onAdd: () => void
}) {
  const {t: l, i18n} = useLingui()
  const languageName = codeToLanguageName(language, i18n.locale)
  return (
    <NoticePanel
      testID="publicationLanguageOffer"
      title={l`${name} writes in ${languageName}`}
      body={l`${languageName} isn’t one of your news languages, so their stories and articles don’t show here or anywhere in your news. Add it to read them.`}>
      <Button
        testID="publicationAddLanguage"
        label={l`Add ${languageName} to your languages`}
        color="primary"
        size="large"
        onPress={onAdd}>
        <ButtonText>
          <Trans>Add {languageName}</Trans>
        </ButtonText>
      </Button>
    </NoticePanel>
  )
}

/** Where sections failed to load, with the way to ask again. */
export function SectionsFailed({onRetry}: {onRetry: () => void}) {
  const {t: l} = useLingui()
  return (
    <NoticePanel
      testID="publicationSectionsFailed"
      title={l`Some sections didn’t load`}
      body={l`The news service didn’t answer in time.`}>
      <Button
        testID="publicationRetry"
        label={l`Try loading the sections again`}
        color="secondary"
        size="small"
        onPress={onRetry}>
        <ButtonText>
          <Trans>Try again</Trans>
        </ButtonText>
      </Button>
    </NoticePanel>
  )
}
