import {type app} from '#/lexicons'

type Person = app.bsky.actor.defs.ProfileViewBasic

/*
 * Social proof across the news app follows one rule: only people the reader
 * follows on Bluesky, never a publication, shown as their faces and names.
 * When there is no one, there is no social proof at all.
 */

/**
 * The people the reader follows among `people`, each once, leaving out the
 * publications in `publishers` (by DID).
 */
export function followedPeople(
  people: readonly Person[],
  publishers: Iterable<string> = [],
): Person[] {
  const skip = new Set(publishers)
  const seen = new Set<string>()
  const out: Person[] = []
  for (const person of people) {
    if (!person.viewer?.following) continue
    if (skip.has(person.did) || seen.has(person.did)) continue
    seen.add(person.did)
    out.push(person)
  }
  return out
}
