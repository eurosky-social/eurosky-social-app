import {useEffect, useRef, useState} from 'react'
import {AccessibilityInfo, ScrollView, View} from 'react-native'
import Animated, {FadeInDown} from 'react-native-reanimated'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {bskyTitle} from '#/lib/strings/headings'
import {useProfileQuery} from '#/state/queries/profile'
import {useSession} from '#/state/session'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {BrandLogo} from '#/components/icons/BrandLogo'
import {useNewsSurfaces} from '#/components/news/section'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {useThemeName} from '#/features/news/dutch/queries'
import {useNewsLocation} from '#/features/newsLocation'
import {canLocate} from '#/features/newsLocation/position'
import {useNewsPreferences} from '#/features/newsPreferences'
import {
  LanguagesQuestion,
  PlacesQuestion,
  PublishersQuestion,
  usePublisherSuggestions,
} from '#/features/newsPreferences/components/PreferencesForm'
import {Preparing} from '#/features/newsPreferences/components/Preparing'
import {usePlaceNames} from '#/features/newsPreferences/names'
import {
  type AnsweredKey,
  choseNothing,
  placeSections,
} from '#/features/newsPreferences/today'
import {type NewsPreferences} from '#/features/newsPreferences/types'
import {greetingName} from '#/features/today/edition'
import {requestReveal} from '#/features/today/reveal'
import {reset as resetNavigation} from '#/Navigation'
import {
  ChecklistDrawer,
  type ChecklistItem,
  ChecklistPanel,
  type ChecklistStatus,
} from './Checklist'
import {LocationStep} from './LocationStep'
import {StepHeader} from './StepHeader'
import {TopicsStep} from './TopicsStep'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'TodaySetup'>

/** The same width as news pages: the questions and checklist together. */
const PAGE_MAX_WIDTH = 1400
/** Enough topics for the news to have range. */
const MIN_TOPICS = 3
/** Enough newsrooms that no single one dominates. */
const MIN_PUBLICATIONS = 5

const ALL_STEPS = [
  'location',
  'places',
  'languages',
  'topics',
  'publications',
] as const
type Step = (typeof ALL_STEPS)[number]
/* Where the browser cannot give a location, setup does not ask for it. */
const STEPS: readonly Step[] = canLocate()
  ? ALL_STEPS
  : ALL_STEPS.filter(step => step !== 'location')

/** The route, for platforms where the shell does not take it over. */
export function TodaySetupScreen({}: Props) {
  const {t: l} = useLingui()
  useSetTitle(l`Set up your news`)
  return <TodaySetupFlow />
}

/**
 * The first run, taking over the whole window: one page each for the
 * reader's location, places, languages, topics and publications, with a
 * checklist beside them that fills as they go. Every page can be skipped.
 * Then a short preparing moment, and Today with a welcome.
 */
