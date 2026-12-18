import {deviceLocales} from '#/locale/deviceLocales'
import {type DeviceSignals} from '../types'

/** What the device says about language and place, without any prompt. */
export function getDeviceSignals(): DeviceSignals {
  let timeZone: string | undefined
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    timeZone = undefined
  }
  return {
    languageTags: deviceLocales.map(locale => locale.languageTag),
    regionCodes: deviceLocales
      .map(locale => locale.regionCode)
      .filter((code): code is string => !!code),
    timeZone,
  }
}
