import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {Section, SectionStack, useNewsSurfaces} from '#/components/news/section'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {LeadVideo} from '#/features/watch/components/LeadVideo'
import {type WatchShelfId} from '#/features/watch/plan'
import {useShelfTitle} from '#/features/watch/titles'
import {useWatch, type WatchItem} from '#/features/watch/useWatch'

/**
 * Watch: a video front page that ends. A lead video on its own row, then
 * shelves in a fixed order (Trending, From publications you follow, Shorts,
 * From your place, Latest), each with a See all page. Nothing plays until
 * tapped: a video opens its page, a short the shorts player.
 */
export function WatchScreen() {
  const {t: l} = useLingui()
  useSetTitle(l({message: 'Videos', context: 'news app navigation: videos'}))
  const surfaces = useNewsSurfaces()
  const {plan, place, isLoading, isError, updatedAt, refetch} = useWatch()
  const shelfTitle = useShelfTitle()
  const {hasSession} = useSession()

  const shelf = (id: WatchShelfId, videos: WatchItem[]) => (
    <Section
      key={id}
      testID={`watchShelf-${id}`}
      title={shelfTitle(id, place)}
      layout={id === 'shorts' ? 'coverRow' : 'grid'}
      coverSize="medium"
      maxRows={id === 'shorts' ? 1 : 2}
      items={videos}
      keyExtractor={video => video.uri}
      hasPicture={() => true}
      renderItem={video => <VideoCard video={video.card} />}
      actions={[
        {
          label: l`See all: ${shelfTitle(id, place)}`,
          text: l({message: 'See all', context: 'Watch shelf: open its page'}),
          to: `/watch/${id}`,
        },
      ]}
    />
  )

  const blocks: React.ReactNode[] = []
  for (const s of plan.shelves) {
    /* Where the reader's publications would be, an offer to follow some. */
    if (s.id === 'shorts' && plan.suggestFollows && hasSession) {
      blocks.push(<FollowPrompt key="follow" />)
    }
    blocks.push(shelf(s.id, s.videos))
  }

  return (
    <Layout.Screen
      testID="watchScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        testID="watchScroll"
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID="watchPage">
          <PageHeader
            title={l({
              message: 'Videos',
              context: 'news app navigation: videos',
            })}
            description={l`Video from the publications on Mu News: what people are watching, and what’s new from the titles and places you follow.`}
            updatedAt={updatedAt}
          />
          {isLoading ? (
            <View style={[a.p_2xl, a.align_center]}>
              <Loader size="lg" />
            </View>
          ) : isError ? (
            <View style={[a.align_center, a.gap_md, a.py_2xl]}>
              <Text>
                <Trans>Couldn’t load videos.</Trans>
              </Text>
              <Button
                label={l`Try again`}
                color="secondary"
                size="small"
                onPress={refetch}>
                <ButtonText>
                  <Trans>Try again</Trans>
                </ButtonText>
              </Button>
            </View>
          ) : !plan.lead && plan.shelves.length === 0 ? (
            <Text style={[a.text_md, a.text_center, a.py_2xl]}>
              <Trans>No recent videos.</Trans>
            </Text>
          ) : (
            <>
              {plan.lead && <LeadVideo video={plan.lead.card} />}
              {blocks}
            </>
          )}
        </SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}

/** In place of the publications shelf when the reader follows none. */
function FollowPrompt() {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View
      testID="watchFollowPrompt"
      style={[a.rounded_md, a.p_xl, a.gap_md, t.atoms.bg_contrast_25]}>
      <Text style={[a.text_lg, a.font_semi_bold, t.atoms.text]}>
        <Trans>See video from the publications you choose</Trans>
      </Text>
      <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
        <Trans>Follow publications and their newest videos show up here.</Trans>
      </Text>
      <View style={[a.flex_row]}>
        <Link
          to="/publications"
          label={l`Find publications to follow`}
          color="primary"
          size="small">
          <ButtonText>
            <Trans>Find publications</Trans>
          </ButtonText>
        </Link>
      </View>
    </View>
  )
}