export function TodaySetupFlow() {
  const {t: l} = useLingui()
  /*
   * On web the shell renders this outside any screen, where useSetTitle
   * (navigation.setOptions) throws, so set the tab title directly.
   */
  const title = l`Set up your news`
  useEffect(() => {
    if (IS_WEB) document.title = bskyTitle(title)
  }, [title])
  const surfaces = useNewsSurfaces()
  const {gtMobile, gtTablet} = useBreakpoints()
  const {preferences, update} = useNewsPreferences()
  const {currentAccount} = useSession()
  const profile = useProfileQuery({did: currentAccount?.did})
  /* The checklist greets the reader by their display name. */
  const name = greetingName(profile.data?.displayName)
  const [step, setStep] = useState<Step>(STEPS[0])
  const {location} = useNewsLocation()
  const shared = location.status === 'shared'
  /* Counted here, not on the page, so the checklist is right from the start. */
  const {follows} = usePublisherSuggestions(preferences)
  const [preparing, setPreparing] = useState<NewsPreferences | null>(null)
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const confirm = Prompt.usePromptControl()
  const sectionNames = useSectionNames()

  /* The app's one toast, so every confirmation looks and sits the same. */
  const announce = (text: string) => {
    Toast.show(text, {type: 'success'})
    AccessibilityInfo.announceForAccessibility(text)
  }

  /*
   * What the reader decided on leaving a step short of its goal: to keep
   * what they had, or to skip it. Only the dialog records this, so moving
   * around never marks a step on its own.
   */
  const [decided, setDecided] = useState<
    Partial<Record<Step, 'kept' | 'skipped'>>
  >({})
  /*
   * Everything below comes from what the reader has chosen, never from the
   * route they took, so it stays right whatever order they go in, and after
   * a reload. Nothing is chosen for the reader: every field starts empty.
   */
  const chosen: Record<Step, number> = {
    location: shared ? 1 : 0,
    places: preferences.places.length,
    languages: preferences.languages.length,
    topics: preferences.topics.length,
    publications: follows,
  }
  /* What each step needs before leaving it asks nothing. */
  const stepAnswered: Record<Step, boolean> = {
    location: shared,
    places: chosen.places > 0,
    /* One language is enough: there is no minimum beyond that. */
    languages: chosen.languages > 0,
    topics: chosen.topics >= MIN_TOPICS,
    publications: chosen.publications >= MIN_PUBLICATIONS,
  }
  const answered: Record<AnsweredKey, boolean> = {
    places: stepAnswered.places,
    languages: stepAnswered.languages,
    topics: chosen.topics > 0,
    publishers: follows > 0,
  }
  const names = sectionNames(preferences)
  const change = update

  const index = STEPS.indexOf(step)
  const go = (to: Step) => {
    setStep(to)
    scroller.current?.scrollTo({y: 0, animated: false})
  }
  const finish = () => setPreparing({...preferences})
  const advance = () => {
    if (index < STEPS.length - 1) go(STEPS[index + 1])
    else finish()
  }
  /*
   * Leaving a step with nothing chosen asks first, with a reason that step
   * matters to the reader. Not the location: "Not now" is its own answer.
   */
  const [leavingTo, setLeavingTo] = useState<Step | undefined>()
  const needsConfirm = step !== 'location' && !stepAnswered[step]
  const next = () => {
    if (needsConfirm) {
      setLeavingTo(undefined)
      confirm.open()
    } else advance()
  }
  /* Skipping moves on like Continue, and asks first in the same way. */
  const skip = next
  /*
   * Jumping ahead from the checklist leaves the step too, so it asks the
   * same question. Going back never asks: the reader can return.
   */
  const jump = (to: Step) => {
    if (to === step) return
    if (STEPS.indexOf(to) > index && needsConfirm) {
      setLeavingTo(to)
      confirm.open()
    } else go(to)
  }
  const leaveAnyway = () => {
    setDecided(d => ({...d, [step]: chosen[step] > 0 ? 'kept' : 'skipped'}))
    if (leavingTo) go(leavingTo)
    else advance()
  }
  const done = () => {
    update({
      onboarded: choseNothing(answered) ? 'skipped' : 'done',
      welcomed: false,
    })
    requestReveal()
    /*
     * Reset rather than switch tabs: opened straight at /setup, the stack
     * holds nothing but this screen, so switching to Home went nowhere.
     */
    void resetNavigation()
  }

  /*
   * Done: the step has what it needs, or the reader chose to keep fewer.
   * In progress: the open step, or one with some choices short of its goal.
   * Skipped: the reader chose to skip it and has chosen nothing since.
   * Waiting: anything else, including steps jumped over.
   */
  const status = (key: Step): ChecklistStatus => {
    if (chosen[key] > 0 && (stepAnswered[key] || decided[key] === 'kept'))
      return 'done'
    if (key === step || chosen[key] > 0) return 'active'
    if (decided[key] === 'skipped') return 'skipped'
    return 'waiting'
  }
  const checklist = useChecklist({status, chosen})

  if (preparing) {
    return (
      <View
        testID="todaySetupPreparing"
        style={[
          a.flex_1,
          {backgroundColor: surfaces.page},
          web({minHeight: '100vh'}),
        ]}>
        <Preparing preferences={preparing} follows={follows} onDone={done} />
      </View>
    )
  }

  /* "Not now" on the location step: it counts as skipped, and setup moves on. */
  const notNow = () => {
    setDecided(d => ({...d, location: 'skipped'}))
    advance()
  }

  const page = (() => {
    switch (step) {
      case 'location':
        return <LocationStep places={preferences.places} onNotNow={notNow} />
      case 'places':
        return (
          <>
            <StepHeader
              title={l`Where do you want news from?`}
              lead={l`We’ll show you news and publications from these places. Only you can see them: they’re saved privately to your account and never appear on your profile.`}
            />
            <PlacesQuestion
              bare
              preferences={preferences}
              update={change}
              announce={announce}
            />
          </>
        )
      case 'languages':
        return (
          <>
            <StepHeader
              title={l`In which languages do you read the news?`}
              lead={l`We only show stories and publications you can read. Add the languages of the places you follow to hear from their local newsrooms.`}
            />
            <LanguagesQuestion
              bare
              preferences={preferences}
              update={change}
              announce={announce}
            />
          </>
        )
      case 'topics':
        return (
          <>
            <StepHeader
              title={l`Which news topics interest you?`}
              lead={l`Your news always opens with the top stories. Each topic you pick adds a section of its own after them. Pick at least ${MIN_TOPICS}.`}
            />
            <TopicsStep
              preferences={preferences}
              update={change}
              announce={announce}
            />
          </>
        )
      case 'publications':
        return (
          <>
            <StepHeader
              title={l`Follow the newsrooms you trust`}
              lead={l`Their stories come first in every section of your news. We picked these from your places, languages and topics. Follow at least ${MIN_PUBLICATIONS}.`}
            />
            <PublishersQuestion bare preferences={preferences} />
          </>
        )
    }
  })()

  const bar = (inDrawer: boolean) => (
    <BottomBar
      inDrawer={inDrawer}
      step={step}
      onBack={index > 0 ? () => go(STEPS[index - 1]) : undefined}
      onSkip={needsConfirm ? skip : undefined}
      onNext={next}
    />
  )

  return (
    <View
      testID="todaySetupScreen"
      style={[
        a.flex_1,
        {backgroundColor: surfaces.page},
        /*
         * Pinned to the window, so the buttons at the bottom are always in
         * view whatever the page around it does.
         */
        web({position: 'fixed', top: 0, left: 0, right: 0, bottom: 0}),
      ]}>
      <TopBar />
      <View
        style={[
          a.flex_1,
          a.flex_row,
          a.w_full,
          a.self_center,
          {maxWidth: PAGE_MAX_WIDTH},
        ]}>
        <View style={[a.flex_1, a.relative]}>
          <ScrollView
            ref={scroller}
            style={[a.flex_1]}
            contentContainerStyle={[
              a.w_full,
              a.px_lg,
              {
                paddingTop: gtMobile ? 24 : 12,
                paddingBottom: gtTablet ? 140 : 200,
              },
            ]}>
            <Animated.View
              key={step}
              entering={FadeInDown.duration(380)}
              style={[a.gap_xl]}>
              {page}
            </Animated.View>
          </ScrollView>
          {gtTablet ? (
            bar(false)
          ) : (
            <View style={[a.absolute, a.w_full, {bottom: 0}]}>
              <ChecklistDrawer
                items={checklist}
                current={step}
                sections={names}
                name={name}
                onJump={jump}>
                {bar(true)}
              </ChecklistDrawer>
            </View>
          )}
        </View>
        {gtTablet && (
          <View style={[a.pr_2xl, a.pl_sm, {width: 400, paddingTop: 12}]}>
            <ChecklistPanel
              items={checklist}
              current={step}
              sections={names}
              name={name}
              onJump={jump}
            />
          </View>
        )}
      </View>
      <SkipPrompt
        control={confirm}
        step={step}
        topics={preferences.topics.length}
        follows={follows}
        onSkip={leaveAnyway}
      />
    </View>
  )
}

