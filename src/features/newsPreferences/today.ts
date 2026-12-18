import {EU, isCountry} from './places'
import {type NewsPreferences} from './types'

/**
 * Places that get their own section in Today: countries, which the news
 * service can filter by, and the EU, which Today filters itself, in the
 * reader's order.
 *
 * HOOK(onboarding, EUR-777): global news and continents have no filter in the
 * news service yet, so they are saved but add no section. When the service
 * can filter by region, give them sections here.
 */
export function placeSections(preferences: NewsPreferences): string[] {
  const out: string[] = []
  for (const place of preferences.places) {
    if (out.includes(place)) continue
    if (isCountry(place) || place === EU) out.push(place)
  }
  return out
}

/** Weights of each answer in the “nearly ready” progress, out of 100. */
const WEIGHTS = {
  places: 30,
  languages: 20,
  topics: 25,
  publishers: 25,
} as const

export type AnsweredKey = keyof typeof WEIGHTS

/**
 * How far the reader has got, 0 to 100, from what they have answered. Never
 * below a sliver, so the bar is visible from the start.
 */
export function progressOf(answered: Partial<Record<AnsweredKey, boolean>>) {
  let total = 0
  for (const key of Object.keys(WEIGHTS) as AnsweredKey[]) {
    if (answered[key]) total += WEIGHTS[key]
  }
  return Math.max(6, Math.min(100, total))
}

/** True when nothing that shapes Today has been chosen. */
export function choseNothing(answered: Partial<Record<AnsweredKey, boolean>>) {
  return (
    !answered.places &&
    !answered.topics &&
    !answered.publishers &&
    !answered.languages
  )
}
