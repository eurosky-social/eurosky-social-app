import {useState} from 'react'
import {Pressable, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme, web} from '#/alf'
import * as Dialog from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {MagnifyingGlass_Stroke2_Corner0_Rounded as Search} from '#/components/icons/MagnifyingGlass'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {usePlaceNames} from '../names'
import {
  CONTINENT_IDS,
  CONTINENTS,
  EU,
  EU_COUNTRIES,
  GLOBAL,
  searchPlaces,
} from '../places'
import {HoverPressable} from './parts'

type Mode = 'home' | 'places'

/** Places are named in the app's language. */
function useLabel(_mode: Mode) {
  return usePlaceNames().placeName
}

/** Matches for a place search, for a tag input. */
export function usePlaceSearch(mode: Mode) {
  return useSearch(mode)
}

/** What kind of place an id is, said quietly beside a match. */
export function usePlaceKind() {
  const {t: l} = useLingui()
  return (id: string) =>
    id === GLOBAL
      ? l({message: 'Everywhere', context: 'kind of place'})
      : id === EU
        ? l({message: 'Union', context: 'kind of place'})
        : id.startsWith('c:')
          ? l({message: 'Continent', context: 'kind of place'})
          : l({message: 'Country', context: 'kind of place'})
}

function useSearch(mode: Mode) {
  const {placeName, localPlaceName} = usePlaceNames()
  return (query: string) =>
    searchPlaces(query, {
      nameOf: placeName,
      localNameOf: localPlaceName,
      countriesOnly: mode === 'home',
    })
}

/**
 * A search field with its matches listed under it, for wide screens. Arrow
 * keys move through the matches and Enter picks one.
 */
