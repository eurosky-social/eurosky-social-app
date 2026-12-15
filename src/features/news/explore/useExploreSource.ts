import {IS_DUTCH_API_CONFIGURED} from '../dutch/config'
import {type DutchThreadFilter} from '../dutch/queries'
import {useDutchExploreStories} from '../dutch/useDutchExploreStories'
import {type ExploreSourceId, type ExploreStory} from './cluster'
import {themeFilters} from './interests'
import {EXPLORE_SECTION_OTHER, EXPLORE_SECTIONS} from './sections'
import {type ExploreSection} from './sections'
import {useExploreStories} from './useExploreStories'

/** One read of the whole scope. */
const EVERYTHING: DutchThreadFilter[] = [{}]

/**
 * The stories a spread renders from the given source, plus the sections to lay
 * them out under.
 *
 * Both hooks run unconditionally to satisfy the rules of hooks; the one not
 * asked for fetches nothing. The Dutch source also stays idle where its API is
 * not configured (see ../dutch/config), and its page is not offered.
 */
export function useExploreSource({
  source,
  scope,
  filters = EVERYTHING,
  languages,
  sectionId,
  sectionPages = 1,
}: {
  source: ExploreSourceId
  /** For the Dutch source: which of the labeler's scopes to read. */
  scope?: string
  /**
   * For the Dutch source: the reads that make up the page, merged into one.
   * Unset reads the whole scope; empty reads nothing.
   */
  filters?: DutchThreadFilter[]
  /**
   * For the Dutch source: ISO language codes the stories must be in, and the
   * only languages of their articles shown. RSS articles carry no language,
   * so the RSS source ignores them.
   */
  languages?: string[]
  /**
   * For the Dutch source: the section the reader opened. Its stories are read
   * on their own, narrowed to its theme, rather than picked out of the
   * spread's, which only has room for a few of each.
   */
  sectionId?: string
  /** Pages of the opened section read so far. */
  sectionPages?: number
}): {
  stories: ExploreStory[]
  /**
   * The opened section's own read, where the source has one. Unset leaves the
   * page to pick the section's stories out of `stories`.
   */
  section?: {
    stories: ExploreStory[]
    isLoading: boolean
    hasMore: boolean
    isFetchingMore: boolean
  }
  /** In page order, ending with the catch-all the page files leftovers under. */
  sections: ExploreSection[]
  isLoading: boolean
  /** The source failed, as opposed to having nothing to show. */
  isError: boolean
} {
  const dutchActive = source === 'dutch' && IS_DUTCH_API_CONFIGURED
  const dutch = useDutchExploreStories({
    scope,
    filters,
    languages,
    enabled: dutchActive,
  })
  /*
   * "More stories" is what no theme claimed, so it has no theme to read by.
   * A read already narrowed to another theme has nothing in this one.
   */
  const sectionFilters =
    sectionId && sectionId !== EXPLORE_SECTION_OTHER.id
      ? themeFilters(filters, sectionId)
      : []
  const sectionActive = dutchActive && sectionFilters.length > 0
  const section = useDutchExploreStories({
    scope,
    filters: sectionFilters,
    languages,
    pages: sectionPages,
    enabled: sectionActive,
  })
  const rss = useExploreStories({enabled: source === 'rss'})

  if (source === 'dutch') {
    return {
      stories: dutch.stories,
      section: sectionActive
        ? {
            stories: section.stories,
            isLoading: section.isLoading,
            hasMore: section.hasMore,
            isFetchingMore: section.isFetchingMore,
          }
        : undefined,
      sections: [...dutch.sections, EXPLORE_SECTION_OTHER],
      isLoading: dutchActive && dutch.isLoading,
      isError: dutchActive && dutch.isError,
    }
  }

  return {
    stories: rss.stories,
    sections: [...EXPLORE_SECTIONS, EXPLORE_SECTION_OTHER],
    isLoading: rss.isLoading,
    /* Feeds that fail contribute nothing rather than failing the page. */
    isError: false,
  }
}
