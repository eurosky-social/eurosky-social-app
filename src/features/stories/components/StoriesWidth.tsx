import {SectionColumn} from '#/components/news/section'

/**
 * The content column of a story, article or video page: the same width and
 * side padding as every other news page, so content lines up when moving
 * between them.
 */
export function StoriesWidth({children}: {children: React.ReactNode}) {
  return <SectionColumn>{children}</SectionColumn>
}
