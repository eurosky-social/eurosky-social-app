import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {type AppLanguage} from '#/locale/languages'
import {useLanguagePrefsApi} from '#/state/preferences/languages'
import {atoms as a, useBreakpoints} from '#/alf'
import {Text} from '#/components/Typography'
import {CellGrid, ToggleCell} from '../components/CellGrid'
import {type StepProps, StepShell} from '../components/StepShell'
import {GREETINGS, QUICK_LANGUAGES} from '../data/languages'
import {dispatchOnboarding, useOnboardingState} from '../state'

/**
 * Step 1: the language the app speaks, as a grid of greetings. One choice,
 * pre-selected; choosing switches the app straight away.
 */
export function AppLanguageStep({onBack, onContinue, devControls}: StepProps) {
  const {t: l} = useLingui()
  const {gtMobile, gtTablet} = useBreakpoints()
  const {selection} = useOnboardingState()
  const {setAppLanguage} = useLanguagePrefsApi()

  const choose = (code: AppLanguage) => {
    dispatchOnboarding({type: 'setAppLanguage', code})
    setAppLanguage(code)
  }

  return (
    <StepShell
      step="appLanguage"
      title={l`Which language should the app speak?`}
      subtitle={l`This sets the app’s menus and buttons. You’ll choose the languages you read the news in next.`}
      onBack={onBack}
      onContinue={() => {
        /* The pre-selected language may differ from the app's current one. */
        setAppLanguage(selection.appLanguage)
        onContinue()
      }}
      devControls={devControls}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={l`App language`}
        accessibilityHint={l`Choose one`}>
        <CellGrid
          items={QUICK_LANGUAGES}
          columns={gtTablet ? 6 : gtMobile ? 4 : 2}
          renderItem={language => (
            <ToggleCell
              testID={`appLanguage-${language.code}`}
              type="radio"
              name={language.code}
              label={language.nativeName}
              selected={
                selection.appLanguage === (language.code as AppLanguage)
              }
              /* Tapping the chosen one applies it too, in case the app
               * currently speaks something else. */
              onToggle={() => choose(language.code as AppLanguage)}>
              <View style={[a.gap_xs]}>
                <Text
                  emoji
                  numberOfLines={1}
                  style={[a.text_2xl, a.font_bold, a.leading_tight]}>
                  {GREETINGS[language.code]}
                </Text>
                <Text style={[a.text_sm, a.font_semi_bold]}>
                  {language.nativeName}
                </Text>
              </View>
            </ToggleCell>
          )}
        />
      </View>
    </StepShell>
  )
}
