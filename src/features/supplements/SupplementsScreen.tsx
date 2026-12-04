import {ScrollView, View} from 'react-native'
import {type DidString} from '@atproto/syntax'
import {Trans, useLingui} from '@lingui/react/macro'

import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {useSession} from '#/state/session'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {
  ExploreColumn,
  ExploreHeaderOuter,
  ExploreSpreadBorders,
  useExploreSpread,
} from '#/features/news/explore/components/ExploreColumn'
import {Rows, SupplementCard} from './components'
import {type StoredSupplement} from './records'
import {useSupplementsQuery} from './state'
import {groupSupplements, localDay} from './supplement'

/**
 * The signed-in account's own supplements, upcoming, current and archived,
 * with **New supplement**. Readers find supplements where an editor pins them
 * on a frontpage; this is where the editor keeps track of all of theirs.
 */
export function SupplementsScreen(
  _props: NativeStackScreenProps<CommonNavigatorParams, 'Supplements'>,
) {
  const {currentAccount} = useSession()
  const {t: l} = useLingui()
  return (
    <Layout.Screen testID="supplementsScreen" noCenterBorders>
      <ExploreSpreadBorders />
      <ExploreHeaderOuter>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Your supplements</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Link
          testID="supplementNew"
          to="/news/supplements/new"
          label={l`New supplement`}
          size="small"
          color="primary">
          <ButtonIcon icon={PlusIcon} />
          <ButtonText>
            <Trans context="Create a supplement">New</Trans>
          </ButtonText>
        </Link>
      </ExploreHeaderOuter>
      <ScrollView>
        <ExploreColumn>
          {currentAccount && <OwnSupplements did={currentAccount.did} />}
        </ExploreColumn>
      </ScrollView>
    </Layout.Screen>
  )
}

function OwnSupplements({did}: {did: DidString}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {wide} = useExploreSpread()
  const {gtMobile} = useBreakpoints()
  const query = useSupplementsQuery(did)
  const {upcoming, current, archived} = groupSupplements(
    query.data ?? [],
    localDay(),
    did,
  )
  const columns = wide ? 3 : gtMobile ? 2 : 1

  if (query.isPending)
    return (
      <View style={[a.p_2xl, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  if (query.isError)
    return (
      <View style={[a.p_2xl, a.align_center, a.gap_md]}>
        <Text style={[a.text_md, a.text_center]}>
          <Trans>Couldn’t load your supplements.</Trans>
        </Text>
        <Button
          label={l`Try again`}
          size="small"
          color="secondary"
          onPress={() => void query.refetch()}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      </View>
    )
  if (!upcoming.length && !current.length && !archived.length)
    return (
      <View style={[a.p_2xl, a.gap_sm]}>
        <Text style={[a.text_md, a.font_semi_bold]}>
          <Trans>No supplements yet.</Trans>
        </Text>
        <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
          <Trans>
            A supplement gathers coverage of a temporary theme, such as an
            election. Once published, add it to your front page from the +
            between stories.
          </Trans>
        </Text>
      </View>
    )
  return (
    <View style={[a.px_lg, a.py_lg, a.gap_2xl]}>
      <Group
        title={l({
          message: 'Upcoming',
          context: 'Supplements before their start date',
        })}
        supplements={upcoming}
        columns={columns}
      />
      <Group
        title={l({
          message: 'Current',
          context: 'Supplements between their dates',
        })}
        supplements={current}
        columns={columns}
      />
      <Group
        title={l({
          message: 'Archive',
          context: 'Supplements past their end date',
        })}
        supplements={archived}
        columns={columns}
      />
    </View>
  )
}

function Group({
  title,
  supplements,
  columns,
}: {
  title: string
  supplements: StoredSupplement[]
  columns: number
}) {
  if (!supplements.length) return null
  return (
    <View style={[a.gap_md]}>
      <Text accessibilityRole="header" style={[a.text_xl, a.font_bold]}>
        {title}
      </Text>
      <Rows items={supplements} columns={columns} keyOf={({rkey}) => rkey}>
        {stored => <SupplementCard stored={stored} />}
      </Rows>
    </View>
  )
}
