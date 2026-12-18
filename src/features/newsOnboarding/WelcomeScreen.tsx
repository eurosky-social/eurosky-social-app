import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {getHomeNavigationAction} from '#/lib/routes/navigation'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Portal} from '#/components/Portal'
import {ScreenTransition} from '#/components/ScreenTransition'
import {IS_WEB} from '#/env'
import {type StepProps} from './components/StepShell'
import {getDeviceSignals} from './logic/device'
import {
  dispatchOnboarding,
  getOnboardingState,
  STEPS,
  useOnboardingState,
} from './state'
import {AppLanguageStep} from './steps/AppLanguageStep'
import {Arrival} from './steps/Arrival'
import {FollowsStep} from './steps/FollowsStep'
import {NewsLanguagesStep} from './steps/NewsLanguagesStep'
import {PlacesStep} from './steps/PlacesStep'
import {TopicsStep} from './steps/TopicsStep'
import {type Persona, type StepId} from './types'

const STEP_SCREENS: Record<StepId, (props: StepProps) => React.ReactNode> = {
  appLanguage: AppLanguageStep,
  newsLanguages: NewsLanguagesStep,
  topics: TopicsStep,
  places: PlacesStep,
  follows: FollowsStep,
}

/**
 * The onboarding prototype's flow, over the whole screen like the onboarding
 * it replaces. `?persona=social` simulates a Mu Social account.
 */
export function WelcomeScreen({
  route,
  navigation,
}: NativeStackScreenProps<CommonNavigatorParams, 'NewsWelcome'>) {
  const t = useTheme()
  const {t: l} = useLingui()
  const persona: Persona = route.params?.persona ?? 'new'
  const [device] = useState(getDeviceSignals)
  const [direction, setDirection] = useState<'Forward' | 'Backward'>('Forward')
  const [arriving, setArriving] = useState(false)
  const state = useOnboardingState()
  const index = STEPS.indexOf(state.step)

  /*
   * On arrival and on a persona switch, start over if the run is finished or
   * was for the other persona. A remount mid-flow (e.g. the window crossing a
   * layout breakpoint) keeps the reader's place, and finishing never resets.
   */
  useEffect(() => {
    const current = getOnboardingState()
    if (current.completed || current.persona !== persona) {
      dispatchOnboarding({type: 'reset', persona, device})
      setArriving(false)
    }
  }, [persona, device])

  const onBack = () => {
    if (index === 0) {
      if (navigation.canGoBack()) {
        navigation.goBack()
      } else {
        /* Opened directly: go Home, as the app's own back button does. */
        navigation.dispatch(
          getHomeNavigationAction(navigation.getState(), 'navigate'),
        )
      }
      return
    }
    setDirection('Backward')
    dispatchOnboarding({type: 'goTo', step: STEPS[index - 1]})
  }

  const onContinue = () => {
    if (index === STEPS.length - 1) {
      dispatchOnboarding({type: 'complete'})
      setArriving(true)
      return
    }
    setDirection('Forward')
    dispatchOnboarding({type: 'goTo', step: STEPS[index + 1]})
  }

  /* Dev-only controls: plain strings, never translated. */
  const devControls = (
    <View style={[a.flex_row, a.gap_xs]}>
      <Button
        testID="devPersona"
        label="Switch persona"
        color="secondary"
        size="tiny"
        onPress={() =>
          navigation.setParams({persona: persona === 'new' ? 'social' : 'new'})
        }>
        <ButtonText>
          {persona === 'new' ? 'Persona: new account' : 'Persona: Mu Social'}
        </ButtonText>
      </Button>
      <Button
        testID="devReset"
        label="Reset onboarding"
        color="secondary"
        size="tiny"
        onPress={() => {
          setDirection('Backward')
          setArriving(false)
          dispatchOnboarding({type: 'reset', persona, device})
        }}>
        <ButtonText>Reset</ButtonText>
      </Button>
    </View>
  )

  const Step = STEP_SCREENS[state.step]

  return (
    <Portal>
      <View
        testID="newsWelcome"
        aria-modal
        role="dialog"
        aria-label={l`Set up your news`}
        accessibilityViewIsModal
        style={[IS_WEB ? a.fixed : a.absolute, a.inset_0, t.atoms.bg]}>
        {arriving ? (
          <Arrival
            selection={state.selection}
            onDone={() => navigation.replace('NewsWelcomeHome')}
          />
        ) : (
          <ScreenTransition
            key={state.step}
            direction={direction}
            style={[a.flex_1]}>
            <Step
              device={device}
              onBack={onBack}
              onContinue={onContinue}
              devControls={devControls}
            />
          </ScreenTransition>
        )}
      </View>
    </Portal>
  )
}
