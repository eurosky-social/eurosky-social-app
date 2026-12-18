import {useEffect} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {useIsFocused, useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Text} from '#/components/Typography'
import {CELL_PADDING} from '#/features/newsCards/FrontPage/BoxGrid'
import {NewsCardPreviewProvider} from '#/features/newsCards/preview'
import {InlinePrompt} from './components/InlinePrompt'
import {usePreviewOnly} from './components/previewOnly'
import {StorySection} from './components/StorySection'
import {accountByDid} from './data/accounts'
import {displayName, languageByCode} from './data/languages'
import {topicByCode} from './data/topics'
import {buildForYouSections, selectPrompts} from './logic/forYou'
import {placeById, placeName} from './logic/places'
import {labelLanguage} from './logic/selection'
import {storiesFor} from './logic/stories'
import {dispatchOnboarding, useOnboardingState} from './state'
import {type ForYouSection, type TopicCode} from './types'

/**
 * The personalised Home the flow hands over to, built from fake stories with
 * the real front-page cards. Inline prompts sit between sections. Reached
 * without finishing the flow (e.g. after a reload), it goes back to the start.
 */
export function ForYouPreviewScreen() {
  const t = useTheme()
  const {t: l} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const state = useOnboardingState()
  const preview = usePreviewOnly()
  const {selection, existingFollows, acceptedPrompts, dismissedPrompts} = state
  const german = labelLanguage(selection.appLanguage) === 'de'

  /*
   * Only the visible screen redirects: a replace without a target swaps the
   * focused route, which may be the flow restarting on top of this one.
   */
  const isFocused = useIsFocused()
  useEffect(() => {
    if (!state.completed && isFocused) navigation.replace('NewsWelcome')
  }, [state.completed, isFocused, navigation])

  if (!state.completed) return null

  const sections = buildForYouSections(
    selection,
    existingFollows,
    acceptedPrompts,
  )
  const prompts = selectPrompts(
    selection,
    sections,
    existingFollows,
    dismissedPrompts,
    acceptedPrompts,
  )
  const {thinLanguages, fillLanguage} = storiesFor(selection)
  const name = (code: string) => {
    const language = languageByCode(code)
    return language ? displayName(language) : code
  }

  const titleFor = (section: ForYouSection) => {
    switch (section.kind) {
      case 'top':
        return l`Top stories`
      case 'latest':
        return l`Latest`
      case 'topic': {
        const topic = topicByCode(section.key as TopicCode)
        return topic ? (german ? topic.shortLabel.de : topic.shortLabel.en) : ''
      }
      case 'place': {
        const place = section.key ? placeById(section.key) : undefined
        return place ? placeName(place, selection.appLanguage) : ''
      }
      case 'follows': {
        const account = section.key ? accountByDid(section.key) : undefined
        return account
          ? l`From ${account.displayName}`
          : l`From accounts you follow`
      }
    }
  }

  return (
    <Layout.Screen testID="forYouPreview">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content align="left">
          <Layout.Header.TitleText>{l`For you`}</Layout.Header.TitleText>
        </Layout.Header.Content>
        <Button
          testID="forYouStartOver"
          label={l`Start over`}
          color="secondary"
          size="small"
          onPress={() =>
            navigation.navigate('NewsWelcome', {persona: state.persona})
          }>
          <ButtonText>{l`Start over`}</ButtonText>
        </Button>
      </Layout.Header.Outer>
      <Layout.Content>
        <View style={[a.gap_2xs, a.pt_lg, {paddingHorizontal: CELL_PADDING}]}>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {l`Personalised from your topics, places and follows. Preview with sample stories.`}
          </Text>
          {thinLanguages.length > 0 && fillLanguage && (
            <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
              {l`Few stories in ${thinLanguages.map(name).join(', ')} yet – showing ${name(fillLanguage)} too.`}
            </Text>
          )}
        </View>
        <NewsCardPreviewProvider value={preview}>
          {sections.map(section => (
            <View key={section.id}>
              <StorySection
                section={section}
                title={titleFor(section)}
                labelLanguage={german ? 'de' : 'en'}
              />
              {prompts
                .filter(prompt => prompt.afterSectionId === section.id)
                .map(prompt => (
                  <InlinePrompt
                    key={prompt.id}
                    prompt={prompt}
                    selection={selection}
                    onAccept={() =>
                      dispatchOnboarding({type: 'acceptPrompt', prompt})
                    }
                    onDismiss={() =>
                      dispatchOnboarding({type: 'dismissPrompt', id: prompt.id})
                    }
                  />
                ))}
            </View>
          ))}
        </NewsCardPreviewProvider>
      </Layout.Content>
    </Layout.Screen>
  )
}
