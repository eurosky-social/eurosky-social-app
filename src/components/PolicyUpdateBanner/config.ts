/*
 * Keep this file separate from the component so the flag, version and date can
 * be read without pulling React into the importer.
 */

/**
 * Toggle to enable or disable the policy update banner. Flip this to false in a
 * follow-up release once the announcement has run its course - the banner has
 * no automatic expiry.
 *
 * Waldmeister fork: off, because it announces mu's new policies under our
 * brand name and records agreement to them.
 */
export const POLICY_UPDATE_BANNER_IS_ENABLED = false

/**
 * The version of the Privacy Policy and Terms being announced. Dismissing the
 * banner and agreeing to the policy early are both stored against it, so a new
 * version asks again on its own.
 */
export const POLICY_UPDATE_VERSION = '2.0'

/**
 * The date the updated policies take effect, rendered through `i18n.date` so
 * the banner reads naturally in every locale.
 *
 * Constructed from local date parts rather than an ISO string on purpose: an
 * ISO string is parsed as UTC, so `i18n.date` would render it as the 15th for
 * anyone west of UTC. Month is zero-indexed, so 0 is January.
 */
export const POLICY_UPDATE_EFFECTIVE_DATE = new Date(2027, 0, 16)

/** When someone agreed to the Privacy Policy and Terms, and to which version. */
export type PolicyAgreement = {version: string; at: string}

/**
 * Whether someone can still agree early: until the new Privacy Policy and Terms
 * take effect for everyone, unless they have agreed to this version already.
 * While it is true, a feature that only the new policy covers has to ask first.
 */
export function needsPolicyAgreement(
  agreed: PolicyAgreement | undefined,
  now: Date,
): boolean {
  if (now >= POLICY_UPDATE_EFFECTIVE_DATE) return false
  return agreed?.version !== POLICY_UPDATE_VERSION
}
