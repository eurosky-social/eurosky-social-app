import {useState} from 'react'
import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import * as TextField from '#/components/forms/TextField'
import {MagnifyingGlass_Stroke2_Corner0_Rounded as Search} from '#/components/icons/MagnifyingGlass'
import {Text} from '#/components/Typography'
import {CellGrid, ToggleCell} from '../components/CellGrid'
import {Pill} from '../components/Pill'
import {PillRow, Section} from '../components/Section'
import {type StepProps, StepShell} from '../components/StepShell'
import {
  displayName,
  languageByCode,
  QUICK_LANGUAGES,
  searchLanguages,
} from '../data/languages'
import {newsLanguageFor} from '../logic/selection'
import {languageSample} from '../logic/stories'
import {suggestNewsLanguages} from '../logic/suggest'
import {dispatchOnboarding, useOnboardingState} from '../state'
import {type NewsLanguage} from '../types'

/**
 * Step 2: the languages they read the news in, separate from the app's. Each
 * language shows a headline from its front page, so the question reads as
 * “which news”, not “which interface”. Device languages lead as
 * suggestions, never pre-ticked.
 */
export function NewsLanguagesStep({
  device,
  onBack,
  onContinue,
  devControls,
}: StepProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile, gtTablet} = useBreakpoints()
  const {selection} = useOnboardingState()
  const [query, setQuery] = useState('')

  const picked = selection.newsLanguages
  const suggested = suggestNewsLanguages(device)
    .map(languageByCode)
    .filter((x): x is NewsLanguage => !!x)
  const shown = new Set([
    ...suggested.map(x => x.code),
    ...QUICK_LANGUAGES.map(x => x.code),
  ])
  const quick = QUICK_LANGUAGES.filter(x => !suggested.includes(x))
  /* Picks from search stay visible here once the query changes. */
  const others = picked
    .filter(code => !shown.has(code))
    .map(languageByCode)
    .filter((x): x is NewsLanguage => !!x)
  const results = searchLanguages(query).filter(
    x => !shown.has(x.code) && !others.includes(x),
  )
  const appLanguage = languageByCode(newsLanguageFor(selection.appLanguage))
  const pickedNames = picked
    .map(code => languageByCode(code))
    .filter((x): x is NewsLanguage => !!x)
    .map(displayName)

  const pill = (language: NewsLanguage, tag?: string) => (
    <Pill
      key={language.code}
      testID={`newsLanguage-${language.code}`}
      name={language.code}
      label={displayName(language)}
      tag={tag}
      selected={picked.includes(language.code)}
      onToggle={() =>
        dispatchOnboarding({
          type: 'toggle',
          field: 'newsLanguages',
          value: language.code,
        })
      }
    />
  )

  return (
    <StepShell
      step="newsLanguages"
      title={l`Which languages do you read the news in?`}
      subtitle={
        pickedNames.length
          ? l`Your languages: ${pickedNames.join(', ')}`
          : l`Pick as many as you like. Stories in these languages come first.`
      }
      footerNote={
        appLanguage && !picked.length
          ? l`If you skip this, we’ll use ${displayName(appLanguage)}.`
          : undefined
      }
      onBack={onBack}
      onContinue={onContinue}
      devControls={devControls}>
      <CellGrid
        testID="newsLanguageGrid"
        items={[...suggested, ...quick]}
        columns={gtTablet ? 4 : gtMobile ? 3 : 1}
        renderItem={language => {
          const sample = languageSample(language.code)
          const isSuggested = suggested.includes(language)
          return (
            <ToggleCell
              testID={`newsLanguage-${language.code}`}
              name={language.code}
              label={
                isSuggested
                  ? `${displayName(language)}, ${l`Suggested`}`
                  : displayName(language)
              }
              selected={picked.includes(language.code)}
              onToggle={() =>
                dispatchOnboarding({
                  type: 'toggle',
                  field: 'newsLanguages',
                  value: language.code,
                })
              }>
              <View style={[a.gap_sm]}>
                <View style={[a.flex_row, a.align_center, a.gap_sm]}>
                  <Text style={[a.text_lg, a.font_bold]}>
                    {displayName(language)}
                  </Text>
                  {isSuggested && (
                    <Text
                      style={[
                        a.text_xs,
                        a.font_semi_bold,
                        {color: t.palette.primary_500},
                      ]}>
                      {l`Suggested`}
                    </Text>
                  )}
                </View>
                {sample && (
                  <View style={[a.gap_2xs]}>
                    <Text
                      emoji
                      style={[
                        a.text_xs,
                        a.font_semi_bold,
                        t.atoms.text_contrast_medium,
                      ]}>
                      {sample.account.displayName}
                    </Text>
                    <Text
                      emoji
                      numberOfLines={3}
                      style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
                      {sample.story.headline}
                    </Text>
                    <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                      {plural(sample.count, {
                        one: '# story today',
                        other: '# stories today',
                      })}
                    </Text>
                  </View>
                )}
              </View>
            </ToggleCell>
          )
        }}
      />
      <Section title={l`Other languages`}>
        <TextField.Root>
          <TextField.Icon icon={Search} />
          <TextField.Input
            testID="newsLanguageSearch"
            label={l`Search languages`}
            placeholder={l`Search languages`}
            value={query}
            onChangeText={setQuery}
          />
        </TextField.Root>
        {(others.length > 0 || results.length > 0) && (
          <PillRow label={l`Other languages`}>
            {others.map(x => pill(x))}
            {results.map(x => pill(x))}
          </PillRow>
        )}
      </Section>
    </StepShell>
  )
}
