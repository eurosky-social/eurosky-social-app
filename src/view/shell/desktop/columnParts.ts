import {device, useStorage} from '#/storage'

/** The parts of the right column that can be put away. */
export type ColumnPart = 'minis' | 'feeds'

const KEY: ['rightColumnHidden'] = ['rightColumnHidden']

export type ColumnParts = {
  shows: (part: ColumnPart) => boolean
  toggle: (part: ColumnPart) => void
}

/**
 * EUROSKY: which parts of the right column are shown. All of them are until
 * someone puts one away, which is kept on the device.
 */
export function useColumnParts(): ColumnParts {
  const [hidden, setHidden] = useStorage(device, KEY)
  const list = hidden ?? []
  return {
    shows: part => !list.includes(part),
    toggle: part =>
      setHidden(
        list.includes(part)
          ? list.filter(other => other !== part)
          : [...list, part],
      ),
  }
}
