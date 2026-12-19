import {useState} from 'react'
import {ScrollView, useWindowDimensions, View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'
import {useNavigationState} from '@react-navigation/native'

import {getCurrentRoute} from '#/lib/routes/helpers'
import {useSession} from '#/state/session'
import {ExperimentalColumn} from '#/view/shell/desktop/ExperimentalColumn'
import {DesktopFeeds} from '#/view/shell/desktop/Feeds'
import {DesktopSearch} from '#/view/shell/desktop/Search'
import {
  atoms as a,
  tokens,
  useGutters,
  useLayoutBreakpoints,
  useTheme,
  web,
} from '#/alf'
import {AppLanguageDropdown} from '#/components/AppLanguageDropdown'
import {ButtonIcon, ButtonText} from '#/components/Button'
import {Message_Stroke2_Corner0_Rounded as Message} from '#/components/icons/Message'
import {CENTER_COLUMN_WIDTH, useCenterColumnOffset} from '#/components/Layout'
import {InlineLinkText, Link} from '#/components/Link'
import {Portal} from '#/components/Portal'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'
import {
  APP_QR_CARD_MARGIN,
  APP_QR_CARD_WIDTH,
  AppQrCard,
} from '#/features/appQrCard'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {
  COLUMN_GAP,
  shellTabOf,
  useTabbedLayout,
} from '#/features/experimentalWeb/shell'
import {FrontpageRightRail} from '#/features/frontpages/components/FrontpageRightRail'
import {NewsroomRightRail as LegacyFrontpageRightRail} from '#/features/frontpages/legacy/NewsroomRightRail'
import {NewsArticleRightRail} from '#/features/news/article/NewsArticleRightRail'
import {NEWS_V2_ENABLED} from '#/features/newsFeed/config'
import {NewsFeedRightRail as LegacyNewsFeedRightRail} from '#/features/newsFeed/legacy/NewsFeedRightRail'

export function DesktopRightNav({
  routeName,
  routeParams,
}: {
  routeName: string
  routeParams?: object
}) {
  const t = useTheme()
  const {_} = useLingui()
  const {hasSession} = useSession()
  const shellGutters = useGutters(['base', 0, 'base', 'wide'])
  /*
   * EUROSKY: in the tabbed shell of the experimental web build the column
   * starts under the top bar, level with the sheet beside it and a set gap
   * away from it, and the Minis tab has no right column at all: a mini
   * gets the room.
   */
  const tabbed = useTabbedLayout()
  const gutters = tabbed
    ? {...shellGutters, paddingTop: 0, paddingLeft: COLUMN_GAP}
    : shellGutters
  const top = tabbed ? tabbed.top : 0
  const maxHeight = tabbed ? `calc(100vh - ${tabbed.top}px)` : '100vh'
  const frontpageView = useNavigationState(state =>
    state
      ? (getCurrentRoute(state).params as {view?: string} | undefined)?.view
      : undefined,
  )
  const isPublicationSpread =
    NEWS_V2_ENABLED &&
    routeName === 'Frontpage' &&
    frontpageView !== 'conversation'
  const isSearchScreen = routeName === 'Search'
  const isMessagesRelatedScreen = routeName.startsWith('Messages')
  const {
    rightNavVisible,
    centerColumnOffset: narrow,
    leftNavMinimal,
  } = useLayoutBreakpoints()
  const centerColumnOffset = useCenterColumnOffset()
  const {width: windowWidth} = useWindowDimensions()
  const [height, setHeight] = useState(0)

  /*
   * The news hub pages lay themselves out across the center and right
   * columns, so the shell leaves the right column to them. The news feed
   * keeps a right column but draws it itself (see `NewsFeedRailColumn`).
   */
  const isNewsExplore =
    NEWS_V2_ENABLED &&
    (routeName === 'NewsExplore' ||
      routeName === 'NewsOutlets' ||
      routeName === 'Supplements' ||
      routeName === 'SupplementNew' ||
      routeName === 'Supplement' ||
      routeName === 'OutletDirectory' ||
      routeName === 'NewsFeed' ||
      routeName === 'NewsSettings')

  // Eurosky: a video's moments take the right column for their panel
  // (`WideVideoMoments`).
  const isVideoMoments = routeName === 'PostVideo' || routeName === 'PostMoment'

  if (
    !rightNavVisible ||
    isMessagesRelatedScreen ||
    isNewsExplore ||
    isPublicationSpread ||
    isVideoMoments ||
    (tabbed && shellTabOf(routeName) === 'minis')
  ) {
    return null
  }

  /*
   * EUROSKY: the experimental web build's wider center column leaves the
   * right column less than its 300 in a window just past the breakpoint.
   */
  const roomAtTheSide =
    windowWidth / 2 - CENTER_COLUMN_WIDTH / 2 - gutters.paddingLeft - 12
  const width = tabbed
    ? tabbed.rightColumnWidth
    : narrow
      ? 250
      : EXPERIMENTAL_WEB_ENABLED
        ? Math.max(250, Math.min(300, roomAtTheSide))
        : 300
  const translateX = CENTER_COLUMN_WIDTH / 2 + centerColumnOffset
  const outerWidth = width + gutters.paddingLeft + 2

  /*
   * The app QR card is fixed to the viewport corner. When it's horizontally
   * over this sidebar it must fit below the sidebar's content. Ignores the
   * scrollbar offset, which is only non-zero while a modal is open.
   */
  const right = windowWidth / 2 + translateX + outerWidth
  const qrCardOverlaps =
    windowWidth - APP_QR_CARD_MARGIN - APP_QR_CARD_WIDTH < right

  // The news surfaces swap the default search/feeds column for their own
  // rails, each cross-linking the other.
  const railContent =
    routeName === 'Frontpage' ? (
      NEWS_V2_ENABLED ? (
        <FrontpageRightRail />
      ) : (
        <LegacyFrontpageRightRail />
      )
    ) : !NEWS_V2_ENABLED ? (
      routeName === 'NewsFeed' ? (
        <LegacyNewsFeedRightRail />
      ) : null
    ) : routeName === 'NewsArticle' ? (
      <NewsArticleRightRail />
    ) : null

  if (railContent) {
    return (
      <View
        style={[
          {
            // The rail's modules carry their own px_lg edge padding and 2xl
            // top padding (they are shared with the Explore screen), so back
            // those out of the shell gutters to keep the rail's content
            // aligned with the other right columns.
            paddingTop: 0,
            paddingBottom: gutters.paddingBottom,
            paddingLeft: gutters.paddingLeft - tokens.space.lg,
          },
          a.pr_2xs,
          web({
            position: 'fixed',
            left: '50%',
            transform: [
              {
                translateX,
              },
              ...a.scrollbar_offset.transform,
            ],
            width: width + gutters.paddingLeft + 2,
            top,
            maxHeight,
          }),
        ]}>
        <ScrollView showsVerticalScrollIndicator={false}>
          {railContent}
        </ScrollView>
      </View>
    )
  }

  return (
    <View
      onLayout={e => setHeight(e.nativeEvent.layout.height)}
      style={[
        gutters,
        a.gap_lg,
        a.pr_2xs,
        web({
          position: 'fixed',
          left: '50%',
          transform: [{translateX}, ...a.scrollbar_offset.transform],
          /**
           * Compensate for the right padding above (2px) to retain intended width.
           */
          width: outerWidth,
          top,
          maxHeight,
        }),
      ]}>
      {/* EUROSKY: the tabbed shell has the search box in its top bar. */}
      {!isSearchScreen && !tabbed && <DesktopSearch />}

      {EXPERIMENTAL_WEB_ENABLED ? (
        hasSession && <ExperimentalColumn />
      ) : (
        <>
          {hasSession && <DesktopFeeds />}

          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            <Link
              to={BRAND.links.donate}
              label={_(msg`Donate`)}
              color="secondary"
              size="small"
              variant="outline"
              style={{backgroundColor: 'transparent'}}>
              <ButtonText>
                <Trans>Donate</Trans>
              </ButtonText>
            </Link>
            {hasSession && (
              <Link
                to={BRAND.links.feedback}
                label={_(msg`Send feedback`)}
                color="secondary"
                size="small"
                variant="outline"
                style={{backgroundColor: 'transparent'}}>
                <ButtonIcon icon={Message} position="left" />
                <ButtonText>
                  <Trans>Feedback</Trans>
                </ButtonText>
              </Link>
            )}
          </View>

          <Text style={[a.leading_snug, t.atoms.text_contrast_low]}>
            <InlineLinkText
              to={BRAND.links.privacy}
              style={[t.atoms.text_contrast_medium]}
              label={_(msg`Privacy`)}>
              {_(msg`Privacy`)}
            </InlineLinkText>
            <Text style={[t.atoms.text_contrast_low]}>{' ∙ '}</Text>
            <InlineLinkText
              to={BRAND.links.tos}
              style={[t.atoms.text_contrast_medium]}
              label={_(msg`Terms`)}>
              {_(msg`Terms`)}
            </InlineLinkText>
          </Text>
        </>
      )}

      {!hasSession && leftNavMinimal && (
        <View style={[a.w_full, {height: 32}]}>
          <AppLanguageDropdown />
        </View>
      )}

      {/* Portaled out of this view, whose transform would anchor `fixed` */}
      <Portal>
        <AppQrCard
          routeName={routeName}
          routeParams={routeParams}
          avoidTop={qrCardOverlaps ? height - gutters.paddingBottom : 0}
          aboveBottomBar={leftNavMinimal}
        />
      </Portal>
    </View>
  )
}
