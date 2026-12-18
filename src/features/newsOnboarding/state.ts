import {useSyncExternalStore} from 'react'

import {type AppLanguage} from '#/locale/languages'
import {getDeviceSignals} from './logic/device'
import {mapLegacyPicks} from './logic/selection'
import {defaultAppLanguage} from './logic/suggest'
import {
  type DeviceSignals,
  type InlinePrompt,
  type Persona,
  type Selection,
  type StepId,
} from './types'

/** The flow's steps, in order. */
export const STEPS: readonly StepId[] = [
  'appLanguage',
  'newsLanguages',
  'topics',
  'places',
  'follows',
]

/**
 * The simulated Mu Social account: old news picks from the previous news
 * setup, and six accounts it already follows.
 */
export const SOCIAL_PERSONA = {
  legacy: {
    topics: ['politics', 'tech', 'climate'],
    regions: ['germany', 'europe'],
  },
  existingFollows: [
    'did:plc:fake-pub-der-spiegel',
    'did:plc:fake-pub-tagesschau',
    'did:plc:fake-pub-guardian',
    'did:plc:fake-felix-baumann',
    'did:plc:fake-dr-sarah-klein',
    'did:plc:fake-mia-schneider',
  ],
}

export type OnboardingState = {
  persona: Persona
  step: StepId
  selection: Selection
  existingFollows: string[]
  acceptedPrompts: InlinePrompt[]
  dismissedPrompts: string[]
  completed: boolean
}

export type Action =
  | {type: 'reset'; persona: Persona; device: DeviceSignals}
  | {type: 'goTo'; step: StepId}
  | {type: 'setAppLanguage'; code: AppLanguage}
  | {
      type: 'toggle'
      field: 'newsLanguages' | 'topics' | 'places' | 'follows'
      value: string
    }
  | {type: 'followAll'; dids: string[]}
  | {type: 'acceptPrompt'; prompt: InlinePrompt}
  | {type: 'dismissPrompt'; id: string}
  | {type: 'complete'}

/** Where a persona starts: a new account empty, a Mu Social one pre-filled. */
export function initialState(
  persona: Persona,
  device: DeviceSignals,
): OnboardingState {
  const legacy =
    persona === 'social'
      ? mapLegacyPicks(SOCIAL_PERSONA.legacy)
      : {topics: [], places: []}
  return {
    persona,
    step: 'appLanguage',
    selection: {
      appLanguage: defaultAppLanguage(device),
      newsLanguages: [],
      topics: legacy.topics,
      places: legacy.places,
      follows: [],
    },
    existingFollows:
      persona === 'social' ? [...SOCIAL_PERSONA.existingFollows] : [],
    acceptedPrompts: [],
    dismissedPrompts: [],
    completed: false,
  }
}

function toggled(list: readonly string[], value: string) {
  return list.includes(value)
    ? list.filter(item => item !== value)
    : [...list, value]
}

function added<T extends string>(list: readonly T[], values: readonly T[]) {
  return [...list, ...values.filter(value => !list.includes(value))]
}

/** The onboarding state machine. Pure, so it is tested directly. */
export function reduce(
  state: OnboardingState,
  action: Action,
): OnboardingState {
  const {selection} = state
  switch (action.type) {
    case 'reset':
      return initialState(action.persona, action.device)
    case 'goTo':
      return {...state, step: action.step}
    case 'setAppLanguage':
      return {...state, selection: {...selection, appLanguage: action.code}}
    case 'toggle':
      return {
        ...state,
        selection: {
          ...selection,
          [action.field]: toggled(selection[action.field], action.value),
        },
      }
    case 'followAll':
      return {
        ...state,
        selection: {
          ...selection,
          follows: added(selection.follows, action.dids),
        },
      }
    case 'acceptPrompt': {
      const {prompt} = action
      const next =
        prompt.kind === 'addTopic'
          ? {...selection, topics: added(selection.topics, [prompt.topic])}
          : prompt.kind === 'addPlace'
            ? {...selection, places: added(selection.places, [prompt.placeId])}
            : {...selection, follows: added(selection.follows, [prompt.did])}
      return {
        ...state,
        selection: next,
        acceptedPrompts: [...state.acceptedPrompts, prompt],
      }
    }
    case 'dismissPrompt':
      return {
        ...state,
        dismissedPrompts: added(state.dismissedPrompts, [action.id]),
      }
    case 'complete':
      return {...state, completed: true}
  }
}

/*
 * A module store: in memory only, so it survives moving from the flow to the
 * preview Home but not a reload.
 */
let current: OnboardingState | undefined
const listeners = new Set<() => void>()

function snapshot() {
  current ??= initialState('new', getDeviceSignals())
  return current
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Apply an action to the shared onboarding state. */
export function dispatchOnboarding(action: Action) {
  current = reduce(snapshot(), action)
  for (const listener of listeners) listener()
}

/** The shared onboarding state, read once, outside render. */
export function getOnboardingState() {
  return snapshot()
}

/** The shared onboarding state. */
export function useOnboardingState() {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
