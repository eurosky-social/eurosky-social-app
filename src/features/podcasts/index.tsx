import {useEffect} from 'react'
import {AppState} from 'react-native'

import {usePdsClient, useSession} from '#/state/session'
import {MiniPlayer} from './components/MiniPlayer'
import {PODCASTS_ENABLED} from './config'
import {setLibraryScope, subscribeLibrary} from './library'
import {startMomentsBridge} from './moments/bridge'
import {restorePlayer} from './player/store'
import {hasUnsyncedChanges, syncPodcastsQuietly} from './sync'

/** Wait this long after a change, so a burst of them is one write. */
const SYNC_DELAY = 2e3
/** Coming back to the app looks for other devices' changes this often. */
const SYNC_ON_RETURN_EVERY = 60e3
/**
 * After a failed sync, wait this long instead. The library changes every ten
 * seconds while an episode plays, and offline each change would try again.
 */
const SYNC_RETRY_DELAY = 60e3

/**
 * The podcast player's presence in the app shell: it keeps the library
 * pointed at the signed-in account, keeps followed shows and settings in step
 * with that account, brings back the episode from the last session, and draws
 * the mini-player over every screen. Renders nothing
 * unless the build enables podcasts.
 */
export function PodcastPlayer() {
  if (!PODCASTS_ENABLED) return null
  return <PodcastPlayerInner />
}

function PodcastPlayerInner() {
  const {currentAccount} = useSession()
  const did = currentAccount?.did

  const pdsClient = usePdsClient()

  useEffect(() => {
    setLibraryScope(did)
    restorePlayer()
    startMomentsBridge()
  }, [did])

  // After the effect above, so the library is this account's when it runs.
  useEffect(() => {
    if (!did) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastSync = 0
    let failed = false
    const sync = () => {
      timer = undefined
      lastSync = Date.now()
      void syncPodcastsQuietly(pdsClient, did).then(ok => {
        failed = !ok
      })
    }
    sync()

    const unsubscribe = subscribeLibrary(() => {
      if (!hasUnsyncedChanges()) return
      // A retry already waiting is left to run at its own time.
      if (failed && timer) return
      clearTimeout(timer)
      timer = setTimeout(sync, failed ? SYNC_RETRY_DELAY : SYNC_DELAY)
    })
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - lastSync > SYNC_ON_RETURN_EVERY) {
        sync()
      }
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
      appState.remove()
    }
  }, [did, pdsClient])

  return <MiniPlayer />
}
