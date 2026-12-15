import {useLingui} from '@lingui/react/macro'

import {regionName} from '#/features/stories/components/StoryStats'
import {type WatchShelfId} from './plan'

/** Each Watch shelf's title, also its See all page's title. */
export function useShelfTitle() {
  const {t: l, i18n} = useLingui()
  return (id: WatchShelfId, home?: string) => {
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
        return home
          ? l({
              message: `From ${regionName(home, i18n.locale)}`,
              comment: 'Watch shelf: videos from publications in a country',
            })
          : l({message: 'From your places', context: 'Watch shelf: videos'})
      case 'latest':
        return l({message: 'Latest', context: 'Watch shelf: newest videos'})
    }
  }
}
