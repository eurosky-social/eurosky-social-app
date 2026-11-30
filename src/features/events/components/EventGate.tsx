import {
  moderateProfile,
  type ModerationDecision,
  type ModerationOpts,
} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {useModerationCauseDescription} from '#/lib/moderation/useModerationCauseDescription'
import {type NavigationProp} from '#/lib/routes/types'
import {cleanError, isNetworkError} from '#/lib/strings/errors'
import {isInvalidHandle} from '#/lib/strings/handles'
import {getErrorStatus} from '#/lib/xrpc-error'
import {useProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {atoms as a} from '#/alf'
import {Error} from '#/components/Error'
import {ListMaybePlaceholder} from '#/components/Lists'
import {ScreenHider} from '#/components/moderation/ScreenHider'
import {type app} from '#/lexicons'
import {toEventRefFromRoute} from '../links'
import {getEventScreenModeration} from '../moderation'
import {useEventByRefQuery} from '../queries'
import {type ParsedEvent, parseEvent} from '../record'
import {type EventData} from '../types'

export type LoadedEvent = {
  event: EventData
  parsed: ParsedEvent
  /** The host's profile from the AppView, with the viewer's relationship. */
  host: app.bsky.actor.defs.ProfileViewDetailed
  /** Moderation of the host's account for this viewer. */
  moderation: ModerationDecision
  /** Reloads the event and its host. */
  refetch: () => Promise<unknown>
}

/**
 * Loads an event and its host, and decides whether the viewer may see it. An
 * event is shown like any other content of its host: not at all across a
 * block, behind a warning when the host's account is labelled, and as
 * unavailable when the AppView no longer serves the account (deactivated or
 * taken down). Renders the loading, not-found and error states itself, and
 * `children` once the event can be shown.
 */
export function EventGate({
  /** The route's `name` and `rkey` params, still percent-encoded. */
  actor,
  rkey,
  header,
  children,
}: {
  actor: string
  rkey: string
  /** Shown above every state but the loaded one, which renders its own. */
  header: React.ReactNode
  children: (loaded: LoadedEvent) => React.ReactNode
}) {
  const {t: l} = useLingui()
  const moderationOpts = useModerationOpts()
  // Route params are untrusted: they end up in an AT-URI.
  const ref = toEventRefFromRoute(actor, rkey)
  const {
    data: event,
    error: eventError,
    resolveError,
    did,
    refetch: refetchEvent,
  } = useEventByRefQuery(ref)
  const {
    data: host,
    error: hostError,
    refetch: refetchHost,
  } = useProfileQuery({did})
  const parsed = event ? parseEvent(event.value) : undefined

  const isNotFound =
    !ref ||
    eventError?.name === 'EventNotFoundError' ||
    (!!resolveError && !isNetworkError(resolveError)) ||
    (!!event && !parsed)
  // The AppView answers 400 for accounts it doesn't serve.
  const isHostUnavailable = getErrorStatus(hostError) === 400
  const error = resolveError ?? eventError ?? hostError
  const refetch = () => Promise.all([refetchEvent(), refetchHost()])

  if (isNotFound || isHostUnavailable) {
    return (
      <>
        {header}
        <Error
          title={l`Event not found`}
          message={
            isNotFound
              ? l`This event may have been deleted.`
              : l`The account hosting this event isn’t available.`
          }
        />
      </>
    )
  }

  if (!event || !parsed || !host || !moderationOpts) {
    return (
      <>
        {header}
        <ListMaybePlaceholder
          isLoading={!error}
          isError={!!error}
          errorMessage={cleanError(error)}
          onRetry={refetch}
          sideBorders={false}
        />
      </>
    )
  }

  return (
    <EventGateLoaded
      event={event}
      parsed={parsed}
      host={host}
      moderationOpts={moderationOpts}
      refetch={refetch}
      header={header}>
      {children}
    </EventGateLoaded>
  )
}

function EventGateLoaded({
  event,
  parsed,
  host: hostUnshadowed,
  moderationOpts,
  refetch,
  header,
  children,
}: Omit<LoadedEvent, 'moderation'> & {
  moderationOpts: ModerationOpts
  header: React.ReactNode
  children: (loaded: LoadedEvent) => React.ReactNode
}) {
  const {t: l} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  // Shadowed, so blocking or unblocking the host elsewhere applies here.
  const host = useProfileShadow(hostUnshadowed)
  const moderation = moderateProfile(host, moderationOpts)
  const blockCause = moderation.blockCause
  const block = useModerationCauseDescription(blockCause)

  if (blockCause) {
    return (
      <>
        {header}
        <Error
          title={block.name}
          message={block.description}
          secondaryAction={{
            label: l`View profile`,
            onPress: () => {
              navigation.navigate('Profile', {
                name: isInvalidHandle(host.handle) ? host.did : host.handle,
              })
            },
          }}
        />
      </>
    )
  }

  const {gate} = getEventScreenModeration(moderation)
  return (
    <ScreenHider
      style={[a.flex_1]}
      screenDescription={l({
        message: 'event',
        comment:
          'Used in “This event has been flagged: …”, shown instead of an event whose host has a moderation label',
      })}
      modui={gate}>
      {children({event, parsed, host, moderation, refetch})}
    </ScreenHider>
  )
}
