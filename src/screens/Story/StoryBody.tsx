import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Link} from '#/components/Link'
import {OutletAvatarsProvider} from '#/components/news/OutletLogo'
import {Section, SectionHeading} from '#/components/news/section'
import {StoryHeader} from '#/components/news/StoryHeader'
import {Text} from '#/components/Typography'
import {useThemeName} from '#/features/news/dutch/queries'
import {
  type DutchArchivedThread,
  type DutchThread,
} from '#/features/news/dutch/types'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {type StoryCardModel, toStoryCardModel} from '#/features/stories/card'
import {EventCoverage} from '#/features/stories/components/EventCoverage'
import {renderStorySlot} from '#/features/stories/components/StoryGroup'
import {StoryStats} from '#/features/stories/components/StoryStats'
import {sortEventsNewestFirst} from '#/features/stories/events'
import {readableStory} from '#/features/stories/language'
import {
  eventArticles,
  relatedStories,
  storyTimeline,
  toStoryTopLine,
} from '#/features/stories/storyPage'

/** Events shown before "Show more events". */
const EVENTS_SHOWN = 10
/** Width of the conversation column beside the story on wide screens. */
const ASIDE_WIDTH = 380
/** The main column's widest: what it gets beside the aside at full width. */
const MAIN_MAX_WIDTH = 920

/**
 * The story page's content. Wide screens: the story in the main column and
 * `aside` (the conversation) in a column that stays in view. Narrow screens:
 * one column, with `aside` straight after the top-line.
 */
export function StoryBody({
  story,
  readable = story,
  related,
  aside,
  video,
  action,
}: {
  /** The whole story: its outlets' logos are looked up from it. */
  story: DutchThread
  /** The story with only what the reader can read (`readableStory`). */
  readable?: DutchThread
  /** Current stories on the same top topic; undefined while loading. */
  related: DutchThread[] | undefined
  aside?: React.ReactNode
  /** The video row; renders nothing when the posts carry no video. */
  video?: React.ReactNode
  /** Between the headline and the image: Share story. */
  action?: React.ReactNode
}) {
  const {gtTablet} = useBreakpoints()
  const languages = useNewsLanguages()
  const themeName = useThemeName()
  const top = toStoryTopLine(readable, languages)
  const closed = story.state === 'closed'
  const articles = story.events.flatMap(eventArticles)

  const main = (
    <>
      {closed && <ClosedNote />}
      <StoryHeader
        story={{...top, theme: top.theme ? themeName(top.theme) : null}}
        action={action}
        stats={
          <StoryStats
            articles={readable.events.flatMap(eventArticles)}
            timeline={storyTimeline(readable.events)}
          />
        }
      />
      {!gtTablet && aside}
      {video}
      <Coverage story={readable} />
      <RelatedStories
        stories={related ? relatedStories(related, story.key) : []}
      />
    </>
  )

  return (
    <OutletAvatarsProvider articles={articles}>
      {gtTablet ? (
        <View style={[a.flex_row, a.align_start, a.gap_3xl]}>
          <View style={[a.flex_1, a.gap_3xl, {maxWidth: MAIN_MAX_WIDTH}]}>
            {main}
          </View>
          {aside && (
            <View
              style={[
                {width: ASIDE_WIDTH},
                web({position: 'sticky', top: 16}),
              ]}>
              {aside}
            </View>
          )}
        </View>
      ) : (
        <View style={[a.gap_3xl]}>{main}</View>
      )}
    </OutletAvatarsProvider>
  )
}

