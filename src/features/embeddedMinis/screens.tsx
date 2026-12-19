import {type MessageDescriptor} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {JOURNEYS_ENABLED, WEATHER_ENABLED} from './config'
import {JourneysScreen, WeatherScreen} from './EmbeddedMiniScreen'

type ScreenProps = {
  name: 'Journeys' | 'Weather'
  getComponent: () => React.ComponentType<never>
  options: {title: string}
}

/**
 * The navigator's screens for the embedded minis, only those switched on
 * (`config.ts`). A build without them has neither the screen nor its path,
 * as if the code were not there.
 */
export function embeddedMiniScreens(
  /** Any of the app's stacks: each has both screens in its params. */
  Stack: {Screen: unknown},
  title: (page: MessageDescriptor) => string,
) {
  const StackScreen = Stack.Screen as React.ComponentType<ScreenProps>
  return (
    <>
      {JOURNEYS_ENABLED && (
        <StackScreen
          name="Journeys"
          getComponent={() => JourneysScreen}
          options={{title: title(msg`Journeys`)}}
        />
      )}
      {WEATHER_ENABLED && (
        <StackScreen
          name="Weather"
          getComponent={() => WeatherScreen}
          options={{title: title(msg`Weather`)}}
        />
      )}
    </>
  )
}
