import {type EmbeddedMini} from './config'

/**
 * Embedded minis are web only (`config.ts`): a native build never shows
 * their screens, so it has no frame for them either.
 */
export function EmbeddedFrame(_props: {
  mini: EmbeddedMini
  title: string
  height: string
  onLoad: () => void
  onError: () => void
}): React.ReactNode {
  return null
}
