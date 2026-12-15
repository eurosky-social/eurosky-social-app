import {useState} from 'react'
import {Pressable, type PressableStateCallbackType, View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {codeToLanguageName} from '#/locale/helpers'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {OutletLogo} from '#/components/news/OutletLogo'
import {Text} from '#/components/Typography'
import {type DutchArticle} from '#/features/news/dutch/types'
import {
  breakdown,
  type BreakdownRow,
  type CoverageFilter,
  outletsByArticles,
} from '../coverage'
import {type StoryTopLine, type TimelineDay} from '../storyPage'
import {StoryTimeline} from './StoryTimeline'

/** React Native Web adds `hovered` to a Pressable's state. */
type PressState = PressableStateCallbackType & {hovered?: boolean}

export type StatsTab = 'outlets' | 'articles' | 'countries' | 'languages'

/** Rows a breakdown and outlets a panel show before "Show all". */
const ROWS_SHOWN = 8
const OUTLETS_SHOWN = 16

/** A country's name in the app's language, else its code. */
export function regionName(code: string, locale: string) {
  try {
    if (Intl.DisplayNames) {
      const name = new Intl.DisplayNames([locale], {type: 'region'}).of(
        code.toUpperCase(),
      )
      if (name) return name
    }
  } catch {
    // An unknown code: fall back to the code itself.
  }
  return code.toUpperCase()
}

/** The name a filter shows as, in the app's language. */
export function useFilterName() {
  const {i18n} = useLingui()
  return (filter: CoverageFilter) =>
    filter.kind === 'country'
      ? regionName(filter.code, i18n.locale)
      : codeToLanguageName(filter.code, i18n.locale)
}

/**
 * The story's figures as tabs: outlets, articles, countries, languages. Each
 * opens its own view of the coverage below it: who is covering it, the
 * articles day by day, and where and in what language. A country or language
 * narrows the coverage further down the page to its articles.
 */
export function StoryStats({
  top,
  timeline,
  articles,
  filter,
  onFilter,
  initialTab,
  isYours = () => false,
  canFilter = () => true,
}: {
  top: StoryTopLine
  timeline: TimelineDay[]
  articles: readonly DutchArticle[]
  filter: CoverageFilter | null
  onFilter: (filter: CoverageFilter | null) => void
  /** The tab open at first: the timeline when there is one, else outlets. */
  initialTab?: StatsTab
  /** A breakdown row in one of the reader's languages, marked as theirs. */
  isYours?: (row: CoverageFilter) => boolean
  /**
   * Whether a row has coverage on the page to narrow to. Rows with only
   * articles the reader cannot read show their count but can't be chosen.
   */
  canFilter?: (row: CoverageFilter) => boolean
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const [tab, setTab] = useState<StatsTab>(
    initialTab ?? (timeline.length >= 2 ? 'articles' : 'outlets'),
  )
  const tabs: {key: StatsTab; value: number; label: string}[] = [
    {
      key: 'outlets',
      value: top.outlets,
      label: l`${plural(top.outlets, {one: 'outlet', other: 'outlets'})}`,
    },
    {
      key: 'articles',
      value: top.articles,
      label: l`${plural(top.articles, {one: 'article', other: 'articles'})}`,
    },
    {
      key: 'countries',
      value: top.countries,
      label: l`${plural(top.countries, {one: 'country', other: 'countries'})}`,
    },
    {
      key: 'languages',
      value: top.languages,
      label: l`${plural(top.languages, {one: 'language', other: 'languages'})}`,
    },
  ]

  return (
    <View testID="storyStats" style={[a.gap_lg]}>
      <View
        accessibilityRole="tablist"
        style={[a.flex_row, a.border_b, t.atoms.border_contrast_low]}>
        {tabs.map(item => {
          const selected = item.key === tab
          return (
            <Pressable
              key={item.key}
              testID={`storyStatsTab-${item.key}`}
              accessibilityRole="tab"
              accessibilityState={{selected}}
              accessibilityLabel={`${i18n.number(item.value)} ${item.label}`}
              accessibilityHint=""
              onPress={() => setTab(item.key)}
              style={(state: PressState) => [
                a.flex_1,
                a.pt_sm,
                a.pb_md,
                a.pr_sm,
                web({cursor: 'pointer'}),
                {
                  marginBottom: -1,
                  borderBottomWidth: 3,
                  borderBottomColor: selected
                    ? t.palette.primary_500
                    : state.hovered || state.pressed
                      ? t.palette.contrast_200
                      : 'transparent',
                },
              ]}>
              <Text
                style={[
                  a.text_3xl,
                  a.font_bold,
                  a.leading_tight,
                  selected ? t.atoms.text : t.atoms.text_contrast_medium,
                ]}>
                {i18n.number(item.value)}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  a.text_sm,
                  selected
                    ? [a.font_semi_bold, t.atoms.text]
                    : t.atoms.text_contrast_medium,
                ]}>
                {item.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {tab === 'articles' &&
        (timeline.length >= 2 ? (
          <StoryTimeline days={timeline} />
        ) : (
          <PanelNoteText>
            <Trans>All of its articles came out on one day.</Trans>
          </PanelNoteText>
        ))}
      {tab !== 'articles' && articles.length < top.articles && (
        <PanelNoteText>
          {l`Counted from the ${plural(articles.length, {one: '# article', other: '# articles'})} listed on this page.`}
        </PanelNoteText>
      )}
      {tab === 'outlets' && <OutletsPanel articles={articles} />}
      {(tab === 'countries' || tab === 'languages') && (
        <BreakdownPanel
          kind={tab === 'countries' ? 'country' : 'language'}
          rows={breakdown(
            articles,
            tab === 'countries' ? 'country' : 'language',
          )}
          filter={filter}
          onFilter={onFilter}
          isYours={isYours}
          canFilter={canFilter}
        />
      )}
    </View>
  )
}

function PanelNoteText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
      {children}
    </Text>
  )
}

/** Who is covering it: each outlet with its logo and article count. */
function OutletsPanel({articles}: {articles: readonly DutchArticle[]}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [expanded, setExpanded] = useState(false)
  const outlets = outletsByArticles(articles)
  const shown = expanded ? outlets : outlets.slice(0, OUTLETS_SHOWN)
  return (
    <View style={[a.gap_md]}>
      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        {shown.map(group => (
          <View
            key={group.key}
            style={[
              a.flex_row,
              a.align_center,
              a.gap_xs,
              a.pl_xs,
              a.pr_sm,
              a.py_xs,
              a.rounded_sm,
              a.border,
              t.atoms.border_contrast_low,
            ]}>
            <OutletLogo outlet={group.outlet} size={20} />
            <Text emoji style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
              {group.outlet?.name ?? l`Unknown outlet`}
            </Text>
            {group.articles.length > 1 && (
              <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                {group.articles.length}
              </Text>
            )}
          </View>
        ))}
      </View>
      {!expanded && outlets.length > OUTLETS_SHOWN && (
        <Button
          label={l`Show all ${outlets.length} outlets`}
          color="secondary"
          size="small"
          style={[a.self_start]}
          onPress={() => setExpanded(true)}>
          <ButtonText>
            <Trans>Show all</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}

/**
 * Countries or languages as bars, most articles first. A row narrows the
 * coverage to its articles; the chosen row again clears it.
 */
function BreakdownPanel({
  kind,
  rows,
  filter,
  onFilter,
  isYours,
  canFilter,
}: {
  kind: CoverageFilter['kind']
  rows: BreakdownRow[]
  filter: CoverageFilter | null
  onFilter: (filter: CoverageFilter | null) => void
  isYours: (row: CoverageFilter) => boolean
  canFilter: (row: CoverageFilter) => boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const name = useFilterName()
  const [expanded, setExpanded] = useState(false)
  if (rows.length === 0) {
    return (
      <PanelNoteText>
        <Trans>The articles don’t say.</Trans>
      </PanelNoteText>
    )
  }
  const max = Math.max(...rows.map(row => row.articles))
  const shown = expanded ? rows : rows.slice(0, ROWS_SHOWN)
  return (
    <View style={[a.gap_xs, {maxWidth: 640}]}>
      <PanelNoteText>
        {kind === 'country' ? (
          <Trans>Choose a country to see only its coverage.</Trans>
        ) : (
          <Trans>Choose a language to see only its coverage.</Trans>
        )}
      </PanelNoteText>
      {shown.map(row => {
        const label = name({kind, code: row.code})
        const selected = filter?.kind === kind && filter.code === row.code
        const yours = isYours({kind, code: row.code})
        const enabled = selected || canFilter({kind, code: row.code})
        const count = plural(row.articles, {
          one: '# article',
          other: '# articles',
        })
        return (
          <Pressable
            key={row.code}
            testID={`storyBreakdown-${kind}-${row.code}`}
            accessibilityRole="button"
            accessibilityState={{selected, disabled: !enabled}}
            disabled={!enabled}
            accessibilityLabel={
              yours
                ? l`${label}, one of your languages: ${count}`
                : l`${label}: ${count}`
            }
            accessibilityHint={
              selected
                ? l`Shows all the coverage again`
                : l`Shows only this coverage below`
            }
            onPress={() => onFilter(selected ? null : {kind, code: row.code})}
            style={(state: PressState) => [
              a.flex_row,
              a.align_center,
              a.gap_md,
              a.px_sm,
              a.py_sm,
              a.rounded_sm,
              web({cursor: enabled ? 'pointer' : 'default'}),
              selected
                ? t.atoms.bg_contrast_50
                : enabled &&
                  (state.hovered || state.pressed) &&
                  t.atoms.bg_contrast_25,
            ]}>
            <View style={[{width: 120}]}>
              <Text
                emoji
                numberOfLines={1}
                style={[
                  a.text_sm,
                  selected || yours ? a.font_bold : a.font_semi_bold,
                  enabled ? t.atoms.text : t.atoms.text_contrast_medium,
                ]}>
                {label}
              </Text>
              {yours && (
                <Text
                  numberOfLines={1}
                  style={[a.text_xs, t.atoms.text_contrast_medium]}>
                  <Trans context="story figures: marks a language the reader reads">
                    Your language
                  </Trans>
                </Text>
              )}
            </View>
            <View style={[a.flex_1, a.justify_center, {height: 12}]}>
              <View
                style={[
                  {
                    height: 8,
                    borderRadius: 4,
                    width: `${Math.max(2, (row.articles / max) * 100)}%`,
                    backgroundColor: selected
                      ? t.palette.primary_600
                      : kind === 'language' && !yours
                        ? t.palette.contrast_300
                        : t.palette.primary_400,
                  },
                ]}
              />
            </View>
            <Text
              style={[
                a.text_sm,
                a.text_right,
                t.atoms.text_contrast_high,
                {minWidth: 28, fontVariant: ['tabular-nums']},
              ]}>
              {row.articles}
            </Text>
          </Pressable>
        )
      })}
      {!expanded && rows.length > ROWS_SHOWN && (
        <Button
          label={
            kind === 'country'
              ? l`Show all ${rows.length} countries`
              : l`Show all ${rows.length} languages`
          }
          color="secondary"
          size="small"
          style={[a.self_start, a.mt_xs]}
          onPress={() => setExpanded(true)}>
          <ButtonText>
            <Trans>Show all</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}
