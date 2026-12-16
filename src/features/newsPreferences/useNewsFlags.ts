import {removeNuxs, upsertNux} from '@bsky/sdk'
import {useQueryClient} from '@tanstack/react-query'

import {logger} from '#/logger'
import {type AppNux} from '#/state/queries/nuxs/definitions'
import {parseAppNux, serializeAppNux} from '#/state/queries/nuxs/util'
import {
  preferencesQueryKey,
  usePreferencesQuery,
  type UsePreferencesQueryResponse,
} from '#/state/queries/preferences'
import {usePdsClient} from '#/state/session'
import {type app} from '#/lexicons'

type RawNux = app.bsky.actor.defs.Nux

/**
 * The account's NUX flags, once read. Unlike `useNuxs`, flags once read stay
 * when a later refetch fails (the preferences refetch on focus), so a reader
 * part way through setup is never sent out of it by a dropped connection.
 *
 * The preferences are kept on the device between visits, so a copy from
 * before the reader finished setup elsewhere could say it never ran: while
 * that copy is being read again, the flags count as not read yet.
 */
export function useAccountNuxs(): {
  nuxs: AppNux[] | undefined
  isError: boolean
} {
  const {data, isError, isFetching, isFetchedAfterMount} = usePreferencesQuery()
  const read = !!data && (isFetchedAfterMount || !isFetching)
  const nuxs = data?.bskyAppState?.nuxs
    ?.map(parseAppNux)
    .filter((nux): nux is AppNux => !!nux)
  return {nuxs: read ? (nuxs ?? []) : undefined, isError}
}

/**
 * Sets and clears the news flags (`flags.ts`) on the account. The cached
 * preferences change at once, so setup and Today never see a flag go missing
 * while the account is written; when the write ends, the account is read
 * again, which also puts things right if it failed.
 */
export function useNewsFlags() {
  const queryClient = useQueryClient()
  const pdsClient = usePdsClient()

  const change = async (edit: (nuxs: RawNux[]) => RawNux[]) => {
    await queryClient.cancelQueries({queryKey: preferencesQueryKey})
    queryClient.setQueryData<UsePreferencesQueryResponse>(
      preferencesQueryKey,
      old =>
        old && {
          ...old,
          bskyAppState: {
            ...old.bskyAppState,
            nuxs: edit(old.bskyAppState.nuxs ?? []),
          },
        },
    )
  }
  const settle = () => {
    void queryClient.invalidateQueries({queryKey: preferencesQueryKey})
  }
  const fail = (error: unknown) => {
    logger.error('newsPreferences: failed to save a flag', {
      safeMessage: error,
    })
  }

  /** Sets a flag, replacing the one with the same id. */
  const set = async (nux: AppNux) => {
    const raw = serializeAppNux(nux)
    await change(nuxs => [...nuxs.filter(n => n.id !== raw.id), raw])
    await pdsClient.call(upsertNux, raw).catch(fail).finally(settle)
  }

  /** Clears the flags with these ids. */
  const clear = async (ids: readonly string[]) => {
    await change(nuxs => nuxs.filter(n => !ids.includes(n.id)))
    await pdsClient
      .call(removeNuxs, [...ids])
      .catch(fail)
      .finally(settle)
  }

  return {set, clear}
}