export function PlaceSearch({
  mode,
  selected,
  onPick,
  label,
}: {
  mode: Mode
  selected: readonly string[]
  onPick: (id: string) => void
  label: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {placeIcon} = usePlaceNames()
  const placeName = useLabel(mode)
  const search = useSearch(mode)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const results = search(query)
  const pick = (id: string) => {
    onPick(id)
    setQuery('')
    setActive(0)
  }
  const kindOf = (id: string) =>
    selected.includes(id)
      ? l({message: 'Added', context: 'place already chosen'})
      : id === GLOBAL
        ? l({message: 'Everywhere', context: 'kind of place'})
        : id === EU
          ? l({message: 'Union', context: 'kind of place'})
          : id.startsWith('c:')
            ? l({message: 'Continent', context: 'kind of place'})
            : l({message: 'Country', context: 'kind of place'})
  return (
    <View style={[a.gap_xs]}>
      <TextField.Root>
        <TextField.Icon icon={Search} />
        <TextField.Input
          label={label}
          placeholder={label}
          value={query}
          onChangeText={text => {
            setQuery(text)
            setActive(0)
          }}
          autoComplete="off"
          autoCorrect={false}
          accessibilityRole="combobox"
          aria-expanded={results.length > 0}
          onKeyPress={e => {
            const key = (e.nativeEvent as {key: string}).key
            if (key === 'ArrowDown' && results.length) {
              e.preventDefault?.()
              setActive((active + 1) % results.length)
            } else if (key === 'ArrowUp' && results.length) {
              e.preventDefault?.()
              setActive((active - 1 + results.length) % results.length)
            } else if (key === 'Escape') {
              setQuery('')
            }
          }}
          onSubmitEditing={() => {
            if (results[active]) pick(results[active])
          }}
        />
      </TextField.Root>
      {query.trim() !== '' && (
        <View
          style={[
            a.border,
            a.p_xs,
            {
              borderRadius: 16,
              borderColor: t.palette.contrast_100,
              backgroundColor: surfaces.card,
            },
          ]}>
          {results.length === 0 ? (
            <Text style={[a.p_sm, a.text_sm, t.atoms.text_contrast_medium]}>
              {l`No match. States and cities are coming later.`}
            </Text>
          ) : (
            results.map((id, i) => (
              <Pressable
                key={id}
                role="option"
                aria-selected={i === active}
                accessibilityLabel={placeName(id)}
                accessibilityHint=""
                onPress={() => pick(id)}
                onHoverIn={() => setActive(i)}
                style={[
                  a.flex_row,
                  a.align_center,
                  a.gap_sm,
                  a.px_sm,
                  {
                    minHeight: 44,
                    borderRadius: 10,
                    backgroundColor:
                      i === active ? surfaces.accent.surface : 'transparent',
                  },
                ]}>
                <Text emoji style={[{fontSize: 18, width: 24}]}>
                  {placeIcon(id) ?? ''}
                </Text>
                <Text style={[a.flex_1, a.text_md, t.atoms.text]}>
                  {placeName(id)}
                </Text>
                <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                  {kindOf(id)}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  )
}

/**
 * Every place as a list in a sheet, for phones: global news and the EU,
 * then each continent with all of it and its countries. Europe lists the EU
 * countries and offers the rest on request; other continents open on
 * request. A search field at the top narrows the list.
 */
export function PlaceSheet({
  control,
  mode,
  selected,
  onToggle,
  title,
}: {
  control: Dialog.DialogControlProps
  mode: Mode
  selected: readonly string[]
  onToggle: (id: string) => void
  title: string
}) {
  return (
    <Dialog.Outer control={control}>
      <Dialog.Handle />
      <PlaceSheetInner
        mode={mode}
        selected={selected}
        onToggle={onToggle}
        title={title}
      />
    </Dialog.Outer>
  )
}

function PlaceSheetInner({
  mode,
  selected,
  onToggle,
  title,
}: {
  mode: Mode
  selected: readonly string[]
  onToggle: (id: string) => void
  title: string
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const control = Dialog.useDialogContext()
  const {placeIcon, continentName} = usePlaceNames()
  const placeName = useLabel(mode)
  const search = useSearch(mode)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const byName = (ids: readonly string[]) =>
    [...ids].sort((x, y) =>
      placeName(x).localeCompare(placeName(y), i18n.locale),
    )

  const row = (id: string, label = placeName(id)) => (
    <SheetRow
      key={id}
      icon={placeIcon(id)}
      label={label}
      checked={selected.includes(id)}
      role={mode === 'home' ? 'radio' : 'checkbox'}
      onPress={() => {
        onToggle(id)
        if (mode === 'home') control.close()
      }}
    />
  )
  const more = (key: string, label: string) => (
    <Pressable
      key={`more-${key}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint=""
      onPress={() => setOpen({...open, [key]: true})}
      style={[a.px_sm, a.justify_center, {minHeight: 48}]}>
      <Text
        style={[a.text_md, a.font_semi_bold, {color: t.palette.primary_600}]}>
        {label}
      </Text>
    </Pressable>
  )
  const heading = (label: string) => (
    <Text
      key={`h-${label}`}
      accessibilityRole="header"
      style={[
        a.text_sm,
        a.font_semi_bold,
        a.px_sm,
        a.pt_lg,
        a.pb_xs,
        t.atoms.text_contrast_medium,
      ]}>
      {label}
    </Text>
  )

  const rows: React.ReactNode[] = []
  if (query.trim()) {
    const found = search(query)
    rows.push(heading(l`Results`))
    if (found.length === 0) {
      rows.push(
        <Text
          key="none"
          style={[a.px_sm, a.py_md, a.text_sm, t.atoms.text_contrast_medium]}>
          {l`No match. States and cities are coming later.`}
        </Text>,
      )
    }
    for (const id of found) rows.push(row(id))
  } else {
    if (mode === 'places') {
      rows.push(row(GLOBAL), row(EU))
    }
    for (const continent of CONTINENT_IDS) {
      const name = continentName(continent)
      rows.push(heading(name))
      if (mode === 'places') {
        rows.push(row(`c:${continent}`, l`All of ${name}`))
      }
      if (continent === 'europe') {
        for (const id of byName(EU_COUNTRIES)) rows.push(row(id))
        if (open.europe) {
          for (const id of byName(CONTINENTS.europe.filter(c => !isEuEntry(c))))
            rows.push(row(id))
        } else {
          rows.push(more('europe', l`More European countries`))
        }
      } else if (open[continent]) {
        for (const id of byName(CONTINENTS[continent])) rows.push(row(id))
      } else {
        rows.push(more(continent, l`Countries in ${name}`))
      }
    }
  }

  return (
    <Dialog.ScrollableInner
      label={title}
      header={
        <View style={[a.px_xl, a.pt_xl, a.pb_md, a.gap_md]}>
          <View style={[a.flex_row, a.align_center, a.justify_between]}>
            <Text style={[a.text_xl, a.font_bold, t.atoms.text]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={l`Done`}
              accessibilityHint=""
              onPress={() => control.close()}
              style={[
                a.rounded_full,
                a.px_lg,
                a.justify_center,
                {minHeight: 40, backgroundColor: t.palette.primary_500},
              ]}>
              <Text style={[a.text_sm, a.font_bold, {color: t.palette.white}]}>
                {l`Done`}
              </Text>
            </Pressable>
          </View>
          <TextField.Root>
            <TextField.Icon icon={Search} />
            <TextField.Input
              label={
                mode === 'home'
                  ? l`Search countries`
                  : l`Search continents and countries`
              }
              value={query}
              onChangeText={setQuery}
              autoComplete="off"
              autoCorrect={false}
            />
          </TextField.Root>
        </View>
      }>
      <View style={[a.pb_2xl]}>{rows}</View>
    </Dialog.ScrollableInner>
  )
}

const isEuEntry = (id: string) =>
  (EU_COUNTRIES as readonly string[]).includes(id)

function SheetRow({
  icon,
  label,
  checked,
  role,
  onPress,
}: {
  icon?: string
  label: string
  checked: boolean
  role: 'radio' | 'checkbox'
  onPress: () => void
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  return (
    <HoverPressable
      accessibilityRole={role}
      accessibilityState={{checked}}
      accessibilityLabel={label}
      accessibilityHint=""
      onPress={onPress}
      style={({hovered, pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_md,
        a.px_sm,
        {
          minHeight: 52,
          borderRadius: 12,
          backgroundColor: pressed
            ? surfaces.cardPressed
            : hovered
              ? surfaces.rowHover
              : 'transparent',
        },
        web({cursor: 'pointer'}),
      ]}>
      <Text emoji style={[{fontSize: 20, width: 26}]}>
        {icon ?? ''}
      </Text>
      <Text style={[a.flex_1, a.text_md, t.atoms.text]}>{label}</Text>
      <View
        style={[
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {
            width: 24,
            height: 24,
            borderWidth: checked ? 0 : 2,
            borderColor: t.palette.contrast_200,
            backgroundColor: checked ? t.palette.primary_500 : 'transparent',
          },
        ]}>
        {checked && <Check size="xs" fill={t.palette.white} />}
      </View>
    </HoverPressable>
  )
}
