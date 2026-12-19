import {useSession} from '#/state/session'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {TabbedShellContext} from './context'

/**
 * EUROSKY: says whether the shell is the tabbed one to everything under it
 * (`useTabbedShell`): in the experimental web build, to someone signed in.
 * It goes inside the session's own provider.
 */
export function TabbedShellProvider({children}: {children: React.ReactNode}) {
  const {hasSession} = useSession()
  return (
    <TabbedShellContext.Provider value={EXPERIMENTAL_WEB_ENABLED && hasSession}>
      {children}
    </TabbedShellContext.Provider>
  )
}
