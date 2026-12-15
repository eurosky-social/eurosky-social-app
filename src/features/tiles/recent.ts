import {device} from '#/storage'

/**
 * When each tile was last opened on this device. The Minis tab puts the
 * installed tiles in that order, the way a phone keeps the apps you use
 * within reach, and a tile just installed counts as just used.
 *
 * Kept on the device and nowhere else: an install is a public record, and
 * what someone opens, and when, is not anyone else's to read.
 */
const MAX_REMEMBERED = 200

/** The times remembered, by at-URI; empty when storage cannot be read. */
export function tilesOpenedAt(): Record<string, number> {
  try {
    const opened = device.get(['tilesOpened'])
    return opened && typeof opened === 'object' ? opened : {}
  } catch {
    return {}
  }
}

/** Notes that a tile was opened now; the oldest entries make room for it. */
export function noteTileOpened(uri: string, now: number = Date.now()) {
  try {
    const opened = {...tilesOpenedAt(), [uri]: now}
    const kept = Object.entries(opened)
      .sort((x, y) => y[1] - x[1])
      .slice(0, MAX_REMEMBERED)
    device.set(['tilesOpened'], Object.fromEntries(kept))
  } catch {
    // Storage that cannot be written only costs the order.
  }
}

/**
 * Installed tiles with the one used last first. A tile counts as used when
 * it was opened or when it was installed, whichever came later.
 */
export function byRecentUse<T extends {tile: {uri: string}; createdAt: string}>(
  installs: T[],
  opened: Record<string, number> = tilesOpenedAt(),
): T[] {
  const used = (install: T) => {
    const installedAt = Date.parse(install.createdAt)
    return Math.max(
      opened[install.tile.uri] ?? 0,
      Number.isFinite(installedAt) ? installedAt : 0,
    )
  }
  return [...installs].sort((x, y) => used(y) - used(x))
}
