import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {MusicNote_Stroke2_Corner0_Rounded as AudioIcon} from '#/components/icons/MusicNote'
import {Play_Filled_Corner2_Rounded as PlayIcon} from '#/components/icons/Play'
import {CardSurface} from '#/components/news/CardSurface'
import {Text} from '#/components/Typography'
/*
 * HOOK(podcasts, EUR-776): swap the sample type for the episode type; a press
 * should open the episode or a player, not a search.
 */
import {type SampleEpisode} from '../sample'

/**
 * A podcast episode as one button: square artwork in the show's colour,
 * then the show, the episode and its length. Distinct from story and video
 * cards. Sample data until EUR-776, so it leads to a search for the show.
 */
export function AudioCard({episode}: {episode: SampleEpisode}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const light = t.scheme === 'light'
  const tile = `hsl(${episode.hue}, ${light ? 45 : 35}%, ${light ? 88 : 24}%)`
  const ink = `hsl(${episode.hue}, 55%, ${light ? 30 : 80}%)`
  return (
    <CardSurface
      href={`/search?q=${encodeURIComponent(episode.show)}`}
      label={`${episode.title} – ${episode.show}`}
      testID={`audioCard-${episode.key}`}>
      {() => (
        <View style={[a.flex_grow]}>
          <View
            style={[
              a.w_full,
              a.justify_between,
              {aspectRatio: 16 / 9, backgroundColor: tile, padding: 16},
            ]}>
            <AudioIcon size="lg" style={{color: ink}} />
            <View style={[a.flex_row, a.align_end, a.justify_between]}>
              <Text
                numberOfLines={2}
                style={[
                  a.flex_1,
                  {color: ink, fontWeight: '800', fontSize: 22, lineHeight: 25},
                ]}>
                {episode.show}
              </Text>
              <View
                style={[
                  a.rounded_full,
                  a.align_center,
                  a.justify_center,
                  {width: 40, height: 40, backgroundColor: ink},
                ]}>
                <PlayIcon size="sm" style={{color: tile}} />
              </View>
            </View>
          </View>
          <View style={[a.p_lg, a.gap_xs]}>
            <Text
              numberOfLines={3}
              style={[a.text_md, a.font_bold, a.leading_tight, t.atoms.text]}>
              {episode.title}
            </Text>
            <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
              {l`Podcast · ${episode.minutes} min`}
            </Text>
          </View>
        </View>
      )}
    </CardSurface>
  )
}
