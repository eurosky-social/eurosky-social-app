import {type GestureResponderEvent, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useHaptics} from '#/lib/haptics'
import {useRequireAuth, useSession} from '#/state/session'
import {atoms as a} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowRotateClockwise_Stroke2_Corner0_Rounded as RetryIcon} from '#/components/icons/Arrow'
import {CircleCheck_Stroke2_Corner0_Rounded as GoingIcon} from '#/components/icons/Circle'
import {Star_Stroke2_Corner0_Rounded as InterestedIcon} from '#/components/icons/Star'
import {useEventRsvpMutation, useViewerEventRsvp} from '../queries'
import {getNextRsvpStatus, RSVP_GOING, RSVP_INTERESTED} from '../rsvp'
import {type EventRecord, type RsvpStatus} from '../types'

/**
 * “Going” and “Interested” toggles showing the viewer's RSVP. Pressing the
 * active one removes it. Signed-out viewers are asked to sign in. When the
 * viewer's RSVPs fail to load, the toggles stay off and a retry shows.
 */
export function EventRsvpButtons({
  event,
  size = 'small',
}: {
  event: Pick<EventRecord, 'uri' | 'cid'>
  size?: 'small' | 'large'
}) {
  const {t: l} = useLingui()
  const haptics = useHaptics()
  const requireAuth = useRequireAuth()
  const {hasSession} = useSession()
  const {
    data: viewerRsvp,
    isSuccess,
    isError,
    isRefetching,
    refetch,
  } = useViewerEventRsvp(event.uri)
  const {mutate} = useEventRsvpMutation(event.uri)
  const status = viewerRsvp?.status
  /*
   * Not until the viewer's RSVPs have loaded: a press would add a second
   * record beside one they may already have. Presses while a write is under
   * way are queued behind it.
   */
  const disabled = hasSession && !isSuccess
  const canRetry = hasSession && isError

  const onRetry = (e: GestureResponderEvent) => {
    e.preventDefault()
    e.stopPropagation()
    void refetch()
  }

  const onPress = (e: GestureResponderEvent, pressed: RsvpStatus) => {
    // Don't let the press reach a surrounding link.
    e.preventDefault()
    e.stopPropagation()
    requireAuth(() => {
      haptics.tap()
      mutate({
        event,
        prev: viewerRsvp,
        next: getNextRsvpStatus(status, pressed),
      })
    })
  }

  const isGoing = status === RSVP_GOING
  const isInterested = status === RSVP_INTERESTED

  return (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <Button
        label={isGoing ? l`Going. Press to remove your RSVP` : l`Going`}
        size={size}
        color={isGoing ? 'primary' : 'secondary'}
        disabled={disabled}
        aria-selected={isGoing}
        onPress={e => onPress(e, RSVP_GOING)}
        testID="eventGoingBtn">
        <ButtonIcon icon={GoingIcon} />
        <ButtonText>
          <Trans comment="Button to RSVP that you are going to an event">
            Going
          </Trans>
        </ButtonText>
      </Button>
      <Button
        label={
          isInterested
            ? l`Interested. Press to remove your RSVP`
            : l`Interested`
        }
        size={size}
        color={isInterested ? 'primary' : 'secondary'}
        disabled={disabled}
        aria-selected={isInterested}
        onPress={e => onPress(e, RSVP_INTERESTED)}
        testID="eventInterestedBtn">
        <ButtonIcon icon={InterestedIcon} />
        <ButtonText>
          <Trans comment="Button to RSVP that you are interested in an event">
            Interested
          </Trans>
        </ButtonText>
      </Button>
      {canRetry && (
        <Button
          label={l`Couldn’t load your RSVP. Try again`}
          size={size}
          shape="round"
          color="secondary"
          disabled={isRefetching}
          onPress={onRetry}
          testID="eventRsvpRetryBtn">
          <ButtonIcon icon={RetryIcon} />
        </Button>
      )}
    </View>
  )
}
