import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {useDutchThemesQuery} from '#/features/news/dutch/queries'
import {type DutchTheme} from '#/features/news/dutch/types'
import {ToggleChip} from '#/features/newsPreferences/components/parts'
import {topicIcon} from '#/features/newsPreferences/topicIcons'
import {type NewsPreferences} from '#/features/newsPreferences/types'

/**
 * Placeholder pills about the size of real topic names, so the step does
 * not jump when the topics arrive.
 */
const PLACEHOLDER_WIDTHS = [210, 250, 170, 230, 190, 150, 220, 180]

/**
 * The news service's themes as pills, like the suggested places and
 * languages: the topic's icon, its name, and a plus or a check.
 */
export function TopicsStep({
  preferences,
  update,
  announce,
}: {
  preferences: NewsPreferences
  update: (change: Partial<NewsPreferences>) => void
  announce: (message: string) => void
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  const {
    themes: unsorted,
    isLoading,
    isError,
    error,
    refetch,
  } = useDutchThemesQuery()
  /* A to Z in the reader's language, so the list never reshuffles. */
  const themes = [...unsorted].sort((x, y) =>
    x.name.localeCompare(y.name, i18n.locale),
  )
  const {topics} = preferences
  const toggle = (theme: DutchTheme) => {
    const on = !topics.includes(theme.slug)
    update({
      topics: on
        ? [...topics, theme.slug]
        : topics.filter(s => s !== theme.slug),
    })
    announce(
      on
        ? l`${theme.name} is now a section in your news`
        : l`${theme.name} taken out of your news`,
    )
  }
  if (isLoading) {
    return (
      <View
        style={[a.flex_row, a.flex_wrap, a.gap_sm]}
        accessibilityLabel={l`Loading topics…`}
        accessibilityHint=""
        accessibilityRole="progressbar">
        {PLACEHOLDER_WIDTHS.map((width, i) => (
          <View
            key={i}
            style={[
              a.rounded_full,
              {
                width,
                height: 48,
                backgroundColor: surfaces.card,
              },
            ]}
          />
        ))}
      </View>
    )
  }
  if (themes.length === 0) {
    return (
      <View style={[a.gap_md, a.align_start]}>
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          {isError
            ? l`We couldn’t load the topics. Check your connection and try again, or skip this step and add topics later.`
            : l`Topics are not available right now. You can add them later.`}
        </Text>
        {/* Which step failed, for whoever is building this. */}
        {__DEV__ && error && (
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {String(error.message)}
          </Text>
        )}
        {isError && (
          <Button
            label={l`Try loading the topics again`}
            size="large"
            color="secondary"
            onPress={() => void refetch()}>
            <ButtonText>{l`Try again`}</ButtonText>
          </Button>
        )}
      </View>
    )
  }
  return (
    <View testID="todaySetupTopics" style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
      {themes.map(theme => {
        const selected = topics.includes(theme.slug)
        return (
          <ToggleChip
            key={theme.slug}
            testID={`todaySetupTopic-${theme.slug}`}
            icon={topicIcon(theme)}
            label={theme.name}
            selected={selected}
            hint={
              selected
                ? l`Takes this section out of your news`
                : l`Adds a section for this topic to your news`
            }
            onPress={() => toggle(theme)}
          />
        )
      })}
    </View>
  )
}