/**
 * Asks before leaving a step with nothing chosen, giving the reader's own
 * reason to choose: what they would miss without it.
 */
function SkipPrompt({
  control,
  step,
  topics,
  follows,
  onSkip,
}: {
  control: Prompt.PromptControlProps
  step: Step
  topics: number
  follows: number
  onSkip: () => void
}) {
  const {t: l} = useLingui()
  const later = l`You can change this any time.`
  const copy = (() => {
    switch (step) {
      case 'places':
        return {
          title: l`Skip places?`,
          description: l`Add the places you care about – where you live, where you’re from, where you travel – and we’ll show you news and publications from there, so you never miss what’s happening. ${later}`,
          back: l`Add places`,
          some: false,
        }
      case 'languages':
        return {
          title: l`Skip your languages?`,
          description: l`Pick the languages you read and we’ll only show you stories and publications you can understand, including first-hand from local newsrooms. Until then, we’ll go by your Bluesky language settings. ${later}`,
          back: l`Choose languages`,
          some: false,
        }
      case 'topics':
        return topics > 0
          ? {
              title: plural(topics, {
                one: 'Just # topic?',
                other: 'Just # topics?',
              }),
              description: l`Pick at least ${MIN_TOPICS} and your news has range: a section for each thing you care about, full of stories you’d otherwise have to go looking for. ${later}`,
              back: l`Choose more topics`,
              some: true,
            }
          : {
              title: l`Skip your topics?`,
              description: l`Without topics, you’ll only get the top stories. Pick at least ${MIN_TOPICS}, like sport, science or culture, and you’ll get a section for each, full of stories you’d otherwise have to go looking for. ${later}`,
              back: l`Choose topics`,
              some: false,
            }
      default:
        return follows > 0
          ? {
              title: plural(follows, {
                one: 'Just # publication?',
                other: 'Just # publications?',
              }),
              description: l`Follow at least ${MIN_PUBLICATIONS} newsrooms you trust and you’ll hear from a range of voices you rely on first, not just one or two. ${later}`,
              back: l`Follow more`,
              some: true,
            }
          : {
              title: l`Skip your publications?`,
              description: l`Follow at least ${MIN_PUBLICATIONS} newsrooms you trust and their stories come first, so you hear from the voices you rely on before anyone else’s. ${later}`,
              back: l`Choose publications`,
              some: false,
            }
    }
  })()
  return (
    <Prompt.Outer control={control} testID="todaySetupSkipPrompt">
      <Prompt.Content>
        <Prompt.TitleText>{copy.title}</Prompt.TitleText>
        <Prompt.DescriptionText>{copy.description}</Prompt.DescriptionText>
      </Prompt.Content>
      <Prompt.Actions>
        {/* Choosing is the way we hope they go, so it leads. */}
        <Prompt.Action cta={copy.back} onPress={() => {}} />
        <Prompt.Action
          cta={copy.some ? l`Continue anyway` : l`Skip for now`}
          color="secondary"
          onPress={onSkip}
          testID="todaySetupSkipAnyway"
        />
      </Prompt.Actions>
    </Prompt.Outer>
  )
}

