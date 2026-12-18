import {type DutchArticle} from '#/features/news/dutch/types'

/** One outlet's articles in an event, its first first. */
export type OutletGroup = {
  key: string
  outlet: DutchArticle['outlet']
  articles: DutchArticle[]
}

/** The key an article's outlet is told apart by. */
export function outletKey(article: Pick<DutchArticle, 'outlet' | 'uri'>) {
  return (
    article.outlet?.slug ||
    article.outlet?.did ||
    article.outlet?.name ||
    `uri:${article.uri}`
  )
}

/**
 * Articles grouped under their outlet, in the order each outlet first
 * appears, so an outlet that ran several pieces shows once.
 */
export function groupByOutlet(
  articles: readonly DutchArticle[],
): OutletGroup[] {
  const groups = new Map<string, OutletGroup>()
  for (const article of articles) {
    const key = outletKey(article)
    const group = groups.get(key)
    if (group) group.articles.push(article)
    else groups.set(key, {key, outlet: article.outlet, articles: [article]})
  }
  return [...groups.values()]
}

/** What the coverage can be narrowed to from the figures. */
export type CoverageFilter = {kind: 'country' | 'language'; code: string}

function articleCode(
  article: Pick<DutchArticle, 'outlet' | 'lang'>,
  kind: CoverageFilter['kind'],
) {
  const code = kind === 'country' ? article.outlet?.country : article.lang
  return code ? code.toLowerCase() : undefined
}

export function matchesFilter(
  article: Pick<DutchArticle, 'outlet' | 'lang'>,
  filter: CoverageFilter | null,
) {
  return !filter || articleCode(article, filter.kind) === filter.code
}

/** One row of a breakdown: a country, a language or an outlet. */
export type BreakdownRow = {code: string; articles: number; outlets: number}

/**
 * The story's articles by country or by language, most articles first,
 * counted from the articles themselves so the numbers match what filtering
 * shows.
 */
export function breakdown(
  articles: readonly DutchArticle[],
  kind: CoverageFilter['kind'],
): BreakdownRow[] {
  const rows = new Map<string, {articles: number; outlets: Set<string>}>()
  for (const article of articles) {
    const code = articleCode(article, kind)
    if (!code) continue
    const row = rows.get(code) ?? {articles: 0, outlets: new Set<string>()}
    row.articles += 1
    row.outlets.add(outletKey(article))
    rows.set(code, row)
  }
  return [...rows.entries()]
    .map(([code, row]) => ({
      code,
      articles: row.articles,
      outlets: row.outlets.size,
    }))
    .sort((x, y) => y.articles - x.articles || x.code.localeCompare(y.code))
}

/** The story's outlets, most articles first. */
export function outletsByArticles(
  articles: readonly DutchArticle[],
): OutletGroup[] {
  return groupByOutlet(articles).sort(
    (x, y) => y.articles.length - x.articles.length,
  )
}

/**
 * The story's outlets in the order its figures show them: ones the reader
 * follows on Bluesky first, then regional outlets, so smaller and local
 * coverage is not crowded out by the biggest names, then the rest by
 * articles, most first. Ties keep the order the outlets first appear in.
 */
export function outletsForFigures(
  articles: readonly DutchArticle[],
  isFollowed: (did: string) => boolean = () => false,
): OutletGroup[] {
  const rank = (group: OutletGroup) =>
    group.outlet?.did && isFollowed(group.outlet.did)
      ? 0
      : group.articles.some(article => !!article.province)
        ? 1
        : 2
  return groupByOutlet(articles)
    .map((group, index) => ({group, index, rank: rank(group)}))
    .sort(
      (x, y) =>
        x.rank - y.rank ||
        y.group.articles.length - x.group.articles.length ||
        x.index - y.index,
    )
    .map(({group}) => group)
}

/** Each article once, by URL, in the order given. */
export function uniqueArticles(
  articles: readonly DutchArticle[],
): DutchArticle[] {
  const seen = new Set<string>()
  return articles.filter(article => {
    if (seen.has(article.uri)) return false
    seen.add(article.uri)
    return true
  })
}
