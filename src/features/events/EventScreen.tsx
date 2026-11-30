import {useState} from 'react'
import {RefreshControl} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {HITSLOP_10} from '#/lib/constants'
import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {shareUrl} from '#/lib/sharing'
import {useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {ArrowOutOfBoxModified_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/Arrow'
import * as Layout from '#/components/Layout'
import {EventDetails} from './components/EventDetails'
import {EventGate, type LoadedEvent} from './components/EventGate'
import {getEventShareUrl} from './links'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'Event'>

/** One event: `/events/:name/:rkey`, where `name` is the host's handle or DID. */
export function EventScreen({route}: Props) {
  const {name, rkey} = route.params

  return (
    <Layout.Screen testID="eventScreen">
      <EventGate actor={name} rkey={rkey} header={<Header />}>
        {loaded => <EventScreenLoaded {...loaded} />}
      </EventGate>
    </Layout.Screen>
  )
}

function EventScreenLoaded(loaded: LoadedEvent) {
  const {event, parsed, host, refetch} = loaded
  const t = useTheme()
  const [isPTRing, setIsPTRing] = useState(false)
  useSetTitle(parsed.name)

  const onRefresh = async () => {
    setIsPTRing(true)
    await refetch()
    setIsPTRing(false)
  }

  return (
    <>
      <Header shareUrl={getEventShareUrl(event, host.handle)} />
      <Layout.Content
        refreshControl={
          <RefreshControl
            refreshing={isPTRing}
            onRefresh={() => void onRefresh()}
            tintColor={t.atoms.text.color}
            titleColor={t.atoms.text.color}
          />
        }>
        <EventDetails {...loaded} />
      </Layout.Content>
    </>
  )
}

function Header({shareUrl: url}: {shareUrl?: string}) {
  const {t: l} = useLingui()

  return (
    <Layout.Header.Outer>
      <Layout.Header.BackButton />
      <Layout.Header.Content>
        <Layout.Header.TitleText>
          <Trans>Event</Trans>
        </Layout.Header.TitleText>
      </Layout.Header.Content>
      <Layout.Header.Slot>
        {url && (
          <Button
            label={l`Share event`}
            size="small"
            variant="ghost"
            color="primary"
            shape="round"
            onPress={() => void shareUrl(url)}
            hitSlop={HITSLOP_10}
            style={[{right: -3}]}
            testID="eventShareBtn">
            <ButtonIcon icon={ShareIcon} size="md" />
          </Button>
        )}
      </Layout.Header.Slot>
    </Layout.Header.Outer>
  )
}