/** Just the logo: the checklist beside the page shows how far along. */
function TopBar() {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  return (
    <View
      style={[
        a.w_full,
        gtMobile ? a.px_2xl : a.px_lg,
        {paddingTop: gtMobile ? 24 : 14, paddingBottom: 8},
      ]}>
      <BrandLogo
        variant={gtMobile ? 'wordmark' : 'mark'}
        size={gtMobile ? 104 : 30}
        fill={t.atoms.text.color}
        accessibilityLabel="mu news"
        accessibilityHint=""
      />
    </View>
  )
}

/**
 * Pinned to the bottom of the window: where the reader is, and the ways on.
 */
function BottomBar({
  step,
  inDrawer = false,
  onBack,
  onSkip,
  onNext,
}: {
  step: Step
  /** Inside the phone checklist drawer: no card of its own. */
  inDrawer?: boolean
  onBack?: () => void
  /** Shown while the step has no answer. */
  onSkip?: () => void
  onNext: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const last = step === STEPS[STEPS.length - 1]
  const nextLabel = last ? l`See your news` : l`Continue`
  const row = (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <View style={[a.flex_1]}>
        {!inDrawer && (
          <Text
            style={[a.text_sm, a.font_semi_bold, t.atoms.text_contrast_medium]}>
            {l`Step ${STEPS.indexOf(step) + 1} of ${STEPS.length}`}
          </Text>
        )}
      </View>
      {/*
       * Skip, Back, Continue, always in that order and right-aligned, so
       * Back and Continue never move when Skip comes and goes. Skip is a
       * plain link: the step would rather the reader chose.
       */}
      {onSkip && (
        <Button
          testID="todaySetupSkip"
          label={l`Skip`}
          size="large"
          color="secondary"
          variant="ghost"
          onPress={onSkip}>
          <ButtonText style={[{textDecorationLine: 'underline'}]}>
            {l`Skip`}
          </ButtonText>
        </Button>
      )}
      {onBack && !inDrawer && (
        <Button
          testID="todaySetupBack"
          label={l`Back`}
          size="large"
          color="secondary"
          onPress={onBack}>
          <ButtonText>{l`Back`}</ButtonText>
        </Button>
      )}
      <Button
        testID="todaySetupNext"
        label={nextLabel}
        size="large"
        color="primary"
        onPress={onNext}>
        <ButtonText>{nextLabel}</ButtonText>
      </Button>
    </View>
  )
  if (inDrawer) return row
  return (
    <View
      style={[a.absolute, a.w_full, a.px_lg, {bottom: 0, paddingBottom: 20}]}>
      <View
        style={[
          a.w_full,
          a.self_center,
          a.p_sm,
          a.pl_xl,
          a.justify_center,
          a.border,
          {
            minHeight: 72,
            borderRadius: 24,
            borderColor: t.palette.contrast_100,
            backgroundColor: surfaces.card,
          },
        ]}>
        {row}
      </View>
    </View>
  )
}

/** The checklist's rows: what each part has so far, and whether it is done. */
function useChecklist({
  status,
  chosen,
}: {
  status: (key: Step) => ChecklistStatus
  chosen: Record<Step, number>
}): ChecklistItem[] {
  const {t: l} = useLingui()
  const item = (key: Step, title: string): ChecklistItem => ({
    key,
    title,
    status: status(key),
    /* Sharing a location is yes or no, not a number of choices. */
    count: key === 'location' ? 0 : chosen[key],
    done: status(key) === 'done',
  })
  return STEPS.map(key => {
    switch (key) {
      case 'location':
        return item(key, l`Your location`)
      case 'places':
        return item(key, l`Places`)
      case 'languages':
        return item(key, l`Languages`)
      case 'topics':
        return item(key, l`Topics`)
      case 'publications':
        return item(key, l`Publications`)
    }
  })
}

/** The names of the sections Today will have, in page order. */
function useSectionNames() {
  const {t: l} = useLingui()
  const {placeName} = usePlaceNames()
  const themeName = useThemeName()
  return (preferences: NewsPreferences) => [
    l({message: 'Top stories', context: 'Today section'}),
    ...placeSections(preferences).map(placeName),
    ...preferences.topics.map(themeName),
  ]
}
