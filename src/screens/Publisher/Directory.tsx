import {useState} from 'react'
import {View} from 'react-native'
import {moderateProfile} from '@bsky/sdk/moderation'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {useInfiniteScroll} from '#/lib/hooks/useInfiniteScroll'
import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {sanitizeHandle} from '#/lib/strings/handles'
import {codeToLanguageName} from '#/locale/helpers'
import {useMaybeProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {
  PROFILES_BATCH_SIZE,
  useProfilesBatchQueries,
} from '#/state/queries/profile'
import {formatCount} from '#/view/com/util/numeric/format'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {ProfileBadges} from '#/components/ProfileBadges'
import {RichText} from '#/components/RichText'
import * as Select from '#/components/Select'
import {Text} from '#/components/Typography'
import {IS_NATIVE} from '#/env'
import {usePageGeometry} from '#/features/product/layout/usePageGeometry'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {
  type Publisher,
  usePublisherRegistry,
} from '#/features/publishers/registry'
import {type app} from '#/lexicons'
import {PublisherGrid} from './Grid'

/** Cards shown at first and added each time the end of the list comes near. */
const PAGE_SIZE = 24
const ALL = 'all'

/**
 * Account cards use real profile data; story queries start only after
 * selection. The registry can hold hundreds of publishers, so the list grows a
 * page at a time and reads only the profile batches of the cards it shows.
 */
export function PublisherDirectoryScreen() {
  const {t: l, i18n} = useLingui()
  const {wide} = usePageGeometry()
  useSetTitle(l`Publishers`)
  const registry = usePublisherRegistry()
  const [language, setLanguage] = useState(ALL)
  const [count, setCount] = useState(PAGE_SIZE)
  /* Native: a page was added and the list has not reported its new height. */
  const [adding, setAdding] = useState(false)
  const languages = [
    ...new Set(
      registry.publishers.flatMap(publisher => publisher.language ?? []),
    ),
  ]
    .map(code => ({value: code, label: codeToLanguageName(code, i18n.locale)}))
    .sort((x, y) => x.label.localeCompare(y.label, i18n.locale))
  /* A registry without the chosen language (back on the bundled list) shows all. */
  const activeLanguage = languages.some(item => item.value === language)
    ? language
    : ALL
  const matching =
    activeLanguage === ALL
      ? registry.publishers
      : registry.publishers.filter(
          publisher => publisher.language === activeLanguage,
        )
  /* Nothing is shown, read or paged until the registry has settled. */
  const shown = registry.pending ? [] : matching.slice(0, count)
  const batches = publisherProfileBatches(registry)
  const position = new Map(
    registry.publishers.map((publisher, index) => [publisher, index]),
  )
  const shownBatches = [
    ...new Set(
      shown.map(publisher =>
        Math.floor((position.get(publisher) ?? 0) / PROFILES_BATCH_SIZE),
      ),
    ),
  ].map(index => batches[index])
  const {profiles, isError, refetch} = useProfilesBatchQueries({
    batches: shownBatches,
  })
  const profileByDid = new Map<string, (typeof profiles)[number]>(
    profiles.map(profile => [profile.did, profile]),
  )
  const {sentinel, ...scroll} = useInfiniteScroll({
    hasNextPage: shown.length < matching.length,
    /*
     * Adding a page is synchronous, but on native the scroll metrics are stale
     * until the list reports its new height; asking again before that would
     * run through the whole registry. On web the hook measures the DOM itself.
     */
    isFetchingNextPage: adding,
    isError: false,
    fetchNextPage: () => {
      if (IS_NATIVE) setAdding(true)
      setCount(current => current + PAGE_SIZE)
      return Promise.resolve()
    },
  })
  return (
    <Layout.Screen testID="publisherDirectoryScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Publishers</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        {languages.length > 1 && (
          <Select.Root
            value={activeLanguage}
            onValueChange={value => {
              setLanguage(value)
              setCount(PAGE_SIZE)
              setAdding(false)
            }}>
            <Select.Trigger label={l`Filter by language`}>
              <Select.ValueText />
              <Select.Icon />
            </Select.Trigger>
            <Select.Content
              label={l`Language`}
              renderItem={({label, value}) => (
                <Select.Item value={value} label={label}>
                  <Select.ItemIndicator />
                  <Select.ItemText>{label}</Select.ItemText>
                </Select.Item>
              )}
              items={[{value: ALL, label: l`All languages`}, ...languages]}
            />
          </Select.Root>
        )}
      </Layout.Header.Outer>
      <Layout.Content
        webPageScroll
        testID="publisherDirectoryScroll"
        {...scroll}
        onContentSizeChange={(width, height) => {
          /* Native only; the web hook watches a sentinel instead. */
          const measure: {
            onContentSizeChange?: (width: number, height: number) => void
          } = scroll
          measure.onContentSizeChange?.(width, height)
          setAdding(false)
        }}
        contentContainerStyle={[a.pb_4xl]}>
        {isError && (
          <View style={[a.p_lg, a.align_center, a.gap_md]}>
            <Text>
              <Trans>Couldn’t load publishers.</Trans>
            </Text>
            <Button
              label={l`Try again`}
              color="secondary"
              size="small"
              onPress={refetch}>
              <ButtonText>
                <Trans>Try again</Trans>
              </ButtonText>
            </Button>
          </View>
        )}
        {registry.pending ? (
          <View style={[a.p_lg, a.align_center]}>
            <Loader size="lg" />
          </View>
        ) : (
          <PublisherGrid wide={wide}>
            {shown.map(publisher => (
              <PublisherCard
                key={publisher.id}
                publisher={publisher}
                profile={profileByDid.get(publisher.did)}
              />
            ))}
          </PublisherGrid>
        )}
        {sentinel}
      </Layout.Content>
    </Layout.Screen>
  )
}

