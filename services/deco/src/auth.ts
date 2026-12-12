import {
  CompositeDidDocumentResolver,
  PlcDidDocumentResolver,
  WebDidDocumentResolver,
} from '@atcute/identity-resolver'
// esm.sh currently publishes a broken transitive declaration URL for
// @atcute/crypto. Runtime code is bundled and pinned; this local declaration
// supplies the small verifier surface we use until that upstream issue clears.
// @ts-types="./xrpc-auth.d.ts"
import { ServiceJwtVerifier } from '@atcute/xrpc-server/auth'

import { type DecoConfig, timedFetch } from './config.ts'
import { CallerAuthError, type CallerVerifier } from './types.ts'

/**
 * The app asks the PDS for tokens that live 60 seconds. A stolen token is
 * bound to one method and this service, so this only bounds how long it can
 * be replayed.
 */
const MAX_TOKEN_AGE_SECONDS = 300
const CLOCK_LEEWAY_SECONDS = 60

export function createCallerVerifier(config: DecoConfig): CallerVerifier {
  const verifier = new ServiceJwtVerifier({
    acceptAudiences: [config.serviceDid],
    maxAge: MAX_TOKEN_AGE_SECONDS,
    clockLeeway: CLOCK_LEEWAY_SECONDS,
    resolver: new CompositeDidDocumentResolver({
      methods: {
        plc: new PlcDidDocumentResolver({
          apiUrl: config.plcDirectoryUrl,
          fetch: timedFetch(),
        }),
        web: new WebDidDocumentResolver({ fetch: timedFetch() }),
      },
    }),
  })

  return {
    async verify(request, lxm) {
      if (config.devTrustDidHeader) {
        const did = request.headers.get('x-did')
        if (did?.startsWith('did:')) return did
      }
      try {
        const { issuer } = await verifier.verifyRequest(request, { lxm })
        return issuer
      } catch (error) {
        // The verifier's own errors carry a 4xx status; DID resolution can fail too.
        const status = (error as { status?: unknown })?.status
        if (status === 401 || status === 403) {
          throw new CallerAuthError(
            error instanceof Error ? error.message : 'Authentication failed',
            status,
          )
        }
        throw error
      }
    },
  }
}
