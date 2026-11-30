import {Pressable, View} from 'react-native'
import Animated, {useAnimatedStyle} from 'react-native-reanimated'
import {useLingui} from '@lingui/react/macro'

import {useShellLayout} from '#/state/shell/shell-layout'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import {Pause_Filled_Corner0_Rounded as PauseIcon} from '#/components/icons/Pause'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {fraction} from '../format'
import {EpisodeCommentsButton} from '../moments/EpisodeCommentsButton'
import {togglePlayback, usePlayer} from '../player/store'
import {Artwork} from './Artwork'
import {NowPlayingDialog} from './NowPlayingDialog'

/** Space kept clear on the right of a phone screen for the compose button. */
const COMPOSE_BUTTON_ROOM = 84
const GAP = 8

/**
 * The bar that stays on screen while an episode is loaded, wherever the
 * listener is in mu. It floats just above the tab bar on phones and at the
 * foot of the page on wider screens. Tapping it opens the full player.
 */
export function MiniPlayer() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const {footerHeight} = useShellLayout()
  const control = useDialogControl()
  const player = usePlayer()
  const {track} = player

  // The shell measures the tab bar into footerHeight; zero where there is none.
  const animatedStyle = useAnimatedStyle(() => ({
    bottom: footerHeight.value + GAP,
  }))

  if (!track) return <NowPlayingDialog control={control} />

  const duration = player.duration || track.duration || 0

  return (
    <>
      <Animated.View
        testID="podcastMiniPlayer"
        pointerEvents="box-none"
        style={[
          a.align_center,
          {
            // 'fixed' is web-only; the cast keeps the RN style type happy.
            position: (IS_WEB ? 'fixed' : 'absolute') as 'absolute',
            left: GAP,
            right: gtMobile ? GAP : COMPOSE_BUTTON_ROOM,
          },
          animatedStyle,
        ]}>
        <View
          style={[
            a.w_full,
            a.flex_row,
            a.align_center,
            a.gap_sm,
            a.overflow_hidden,
            a.rounded_md,
            a.border,
            t.atoms.bg,
            t.atoms.border_contrast_low,
            t.atoms.shadow_md,
            {maxWidth: 440, padding: 6, paddingRight: 8},
            web({cursor: 'pointer'}),
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={l`Open the player: ${track.title}`}
            accessibilityHint=""
            onPress={() => control.open()}
            style={[a.flex_1, a.flex_row, a.align_center, a.gap_sm]}>
            <Artwork
              uri={track.imageUrl || track.showImageUrl}
              size={40}
              radius={6}
            />
            <View style={[a.flex_1]}>
              <Text
                emoji
                numberOfLines={1}
                style={[a.text_sm, a.font_semi_bold, a.leading_snug]}>
                {track.title}
              </Text>
              <Text
                emoji
                numberOfLines={1}
                style={[
                  a.text_xs,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                {player.status === 'error'
                  ? l`Could not be played`
                  : track.showTitle}
              </Text>
            </View>
          </Pressable>
          <EpisodeCommentsButton track={track} />
          <Button
            label={player.isPlaying ? l`Pause` : l`Play`}
            size="small"
            color="primary"
            shape="round"
            onPress={togglePlayback}>
            <ButtonIcon icon={player.isPlaying ? PauseIcon : PlayIcon} />
          </Button>
          <View
            pointerEvents="none"
            style={[
              a.absolute,
              t.atoms.bg_contrast_100,
              {left: 0, right: 0, bottom: 0, height: 2},
            ]}>
            <View
              style={[
                a.h_full,
                {
                  width: `${fraction(player.position, duration) * 100}%`,
                  backgroundColor: t.palette.primary_500,
                },
              ]}
            />
          </View>
        </View>
      </Animated.View>
      <NowPlayingDialog control={control} />
    </>
  )
}
