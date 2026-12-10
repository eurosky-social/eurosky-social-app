import {useMemo} from 'react'
import {Client} from '@atproto/lex'
import {interpretLabelValueDefinitions} from '@bsky/sdk/moderation'

import {TOPIC_LABELER_DIDS} from '#/lib/constants'
import {isNonConfigurableModerationAuthority} from '#/state/session/additional-moderation-authorities'
import {useLabelersDetailedInfoQuery} from '../labeler'
import {usePreferencesQuery} from './index'

export function useMyLabelersQuery({
  excludeNonConfigurableLabelers = false,
}: {
  excludeNonConfigurableLabelers?: boolean
} = {}) {
  const prefs = usePreferencesQuery()
  let dids = Array.from(
    new Set(
      (Client.appLabelers as readonly string[]).concat(
        prefs.data?.moderationPrefs.labelers.map(l => l.did) || [],
      ),
    ),
  )
  if (excludeNonConfigurableLabelers) {
    dids = dids.filter(did => !isNonConfigurableModerationAuthority(did))
  }
  const labelers = useLabelersDetailedInfoQuery({dids})
  const isLoading = prefs.isLoading || labelers.isLoading
  const error = prefs.error || labelers.error
  return useMemo(() => {
    return {
      isLoading,
      error,
      data: labelers.data,
      refetch: labelers.refetch,
    }
  }, [labelers, isLoading, error])
}

export function useLabelDefinitionsQuery() {
  const labelers = useMyLabelersQuery()
  /*
   * Topic labelers are described even when the viewer does not subscribe to
   * them, since some surfaces (the news section) apply them by default. Their
   * definitions only name and describe labels; whether one applies is still
   * up to the moderation settings.
   */
  const topicLabelers = useLabelersDetailedInfoQuery({
    dids: [...TOPIC_LABELER_DIDS],
  })
  return useMemo(() => {
    const all = [...(labelers.data || [])]
    for (const labeler of topicLabelers.data || []) {
      if (!all.some(l => l.creator.did === labeler.creator.did)) {
        all.push(labeler)
      }
    }
    return {
      labelDefs: Object.fromEntries(
        all.map(labeler => [
          labeler.creator.did,
          interpretLabelValueDefinitions(labeler),
        ]),
      ),
      labelers: all,
    }
  }, [labelers, topicLabelers.data])
}
