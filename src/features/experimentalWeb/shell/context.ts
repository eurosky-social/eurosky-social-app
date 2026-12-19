import {createContext, useContext} from 'react'

/**
 * EUROSKY: whether the shell is the tabbed one (`./tabs`). It is kept in a
 * context of its own, which `TabbedShellProvider` fills in from the
 * session, so that what reads it - the layout components every screen is
 * built from among them - does not take the session's code along.
 */
export const TabbedShellContext = createContext(false)
TabbedShellContext.displayName = 'TabbedShellContext'

/**
 * Whether the shell is the one with the top bar and its tabs: in the
 * experimental web build, signed in, at every width. Anywhere else the shell
 * is the one every build has.
 */
export function useTabbedShell(): boolean {
  return useContext(TabbedShellContext)
}
