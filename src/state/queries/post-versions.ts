import {AtUri, type HandleString} from '@atproto/syntax'
import {useQuery} from '@tanstack/react-query'

import {getErrorName, getErrorStatus} from '#/lib/xrpc-error'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {withRecordHistory} from '#/features/editPost/metadata'
import {app, com} from '#/lexicons'

const postVersionsQueryKeyRoot = 'post-versions'

export const createPostVersionsQueryKey = (args: {uri: string}) =>
  createQueryKey(postVersionsQueryKeyRoot, args)

export function usePostVersionsQuery({uri}: {uri: string | undefined}) {
  const client = useAppviewClient()
  return useQuery({
    queryKey: createPostVersionsQueryKey({uri: uri ?? ''}),
    async queryFn() {
      if (!uri) throw new Error('[unreachable] No URI provided')

      // Post routes carry a handle or a DID, but the AppView needs a DID.
      const urip = new AtUri(uri)
      if (!urip.host.startsWith('did:')) {
        const {did} = await client.call(com.atproto.identity.resolveHandle, {
          handle: urip.host as HandleString,
        })
        urip.host = did
      }

      const postUri = urip.toString()
      let versions: app.bsky.feed.defs.PostView[]
      try {
        const history = await client.call(app.bsky.feed.getPostVersions, {
          uri: postUri,
        })
        versions = history.versions
      } catch (error) {
        const code = getErrorName(error)
        if (
          code !== 'MethodNotImplemented' &&
          code !== 'MethodNotSupported' &&
          code !== 'NotSupported' &&
          code !== 'UnsupportedMethod' &&
          getErrorStatus(error) !== 501
        ) {
          throw error
        }
        const {posts} = await client.call(app.bsky.feed.getPosts, {
          uris: [postUri],
        })
        versions = posts
      }
      return {uri: postUri, versions: withRecordHistory(versions)}
    },
    staleTime: STALE.MINUTES.ONE,
    enabled: !!uri,
  })
}
