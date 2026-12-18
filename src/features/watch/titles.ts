import {useLingui} from '@lingui/react/macro'

import {usePlaceNames} from '#/features/newsPreferences/names'
import {type WatchShelfId} from './plan'

/**
 * Each Watch shelf's title, also its See all page's title. `place` is the
 * one place the reader follows, when there is one.
 */
export function useShelfTitle() {
  const {t: l} = useLingui()
  const {placeName} = usePlaceNames()
  return (id: WatchShelfId, place?: string) => {
    switch (id) {
      case 'trending':
        return l({message: 'Trending', context: 'Watch shelf: videos'})
      case 'publications':
        return l({
          message: 'From publications you follow',
          context: 'Watch shelf: videos',
        })
      case 'shorts':
        return l({message: 'Shorts', context: 'Watch shelf: vertical videos'})
      case 'place':
        return place
          ? l({
              message: `From ${placeName(place)}`,
              comment: 'Watch shelf: videos from publications in a place',
            })
          : l({message: 'From your places', context: 'Watch shelf: videos'})
      case 'latest':
        return l({message: 'Latest', context: 'Watch shelf: newest videos'})
    }
  }
}
