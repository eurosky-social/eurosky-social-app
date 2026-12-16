import {View} from 'react-native'

import {atoms as a, web} from '#/alf'
import {useNewsSurfaces} from '#/components/news/surfaces'

/** The page shown for the moment it takes to ask the account. */
export function FirstRunWait() {
  const surfaces = useNewsSurfaces()
  return (
    <View
      testID="newsFirstRunWait"
      style={[
        a.flex_1,
        {backgroundColor: surfaces.page},
        web({minHeight: '100vh'}),
      ]}
    />
  )
}