/** Coverage by event, newest first. */
function Coverage({story}: {story: DutchThread}) {
  const {t: l} = useLingui()
  const [showAll, setShowAll] = useState(false)
  const events = sortEventsNewestFirst(story.events)
  const shown = showAll ? events : events.slice(0, EVENTS_SHOWN)
  if (events.length === 0) return null
  return (
    <View testID="storyCoverage" style={[a.gap_3xl]}>
      <SectionHeading
        title={l({
          message: 'Coverage by event',
          context: 'story page section: the articles, grouped by event',
        })}
      />
      {shown.map(event => (
        <EventCoverage key={event.key} event={event} />
      ))}
      {!showAll && events.length > EVENTS_SHOWN && (
        <Button
          label={l`Show all ${events.length} events`}
          color="secondary"
          size="small"
          style={[a.self_start]}
          onPress={() => setShowAll(true)}>
          <ButtonText>
            <Trans>Show more events</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}

/**
 * Up to six stories on the same topic as a medium row: pictured stories as
 * cards (a shelf when narrow), the rest as list rows.
 */
function RelatedStories({stories}: {stories: DutchThread[]}) {
  const {t: l} = useLingui()
  const languages = useNewsLanguages()
  const themeName = useThemeName()
  const cards = stories
    .flatMap(story => readableStory(story, languages) ?? [])
    .map(story => toStoryCardModel(story, languages, themeName))
    .filter((card): card is StoryCardModel => !!card)
  if (cards.length === 0) return null
  return (
    <Section
      testID="storyRelated"
      title={l({
        message: 'Related stories',
        context: 'story page section: other stories on the same topic',
      })}
      titleSize="label"
      layout="mediumRow"
      items={cards}
      keyExtractor={card => card.key}
      hasPicture={card => !!card.imageUrl}
      renderItem={renderStorySlot}
    />
  )
}

/** A quiet note above the story. */
function StoryNoteText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.px_md,
        a.py_sm,
        a.rounded_sm,
        a.self_start,
        a.text_sm,
        a.leading_snug,
        t.atoms.bg_contrast_25,
        t.atoms.text_contrast_high,
      ]}>
      {children}
    </Text>
  )
}

function ClosedNote() {
  return (
    <StoryNoteText>
      <Trans>This story is no longer developing.</Trans>
    </StoryNoteText>
  )
}

/**
 * A story the service archived: its headline and its days are left, its
 * articles and posts are not.
 */
export function ArchivedStoryBody({story}: {story: DutchArchivedThread}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const {i18n} = useLingui()
  const days = [...(story.events ?? [])].sort((x, y) =>
    x.day < y.day ? 1 : x.day > y.day ? -1 : 0,
  )
  return (
    <View testID="storyArchived" style={[a.gap_xl, {maxWidth: 760}]}>
      <StoryNoteText>
        <Trans>
          This story has been archived. Its articles and posts are no longer
          kept.
        </Trans>
      </StoryNoteText>
      {story.headline && (
        <Text
          emoji
          accessibilityRole="header"
          style={[
            gtMobile ? a.text_5xl : a.text_3xl,
            a.font_bold,
            a.leading_tight,
            t.atoms.text,
          ]}>
          {story.headline}
        </Text>
      )}
      {days.length > 0 && (
        <View>
          {days.map(event => (
            <View
              key={event.key}
              style={[
                a.py_sm,
                a.gap_2xs,
                a.border_t,
                t.atoms.border_contrast_low,
              ]}>
              <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                {i18n.date(new Date(`${event.day}T12:00:00Z`), {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
              {event.headline && (
                <Text emoji style={[a.text_md, a.leading_snug, t.atoms.text]}>
                  {event.headline}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

/**
 * The story has no coverage in the reader's languages: nothing on it they
 * could read, so none of it is shown.
 */
export function StoryNotInYourLanguages() {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View testID="storyNotInYourLanguages" style={[a.py_2xl, a.gap_md]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        <Trans>This story isn’t covered in your languages yet</Trans>
      </Text>
      <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
        <Trans>
          When a publication covers it in one of your languages, it will show
          here.
        </Trans>
      </Text>
      <Link
        to="/stories"
        label={l`Go to Stories`}
        color="secondary"
        size="small"
        style={[a.self_start]}>
        <ButtonText>
          <Trans>Go to Stories</Trans>
        </ButtonText>
      </Link>
    </View>
  )
}

/** The story isn't there: an unknown or mistyped key. */
export function StoryNotFound() {
  const t = useTheme()
  return (
    <View testID="storyNotFound" style={[a.py_2xl, a.gap_sm, {maxWidth: 560}]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        <Trans>This story isn’t available</Trans>
      </Text>
      <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
        <Trans>
          It may have been merged into another story, or the link is wrong.
        </Trans>
      </Text>
    </View>
  )
}
