import {View} from 'react-native'
import {
  requireNativeViewManager,
  requireOptionalNativeModule,
} from 'expo-modules-core'

import {type OwnTouchesViewProps} from './types'

/*
 * An app built before the view was added can still be given this code by an
 * over-the-air update. It then gets a plain view.
 */
const NativeView: React.ComponentType<OwnTouchesViewProps> =
  requireOptionalNativeModule('ExpoBlueskyOwnTouchesView')
    ? requireNativeViewManager('ExpoBlueskyOwnTouchesView')
    : View

export default function OwnTouchesView({children, style}: OwnTouchesViewProps) {
  return <NativeView style={style}>{children}</NativeView>
}
