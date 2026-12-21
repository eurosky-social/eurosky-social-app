import {useLingui} from '@lingui/react/macro'

import {type TileCategory} from './curation'

/**
 * A category's name. The ones the app knows by their id are translated;
 * any other goes by the name its curation record gives it, in English.
 */
export function useCategoryName(): (category: TileCategory) => string {
  const {t: l} = useLingui()
  return category => {
    switch (category.id) {
      case 'games':
        return l({message: 'Games', context: 'category of minis'})
      case 'entertainment':
        return l({message: 'Entertainment', context: 'category of minis'})
      case 'music-art':
        return l({message: 'Music and art', context: 'category of minis'})
      case 'tools':
        return l({message: 'Tools', context: 'category of minis'})
      case 'learn':
        return l({message: 'Learn', context: 'category of minis'})
      default:
        return category.name
    }
  }
}
