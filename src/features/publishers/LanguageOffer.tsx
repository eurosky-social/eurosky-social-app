import {useEffect, useRef, useState} from 'react'
import {useLingui} from '@lingui/react/macro'

import {codeToLanguageName} from '#/locale/helpers'
import * as Prompt from '#/components/Prompt'
import {PRODUCT} from '#/config/product'
import {useNewsPreferences} from '#/features/newsPreferences'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {isReadable, readerLanguages} from '#/features/stories/language'

/**
 * The publication's language, if the reader doesn't read news in it; nothing
 * when it is unknown or one of theirs.
 */
export function languageToOffer(
  language: string | undefined,
  languages: readonly string[],
): string | undefined {
  return language && !isReadable(language, languages) ? language : undefined
}

/**
 * Mounted once the reader follows a publication. Languages are a strict
 * filter, so a publication in a language the reader doesn't read news in
 * never shows its stories (Barry, 2026-12-16). This offers to add that
 * language, once, as they follow; “Not now” leaves it hidden until they add
 * the language themselves. It calls `onDone` when there is nothing to offer
 * or the reader has answered.
 *
 * Only in the news app, and only for readers who ran setup: until then their
 * languages come from Bluesky, so adding one here would change nothing.
 */
export function LanguageOffer({
  did,
  name,
  onDone,
}: {
  did: string
  /** The publication's name, for the question. */
  name: string
  onDone: () => void
}) {
  const {t: l, i18n} = useLingui()
  const control = Prompt.usePromptControl()
  const {preferences, update} = useNewsPreferences()
  const languages = useNewsLanguages()
  const language = usePublisherRegistry().findByDid(did)?.language
  /* Decided once, so adding the language doesn't close the prompt early. */
  const [offered] = useState(() =>
    PRODUCT.id === 'news' && preferences.onboarded
      ? languageToOffer(language, languages)
      : undefined,
  )
  const decided = useRef(false)
  useEffect(() => {
    if (decided.current) return
    decided.current = true
    if (offered) control.open()
    else onDone()
  })
  if (!offered) return null

  const languageName = codeToLanguageName(offered, i18n.locale)
  const add = () => {
    /* Keep the codes the reader chose; before setup saved any, the ones in use. */
    const current = preferences.languages.length
      ? preferences.languages
      : languages
    update({
      languages: [
        ...new Set([...current, readerLanguages([offered])[0] ?? offered]),
      ],
    })
  }

  return (
    <Prompt.Basic
      control={control}
      title={l({
        message: `${name} writes in ${languageName}`,
        comment:
          'Shown after following a publication in a language the reader does not read news in',
      })}
      description={l`Add ${languageName} to your languages, so its stories show up?`}
      confirmButtonCta={l({
        message: `Add ${languageName}`,
        comment: 'Adds a language to the reader’s news languages',
      })}
      cancelButtonCta={l`Not now`}
      onConfirm={add}
      onClose={onDone}
    />
  )
}
