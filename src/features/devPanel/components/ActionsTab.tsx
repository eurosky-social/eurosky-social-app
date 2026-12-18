import {useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {useNewsLocation} from '#/features/newsLocation'
import {useNewsPreferences} from '#/features/newsPreferences'
import {account} from '#/storage'
import {clock} from '../capture'

/** A delete asks for a second press within this long. */
const CONFIRM_MS = 5000

/**
 * Things to reset while testing, for the signed-in account: its news
 * preferences, its shared location, and the first run.
 */
export function ActionsTab() {
  const navigation = useNavigation<NavigationProp>()
  const {currentAccount} = useSession()
  const {preferences, reset} = useNewsPreferences()
  const {location} = useNewsLocation()
  const [done, setDone] = useState<Record<string, number>>({})
  const mark = (id: string) => setDone(d => ({...d, [id]: Date.now()}))

  const deleteLocation = () => {
    /* `pwi` is where newsLocation keeps a signed-out reader's location. */
    const scope = currentAccount?.did ?? 'pwi'
    account.remove([scope, 'newsLocation'])
    account.remove([scope, 'newsLocationRemoved'])
    account.remove([scope, 'newsLocationOfferClosed'])
    mark('location')
  }

  const prefsNow = [
    count(preferences.places.length, 'place'),
    count(preferences.languages.length, 'language'),
    count(preferences.topics.length, 'topic'),
    `setup ${preferences.onboarded ?? 'not run'}`,
    preferences.welcomed ? 'welcome seen' : 'welcome not seen',
  ].join(', ')

  const locationNow =
    location.status === 'shared'
      ? `shared${location.location.country ? `, in ${location.location.country.toUpperCase()}` : ''}, updated ${clock(location.location.updatedAt)}`
      : location.status === 'none' && location.note
        ? `none (${location.note})`
        : location.status

  return (
    <View style={[a.gap_md, a.p_md]}>
      <Action
        testID="devPanel-deletePreferences"
        title="Delete my news preferences"
        description="Places, languages and topics, on the account and this device, and whether setup ran or the welcome was seen. Followed publications stay."
        now={prefsNow}
        doneAt={done.preferences}
        button="Delete"
        confirm
        onPress={() => {
          reset()
          mark('preferences')
        }}
      />
      <Action
        testID="devPanel-deleteLocation"
        title="Delete my location"
        description="The shared location on this device, and whether it was removed or Today's offer closed. The browser still remembers its permission: reset that in the site settings to see its question again."
        now={locationNow}
        doneAt={done.location}
        button="Delete"
        confirm
        onPress={deleteLocation}
      />
      <Action
        testID="devPanel-startOnboarding"
        title="Start onboarding"
        description="Clears your news preferences, as the old sidebar button did, and opens setup."
        button="Start"
        onPress={() => {
          reset()
          navigation.navigate('TodaySetup')
        }}
      />
      {IS_WEB && (
        <Action
          testID="devPanel-reload"
          title="Reload the app"
          description="Starts again from nothing kept in memory, such as a location this session already looked up."
          button="Reload"
          onPress={() => globalThis.location?.reload()}
        />
      )}
    </View>
  )
}

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}

function Action({
  title,
  description,
  now,
  doneAt,
  button,
  confirm = false,
  onPress,
  testID,
}: {
  title: string
  description: string
  /** What it would change, as it is now. */
  now?: string
  doneAt?: number
  button: string
  /** Ask for a second press first. */
  confirm?: boolean
  onPress: () => void
  testID: string
}) {
  const t = useTheme()
  const [armed, setArmed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const press = () => {
    clearTimeout(timer.current)
    if (confirm && !armed) {
      setArmed(true)
      timer.current = setTimeout(() => setArmed(false), CONFIRM_MS)
      return
    }
    setArmed(false)
    onPress()
  }
  return (
    <View
      style={[
        a.flex_row,
        a.align_start,
        a.gap_md,
        a.p_md,
        a.rounded_md,
        t.atoms.bg_contrast_25,
      ]}>
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text style={[a.text_sm, a.font_semi_bold]}>{title}</Text>
        <Text style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}>
          {description}
        </Text>
        {now !== undefined && (
          <Text style={[a.text_xs, a.leading_snug, t.atoms.text]}>
            Now: {now}
          </Text>
        )}
        {doneAt !== undefined && (
          <Text
            style={[
              a.text_xs,
              a.font_semi_bold,
              {color: t.palette.positive_600},
            ]}>
            Done at {clock(doneAt)}
          </Text>
        )}
      </View>
      <Button
        testID={testID}
        label={armed ? `Confirm: ${title}` : title}
        size="small"
        color={confirm ? (armed ? 'negative' : 'negative_subtle') : 'secondary'}
        onPress={press}>
        <ButtonText>{armed ? 'Confirm' : button}</ButtonText>
      </Button>
    </View>
  )
}
