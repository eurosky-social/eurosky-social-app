import {View} from 'react-native'

import {type OwnTouchesViewProps} from './types'

export default function OwnTouchesView({children, style}: OwnTouchesViewProps) {
  return <View style={style}>{children}</View>
}
