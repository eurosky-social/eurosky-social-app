import {useLingui} from '@lingui/react/macro'

import {useHaptics} from '#/lib/haptics'
import {logger} from '#/logger'
import {
  useAddSavedFeedsMutation,
  usePreferencesQuery,
  useRemoveFeedMutation,
  useUpdateSavedFeedsMutation,
} from '#/state/queries/preferences'
import {useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {
  Pin_Filled_Corner0_Rounded as PinFilledIcon,
  Pin_Stroke2_Corner0_Rounded as PinIcon,
} from '#/components/icons/Pin'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as XIcon} from '#/components/icons/Times'
import {Trash_Stroke2_Corner0_Rounded as TrashIcon} from '#/components/icons/Trash'
import * as Menu from '#/components/Menu'
import * as Toast from '#/components/Toast'
import {useAnalytics} from '#/analytics'

/**
 * The topic page's pin, once the topic's feed is published: the topic page
 * stands for its feed, so it pins the feed to Home as the feed's own page
 * does. Not pinned, one tap pins it (saving it too); pinned, a menu unpins it
 * or removes it from the viewer's feeds. For a signed-in viewer only.
 */
export function TopicFeedPin({
  feed,
}: {
  /** The topic's feed: its at-uri and the topic's name. */
  feed: {uri: string; displayName: string}
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const ax = useAnalytics()
  const haptics = useHaptics()
  const {data: preferences} = usePreferencesQuery()
  const {mutateAsync: addSavedFeeds, isPending: isAddPending} =
    useAddSavedFeedsMutation()
  const {mutateAsync: removeFeed, isPending: isRemovePending} =
    useRemoveFeedMutation()
  const {mutateAsync: updateSavedFeeds, isPending: isUpdatePending} =
    useUpdateSavedFeedsMutation()

  const isPending = isAddPending || isRemovePending || isUpdatePending
  const savedFeedConfig = preferences?.savedFeeds?.find(
    f => f.value === feed.uri,
  )
  const isSaved = Boolean(savedFeedConfig)
  const isPinned = Boolean(savedFeedConfig?.pinned)

  const onTogglePinned = async () => {
    try {
      haptics.confirm()
      if (savedFeedConfig) {
        const pinned = !savedFeedConfig.pinned
        await updateSavedFeeds([{...savedFeedConfig, pinned}])
        if (pinned) {
          Toast.show(l`Pinned ${feed.displayName} to Home`)
          ax.metric('feed:pin', {feedUrl: feed.uri})
        } else {
          Toast.show(l`Unpinned ${feed.displayName} from Home`)
          ax.metric('feed:unpin', {feedUrl: feed.uri})
        }
      } else {
        await addSavedFeeds([{type: 'feed', value: feed.uri, pinned: true}])
        Toast.show(l`Pinned ${feed.displayName} to Home`)
        ax.metric('feed:pin', {feedUrl: feed.uri})
      }
    } catch (e) {
      Toast.show(l`There was an issue contacting the server`, {type: 'error'})
      logger.error('Failed to toggle pinned topic feed', {message: e})
    }
  }

  const onToggleSaved = async () => {
    try {
      haptics.confirm()
      if (savedFeedConfig) {
        await removeFeed(savedFeedConfig)
        Toast.show(l`Removed from your feeds`)
        ax.metric('feed:unsave', {feedUrl: feed.uri})
      } else {
        await addSavedFeeds([{type: 'feed', value: feed.uri, pinned: false}])
        Toast.show(l`Saved to your feeds`)
        ax.metric('feed:save', {feedUrl: feed.uri})
      }
    } catch (e) {
      Toast.show(
        l`There was an issue updating your feeds, please check your internet connection and try again.`,
        {type: 'error'},
      )
      logger.error('Failed to update topic feed', {message: e})
    }
  }

  if (!isPinned) {
    return (
      <Button
        testID="topicFeedPin"
        label={l`Pin to Home`}
        size="small"
        variant="ghost"
        shape="square"
        color="secondary"
        disabled={isPending}
        onPress={() => void onTogglePinned()}>
        <ButtonIcon icon={PinIcon} size="lg" />
      </Button>
    )
  }

  return (
    <Menu.Root>
      <Menu.Trigger label={l`Open feed options menu`}>
        {({props}) => (
          <Button
            {...props}
            testID="topicFeedPinned"
            label={l`Open feed options menu`}
            size="small"
            variant="ghost"
            shape="square"
            color="secondary">
            <PinFilledIcon size="lg" fill={t.palette.primary_500} />
          </Button>
        )}
      </Menu.Trigger>
      <Menu.Outer>
        <Menu.Item
          disabled={isPending}
          label={l`Unpin from home`}
          onPress={() => void onTogglePinned()}>
          <Menu.ItemText>{l`Unpin from home`}</Menu.ItemText>
          <Menu.ItemIcon icon={XIcon} position="right" />
        </Menu.Item>
        <Menu.Item
          disabled={isPending}
          label={isSaved ? l`Remove from my feeds` : l`Save to my feeds`}
          onPress={() => void onToggleSaved()}>
          <Menu.ItemText>
            {isSaved ? l`Remove from my feeds` : l`Save to my feeds`}
          </Menu.ItemText>
          <Menu.ItemIcon
            icon={isSaved ? TrashIcon : PlusIcon}
            position="right"
          />
        </Menu.Item>
      </Menu.Outer>
    </Menu.Root>
  )
}