function PublisherCard({
  publisher,
  profile: unshadowedProfile,
}: {
  publisher: Publisher
  /** Undefined until its batch has loaded. */
  profile?: app.bsky.actor.defs.ProfileViewDetailed
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const profile = useMaybeProfileShadow(unshadowedProfile)
  const opts = useModerationOpts()
  const moderation =
    profile && opts ? moderateProfile(profile, opts) : undefined
  const blocked =
    profile?.viewer?.blocking ||
    profile?.viewer?.blockedBy ||
    profile?.viewer?.blockingByList
  const showDetails =
    profile && moderation && !moderation.ui('profileView').blur && !blocked
  const description = new RichTextAPI({
    text: showDetails ? (profile.description ?? '') : '',
  })
  description.detectFacetsWithoutResolution()
  return (
    <View
      testID="publisherCard"
      style={[
        a.gap_lg,
        a.p_lg,
        a.border,
        a.rounded_lg,
        t.atoms.border_contrast_low,
        t.atoms.bg_contrast_25,
        {minWidth: 0},
      ]}>
      <View style={[a.flex_row, a.align_center, a.gap_md]}>
        <Link
          testID={`publisher-${publisher.id}`}
          to={{screen: 'Publisher', params: {publisher: publisher.id}}}
          label={l`View ${publisher.name}`}
          style={[
            a.flex_1,
            a.flex_row,
            a.align_center,
            a.gap_md,
            {minWidth: 0},
          ]}>
          <UserAvatar
            type="user"
            shape="square"
            size={56}
            avatar={moderation ? profile?.avatar : undefined}
            moderation={moderation?.ui('avatar')}
          />
          <View style={[a.flex_1, a.gap_xs, {minWidth: 0}]}>
            <View style={[a.flex_row, a.align_center, a.gap_xs]}>
              <Text
                numberOfLines={2}
                style={[a.flex_shrink, a.text_lg, a.font_bold]}>
                {publisher.name}
              </Text>
              {profile && <ProfileBadges profile={profile} size="sm" />}
            </View>
            <Text
              numberOfLines={1}
              style={[a.text_sm, t.atoms.text_contrast_medium]}>
              {sanitizeHandle(profile?.handle ?? publisher.domain, '@')}
            </Text>
          </View>
        </Link>
        {profile && opts && (
          <PublisherFollowButton profile={profile} moderationOpts={opts} />
        )}
      </View>
      {!!description.text && (
        <RichText
          testID="publisherCardDescription"
          value={description}
          numberOfLines={3}
          authorHandle={profile?.handle}
          enableTags
          shouldProxyLinks
          style={[a.text_md, a.leading_relaxed]}
        />
      )}
      {showDetails && (
        <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
          {formatCount(i18n, profile.followersCount ?? 0)}{' '}
          {plural(profile.followersCount ?? 0, {
            one: 'follower',
            other: 'followers',
          })}
        </Text>
      )}
    </View>
  )
}
