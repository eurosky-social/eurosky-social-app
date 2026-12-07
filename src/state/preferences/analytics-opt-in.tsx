import {createContext, useContext, useEffect, useState} from 'react'

import * as persisted from '#/state/persisted'

type StateContext = string[]
type SetContext = (did: string, optedIn: boolean) => void

const stateContext = createContext<StateContext>(
  persisted.defaults.analyticsOptInDids ?? [],
)
stateContext.displayName = 'AnalyticsOptInStateContext'
const setContext = createContext<SetContext>(() => {})
setContext.displayName = 'AnalyticsOptInSetContext'

/**
 * Per-account consent to identified product analytics, stored on the device.
 * Consent belongs to an account rather than the device, so switching to an
 * account that did not opt in goes back to anonymous tracking.
 */
export function Provider({children}: {children: React.ReactNode}) {
  const [state, setState] = useState<string[]>(
    () => persisted.get('analyticsOptInDids') ?? [],
  )

  const set = (did: string, optedIn: boolean) => {
    const current = persisted.get('analyticsOptInDids') ?? []
    const next = optedIn
      ? Array.from(new Set([...current, did]))
      : current.filter(d => d !== did)
    setState(next)
    void persisted.write('analyticsOptInDids', next)
  }

  useEffect(() => {
    return persisted.onUpdate('analyticsOptInDids', next => {
      setState(next ?? [])
    })
  }, [])

  return (
    <stateContext.Provider value={state}>
      <setContext.Provider value={set}>{children}</setContext.Provider>
    </stateContext.Provider>
  )
}

/** Whether the given account opted in to identified product analytics. */
export function useAnalyticsOptIn(did: string | undefined) {
  const dids = useContext(stateContext)
  return did ? dids.includes(did) : false
}

export const useSetAnalyticsOptIn = () => useContext(setContext)
