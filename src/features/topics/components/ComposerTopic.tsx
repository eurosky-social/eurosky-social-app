import {useEffect, useRef, useState} from 'react'
import {TextInput, View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {useDebouncedValue} from '#/lib/hooks/useDebouncedValue'
import {atoms as a, useAlf, web} from '#/alf'
import {normalizeTextStyles} from '#/alf/typography'
import {Button, ButtonIcon} from '#/components/Button'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {TimesLarge_Stroke2_Corner0_Rounded as XIcon} from '#/components/icons/Times'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {type TopicView} from '../client'
import {type TopicDraft} from '../draft'
import {useTopicQuery, useTopicSuggestionsQuery} from '../queries'
import {
  cleanTopic,
  firstGraphemes,
  graphemeLength,
  TOPIC_MAX_GRAPHEMES,
  topicKey,
} from '../tag'

/** How long typing pauses before suggestions are asked for. */
const SUGGEST_DELAY_MS = 200
/** How long a blurred field keeps its suggestions, so a tap on one lands. */
const CLOSE_DELAY_MS = 150

/*
 * On web a press on a suggestion would first blur the field; keeping the
 * focus where it is lets the press land.
 */
const keepFocusOnPress = IS_WEB
  ? {onMouseDown: (e: {preventDefault: () => void}) => e.preventDefault()}
  : {}

/**
 * "Name › Add a topic" above the first post: the topic the thread chooses,
 * typed with suggestions from the topics service, or taken from the first
 * hashtag of the post until the writer types one.
 */
export function ComposerTopic({
  authorName,
  topic,
  onChange,
  onKnownSpelling,
  onDone,
}: {
  authorName: string
  topic: TopicDraft
  /** The writer typed, picked or cleared a topic. */
  onChange: (value: string) => void
  /** The topics service knows the topic taken from a hashtag by this name. */
  onKnownSpelling: (displayName: string) => void
  /** The writer picked a topic; the post's text can take the focus back. */
  onDone: () => void
}) {
  const {theme: t, fonts} = useAlf()
  const {t: l} = useLingui()
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null)
  const [isOpen, setIsOpen] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  )
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  /*
   * A topic taken from a hashtag ("#PhotoOfTheDay") shows as the spelling
   * most people chose ("Photo of the Day") once the service knows it.
   */
  const hashtagTopic = topic.followsHashtag ? topic.value : undefined
  const settledHashtagTopic = useDebouncedValue(hashtagTopic, SUGGEST_DELAY_MS)
  const {data: known} = useTopicQuery(settledHashtagTopic)
  useEffect(() => {
    if (known && hashtagTopic) onKnownSpelling(known.displayName)
  }, [known, hashtagTopic, onKnownSpelling])

  const typed = useDebouncedValue(isOpen ? topic.value : '', SUGGEST_DELAY_MS)
  const {data: suggestions = []} = useTopicSuggestionsQuery(typed)
  const typedTopic = cleanTopic(topic.value)
  const typedKey = topicKey(typedTopic)
  const showSuggestions = isOpen && !!typedKey
  /* Until something is typed, the open field says what a topic is for. */
  const showExplanation = isOpen && !typedKey
  const offerNew =
    showSuggestions && !suggestions.some(s => s.topic === typedKey)

  const close = () => {
    clearTimeout(closeTimer.current)
    setIsOpen(false)
  }

  const finish = () => {
    close()
    inputRef.current?.blur()
    onDone()
  }

  const choose = (value: string) => {
    onChange(value)
    finish()
  }

  const inputStyle = normalizeTextStyles(
    [a.text_md, a.font_semi_bold, a.leading_snug, t.atoms.text],
    {fontScale: fonts.scaleMultiplier, fontFamily: fonts.family, flags: {}},
  )

  return (
    <View testID="composerTopic" style={[a.pb_2xs, a.z_10]}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_xs,
          a.pt_xs,
          a.pl_md,
          web({paddingLeft: 13}),
        ]}>
        <Text
          emoji
          numberOfLines={1}
          style={[
            a.text_md,
            a.font_semi_bold,
            a.leading_snug,
            a.flex_shrink,
            {maxWidth: '45%'},
          ]}>
          {authorName}
        </Text>
        <Text
          accessible={false}
          style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          ›
        </Text>
        <TextInput
          ref={inputRef}
          testID="composerTopicInput"
          value={topic.value}
          onChangeText={text =>
            onChange(
              graphemeLength(text) > TOPIC_MAX_GRAPHEMES
                ? firstGraphemes(text, TOPIC_MAX_GRAPHEMES)
                : text,
            )
          }
          onFocus={() => {
            clearTimeout(closeTimer.current)
            setIsOpen(true)
          }}
          onBlur={() => {
            closeTimer.current = setTimeout(
              () => setIsOpen(false),
              CLOSE_DELAY_MS,
            )
          }}
          onSubmitEditing={() => (typedTopic ? choose(typedTopic) : finish())}
          placeholder={l`Add a topic`}
          placeholderTextColor={t.atoms.text_contrast_low.color}
          keyboardAppearance={t.scheme}
          accessibilityLabel={l`Topic`}
          accessibilityHint={l`The topic or community this post is about. People find it on the topic's page.`}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          submitBehavior="blurAndSubmit"
          style={[
            inputStyle,
            a.flex_1,
            a.p_0,
            {minWidth: 80},
            web({outline: 'none'}),
          ]}
        />
        {topic.value ? (
          <Button
            label={l`Remove topic`}
            size="tiny"
            color="secondary"
            variant="ghost"
            shape="round"
            onPress={() => {
              close()
              onChange('')
            }}>
            <ButtonIcon icon={XIcon} />
          </Button>
        ) : null}
      </View>

      {showExplanation ? <TopicExplanation /> : null}

      {showSuggestions && (suggestions.length > 0 || offerNew) ? (
        <View
          {...keepFocusOnPress}
          style={[
            a.mt_sm,
            a.ml_md,
            a.border,
            a.rounded_md,
            a.overflow_hidden,
            t.atoms.bg,
            t.atoms.border_contrast_low,
          ]}>
          {suggestions.map((suggestion, index) => (
            <TopicSuggestion
              key={suggestion.topic}
              suggestion={suggestion}
              isFirst={index === 0}
              onPress={() => choose(suggestion.displayName)}
            />
          ))}
          {offerNew ? (
            <NewTopicSuggestion
              topic={typedTopic}
              isFirst={suggestions.length === 0}
              onPress={() => choose(typedTopic)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

/** What a topic does, under the empty field while it has the focus. */
function TopicExplanation() {
  const {theme: t} = useAlf()
  return (
    <View
      {...keepFocusOnPress}
      testID="composerTopicExplanation"
      style={[
        a.mt_sm,
        a.ml_md,
        a.px_md,
        a.py_sm,
        a.border,
        a.rounded_md,
        t.atoms.bg,
        t.atoms.border_contrast_low,
      ]}>
      <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
        <Trans comment="Under the composer's empty topic field while it is focused: what choosing a topic does">
          Name what your post is about, like “Photography” or “Formula 1”.
          People find it on that topic's page.
        </Trans>
      </Text>
    </View>
  )
}

function TopicSuggestion({
  suggestion,
  isFirst,
  onPress,
}: {
  suggestion: TopicView
  isFirst: boolean
  onPress: () => void
}) {
  const {theme: t} = useAlf()
  const {t: l} = useLingui()
  const posts = plural(suggestion.postCount, {
    one: '# post',
    other: '# posts',
  })
  const people = plural(suggestion.authorCount, {
    one: '# person',
    other: '# people',
  })
  return (
    <Button
      testID="composerTopicSuggestion"
      label={l`Choose topic ${suggestion.displayName}`}
      onPress={onPress}>
      {({hovered, pressed}) => (
        <View
          style={[
            a.flex_1,
            a.px_md,
            a.py_sm,
            a.gap_2xs,
            !isFirst && a.border_t,
            t.atoms.border_contrast_low,
            (hovered || pressed) && t.atoms.bg_contrast_25,
          ]}>
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
            {suggestion.displayName}
          </Text>
          {suggestion.postCount > 0 ? (
            <Text
              style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
              <Trans comment="Recent posts and people for a topic in the composer's topic suggestions, e.g. “66 posts · 12 people this week”">
                {posts} · {people} this week
              </Trans>
            </Text>
          ) : null}
        </View>
      )}
    </Button>
  )
}

function NewTopicSuggestion({
  topic,
  isFirst,
  onPress,
}: {
  topic: string
  isFirst: boolean
  onPress: () => void
}) {
  const {theme: t} = useAlf()
  const {t: l} = useLingui()
  return (
    <Button
      testID="composerTopicNew"
      label={l`Tag new topic ${topic}`}
      onPress={onPress}>
      {({hovered, pressed}) => (
        <View
          style={[
            a.flex_1,
            a.px_md,
            a.py_sm,
            a.gap_2xs,
            !isFirst && a.border_t,
            t.atoms.border_contrast_low,
            (hovered || pressed) && t.atoms.bg_contrast_25,
          ]}>
          <Text
            emoji
            numberOfLines={1}
            style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
            {topic}
          </Text>
          <View style={[a.flex_row, a.align_center, a.gap_2xs]}>
            <PlusIcon size="xs" style={[t.atoms.text_contrast_medium]} />
            <Text
              style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
              <Trans>Tag new topic</Trans>
            </Text>
          </View>
        </View>
      )}
    </Button>
  )
}
