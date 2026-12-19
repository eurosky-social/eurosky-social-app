import {useState} from 'react'
import {type StyleProp, View, type ViewStyle} from 'react-native'
import {Image} from 'expo-image'
import {moderateProfile} from '@bsky/sdk/moderation'

import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Window_Stroke2_Corner2_Rounded as PlaceholderIcon} from '#/components/icons/Window'
import {type TileAuthor} from '../author'
import {useSvgIconQuery} from '../icon'
import {tileIcon, type TileIconSource} from '../manifest'
import {type TileRecord} from '../resolve'

/**
 * A tile's icon, as an app icon: a rounded square, from the manifest's
 * `icons`. A tile that declares none goes by its author's avatar, cut to the
 * same shape (and blurred or left out as moderation says, like any avatar);
 * with no avatar either, a plain square with the generic tile mark on it.
 * The same goes for an icon that is declared but cannot be shown.
 *
 * An SVG icon is drawn as an image from a `data:` URI of its bytes, which
 * is what lets it show whatever type its blob is served under, and never
 * runs anything in it (`../icon.ts`).
 */
export function TileIcon({
  record,
  saved,
  author,
  loading = false,
  size = 64,
  style,
}: {
  /** The tile's record, once known. */
  record?: TileRecord
  /** The icon it had before, shown until the record is known (`../looks.ts`). */
  saved?: TileIconSource
  /** The tile's author, once known: their avatar stands in for a missing icon. */
  author?: TileAuthor
  /**
   * The record is still on its way: the square stays empty, so that an
   * avatar does not flash where the tile's own icon is about to be.
   */
  loading?: boolean
  size?: number
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  const moderationOpts = useModerationOpts()
  const icon = record
    ? tileIcon(record.manifest, record.pds, record.did)
    : saved
  const svg = useSvgIconQuery(icon?.svg ? icon.url : undefined)
  const uri = icon?.svg ? svg.data : icon?.url
  // The icon that would not draw, so that the next one gets its chance.
  const [broken, setBroken] = useState<string | undefined>()
  const shown = uri && uri !== broken ? uri : undefined
  // An SVG still being fetched: the square stays empty, as while loading.
  const pending = loading || (!!icon?.svg && svg.isLoading)
  const avatar = author?.profile.avatar
  const moderation =
    author && moderationOpts
      ? moderateProfile(author.profile, moderationOpts)
      : undefined
  return (
    <View
      style={[
        a.align_center,
        a.justify_center,
        a.overflow_hidden,
        a.border,
        t.atoms.bg_contrast_25,
        t.atoms.border_contrast_low,
        {width: size, height: size, borderRadius: Math.round(size * 0.22)},
        style,
      ]}>
      {shown ? (
        <Image
          source={{uri: shown}}
          style={{width: size, height: size}}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          onError={() => setBroken(shown)}
        />
      ) : pending ? null : avatar ? (
        <UserAvatar
          type="user"
          shape="square"
          size={size}
          avatar={avatar}
          moderation={moderation?.ui('avatar')}
          noBorder
        />
      ) : (
        <PlaceholderIcon
          width={Math.round(size * 0.5)}
          style={t.atoms.text_contrast_medium}
        />
      )}
    </View>
  )
}
