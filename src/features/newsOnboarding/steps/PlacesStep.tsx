import {useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as TextField from '#/components/forms/TextField'
import {MagnifyingGlass_Stroke2_Corner0_Rounded as Search} from '#/components/icons/MagnifyingGlass'
import {PinLocation_Stroke2_Corner0_Rounded as Pin} from '#/components/icons/PinLocation'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {Pill} from '../components/Pill'
import {PillRow, Section} from '../components/Section'
import {type StepProps, StepShell} from '../components/StepShell'
import {PLACES} from '../data/places'
import {
  parentMix,
  placeById,
  placeFlag,
  placeName,
  searchPlaces,
} from '../logic/places'
import {locationSuggestions, suggestPlaces} from '../logic/suggest'
import {dispatchOnboarding, useOnboardingState} from '../state'
import {type Place, type PlaceId} from '../types'

/** Whether this browser can be asked for a position. */
function canLocate() {
  return typeof navigator !== 'undefined' && !!navigator.geolocation
}

/**
 * Step 4: places, from Global down to cities. Device locale and time zone
 * suggest a starting row (never ticked); precise location is asked only when
 * “Use my location” is tapped.
 */
export function PlacesStep({
  device,
  onBack,
  onContinue,
  devControls,
}: StepProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {selection} = useOnboardingState()
  const [query, setQuery] = useState('')
  const [located, setLocated] = useState<PlaceId[]>([])
  const [locating, setLocating] = useState(false)
  const language = selection.appLanguage
  const picked = selection.places

  const suggested = [...located, ...suggestPlaces(device)]
    .filter((id, i, all) => all.indexOf(id) === i)
    .map(placeById)
    .filter((p): p is Place => !!p)
  const suggestedIds = new Set(suggested.map(p => p.id))
  const world = PLACES.filter(
    p =>
      (p.kind === 'global' || p.kind === 'worldRegion') &&
      !suggestedIds.has(p.id),
  )
  const countries = PLACES.filter(
    p => p.kind === 'country' && !suggestedIds.has(p.id),
  ).sort((x, y) => placeName(x, language).localeCompare(placeName(y, language)))
  const shown = new Set([
    ...suggestedIds,
    ...world.map(p => p.id),
    ...countries.map(p => p.id),
  ])
  /* Regions and cities picked from search stay visible here. */
  const others = picked
    .filter(id => !shown.has(id))
    .map(placeById)
    .filter((p): p is Place => !!p)
  const results = searchPlaces(query, language).filter(
    p => !shown.has(p.id) && !others.includes(p),
  )

  const withContext = (place: Place) => {
    const parents = parentMix(place.id)
    return parents.length
      ? `${placeName(place, language)} · ${parents
          .map(p => placeName(p, language))
          .join(', ')}`
      : placeName(place, language)
  }

  const pill = (place: Place, opts: {tag?: string; context?: boolean} = {}) => (
    <Pill
      key={place.id}
      testID={`place-${place.id}`}
      name={place.id}
      label={`${placeFlag(place)} ${
        opts.context ? withContext(place) : placeName(place, language)
      }`}
      tag={opts.tag}
      selected={picked.includes(place.id)}
      onToggle={() =>
        dispatchOnboarding({type: 'toggle', field: 'places', value: place.id})
      }
    />
  )

  const locate = () => {
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      position => {
        setLocating(false)
        const ids = locationSuggestions(
          position.coords.latitude,
          position.coords.longitude,
        )
        if (ids.length) {
          setLocated(ids)
        } else {
          Toast.show(l`No major city found near you – try searching instead.`, {
            type: 'info',
          })
        }
      },
      () => {
        setLocating(false)
        Toast.show(l`Couldn’t get your location – try searching instead.`, {
          type: 'info',
        })
      },
      {timeout: 10000, maximumAge: 600000},
    )
  }

  const notes = picked
    .map(placeById)
    .filter((p): p is Place => p?.kind === 'city')
    .map(city => {
      /* Vienna's region is also “Vienna”; name it once. */
      const own = placeName(city, language)
      const parents = parentMix(city.id)
        .map(p => placeName(p, language))
        .filter(name => name !== own)
      return {
        id: city.id,
        text: l`${placeName(city, language)} includes top stories from ${parents.join(
          l({message: ' and ', context: 'joins two place names'}),
        )}.`,
      }
    })

  return (
    <StepShell
      step="places"
      title={l`Where do you want news from?`}
      subtitle={l`Near and far – pick as many places as you like.`}
      header={
        notes.length > 0 && (
          <View style={[a.gap_2xs]} accessibilityLiveRegion="polite">
            {notes.map(note => (
              <Text
                key={note.id}
                testID={`parentMixNote-${note.id}`}
                style={[
                  a.text_sm,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                {note.text}
              </Text>
            ))}
          </View>
        )
      }
      footerNote={
        picked.length
          ? undefined
          : l`If you skip this, you’ll get Global and Europe.`
      }
      onBack={onBack}
      onContinue={onContinue}
      devControls={devControls}>
      <Section
        title={l`Suggested for you`}
        hint={l`From your device’s region and time zone`}>
        <PillRow label={l`Suggested places`}>
          {suggested.map(p => pill(p, {tag: l`Suggested`}))}
        </PillRow>
        {canLocate() && (
          <View style={[a.flex_row]}>
            <Button
              testID="useMyLocation"
              label={l`Use my location`}
              color="secondary"
              size="small"
              disabled={locating}
              onPress={locate}>
              <ButtonIcon icon={Pin} />
              <ButtonText>{l`Use my location`}</ButtonText>
            </Button>
          </View>
        )}
      </Section>
      <Section title={l`Around the world`}>
        <PillRow label={l`World regions`}>{world.map(p => pill(p))}</PillRow>
      </Section>
      <Section title={l`Countries`}>
        <PillRow label={l`Countries`}>{countries.map(p => pill(p))}</PillRow>
      </Section>
      <Section
        title={l`Regions and cities`}
        hint={l`Search for a state, region or city.`}>
        <TextField.Root>
          <TextField.Icon icon={Search} />
          <TextField.Input
            testID="placeSearch"
            label={l`Search places`}
            placeholder={l`Search places`}
            value={query}
            onChangeText={setQuery}
          />
        </TextField.Root>
        {(others.length > 0 || results.length > 0) && (
          <PillRow label={l`Regions and cities`}>
            {others.map(p => pill(p, {context: true}))}
            {results.map(p => pill(p, {context: true}))}
          </PillRow>
        )}
      </Section>
    </StepShell>
  )
}
