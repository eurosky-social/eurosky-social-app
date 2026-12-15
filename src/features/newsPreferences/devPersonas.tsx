/*
 * DEV ONLY - TEMPORARY. Never ships: everything here is gated on __DEV__, so
 * a production build gets no menu items and no override.
 *
 * Test personas for news preferences, until the account preferences
 * (`app.bsky.news.prefs`) are ready to test with real readers. Picking one in
 * the desktop user menu replaces the preferences `useNewsPreferences()`
 * returns, so Today, Stories, the story page and Watch all follow it. While a
 * persona is on, nothing is saved: the account and the device copy keep the
 * reader's real preferences.
 *
 * To remove: delete this file, the `useDevPersona` lines in `index.ts` and
 * `<DevPersonaMenuItems />` in `src/view/shell/desktop/LeftNav.tsx`.
 */
import {useSyncExternalStore} from 'react'

import * as Menu from '#/components/Menu'
import {type NewsPreferences} from './types'

const ENABLED = __DEV__

type Persona = {
  id: string
  label: string
  preferences: NewsPreferences
}

function persona(
  id: string,
  label: string,
  home: string,
  languages: string[],
): Persona {
  return {
    id,
    label,
    preferences: {
      home,
      places: [],
      languages,
      topics: [],
      /* Onboarded and welcomed, so screens use these languages, not Bluesky's. */
      onboarded: 'done',
      welcomed: true,
    },
  }
}

const PERSONAS: Persona[] = [
  persona('en-ie', 'English only, Ireland', 'ie', ['en']),
  persona('de-de', 'German only, Germany', 'de', ['de']),
  persona('multi-de', 'English, French, Italian, Polish, Germany', 'de', [
    'en',
    'fr',
    'it',
    'pl',
  ]),
]

/* Kept in web localStorage so a reload keeps the persona; in memory elsewhere. */
const STORAGE_KEY = 'devNewsPersona'
let active: string | undefined = ENABLED ? readStored() : undefined
const listeners = new Set<() => void>()

function readStored(): string | undefined {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) ?? undefined
  } catch {
    return undefined
  }
}

function setActive(id: string | undefined) {
  active = id
  try {
    if (id) globalThis.localStorage?.setItem(STORAGE_KEY, id)
    else globalThis.localStorage?.removeItem(STORAGE_KEY)
  } catch {}
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function useActiveId() {
  return useSyncExternalStore(
    subscribe,
    () => active,
    () => active,
  )
}

/**
 * The active test persona's preferences, or undefined when none is on (and
 * always in production).
 */
export function useDevPersona(): NewsPreferences | undefined {
  const id = useActiveId()
  if (!ENABLED || !id) return undefined
  return PERSONAS.find(p => p.id === id)?.preferences
}

/** Persona picker for the user menu. Renders nothing in production. */
export function DevPersonaMenuItems() {
  const id = useActiveId()
  if (!ENABLED) return null
  return (
    <>
      <Menu.Divider />
      <Menu.LabelText>Test persona (dev only)</Menu.LabelText>
      <Menu.Group>
        <Menu.Item
          label="Off: real preferences"
          onPress={() => setActive(undefined)}>
          <Menu.ItemText>Off: real preferences</Menu.ItemText>
          <Menu.ItemRadio selected={!id} />
        </Menu.Item>
        {PERSONAS.map(p => (
          <Menu.Item key={p.id} label={p.label} onPress={() => setActive(p.id)}>
            <Menu.ItemText>{p.label}</Menu.ItemText>
            <Menu.ItemRadio selected={id === p.id} />
          </Menu.Item>
        ))}
      </Menu.Group>
    </>
  )
}
