/**
 * Embedded minis: web apps of ours that this app shows as screens of its
 * own, under its own header, in a frame on the web and in a WebView on a
 * phone (`EmbeddedMiniScreen.tsx`).
 *
 * Each is a website on an address of its own (the mu-journeys and
 * mu-weather projects). The addresses are fixed here and opened exactly as
 * written: nothing about the person (handle, DID, token, parameter) is ever
 * added, which both of them promise on screen.
 *
 * Unpacked is not one of them. It sends the person to their account
 * provider to sign in, and a provider's sign-in page refuses to be shown in
 * a frame, so it stays a website that is opened (`features/tiles/official`).
 */
export type EmbeddedMini = {
  /** Where it lives: an https address of ours, with nothing after the host. */
  url: `https://${string}`
  /**
   * Whether it has a button that asks the browser where the person is. A
   * page in a frame may only ask if the frame says so. The browser still
   * asks the person, and this app never learns the answer. On the web only:
   * in the WebView the button says that it cannot ask.
   */
  asksLocation?: boolean
}

export type EmbeddedMiniId = 'journeys' | 'weather'

export const EMBEDDED_MINIS: Record<EmbeddedMiniId, EmbeddedMini> = {
  journeys: {url: 'https://journeys.mu.social'},
  weather: {url: 'https://weather.mu.social', asksLocation: true},
}

const NAMED: readonly string[] = String(
  process.env.EXPO_PUBLIC_HOSTED_MINIS ?? '',
)
  .split(',')
  .map(id => id.trim())

/**
 * Build-time switch: an embedded mini is on when `EXPO_PUBLIC_HOSTED_MINIS`
 * names it (`journeys,unpacked,weather`), the setting that lists all of our
 * web apps in the Minis tab. Off, its screen is not there and the tab does
 * not list it.
 */
export function embeddedMiniEnabled(id: EmbeddedMiniId): boolean {
  return NAMED.includes(id)
}

/** The embedded mini an id names, if it names one this build has. */
export function embeddedMiniOf(id: string): EmbeddedMini | undefined {
  if (id !== 'journeys' && id !== 'weather') return undefined
  return embeddedMiniEnabled(id) ? EMBEDDED_MINIS[id] : undefined
}

export const JOURNEYS_ENABLED: boolean = embeddedMiniEnabled('journeys')
export const WEATHER_ENABLED: boolean = embeddedMiniEnabled('weather')
