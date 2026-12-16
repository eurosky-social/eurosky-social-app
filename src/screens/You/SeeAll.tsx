import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {PageHeader} from '#/components/news/PageHeader'
import {useNewsSurfaces} from '#/components/news/section'
import {gridColumns} from '#/components/news/section/plan'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {isReadable} from '#/features/stories/language'
import {
  peopleColumns,
  PersonTile,
} from '../Publisher/components/PublicationParts'
import {EmptyLine, Rows} from './components/parts'
import {PersonWithOutlet} from './components/PeopleBlock'
import {Loading, YourPublicationCard} from './components/PublicationBlocks'
import {useYourPeople, useYourPublications} from './data'
import {YouFrame} from './index'

function useBack() {
  const {t: l} = useLingui()
  return {
    to: '/you',
    label: l`Back to You`,
    text: l({message: 'You', context: "news app: the reader's own page"}),
  }
}

/** Every publication the reader follows, newest follows first. */
export function YouPublicationsScreen() {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const languages = useNewsLanguages()
  const data = useYourPublications()
  const back = useBack()
  useSetTitle(l`Publications you follow`)
  const count = data.followed.length
  return (
    <YouFrame testID="youPublicationsScreen" background={surfaces.page}>
      <PageHeader
        back={back}
        title={l`Publications you follow`}
        description={
          data.isPending || count === 0
            ? undefined
            : plural(count, {
                one: 'You follow # publication. Newest follows first.',
                other: 'You follow # publications. Newest follows first.',
              })
        }
      />
      {data.followed.length === 0 ? (
        data.isPending ? (
          <Loading />
        ) : (
          <EmptyLine
            text={l`You don’t follow any publications yet.`}
            action={{
              to: '/publications',
              label: l`Find publications to follow`,
              text: l`Find publications`,
            }}
          />
        )
      ) : (
        <Rows
          testID="youPublicationsAll"
          items={data.followed}
          keyExtractor={publisher => publisher.id}
          columns={width => gridColumns('coverGrid', width, 'small')}
          renderItem={publisher => (
            <YourPublicationCard
              publisher={publisher}
              size="small"
              profile={data.profileByDid.get(publisher.did)}
              opts={data.opts}
              note={
                publisher.language && !isReadable(publisher.language, languages)
                  ? l`Not in your languages`
                  : undefined
              }
            />
          )}
        />
      )}
    </YouFrame>
  )
}

/** Every journalist and desk the reader follows, newest follows first. */
export function YouPeopleScreen() {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const opts = useModerationOpts()
  const data = useYourPeople()
  const back = useBack()
  useSetTitle(l`Journalists and desks you follow`)
  return (
    <YouFrame testID="youPeopleScreen" background={surfaces.page}>
      <PageHeader
        back={back}
        title={l`Journalists and desks you follow`}
        description={
          data.isPending || data.total === 0
            ? undefined
            : plural(data.total, {
                one: 'You follow # journalist or desk at the publications Mu News reads.',
                other:
                  'You follow # journalists and desks at the publications Mu News reads.',
              })
        }
      />
      {data.people.length === 0 || !opts ? (
        data.isPending || !opts ? (
          <Loading />
        ) : (
          <EmptyLine
            text={l`You don’t follow any journalists or desks yet. A publication’s page lists its own.`}
            action={{
              to: '/publications',
              label: l`Find publications`,
              text: l`Find publications`,
            }}
          />
        )
      ) : (
        <Rows
          testID="youPeopleAll"
          items={data.people}
          keyExtractor={profile => profile.did}
          columns={peopleColumns}
          renderItem={profile => (
            <PersonWithOutlet
              outlet={data.outletFor(profile)}
              tile={<PersonTile profile={profile} moderationOpts={opts} />}
            />
          )}
        />
      )}
    </YouFrame>
  )
}
