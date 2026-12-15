import {useSession} from '#/state/session'
import {
  needsPolicyAgreement,
  POLICY_UPDATE_VERSION,
} from '#/components/PolicyUpdateBanner/config'
import {device, useStorage} from '#/storage'

/** What an agreement is kept under while nobody is signed in. */
const SIGNED_OUT = 'signed-out'

/**
 * Early agreement to the new Privacy Policy and Terms, which brings both into
 * effect for that person at once (section 16 of each). It is asked for in two
 * places, the banner in the feed and the step before Weather and Journeys, and
 * given once: agreeing in one settles the other. Kept on the device, for each
 * account on its own.
 */
export function usePolicyAgreement(): {
  /** They can still agree early, and have not. */
  needed: boolean
  /** They have agreed to this version. */
  agreed: boolean
  agree: () => void
} {
  const {currentAccount} = useSession()
  const [agreements = {}, setAgreements] = useStorage(device, [
    'policyAgreements',
  ])
  const who = currentAccount?.did ?? SIGNED_OUT

  return {
    needed: needsPolicyAgreement(agreements[who], new Date()),
    agreed: agreements[who]?.version === POLICY_UPDATE_VERSION,
    agree: () =>
      setAgreements({
        ...agreements,
        [who]: {version: POLICY_UPDATE_VERSION, at: new Date().toISOString()},
      }),
  }
}
