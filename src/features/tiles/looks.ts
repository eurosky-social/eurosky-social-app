import {useEffect, useState} from 'react'

import {device} from '#/storage'
import {useTileRecordQuery} from './installs'
import {tileIcon, type TileIconSource} from './manifest'
import {type TileRecord} from './resolve'

/**
 * What an installed tile looked like the last time its record was read: the
 * name and the icon its row in the Minis tab shows.
 *
 * The record is read from its author's own PDS, so without this a row stays
 * empty until that PDS has answered, and for as long as it is down. It is
 * for showing only. Whether a tile runs, and what runs, is always decided
 * from the record and its author at the time.
 */
export type TileLook = {
  name: string
  /** Undefined for a tile that declares no icon. */
  icon?: TileIconSource
}

const MAX_REMEMBERED = 200

/** The looks remembered, by at-URI; empty when storage cannot be read. */
export function tileLooks(): Record<string, TileLook> {
  try {
    const looks = device.get(['tilesLooks'])
    return looks && typeof looks === 'object' ? looks : {}
  } catch {
    return {}
  }
}

/** The name a tile goes by where there is little room; empty when it has none. */
export function tileShortName(manifest: TileRecord['manifest']): string {
  /*
   * The manifest is whatever its author wrote: a name that is not a string
   * counts as none, rather than reaching the screen or storage.
   */
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  return text(manifest.short_name) || text(manifest.name)
}

/** Remembers how a tile looks now; the ones noted longest ago make room for it. */
export function noteTileLook(uri: string, record: TileRecord) {
  const name = tileShortName(record.manifest).slice(0, 120)
  if (!name) return
  const icon = tileIcon(record.manifest, record.pds, record.did)
  const looks = tileLooks()
  const known = looks[uri]
  if (
    known?.name === name &&
    known.icon?.url === icon?.url &&
    known.icon?.svg === icon?.svg
  ) {
    return
  }
  const {[uri]: _old, ...others} = looks
  const kept = Object.entries(others).slice(-(MAX_REMEMBERED - 1))
  try {
    device.set(['tilesLooks'], {
      ...Object.fromEntries(kept),
      [uri]: icon ? {name, icon} : {name},
    })
  } catch {
    // Storage that cannot be written only costs the head start.
  }
}

/**
 * A tile's record together with how it looked last time, for a place that
 * shows its name and icon before the record is read, or when it cannot be.
 */
export function useTileLook(uri: string) {
  const {data: record, isLoading} = useTileRecordQuery(uri)
  const [look] = useState<TileLook | undefined>(() => tileLooks()[uri])
  useEffect(() => {
    if (record) noteTileLook(uri, record)
  }, [record, uri])
  return {
    record,
    isLoading,
    icon: look?.icon,
    /** Empty for a tile never seen on this device whose record is missing. */
    name: (record && tileShortName(record.manifest)) || look?.name || '',
  }
}
