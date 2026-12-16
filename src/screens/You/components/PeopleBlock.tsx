import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {
  peopleColumns,
  PersonTile,
} from '../../Publisher/components/PublicationParts'
import {type useYourPeople} from '../data'
import {EmptyLine, GridBlock} from './parts'
import {Loading} from './PublicationBlocks'

type YourPeople = ReturnType<typeof useYourPeople>

/** As many people as three rows hold at the widest. */
export const PEOPLE_SHOWN = peopleColumns(1400) * 3

/**
 * The journalists and desks the reader follows, newest follows first, each
 * with the publication they are under and their Follow button, in up to
 * three rows, then See all.
 */
export function PeopleBlock({data}: {data: YourPeople}) {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  return (
    <GridBlock
      testID="youPeople"
      title={l`Journalists and desks you follow`}
      items={opts ? data.people : []}
      total={data.total}
      keyExtractor={profile => profile.did}
      columns={peopleColumns}
      renderItem={profile =>
        opts ? (
          <PersonWithOutlet
            outlet={data.outletFor(profile)}
            tile={<PersonTile profile={profile} moderationOpts={opts} />}
          />
        ) : null
      }
      seeAll={{
        to: '/you/people',
        label: l`See all the journalists and desks you follow`,
        text: count => (count === undefined ? l`See all` : l`See all ${count}`),
      }}
      empty={
        data.isPending || !opts ? (
          <Loading />
        ) : (
          <EmptyLine
            testID="youPeopleEmpty"
            text={
              data.isError
                ? l`Couldn’t load the journalists and desks you follow.`
                : l`You don’t follow any journalists or desks yet. A publication’s page lists its own.`
            }
            action={
              data.isError
                ? {
                    label: l`Try loading them again`,
                    text: l`Try again`,
                    onPress: data.refetch,
                  }
                : {
                    to: '/publications',
                    label: l`Find publications`,
                    text: l`Find publications`,
                  }
            }
          />
        )
      }
    />
  )
}

/** A person's tile with the publication they are under beneath it. */
export function PersonWithOutlet({
  outlet,
  tile,
}: {
  outlet?: string
  tile: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.flex_1, a.gap_xs]}>
      {tile}
      {outlet && (
        <Text
          emoji
          numberOfLines={1}
          style={[
            a.text_xs,
            a.text_center,
            a.leading_snug,
            t.atoms.text_contrast_medium,
          ]}>
          {outlet}
        </Text>
      )}
    </View>
  )
}
